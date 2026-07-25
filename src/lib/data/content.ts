import type { MicroTaskPayload, ReviewSession, Sprint, SprintDay, Task } from '@/types/database';

/**
 * Local curriculum — the TypeScript mirror of `supabase/migrations/*_seed.sql`.
 *
 * Why both exist: the app is local-first, so it must be able to render the full
 * 14-day sprint with no network and no Supabase project. This module seeds
 * IndexedDB on first run; once a real project is connected, the server copy
 * wins on every refresh. The SQL seed stays authoritative for production.
 */

const now = new Date();
const iso = (d: Date) => d.toISOString();
const daysFromNow = (n: number, hour = 19, minute = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() + n);
  d.setHours(hour, minute, 0, 0);
  return iso(d);
};

export const SPRINT_ID = 'a0000000-0000-4000-8000-000000000001';
export const COHORT_ID = 'c0000000-0000-4000-8000-000000000001';
export const DAY_ONE_TASK_ID = 'b0000000-0000-4000-8000-000000000001';

const dayId = (n: number) => `d0000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const taskId = (n: number) => `b0000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

export const DEMO_SPRINT: Sprint = {
  id: SPRINT_ID,
  slug: 'brand-identity-14',
  title: 'هوية علامة تجارية في ١٤ يومًا',
  subtitle: 'مشروع عميل حقيقي · من البريف إلى دراسة الحالة',
  description:
    'سبرنت تنفيذي كامل: تستلم بريف عميل، تسلّم كل يوم مخرجًا واحدًا، وتخرج بملف أعمال جاهز للعرض. لا محاضرات — بريفات، مواعيد تسليم، ومراجعة مدير فني.',
  discipline: 'brand-identity',
  duration_days: 14,
  difficulty: 3,
  cover_gradient: 'brand',
  is_published: true,
  created_at: iso(now),
  updated_at: iso(now),
};

const DAY_META: {
  n: number;
  title: string;
  theme: string;
  milestone?: boolean;
}[] = [
  { n: 1, title: 'العين النقدية', theme: 'التدقيق البصري' },
  { n: 2, title: 'تفكيك البريف', theme: 'استخراج المتطلبات' },
  { n: 3, title: 'البحث والمراجع', theme: 'لوحة الاتجاه' },
  { n: 4, title: 'الشبكة والتراتب', theme: 'البناء والتنظيم' },
  { n: 5, title: 'التايبوغرافي العربي', theme: 'الخط والإيقاع' },
  { n: 6, title: 'نظام الألوان', theme: 'اللون الوظيفي' },
  { n: 7, title: 'مراجعة المدير الفني', theme: 'محطة تقييم', milestone: true },
  { n: 8, title: 'الشعار: الشكل الأساسي', theme: 'بناء العلامة' },
  { n: 9, title: 'عائلة الشعار', theme: 'التنويعات والاستخدام' },
  { n: 10, title: 'تطبيقات الهوية', theme: 'الهوية على أرض الواقع' },
  { n: 11, title: 'دليل الهوية', theme: 'التوثيق' },
  { n: 12, title: 'العرض على العميل', theme: 'الإقناع والسرد' },
  { n: 13, title: 'حزمة التسليم', theme: 'التسليم الاحترافي' },
  { n: 14, title: 'دراسة الحالة', theme: 'ملف الأعمال', milestone: true },
];

export const DEMO_DAYS: SprintDay[] = DAY_META.map((d) => ({
  id: dayId(d.n),
  sprint_id: SPRINT_ID,
  day_number: d.n,
  title: d.title,
  theme: d.theme,
  unlock_offset: d.n - 1,
  is_milestone: Boolean(d.milestone),
}));

/* -------------------------------------------------------------------------- */
/* Day 1 Shock                                                                */
/* -------------------------------------------------------------------------- */

export const DAY_ONE_PAYLOAD: MicroTaskPayload = {
  variant: 'spot_the_error',
  time_limit_seconds: 60,
  prompt: 'أي عنصر يكسر المحاذاة في هذه الشاشة؟',
  mock: {
    device: 'mobile',
    title: 'رِمال · تطبيق الطلب',
    layers: [
      { id: 'badge', type: 'pill', text: 'وصلة جديدة', top: 6, start: 8, width: 32 },
      { id: 'headline', type: 'heading', text: 'قهوة مختصة تُحمّص اليوم', top: 13, start: 8, width: 78 },
      {
        id: 'body',
        type: 'body',
        text: 'اختر درجة التحميص ونوصلها إليك خلال ٤٨ ساعة من لحظة التحميص.',
        top: 29,
        start: 8,
        width: 80,
      },
      { id: 'price', type: 'card', text: '٦٨ ر.س / ٢٥٠غ', top: 47, start: 8, width: 44 },
      { id: 'stock', type: 'card', text: 'متوفر · ٣ درجات', top: 47, start: 56, width: 36 },
      { id: 'cta', type: 'button', text: 'أضف إلى السلة', top: 70, start: 11, width: 78, offset: true },
    ],
  },
  options: [
    { id: 'headline', label: 'العنوان الرئيسي' },
    { id: 'body', label: 'النص التعريفي' },
    { id: 'price', label: 'بطاقة السعر' },
    { id: 'cta', label: 'زر الإجراء' },
  ],
};

