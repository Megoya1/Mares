import type { MicroTaskPayload, Task } from '@/types/database';
import { TRACKS, type TrackSlug } from '@/lib/data/curriculum';

/**
 * The Day 1 Shock — one per track.
 *
 * Shown the instant onboarding completes, before any curriculum. It is not day 1
 * of the track; it is the activation event that proves the track is about doing
 * rather than watching, and it previews the specific judgement that track
 * trains:
 *
 *   foundations — can your eye catch a 3% misalignment?
 *   photoshop   — do you know which edit is destructive?
 *   ux          — can you tell a problem from a feature idea?
 *
 * All three grade the same way: one choice, 60 seconds, graded server-side
 * against a column the client cannot read.
 */

export const SHOCK_TASK_IDS: Record<TrackSlug, string> = {
  foundations: 'f0000000-0000-4000-8000-000000000001',
  photoshop: 'f0000000-0000-4000-8000-000000000002',
  ux: 'f0000000-0000-4000-8000-000000000003',
};

/* -------------------------------------------------------------------------- */
/* Foundations — spot the misaligned element                                  */
/* -------------------------------------------------------------------------- */

const FOUNDATIONS_SHOCK: MicroTaskPayload = {
  variant: 'spot_the_error',
  time_limit_seconds: 60,
  prompt: 'أي عنصر يكسر المحاذاة في هذه الشاشة؟',
  mock: {
    device: 'mobile',
    title: 'مطعم أصيل · شاشة العرض',
    layers: [
      { id: 'badge', type: 'pill', text: 'عرض اليوم', top: 6, start: 8, width: 30 },
      { id: 'headline', type: 'heading', text: 'وجبتان بسعر واحدة', top: 13, start: 8, width: 78 },
      {
        id: 'body',
        type: 'body',
        text: 'العرض ساري حتى نهاية الأسبوع في جميع الفروع، ويشمل المشروبات.',
        top: 29,
        start: 8,
        width: 80,
      },
      { id: 'price', type: 'card', text: '٧٩ ر.س', top: 47, start: 8, width: 44 },
      { id: 'branches', type: 'card', text: '٤ فروع', top: 47, start: 56, width: 36 },
      { id: 'cta', type: 'button', text: 'اطلب الآن', top: 70, start: 11, width: 78, offset: true },
    ],
  },
  options: [
    { id: 'headline', label: 'العنوان الرئيسي' },
    { id: 'body', label: 'النص التعريفي' },
    { id: 'price', label: 'بطاقة السعر' },
    { id: 'cta', label: 'زر الإجراء' },
  ],
};

const FOUNDATIONS_SOLUTION = {
  answer: 'cta',
  explanation:
    'زر الإجراء يبدأ عند ١١٪ بينما كل العناصر الأخرى تبدأ عند ٨٪. الفرق ٣٪ فقط — لكن العين تقرأه كـ«شيء غير مرتّب» قبل أن يفهمه العقل. هذا هو الفرق بين تصميم نظيف وتصميم يبدو غير احترافي.',
};

/* -------------------------------------------------------------------------- */
/* Photoshop — which edit is destructive                                      */
/* -------------------------------------------------------------------------- */

const PHOTOSHOP_SHOCK: MicroTaskPayload = {
  variant: 'layer_stack',
  time_limit_seconds: 60,
  prompt: 'أي خطوة في هذا الملف تُفسد التحرير غير التدميري؟',
  stack: {
    title: 'إعلان-منتج.psd',
    layers: [
      { id: 'text', name: 'العنوان', kind: 'text', note: 'طبقة نص حيّة، قابلة للتعديل' },
      {
        id: 'adjust',
        name: 'Curves',
        kind: 'adjustment',
        note: 'طبقة تعديل مع Layer Mask',
      },
      {
        id: 'erased',
        name: 'المنتج (بعد المسح)',
        kind: 'raster',
        note: 'حُذفت الخلفية بأداة Eraser مباشرة على الطبقة',
        flagged: true,
      },
      {
        id: 'smart',
        name: 'الخلفية',
        kind: 'smart',
        note: 'Smart Object مرتبط بالملف الأصلي',
      },
      { id: 'group', name: 'مجموعة الإطار', kind: 'group', note: 'مجموعة منظّمة ومسمّاة' },
    ],
  },
  options: [
    { id: 'text', label: 'طبقة العنوان' },
    { id: 'adjust', label: 'طبقة Curves' },
    { id: 'erased', label: 'طبقة المنتج' },
    { id: 'smart', label: 'طبقة الخلفية' },
  ],
};

const PHOTOSHOP_SOLUTION = {
  answer: 'erased',
  explanation:
    'الـ Eraser يحذف البكسل نهائيًا — لا رجعة. البديل هو Layer Mask: نفس النتيجة البصرية، لكن يمكنك استعادة أي جزء في أي لحظة. عندما يطلب العميل «أرجع الخلفية شوي»، الفرق بين الاثنين هو الفرق بين دقيقة وإعادة العمل من الصفر.',
};

/* -------------------------------------------------------------------------- */
/* UX — problem statement vs. feature idea                                    */
/* -------------------------------------------------------------------------- */

