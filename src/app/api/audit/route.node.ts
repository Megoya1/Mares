import { NextResponse, type NextRequest } from 'next/server';
import {
  MAX_ATTACHMENTS,
  auditSubmission,
  isInspectable,
  toInlinePart,
  GeminiNotConfiguredError,
} from '@/lib/ai/gemini';
import { getSupabaseAdmin, getSupabaseAsUser } from '@/lib/supabase/admin';
import { isGeminiConfigured } from '@/lib/env';
import type { SubmissionFile } from '@/types/database';

/**
 * POST /api/audit — background micro-audit of a submission.
 *
 * Called by the sync engine after a submission lands, never on the critical
 * path: the learner has already been told their work is submitted. A failure
 * here degrades to "no audit", it does not undo anything.
 *
 * Auth: the learner's own access token. RLS decides what can be read, so this
 * endpoint cannot be used to audit somebody else's work. Only the write-back of
 * the audit columns uses the service role, because those columns are revoked
 * from learners by design.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function bearer(request: NextRequest): string | null {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export async function POST(request: NextRequest) {
  // 501, not 500: the client treats this as "audits are switched off" and stops
  // retrying instead of burning the outbox backoff.
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { error: 'audit_disabled', reason: 'GEMINI_API_KEY is not configured' },
      { status: 501 },
    );
  }

  const token = bearer(request);
  if (!token) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  let body: { task_id?: string; client_uuid?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const { task_id: taskId, client_uuid: clientUuid } = body;
  if (!taskId || !clientUuid) {
    return NextResponse.json({ error: 'task_id and client_uuid are required' }, { status: 400 });
  }

  const asUser = getSupabaseAsUser(token);
  if (!asUser) {
    return NextResponse.json({ error: 'supabase_not_configured' }, { status: 501 });
  }

  const {
    data: { user },
    error: userError,
  } = await asUser.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  /* ------------------------------------------------------------ load data -- */
  const { data: submission, error: submissionError } = await asUser
    .from('submissions')
    .select('id, task_id, notes, files, user_id')
    .eq('client_uuid', clientUuid)
    .eq('user_id', user.id)
    .maybeSingle();

  if (submissionError) {
    return NextResponse.json({ error: submissionError.message }, { status: 400 });
  }
  if (!submission) {
    return NextResponse.json({ error: 'submission_not_found' }, { status: 404 });
  }

  const { data: task, error: taskError } = await asUser
    .from('tasks')
    .select('title, client_brief, acceptance_criteria, deliverable_spec')
    .eq('id', taskId)
    .maybeSingle();

  if (taskError || !task) {
    return NextResponse.json({ error: 'task_not_found' }, { status: 404 });
  }

  const admin = getSupabaseAdmin();

  /* Mark it running so a second replay does not duplicate the model call. */
  if (admin) {
    await admin
      .from('submissions')
      .update({ audit_status: 'running' })
      .eq('id', submission.id);
  }

  /* -------------------------------------------------- download attachments -- */
  const files = (submission.files ?? []) as SubmissionFile[];
  const inspectable = files.filter((file) => isInspectable(file.mime)).slice(0, MAX_ATTACHMENTS);
  const parts = [];

  for (const file of inspectable) {
    const { data, error } = await asUser.storage.from('submissions').download(file.storage_path);
    if (error || !data) continue;
    const part = toInlinePart(file.mime, await data.arrayBuffer());
    if (part) parts.push(part);
  }

  /* -------------------------------------------------------------- audit ---- */
  try {
    const audit = await auditSubmission({
      taskTitle: task.title,
      clientBrief: task.client_brief,
      acceptanceCriteria: task.acceptance_criteria ?? [],
      deliverableSpec: task.deliverable_spec ?? {},
      notes: submission.notes,
      attachments: parts,
      attachedFileNames: files.map((file) => file.name),
    });

    if (admin) {
      await admin
        .from('submissions')
        .update({
          audit,
          audit_status: 'complete',
          audit_model: audit.model,
          audited_at: audit.audited_at,
        })
        .eq('id', submission.id);
    }

    return NextResponse.json({ audit, model: audit.model });
  } catch (error) {
    if (error instanceof GeminiNotConfiguredError) {
      return NextResponse.json({ error: 'audit_disabled' }, { status: 501 });
    }

    if (admin) {
      await admin
        .from('submissions')
        .update({ audit_status: 'failed' })
        .eq('id', submission.id);
    }

    const message = error instanceof Error ? error.message : 'unknown error';
    console.error('[audit] failed', message);
    return NextResponse.json({ error: 'audit_failed', reason: message }, { status: 502 });
  }
}
