import { NextResponse, type NextRequest } from 'next/server';
import { extractBrief, GeminiNotConfiguredError } from '@/lib/ai/gemini';
import { getSupabaseAsUser } from '@/lib/supabase/admin';
import { isGeminiConfigured } from '@/lib/env';

/**
 * POST /api/extract — turns a client brief into structured requirements.
 *
 * Powers the Day 2 teardown task: the learner writes their own extraction, then
 * compares it against the parser's. The model is a parser here, not an author —
 * every string it returns must be lifted from the brief (see EXTRACT_SYSTEM).
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 45;

export async function POST(request: NextRequest) {
  if (!isGeminiConfigured()) {
    return NextResponse.json({ error: 'extract_disabled' }, { status: 501 });
  }

  const header = request.headers.get('authorization') ?? '';
  const token = /^Bearer\s+(.+)$/i.exec(header.trim())?.[1];
  if (!token) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  const asUser = getSupabaseAsUser(token);
  if (!asUser) {
    return NextResponse.json({ error: 'supabase_not_configured' }, { status: 501 });
  }

  const {
    data: { user },
  } = await asUser.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  let body: { task_id?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  if (!body.task_id) {
    return NextResponse.json({ error: 'task_id is required' }, { status: 400 });
  }

  // Read the brief through the learner's own grants — never accept brief text
  // from the request body, which would make this a free-form model endpoint.
  const { data: task, error } = await asUser
    .from('tasks')
    .select('client_brief')
    .eq('id', body.task_id)
    .maybeSingle();

  if (error || !task) {
    return NextResponse.json({ error: 'task_not_found' }, { status: 404 });
  }

  try {
    const extraction = await extractBrief(task.client_brief);
    return NextResponse.json({ extraction });
  } catch (caught) {
    if (caught instanceof GeminiNotConfiguredError) {
      return NextResponse.json({ error: 'extract_disabled' }, { status: 501 });
    }
    const message = caught instanceof Error ? caught.message : 'unknown error';
    console.error('[extract] failed', message);
    return NextResponse.json({ error: 'extract_failed', reason: message }, { status: 502 });
  }
}