const UX_SHOCK: MicroTaskPayload = {
  variant: 'pick_statement',
  time_limit_seconds: 60,
  prompt: 'أيٌّ من هذه صياغة مشكلة، لا فكرة حل؟',
  context:
    'عيادة أسنان: ٤٠٪ من المواعيد المحجوزة أونلاين لا يحضر أصحابها، والموظفة تتصل يدويًا للتأكيد.',
  statements: [
    {
      id: 'idea-1',
      text: 'نحتاج إضافة إشعارات SMS تلقائية قبل الموعد بيوم.',
    },
    {
      id: 'problem',
      text: 'المريض يحجز دون التزام حقيقي، لأن لا شيء في الرحلة يجعله يؤكد أو يعتذر بسهولة.',
    },
    {
      id: 'idea-2',
      text: 'نحتاج تطبيق موبايل بدل الموقع لأن التطبيقات أسهل.',
    },
    {
      id: 'idea-3',
      text: 'نحتاج دفع مقدم ٥٠ ريال عند الحجز لتقليل الإلغاء.',
    },
  ],
  options: [
    { id: 'idea-1', label: 'الأول' },
    { id: 'problem', label: 'الثاني' },
    { id: 'idea-2', label: 'الثالث' },
    { id: 'idea-3', label: 'الرابع' },
  ],
};

const UX_SOLUTION = {
  answer: 'problem',
  explanation:
    'الثلاثة الأخرى حلول متنكّرة في هيئة احتياج — كل واحدة تفترض السبب مسبقًا. الصياغة الثانية وحدها تصف ما يحدث ولماذا، دون أن تقرر الحل. هذا يفتح الباب لخمسة حلول محتملة بدل واحد؛ ومن يبدأ بالحل يبني الشيء الخطأ بإتقان.',
};

/* -------------------------------------------------------------------------- */
/* Registry                                                                   */
/* -------------------------------------------------------------------------- */

export const SHOCK_PAYLOADS: Record<TrackSlug, MicroTaskPayload> = {
  foundations: FOUNDATIONS_SHOCK,
  photoshop: PHOTOSHOP_SHOCK,
  ux: UX_SHOCK,
};

/**
 * Answer keys. In a configured project these live in `tasks.solution`, a column
 * revoked from every client role — this copy exists only so the offline and demo
 * paths can still give feedback.
 */
export const SHOCK_SOLUTIONS: Record<TrackSlug, { answer: string; explanation: string }> = {
  foundations: FOUNDATIONS_SOLUTION,
  photoshop: PHOTOSHOP_SOLUTION,
  ux: UX_SOLUTION,
};

/** Title shown above the shock, per track. */
export const SHOCK_TITLES: Record<TrackSlug, string> = {
  foundations: 'اكتشف خطأ المحاذاة في ٦٠ ثانية',
  photoshop: 'اكتشف الخطوة التدميرية في ٦٠ ثانية',
  ux: 'ميّز المشكلة من الفكرة في ٦٠ ثانية',
};

export function shockTaskFor(track: TrackSlug) {
  return {
    id: SHOCK_TASK_IDS[track],
    trackTitle: TRACKS[track].title,
    title: SHOCK_TITLES[track],
    payload: SHOCK_PAYLOADS[track],
  };
}

/**
 * The shocks as `Task` rows.
 *
 * `sprint_day_id` is the synthetic `'onboarding'` because a shock is not a
 * curriculum day — it is the activation gate that precedes one. The board builds
 * itself from real sprint days, so these never appear on the tracker.
 */
export const SHOCK_TASKS: Task[] = (Object.keys(SHOCK_TASK_IDS) as TrackSlug[]).map((track) => ({
  id: SHOCK_TASK_IDS[track],
  sprint_day_id: 'onboarding',
  order_index: 0,
  kind: 'micro',
  title: SHOCK_TITLES[track],
  skill_objective: 'قياس سرعة الحكم البصري قبل بدء المسار',
  assignment: SHOCK_PAYLOADS[track].prompt,
  variants: [],
  deliverable: 'إجابة واحدة داخل ٦٠ ثانية',
  client_name: `استوديو Design OS · ${TRACKS[track].title}`,
  client_logo_hint: 'D',
  client_brief: '',
  deliverable_spec: { format: 'interactive', answer_type: 'single_choice' },
  acceptance_criteria: ['الإجابة داخل الحد الزمني'],
  estimated_minutes: 1,
  // The taster is free and always will be: it is what earns the right to ask
  // for money on the next screen.
  credit_cost: 0,
  tool_slug: track === 'foundations' ? 'design-eye' : track === 'photoshop' ? 'ps-masks' : 'ux-problem',
  is_day_one_shock: true,
  payload: SHOCK_PAYLOADS[track],
  requires_upload: false,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}));

/** Reverse lookup: which track does this shock task belong to? */
export function trackForShock(taskId: string): TrackSlug | null {
  const entry = (Object.keys(SHOCK_TASK_IDS) as TrackSlug[]).find(
    (t) => SHOCK_TASK_IDS[t] === taskId,
  );
  return entry ?? null;
}
