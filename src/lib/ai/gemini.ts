import { serverEnv } from '@/lib/env';
import type { AuditResult, DeliverableSpec } from '@/types/database';

/**
 * Gemini — structured extraction only.
 *
 * Scope discipline, on purpose: the model is used as a *measuring instrument*,
 * never as a writer. It returns counts, booleans, and short factual observations
 * bound to a JSON schema. It does not produce feedback, encouragement, coaching
 * copy, or any learner-facing prose — that is the art director's job, and filler
 * text would actively devalue the live review the product is built around.
 *
 * Everything here is server-only. The API key is read from `process.env` in a
 * module that is never imported by a client component.
 */

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_INLINE_BYTES = 4 * 1024 * 1024;
const MAX_PARTS = 3;
const TIMEOUT_MS = 45_000;

export class GeminiNotConfiguredError extends Error {
  constructor() {
    super('GEMINI_API_KEY is not set');
    this.name = 'GeminiNotConfiguredError';
  }
}

/* -------------------------------------------------------------------------- */
/* Response schemas                                                           */
/* -------------------------------------------------------------------------- */

const AUDIT_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['pass', 'revise', 'incomplete'] },
    score: { type: 'integer', minimum: 0, maximum: 100 },
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          met: { type: 'boolean' },
          evidence: { type: 'string' },
        },
        required: ['id', 'label', 'met', 'evidence'],
        propertyOrdering: ['id', 'label', 'met', 'evidence'],
      },
    },
    detected: {
      type: 'object',
      properties: {
        alignment_issues: { type: 'integer', minimum: 0 },
        spacing_scale_violations: { type: 'integer', minimum: 0 },
        contrast_failures: { type: 'integer', minimum: 0 },
        font_count: { type: 'integer', minimum: 0 },
        color_count: { type: 'integer', minimum: 0 },
      },
      required: [
        'alignment_issues',
        'spacing_scale_violations',
        'contrast_failures',
        'font_count',
        'color_count',
      ],
      propertyOrdering: [
        'alignment_issues',
        'spacing_scale_violations',
        'contrast_failures',
        'font_count',
        'color_count',
      ],
    },
    missing_deliverables: { type: 'array', items: { type: 'string' } },
  },
  required: ['verdict', 'score', 'criteria', 'detected', 'missing_deliverables'],
  propertyOrdering: ['verdict', 'score', 'criteria', 'detected', 'missing_deliverables'],
} as const;

const BRIEF_SCHEMA = {
  type: 'object',
  properties: {
    audience: { type: 'array', items: { type: 'string' } },
    promise: { type: 'string' },
    tone: { type: 'array', items: { type: 'string' } },
    deliverables: { type: 'array', items: { type: 'string' } },
    constraints: { type: 'array', items: { type: 'string' } },
    out_of_scope: { type: 'array', items: { type: 'string' } },
    success_metrics: { type: 'array', items: { type: 'string' } },
    open_questions: { type: 'array', items: { type: 'string' } },
  },
  required: ['audience', 'promise', 'tone', 'deliverables', 'constraints', 'out_of_scope'],
  propertyOrdering: [
    'audience',
    'promise',
    'tone',
    'deliverables',
    'constraints',
    'out_of_scope',
    'success_metrics',
    'open_questions',
  ],
} as const;

export interface BriefExtraction {
  audience: string[];
  promise: string;
  tone: string[];
  deliverables: string[];
  constraints: string[];
  out_of_scope: string[];
  success_metrics?: string[];
  open_questions?: string[];
}

/* -------------------------------------------------------------------------- */
/* Transport                                                                  */
/* -------------------------------------------------------------------------- */

interface InlinePart {
  mimeType: string;
  data: string;
}

async function generate<T>(input: {
  systemInstruction: string;
  prompt: string;
  schema: unknown;
  parts?: InlinePart[];
  temperature?: number;
}): Promise<{ value: T; model: string }> {
  if (!serverEnv.geminiApiKey) throw new GeminiNotConfiguredError();

  const model = serverEnv.geminiModel;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': serverEnv.geminiApiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: input.systemInstruction }] },
        contents: [
          {
            role: 'user',
            parts: [
              { text: input.prompt },
              ...(input.parts ?? []).map((part) => ({
                inlineData: { mimeType: part.mimeType, data: part.data },
              })),
            ],
          },
        ],
        generationConfig: {
          // Structured output: the model cannot answer with prose even if it
          // wanted to, which is exactly the guarantee this feature needs.
          responseMimeType: 'application/json',
          responseSchema: input.schema,
          temperature: input.temperature ?? 0,
          candidateCount: 1,
          maxOutputTokens: 2048,
        },
        safetySettings: [],
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`gemini ${response.status}: ${detail.slice(0, 400)}`);
    }

    const payload = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('gemini returned no content');

    return { value: JSON.parse(text) as T, model };
  } finally {
    clearTimeout(timeout);
  }
}

/* -------------------------------------------------------------------------- */
/* Audit                                                                      */
/* -------------------------------------------------------------------------- */