/**
 * The answer key. In a configured project this never reaches the browser —
 * `tasks.solution` is revoked and `complete_day_one()` grades server-side. This
 * copy exists only so the offline/demo path can still give feedback.
 */
export const DAY_ONE_SOLUTION = {
  answer: 'cta',
  explanation:
    'زر الإجراء يبدأ عند ١١٪ بينما كل العناصر الأخرى تبدأ عند ٨٪. الفرق ٣٪ فقط — لكن العين تقرأه كـ«شيء غير مرتّب» قبل أن يفهمه العقل. هذا هو الفرق بين تصميم نظيف وتصميم يبدو غير احترافي.',
};

/* -------------------------------------------------------------------------- */
/* Tasks                                                                      */
/* -------------------------------------------------------------------------- */

type TaskSeed = Omit<Task, 'created_at' | 'updated_at'>;

const base = {
  created_at: iso(now),
  updated_at: iso(now),
};

const RIMAL = 'رِمال · محمصة قهوة مختصة';
const STUDIO = 'استوديو Design OS';

const TASK_SEEDS: TaskSeed[] = [
  {
    id: taskId(1),
    sprint_day_id: dayId(1),
    order_index: 0,
    kind: 'micro',
    title: 'اكتشف خطأ المحاذاة في ٦٠ ثانية',
    client_name: STUDIO,
    client_logo_hint: 'D',
    client_brief:
      'وصلتنا شاشة من مطوّر الواجهة قبل نصف ساعة من التسليم، والعميل يقول «فيها شي غلط بس ما أعرف وشو».\n\nعندك ٦٠ ثانية. حدّد العنصر الذي يكسر المحاذاة.\n\nهذه ليست حزورة — هذا أول واجب في الاستوديو: المدير الفني يقيس سرعة عينك قبل أن يقيس ذوقك.',
    deliverable_spec: { format: 'interactive', answer_type: 'single_choice' },
    acceptance_criteria: ['تحديد العنصر الخارج عن الشبكة', 'الإجابة داخل الحد الزمني'],
    estimated_minutes: 1,
    credit_reward: 0,
    tool_slug: 'design-eye',
    hint_cost: 0,
    is_day_one_shock: true,
    payload: DAY_ONE_PAYLOAD,
    requires_upload: false,
  },
  {
    id: taskId(2),
    sprint_day_id: dayId(1),
    order_index: 1,
    kind: 'brief',
    title: 'أعد بناء الشاشة بمحاذاة صحيحة',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** ليان الحربي — مديرة المنتج، رِمال\n**الموضوع:** شاشة الطلب — نسخة نهائية\n\nمرحبًا،\n\nشكرًا على ملاحظتك السريعة على الشاشة. نحتاج نسخة مصحّحة اليوم قبل ٦ مساءً.\n\nالمطلوب: أعد بناء نفس الشاشة بشبكة واضحة. لا تغيّر النصوص ولا الألوان — نريد فقط أن يكون كل شيء على خط واحد.\n\n**قيود:**\n- عرض الشاشة ٣٩٠px (موبايل)\n- هامش خارجي موحّد ٢٤px\n- المسافات مضاعفات ٨\n- الاتجاه من اليمين إلى اليسار\n\nليان',
    deliverable_spec: { format: 'image', accepts: ['png', 'jpg'], dimensions: '390x844', count: 1 },
    acceptance_criteria: [
      'هامش خارجي موحّد ٢٤px على الجانبين',
      'كل المسافات الرأسية مضاعفات ٨',
      'لا يوجد عنصر خارج الشبكة',
      'الاتجاه RTL صحيح',
    ],
    estimated_minutes: 40,
    credit_reward: 60,
    tool_slug: 'figma-grids',
    hint_cost: 15,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(3),
    sprint_day_id: dayId(2),
    order_index: 0,
    kind: 'audit',
    title: 'فكّك بريف العميل إلى متطلبات قابلة للقياس',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** فهد العتيبي — المؤسس، رِمال\n**الموضوع:** نبدأ الهوية\n\nأنا مو مصمم، فسأكتب لك كما أفكر.\n\nرِمال محمصة صغيرة في جدة. نحمّص كل يوم ونوصل خلال ٤٨ ساعة. عندنا الآن ٣ فروع صغيرة، ونفتح متجرًا رئيسيًا بعد ٤ أشهر.\n\nالمشكلة: هويتنا الحالية عملها ابن أخي على الكانفا. تبدو مثل أي محمصة. الناس تحبّ قهوتنا لكن لا تتذكّر اسمنا.\n\nنبيع لناس تفهم القهوة — يسألون عن المزرعة ودرجة التحميص. لكن لا نريد أن نبدو متكبّرين. الرمل في اسمنا يعني الأرض والصحراء والصبر.\n\nمنافسنا الأكبر يستخدم الأسود والذهبي. لا نريد أن نشبهه.\n\nنحتاج: شعار، ألوان، خطوط، أكواب، أكياس، وشيء نعطيه للمستثمرين.\n\nالميزانية محدودة والوقت أضيق.\n\nفهد',
    deliverable_spec: {
      format: 'json_or_doc',
      accepts: ['pdf', 'png', 'json'],
      sections: ['الجمهور', 'الوعد', 'نبرة الصوت', 'المخرجات', 'القيود', 'معايير النجاح'],
    },
    acceptance_criteria: [
      'استخراج ٦ أقسام على الأقل',
      'كل متطلب قابل للقياس أو التحقق',
      'تحديد ما ليس ضمن النطاق',
      '٣ أسئلة توضيحية للعميل',
    ],
    estimated_minutes: 50,
    credit_reward: 70,
    tool_slug: 'brief-teardown',
    hint_cost: 15,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(4),
    sprint_day_id: dayId(3),
    order_index: 0,
    kind: 'brief',
    title: 'لوحة اتجاه واحدة — لا ثلاث',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** ليان الحربي — مديرة المنتج\n**الموضوع:** الاتجاه البصري\n\nالمدير الفني عندنا يرفض عرض ٣ اتجاهات على العميل. سبب واضح: العميل غير المصمم سيختار الأجمل، لا الأصحّ.\n\nالمطلوب: لوحة اتجاه **واحدة** تدافع عن نفسها.\n\n**قيود:**\n- ١٢–١٦ مرجعًا بصريًا، لا أكثر\n- لا صور قهوة عامة من المخزون\n- ٣ مراجع على الأقل من خارج مجال القهوة\n- سطر واحد يشرح لماذا كل مرجع موجود\n- عنوان الاتجاه: ٣ كلمات كحد أقصى\n\nليان',
    deliverable_spec: { format: 'image', accepts: ['png', 'jpg', 'pdf'], dimensions: '1920x1080', count: 1 },
    acceptance_criteria: [
      '١٢–١٦ مرجعًا',
      '٣ مراجع من خارج المجال',
      'تعليق مبرّر لكل مرجع',
      'عنوان اتجاه من ٣ كلمات',
    ],
    estimated_minutes: 60,
    credit_reward: 70,
    tool_slug: 'moodboard',
    hint_cost: 15,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(5),
    sprint_day_id: dayId(4),
    order_index: 0,
    kind: 'brief',
    title: 'شبكة ٨pt لصفحة المتجر',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** ليان الحربي — مديرة المنتج\n**الموضوع:** صفحة المنتج — البناء\n\nنحتاج صفحة منتج واحدة تعمل على الموبايل والديسكتوب من نفس الشبكة.\n\n**قيود:**\n- ديسكتوب: ١٢ عمودًا، فاصل ٢٤px، أقصى عرض ١٢٠٠px\n- موبايل: ٤ أعمدة، هامش ٢٤px\n- سلّم تراتب من ٥ مستويات فقط\n- كل المسافات من سلّم ٨pt\n- RTL: الصورة على اليمين في الديسكتوب\n\nأرسل الشبكة ظاهرة في نسخة، ومخفية في نسخة.\n\nليان',
    deliverable_spec: {
      format: 'image',
      accepts: ['png', 'jpg', 'pdf'],
      count: 2,
      variants: ['grid-visible', 'grid-hidden'],
    },
    acceptance_criteria: [
      'نسختان: شبكة ظاهرة وشبكة مخفية',
      '١٢ عمودًا على الديسكتوب و٤ على الموبايل',
      '٥ مستويات تراتب لا أكثر',
      'كل المسافات مضاعفات ٨',
    ],
    estimated_minutes: 70,
    credit_reward: 80,
    tool_slug: 'figma-grids',
    hint_cost: 15,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(6),
    sprint_day_id: dayId(5),
    order_index: 0,
    kind: 'brief',
    title: 'سلّم تايبوغرافي عربي/لاتيني مزدوج',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** ليان الحربي — مديرة المنتج\n**الموضوع:** الخطوط\n\nنكتب بالعربية أولًا واللاتينية ثانيًا. أغلب الاستوديوهات تعكس هذا وتخرج بعربية تبدو مترجمة.\n\nالمطلوب: سلّم واحد يخدم اللغتين.\n\n**قيود:**\n- خط عربي واحد + خط لاتيني واحد فقط\n- الأوزان المستخدمة: ٣ كحد أقصى\n- ارتفاع السطر للعربية أكبر من اللاتينية (وضّح النسبة)\n- ٧ مستويات: من العنوان الرئيسي إلى النص المساعد\n- اختبر أطول كلمة عربية في العنوان\n- لا تستخدم أرقامًا هندية وعربية في نفس الشاشة\n\nليان',
    deliverable_spec: {
      format: 'image',
      accepts: ['png', 'jpg', 'pdf'],
      count: 1,
      must_include: ['ar-scale', 'latin-scale', 'line-height-ratio'],
    },
    acceptance_criteria: [
      'خط عربي + لاتيني واحد لكل لغة',
      '٣ أوزان كحد أقصى',
      '٧ مستويات موثّقة بالحجم وارتفاع السطر',
      'نسبة ارتفاع السطر عربي/لاتيني موضحة',
      'اختبار نص طويل',
    ],
    estimated_minutes: 75,
    credit_reward: 90,
    tool_slug: 'arabic-type',
    hint_cost: 20,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(7),
    sprint_day_id: dayId(6),
    order_index: 0,
    kind: 'brief',
    title: 'نظام لون وظيفي — لا لوحة ألوان',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** ليان الحربي — مديرة المنتج\n**الموضوع:** الألوان\n\nلا نريد «لوحة ألوان جميلة». نريد نظامًا يعرف كل لون فيه وظيفته.\n\n**قيود:**\n- لون أساسي واحد + لون إشارة واحد + محور رمادي من ٦ درجات\n- الأسود والذهبي ممنوعان (المنافس)\n- كل تباين نص/خلفية ≥ 4.5:1 موثّق بالرقم\n- حالة نجاح وحالة خطأ\n- اختبر النظام في الوضع الليلي\n- سطر لكل لون: أين يُستخدم وأين لا يُستخدم\n\nليان',
    deliverable_spec: {
      format: 'image',
      accepts: ['png', 'jpg', 'pdf'],
      count: 1,
      must_include: ['contrast-ratios', 'dark-mode', 'usage-rules'],
    },
    acceptance_criteria: [
      'لون أساسي + إشارة + ٦ درجات رمادية',
      'لا أسود ولا ذهبي',
      'نسب تباين موثقة ≥ 4.5:1',
      'اختبار في الوضع الليلي',
      'قاعدة استخدام لكل لون',
    ],
    estimated_minutes: 70,
    credit_reward: 90,
    tool_slug: 'color-systems',
    hint_cost: 20,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(8),
    sprint_day_id: dayId(7),
    order_index: 0,
    kind: 'live_review',
    title: 'حزمة المراجعة: جهّز عملك للنقد المباشر',
    client_name: STUDIO,
    client_logo_hint: 'D',
    client_brief:
      '**من:** نورة القحطاني — المديرة الفنية\n**الموضوع:** جلسة النقد — الأسبوع الأول\n\nسأراجع عملك مباشرة أمام الدفعة. هذا ليس تقييمًا، هذا تمرين على الدفاع عن قرار.\n\n**جهّز:**\n- شريحة واحدة: الاتجاه + الشبكة + الخطوط + الألوان\n- ٣ أسطر: القرار الذي تشك فيه، ولماذا\n- سؤال واحد محدد لي\n\n**لن أقبل:** «ما عندي أسئلة». إذا ما عندك سؤال، فأنت لم تصل لحد قدرتك بعد.\n\nنورة',
    deliverable_spec: { format: 'pdf', accepts: ['pdf', 'png'], count: 1, pages: 1 },
    acceptance_criteria: [
      'شريحة واحدة تجمع مخرجات الأيام ١–٦',
      '٣ أسطر عن قرار مشكوك فيه',
      'سؤال محدد للمديرة الفنية',
    ],
    estimated_minutes: 45,
    credit_reward: 100,
    tool_slug: 'presenting',
    hint_cost: 10,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(9),
    sprint_day_id: dayId(8),
    order_index: 0,
    kind: 'brief',
    title: 'الشكل الأساسي للشعار',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** فهد العتيبي — المؤسس\n**الموضوع:** الشعار\n\nلا أريد حبة قهوة. الجميع يستخدم حبة قهوة.\n\nاسمنا رِمال. الرمل صبر: الحبة تحتاج وقتًا لتصل. نحمّص كل يوم لأن الطزاجة هي كل شيء.\n\n**قيود:**\n- يعمل بلون واحد\n- مقروء عند ١٦px\n- لا حبة قهوة، لا فنجان، لا بخار\n- النسخة العربية هي الأساس، اللاتينية تابعة\n- أرسل ٣ محاولات على شبكة بناء ظاهرة، ثم اختر واحدة وبرّر\n\nفهد',
    deliverable_spec: {
      format: 'image',
      accepts: ['png', 'svg', 'pdf'],
      count: 2,
      variants: ['exploration-grid', 'chosen-mark'],
    },
    acceptance_criteria: [
      '٣ محاولات مع شبكة بناء ظاهرة',
      'اختيار واحد مع تبرير مكتوب',
      'يعمل بلون واحد',
      'مقروء عند ١٦px',
      'لا حبة/فنجان/بخار',
    ],
    estimated_minutes: 90,
    credit_reward: 110,
    tool_slug: 'logo-construction',
    hint_cost: 25,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(10),
    sprint_day_id: dayId(9),
    order_index: 0,
    kind: 'brief',
    title: 'عائلة الشعار وقواعد الاستخدام',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** ليان الحربي — مديرة المنتج\n**الموضوع:** تنويعات الشعار\n\nفريق التسويق سيستخدم الشعار في أماكن لم تتوقعها. اكتب القواعد قبل أن يخترعوها.\n\n**المطلوب:**\n- أساسي، أفقي، مكدّس، أيقونة\n- منطقة حماية بوحدة مشتقة من الشعار نفسه\n- أصغر مقاس للطباعة وللشاشة\n- ٤ استخدامات ممنوعة موضّحة بصريًا\n- على خلفية فاتحة، غامقة، وصورة\n\nليان',
    deliverable_spec: { format: 'pdf', accepts: ['pdf', 'png'], count: 1, pages: '2-4' },
    acceptance_criteria: [
      '٤ تنويعات على الأقل',
      'منطقة حماية بوحدة نسبية',
      'أصغر مقاس للطباعة والشاشة',
      '٤ استخدامات ممنوعة',
      'اختبار على ٣ خلفيات',
    ],
    estimated_minutes: 80,
    credit_reward: 100,
    tool_slug: 'logo-construction',
    hint_cost: 20,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(11),
    sprint_day_id: dayId(10),
    order_index: 0,
    kind: 'brief',
    title: 'ثلاث تطبيقات: كيس، كوب، واجهة',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** فهد العتيبي — المؤسس\n**الموضوع:** نبي نشوفها على الطبيعة\n\nالمستثمر ما يفهم «نظام هوية». يفهم كيس قهوة على الرف.\n\n**المطلوب:**\n- كيس ٢٥٠غ: الوجه الأمامي والخلفي مع بيانات التحميص\n- كوب تيك‑أواي مقاسين\n- واجهة الفرع: اللوحة الخارجية\n\n**قيود:**\n- استخدم نظام الألوان والخطوط كما هو — لا تخترع\n- الكيس يجب أن يُقرأ من مسافة مترين على الرف\n- بيانات إلزامية على الخلف: المزرعة، الارتفاع، درجة التحميص، تاريخ التحميص\n\nفهد',
    deliverable_spec: {
      format: 'image',
      accepts: ['png', 'jpg', 'pdf'],
      count: 3,
      items: ['bag', 'cup', 'signage'],
    },
    acceptance_criteria: [
      '٣ تطبيقات مكتملة',
      'التزام كامل بنظام اللون والخط',
      'قابلية القراءة من مترين',
      'البيانات الإلزامية على الكيس',
    ],
    estimated_minutes: 100,
    credit_reward: 120,
    tool_slug: 'mockups',
    hint_cost: 25,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(12),
    sprint_day_id: dayId(11),
    order_index: 0,
    kind: 'brief',
    title: 'دليل هوية من ١٢ صفحة',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** ليان الحربي — مديرة المنتج\n**الموضوع:** الدليل\n\nسيستلم الدليل شخص لم يقابلك. إذا احتاج أن يسألك، فالدليل فشل.\n\n**قيود:**\n- ١٢ صفحة بالضبط\n- كل صفحة سؤال واحد وجواب واحد\n- لا صفحة «عن العلامة» فلسفية\n- كل قاعدة معها مثال صحيح ومثال خاطئ\n- الفهرس في الصفحة الثانية\n\nليان',
    deliverable_spec: { format: 'pdf', accepts: ['pdf'], count: 1, pages: 12 },
    acceptance_criteria: [
      '١٢ صفحة بالضبط',
      'فهرس في الصفحة الثانية',
      'مثال صحيح وخاطئ لكل قاعدة',
      'لا صفحات فلسفية',
    ],
    estimated_minutes: 110,
    credit_reward: 120,
    tool_slug: 'brand-guidelines',
    hint_cost: 25,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(13),
    sprint_day_id: dayId(12),
    order_index: 0,
    kind: 'brief',
    title: 'عرض العميل: ٧ شرائح و٥ دقائق',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** نورة القحطاني — المديرة الفنية\n**الموضوع:** العرض النهائي على فهد\n\nفهد سيعطيك ٥ دقائق. بعدها سيسأل عن السعر.\n\n**قيود:**\n- ٧ شرائح لا أكثر\n- ابدأ بمشكلة العميل بكلماته هو، لا بعملك\n- شريحة واحدة فقط للشعار\n- لا تعرض ما رفضته — اعرض ما اخترته\n- الشريحة الأخيرة: الخطوة التالية وتاريخها\n\nنورة',
    deliverable_spec: { format: 'pdf', accepts: ['pdf'], count: 1, pages: 7 },
    acceptance_criteria: [
      '٧ شرائح بالضبط',
      'تبدأ بمشكلة العميل بكلماته',
      'شريحة واحدة للشعار',
      'خطوة تالية بتاريخ محدد',
    ],
    estimated_minutes: 85,
    credit_reward: 110,
    tool_slug: 'presenting',
    hint_cost: 20,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(14),
    sprint_day_id: dayId(13),
    order_index: 0,
    kind: 'brief',
    title: 'حزمة التسليم كما يتوقعها المطبعة',
    client_name: RIMAL,
    client_logo_hint: 'R',
    client_brief:
      '**من:** ليان الحربي — مديرة المنتج\n**الموضوع:** ملفات التسليم\n\nالمطبعة سترفض أي ملف ناقص، والمطوّر لن يسأل مرتين.\n\n**المطلوب:**\n- شجرة مجلدات واضحة\n- الشعار: SVG، PDF متجه، PNG شفاف بثلاثة مقاسات\n- الألوان: HEX و RGB و CMYK و Pantone تقريبي\n- الخطوط: الأسماء والأوزان وروابط الترخيص\n- README يشرح المجلدات في ١٠ أسطر\n\nأرسل لقطة لشجرة المجلدات + ملف README.\n\nليان',
    deliverable_spec: {
      format: 'mixed',
      accepts: ['png', 'pdf', 'zip'],
      count: 2,
      items: ['folder-tree', 'readme'],
    },
    acceptance_criteria: [
      'شجرة مجلدات مسمّاة بمنطق',
      'الشعار بصيغ متجهة ونقطية',
      'قيم لون للطباعة والشاشة',
      'معلومات ترخيص الخطوط',
      'README من ١٠ أسطر',
    ],
    estimated_minutes: 60,
    credit_reward: 100,
    tool_slug: 'handoff',
    hint_cost: 15,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
  {
    id: taskId(15),
    sprint_day_id: dayId(14),
    order_index: 0,
    kind: 'capstone',
    title: 'دراسة الحالة: اجعل عملك قابلًا للتوظيف',
    client_name: STUDIO,
    client_logo_hint: 'D',
    client_brief:
      '**من:** نورة القحطاني — المديرة الفنية\n**الموضوع:** آخر مهمة\n\nمن يوظّفك لن يقرأ ١٢ صفحة. سيقرأ أول ٩ ثوانٍ.\n\n**المطلوب:** دراسة حالة واحدة تبدأ بالنتيجة، لا بالعملية.\n\n**القيود:**\n- أول سطر: ما تغيّر عند العميل\n- ٣ قرارات فقط، كل قرار: الموقف → الاختيار → الأثر\n- صورة واحدة قبل/بعد\n- اذكر قيدًا واحدًا أفسد خطتك وكيف تعاملت معه\n- لا تكتب «شغلت على الهوية». اكتب ما فعلته أنت بيدك\n\nبعد التسليم، صدّر ملفك من «مصدّر الأعمال» — إما PDF أو رابط عام. هذا هو ما ترسله.\n\nنورة',
    deliverable_spec: {
      format: 'mixed',
      accepts: ['pdf', 'png', 'jpg'],
      count: 1,
      publish_to_portfolio: true,
    },
    acceptance_criteria: [
      'تبدأ بالنتيجة لا بالعملية',
      '٣ قرارات بصيغة موقف→اختيار→أثر',
      'صورة قبل/بعد',
      'قيد واحد وكيف تم التعامل معه',
      'منشورة في مصدّر الأعمال',
    ],
    estimated_minutes: 90,
    credit_reward: 150,
    tool_slug: 'case-study',
    hint_cost: 20,
    is_day_one_shock: false,
    payload: {},
    requires_upload: true,
  },
];

export const DEMO_TASKS: Task[] = TASK_SEEDS.map((t) => ({ ...t, ...base }));

/* -------------------------------------------------------------------------- */
/* Hint tutorials — the "3-minute video" behind each locked hint              */
/* -------------------------------------------------------------------------- */

export const TOOL_LABELS: Record<string, string> = {
  'design-eye': 'العين النقدية',
  'figma-grids': 'الشبكات في فيغما',
  'brief-teardown': 'تفكيك البريف',
  moodboard: 'لوحة الاتجاه',
  'arabic-type': 'التايبوغرافي العربي',
  'color-systems': 'أنظمة الألوان',
  presenting: 'العرض والإقناع',
  'logo-construction': 'بناء الشعار',
  mockups: 'الموك‑أب المقنع',
  'brand-guidelines': 'أدلة الهوية',
  handoff: 'التسليم للإنتاج',
  'case-study': 'دراسة الحالة',
};

export const HINT_TITLES: Record<string, string> = {
  'figma-grids': 'شبكة التخطيط في فيغما مع RTL',
  'brief-teardown': 'كيف تستخرج متطلبًا قابلًا للقياس',
  moodboard: 'اتجاه لا زخرفة: بناء لوحة تدافع عن نفسها',
  'arabic-type': 'سلّم مزدوج: العربية واللاتينية في نظام واحد',
  'color-systems': 'من لوحة ألوان إلى نظام وظيفي',
  presenting: 'كيف تدافع عن قرار في ٩٠ ثانية',
  'logo-construction': 'الشبكة البصرية وتصحيح الوزن',
  mockups: 'موك‑أب يبدو حقيقيًا بثلاث طبقات',
  'brand-guidelines': 'قواعد يتبعها الناس فعلًا',
  handoff: 'حزمة ملفات جاهزة للإنتاج',
  'case-study': 'قاعدة التسع ثوانٍ',
  'design-eye': 'أساسيات المحاذاة البصرية',
};

/**
 * Chapter outline for each 3-minute tool tutorial.
 *
 * Shipped as data rather than burned into the video so the unlocked hint is
 * useful even when the media itself has not finished caching — and so a learner
 * can scrub straight to the 40 seconds they actually need.
 */
export const HINT_CHAPTERS: Record<string, { at: number; label: string }[]> = {
  'figma-grids': [
    { at: 0, label: 'إعداد Layout Grid لعرض ٣٩٠px' },
    { at: 38, label: 'الأعمدة والهوامش: لماذا ٢٤ لا ٢٠' },
    { at: 86, label: 'قلب الشبكة إلى RTL بدون كسر التخطيط' },
    { at: 132, label: 'Auto Layout على سلّم ٨pt' },
  ],
  'brief-teardown': [
    { at: 0, label: 'الفصل بين ما قاله العميل وما يحتاجه' },
    { at: 44, label: 'تحويل رغبة إلى متطلب قابل للقياس' },
    { at: 98, label: 'كتابة «ما ليس ضمن النطاق»' },
    { at: 148, label: 'صياغة ٣ أسئلة توضيحية لا تُحرج' },
  ],
  moodboard: [
    { at: 0, label: 'الاتجاه ليس مجموعة صور جميلة' },
    { at: 40, label: 'اختيار مرجع من خارج المجال' },
    { at: 92, label: 'كتابة سطر التبرير لكل مرجع' },
  ],
  'arabic-type': [
    { at: 0, label: 'لماذا تفشل معظم السلالم العربية' },
    { at: 46, label: 'حساب نسبة ارتفاع السطر عربي/لاتيني' },
    { at: 104, label: 'اختبار أطول كلمة في العنوان' },
    { at: 156, label: 'الأرقام: هندية أم عربية، واحد لا اثنان' },
  ],
  'color-systems': [
    { at: 0, label: 'اللون الوظيفي مقابل اللون التزييني' },
    { at: 42, label: 'بناء محور رمادي من ٦ درجات' },
    { at: 96, label: 'قياس التباين وتوثيق الرقم' },
    { at: 144, label: 'اختبار النظام في الوضع الليلي' },
  ],
  presenting: [
    { at: 0, label: 'ابدأ بمشكلة العميل بكلماته' },
    { at: 40, label: 'بنية القرار: موقف ← اختيار ← أثر' },
    { at: 96, label: 'ماذا تفعل عندما يقول «ما عجبني»' },
  ],
  'logo-construction': [
    { at: 0, label: 'الشبكة البصرية لا الشبكة الرياضية' },
    { at: 48, label: 'تصحيح الوزن البصري للحروف العربية' },
    { at: 110, label: 'اختبار الشعار عند ١٦px' },
    { at: 158, label: 'تجهيز نسخة اللون الواحد' },
  ],
  mockups: [
    { at: 0, label: 'ثلاث طبقات تجعل الموك‑أب مقنعًا' },
    { at: 52, label: 'الإضاءة والظل على الكيس' },
    { at: 118, label: 'اختبار القراءة من مسافة مترين' },
  ],
  'brand-guidelines': [
    { at: 0, label: 'صفحة = سؤال + جواب' },
    { at: 46, label: 'المثال الصحيح والمثال الخاطئ' },
    { at: 108, label: 'ما لا يجب أن يكون في الدليل' },
  ],
  handoff: [
    { at: 0, label: 'شجرة مجلدات يفهمها غريب' },
    { at: 44, label: 'الصيغ: متجه ونقطي ولماذا' },
    { at: 100, label: 'قيم اللون للطباعة والشاشة' },
  ],
  'case-study': [
    { at: 0, label: 'قاعدة التسع ثوانٍ' },
    { at: 40, label: 'ابدأ بالنتيجة لا بالعملية' },
    { at: 94, label: 'ثلاثة قرارات فقط' },
    { at: 146, label: 'اذكر القيد الذي أفسد خطتك' },
  ],
  'design-eye': [
    { at: 0, label: 'كيف تقرأ العين المحاذاة' },
    { at: 42, label: 'المحاذاة البصرية مقابل الرياضية' },
    { at: 100, label: 'تمرين: افحص شاشة في ٣٠ ثانية' },
  ],
};

/* -------------------------------------------------------------------------- */
/* Live Review Room                                                           */
/* -------------------------------------------------------------------------- */

export const DEMO_SESSIONS: ReviewSession[] = [
  {
    id: 'e0000000-0000-4000-8000-000000000001',
    cohort_id: COHORT_ID,
    sprint_id: SPRINT_ID,
    title: 'جلسة النقد المباشر · الأسبوع الأول',
    agenda: [
      { minutes: 10, label: 'افتتاح: ما الذي نقيسه اليوم' },
      { minutes: 45, label: 'نقد مفتوح — ٦ أعمال من الدفعة' },
      { minutes: 20, label: 'تفكيك قرار: الشبكة قبل الجمال' },
      { minutes: 15, label: 'أسئلة مباشرة' },
    ],
    director_name: 'نورة القحطاني',
    director_role: 'مديرة فنية · ١٢ سنة خبرة',
    director_avatar: null,
    starts_at: daysFromNow(2, 19, 0),
    ends_at: daysFromNow(2, 20, 30),
    timezone: 'Asia/Riyadh',
    provider: 'meet',
    stream_url: 'https://meet.google.com/design-os-cohort-01',
    replay_url: null,
    capacity: 40,
    status: 'scheduled',
    created_at: iso(now),
    updated_at: iso(now),
  },
  {
    id: 'e0000000-0000-4000-8000-000000000003',
    cohort_id: null,
    sprint_id: SPRINT_ID,
    title: 'ماستر كلاس مفتوحة · التايبوغرافي العربي في الواجهات',
    agenda: [
      { minutes: 30, label: 'لماذا تفشل الواجهات العربية' },
      { minutes: 30, label: 'تفكيك ٥ واجهات حقيقية' },
      { minutes: 20, label: 'أسئلة' },
    ],
    director_name: 'م. سلمى بن عيسى',
    director_role: 'مصممة حروف عربية',
    director_avatar: null,
    starts_at: daysFromNow(5, 20, 0),
    ends_at: daysFromNow(5, 21, 20),
    timezone: 'Asia/Riyadh',
    provider: 'zoom',
    stream_url: 'https://zoom.us/j/designos-arabic-type',
    replay_url: null,
    capacity: 200,
    status: 'scheduled',
    created_at: iso(now),
    updated_at: iso(now),
  },
  {
    id: 'e0000000-0000-4000-8000-000000000002',
    cohort_id: COHORT_ID,
    sprint_id: SPRINT_ID,
    title: 'مراجعة الشعار · الأسبوع الثاني',
    agenda: [
      { minutes: 15, label: 'مراجعة عائلة الشعار' },
      { minutes: 45, label: 'نقد فردي — ٨ أعمال' },
      { minutes: 20, label: 'كيف تدافع عن شعار أمام عميل' },
    ],
    director_name: 'نورة القحطاني',
    director_role: 'مديرة فنية · ١٢ سنة خبرة',
    director_avatar: null,
    starts_at: daysFromNow(9, 19, 0),
    ends_at: daysFromNow(9, 20, 20),
    timezone: 'Asia/Riyadh',
    provider: 'meet',
    stream_url: 'https://meet.google.com/design-os-cohort-01',
    replay_url: null,
    capacity: 40,
    status: 'scheduled',
    created_at: iso(now),
    updated_at: iso(now),
  },
  {
    id: 'e0000000-0000-4000-8000-000000000004',
    cohort_id: COHORT_ID,
    sprint_id: SPRINT_ID,
    title: 'جلسة تمهيدية · كيف يعمل الاستوديو',
    agenda: [
      { minutes: 20, label: 'قواعد الاستوديو' },
      { minutes: 25, label: 'كيف نقرأ بريف' },
      { minutes: 15, label: 'أسئلة' },
    ],
    director_name: 'نورة القحطاني',
    director_role: 'مديرة فنية · ١٢ سنة خبرة',
    director_avatar: null,
    starts_at: daysFromNow(-3, 19, 0),
    ends_at: daysFromNow(-3, 20, 0),
    timezone: 'Asia/Riyadh',
    provider: 'meet',
    stream_url: null,
    replay_url: 'https://drive.google.com/design-os/replay-kickoff',
    capacity: 40,
    status: 'ended',
    created_at: iso(now),
    updated_at: iso(now),
  },
];

/** Welcome grant, mirroring `handle_new_user()`. */
export const SIGNUP_GRANT = 100;