const AUDIT_SYSTEM = [
  'You are a deterministic visual-QA instrument inside a design apprenticeship platform.',
  'You measure. You never advise, praise, encourage, summarise, or teach.',
  '',
  'Rules:',
  '1. Output ONLY the JSON demanded by the response schema. No prose fields beyond `evidence`.',
  '2. `evidence` must be a single short factual observation in Arabic that a person could verify',
  '   by looking at the artefact (positions, counts, measured values). Never an opinion,',
  '   never a recommendation, never a compliment. Max 120 characters.',
  '3. `detected` counts are literal observations. If a value cannot be determined from the',
  '   supplied artefacts, use 0 — never guess upward.',
  '4. `score` is mechanical: start at 100, subtract 8 per unmet acceptance criterion,',
  '   6 per alignment issue, 4 per spacing-scale violation, 10 per contrast failure.',
  '   Clamp to 0..100.',
  '5. `verdict` is `incomplete` when required deliverables are missing, `revise` when any',
  '   acceptance criterion is unmet, otherwise `pass`.',
  '6. The layout is right-to-left Arabic. Right-edge alignment is correct and must never be',
  '   reported as an alignment issue.',
].join('\n');

export async function auditSubmission(input: {
  taskTitle: string;
  clientBrief: string;
  acceptanceCriteria: string[];
  deliverableSpec: DeliverableSpec;
  notes: string | null;
  attachments: InlinePart[];
  attachedFileNames: string[];
}): Promise<AuditResult> {
  const criteriaList = input.acceptanceCriteria
    .map((criterion, index) => `c${index}: ${criterion}`)
    .join('\n');

  const prompt = [
    `TASK: ${input.taskTitle}`,
    '',
    'ACCEPTANCE_CRITERIA (report one entry per id, in order):',
    criteriaList || '(none)',
    '',
    `DELIVERABLE_SPEC: ${JSON.stringify(input.deliverableSpec)}`,
    `ATTACHED_FILES: ${input.attachedFileNames.join(', ') || '(none)'}`,
    `INSPECTABLE_ATTACHMENTS: ${input.attachments.length}`,
    '',
    'LEARNER_NOTES (context only — not evidence):',
    input.notes?.slice(0, 1200) ?? '(none)',
    '',
    'CLIENT_BRIEF (context only):',
    input.clientBrief.slice(0, 2500),
    '',
    'Measure the attachments against the criteria and return the JSON.',
  ].join('\n');

  const { value, model } = await generate<Omit<AuditResult, 'model' | 'audited_at'>>({
    systemInstruction: AUDIT_SYSTEM,
    prompt,
    schema: AUDIT_SCHEMA,
    parts: input.attachments,
  });

  // Never trust the model's arithmetic for a number the UI presents as a score.
  const unmet = value.criteria.filter((criterion) => !criterion.met).length;
  const penalty =
    unmet * 8 +
    value.detected.alignment_issues * 6 +
    value.detected.spacing_scale_violations * 4 +
    value.detected.contrast_failures * 10;
  const score = Math.max(0, Math.min(100, 100 - penalty));

  return {
    ...value,
    score,
    verdict:
      value.missing_deliverables.length > 0 ? 'incomplete' : unmet > 0 ? 'revise' : 'pass',
    model,
    audited_at: new Date().toISOString(),
  };
}

/* -------------------------------------------------------------------------- */
/* Brief extraction                                                           */
/* -------------------------------------------------------------------------- */

const EXTRACT_SYSTEM = [
  'You extract structured requirements from a client brief written in Arabic.',
  'You are a parser, not a consultant.',
  '',
  'Rules:',
  '1. Every string must be lifted from or directly entailed by the brief. Invent nothing.',
  '2. Keep the original Arabic wording wherever possible. Do not paraphrase into',
  '   marketing language.',
  '3. `constraints` must be verifiable (numbers, formats, prohibitions), not aspirations.',
  '4. `out_of_scope` holds only things the brief explicitly rules out or does not ask for.',
  '5. If a field has no support in the brief, return an empty array or empty string.',
].join('\n');

export async function extractBrief(brief: string): Promise<BriefExtraction> {
  const { value } = await generate<BriefExtraction>({
    systemInstruction: EXTRACT_SYSTEM,
    prompt: `BRIEF:\n${brief.slice(0, 6000)}`,
    schema: BRIEF_SCHEMA,
  });
  return value;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Gemini accepts raster images and PDFs inline. SVG is excluded because it is
 * markup, not a raster the model can measure — those files are reported by name
 * so the audit can still flag a missing deliverable.
 */
export function isInspectable(mime: string): boolean {
  if (mime === 'application/pdf') return true;
  return mime.startsWith('image/') && !mime.includes('svg');
}

export function toInlinePart(mimeType: string, bytes: ArrayBuffer): InlinePart | null {
  if (bytes.byteLength > MAX_INLINE_BYTES) return null;
  return { mimeType, data: Buffer.from(bytes).toString('base64') };
}

export const MAX_ATTACHMENTS = MAX_PARTS;
