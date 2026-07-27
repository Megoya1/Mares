import type { ReviewSession, Sprint, SprintDay, Task, TaskVariant } from '@/types/database';

/**
 * Curriculum — three 14-day tracks.
 *
 * Transcribed from the source curriculum sheet. Each day carries four fields
 * that come straight from that sheet, and the workspace UI composes the brief
 * from them rather than from a hand-written markdown blob:
 *
 *   objective   — الهدف المهاري
 *   assignment  — مهمة الوكالة (التكليف)
 *   variants    — النماذج الثلاثة: three client scenarios, learner picks one
 *   deliverable — مخرج التسليم
 *
 * Keeping them as structured columns rather than prose means the sheet stays the
 * single source of truth: adding a day is one row, and nothing has to be
 * rewritten in two places.
 *
 * Credits and time estimates are not in the source sheet and are assigned here:
 * they scale with deliverable complexity, and the per-track multiplier reflects
 * that Foundations is introductory, Photoshop is execution-heavy, and UX is the
 * most abstract.
 */

const now = new Date();
const iso = (d: Date) => d.toISOString();

/* -------------------------------------------------------------------------- */
/* Identity                                                                   */
/* -------------------------------------------------------------------------- */

export const ART_DIRECTOR = {
  name: 'ماجد أحمد',
  role: 'مدير فني · ٢٥ سنة خبرة',
  initial: 'م',
} as const;

export const COHORT_ID = 'c0000000-0000-4000-8000-000000000001';

/* -------------------------------------------------------------------------- */
/* Tracks                                                                     */
/* -------------------------------------------------------------------------- */

export type TrackSlug = 'foundations' | 'photoshop' | 'ux';

interface TrackMeta {
  slug: TrackSlug;
  id: string;
  title: string;
  subtitle: string;
  description: string;
  discipline: string;
  difficulty: number;
  /** Multiplies the base credit value of every task in the track. */
  creditScale: number;
  accent: string;
  /** Tracks a learner should finish first. */
  prerequisite?: TrackSlug;
}

export const TRACKS: Record<TrackSlug, TrackMeta> = {
  foundations: {
    slug: 'foundations',
    id: 'a0000000-0000-4000-8000-000000000001',
    title: 'أسس التصميم',
    subtitle: 'العين قبل الأداة · ١٤ يومًا',
    description:
      'تبدأ من حيث يبدأ المدير الفني: المحاذاة، التسلسل الهرمي، الفراغ، اللون، والخط. لا أدوات ولا برامج — عين تُدرَّب على رؤية الخلل قبل أن تُدرَّب اليد على إصلاحه.',
    discipline: 'design-foundations',
    difficulty: 2,
    creditScale: 1,
    accent: 'brand',
  },
  photoshop: {
    slug: 'photoshop',
    id: 'a0000000-0000-4000-8000-000000000002',
    title: 'الفوتوشوب',
    subtitle: 'من الطبقات إلى الـ Key Visual · ١٤ يومًا',
    description:
      'مسار تنفيذي بالكامل. تتعلم الأداة عبر تسليمات حقيقية: قص، أقنعة، تصحيح لون، تركيب مشاهد، وموك‑أب — تنتهي بـ Key Visual لحملة كاملة.',
    discipline: 'photoshop',
    difficulty: 3,
    creditScale: 1.15,
    accent: 'info',
    prerequisite: 'foundations',
  },
  ux: {
    slug: 'ux',
    id: 'a0000000-0000-4000-8000-000000000003',
    title: 'تجربة المستخدم',
    subtitle: 'من المشكلة إلى النموذج القابل للنقر · ١٤ يومًا',
    description:
      'المسار الأعلى تجريدًا: صياغة المشكلة، الـ Persona، الـ Flow، نقاط الاحتكاك، الـ Wireframe، نظام المكونات، ثم Prototype ودراسة حالة تُعرض على LinkedIn.',
    discipline: 'ux-design',
    difficulty: 4,
    creditScale: 1.3,
    accent: 'success',
    prerequisite: 'foundations',
  },
};

export const TRACK_ORDER: TrackSlug[] = ['foundations', 'photoshop', 'ux'];

/* -------------------------------------------------------------------------- */
/* Day definitions — the source sheet, cleaned                                */
/* -------------------------------------------------------------------------- */

interface DaySeed {
  day: number;
  /** الهدف المهاري */
  objective: string;
  /** عنوان اليوم — مشتق من الهدف، قصير للخط الزمني */
  title: string;
  /** مهمة الوكالة (التكليف) */
  assignment: string;
  /** النماذج الثلاثة */
  variants: [string, string, string];
  /** مخرج التسليم */
  deliverable: string;
  /** الأداة التي يشرحها التلميح */
  tool: string;
  /** يوم محطة: يحتاج تسليم اليوم السابق */
  milestone?: boolean;
  /** حجم المخرج، يحدد الكريدت والوقت: 1 خفيف · 2 متوسط · 3 ثقيل */
  weight: 1 | 2 | 3;
}

const FOUNDATIONS: DaySeed[] = [
  {
    day: 1,
    objective: 'تمييز الخلل في المحاذاة والتوازن',
    title: 'العين النقدية',
    assignment: 'راجع تصميم منشور واكتشف ثلاثة أخطاء بصرية.',
    variants: [
      'منشور مطعم بعناصر غير متوازنة',
      'إعلان خصم بتسلسل هرمي مكسور',
      'بوستر فعالية بمحاذاة ضعيفة',
    ],
    deliverable: 'صورة عليها ملاحظاتك، أو قائمة مكتوبة بالأخطاء الثلاثة',
    tool: 'design-eye',
    weight: 1,
  },
  {
    day: 2,
    objective: 'فهم ما الذي يجب أن يراه المستخدم أولًا',
    title: 'ترتيب النظر',
    assignment: 'أعد ترتيب التصميم نفسه ليظهر العنوان، ثم العرض، ثم الدعوة للإجراء.',
    variants: ['إعلان دورة تدريبية', 'منشور متجر إلكتروني', 'إعلان تطبيق جديد'],
    deliverable: 'نسخة قبل/بعد مع سطر واحد يشرح القرار',
    tool: 'hierarchy',
    weight: 1,
  },
  {
    day: 3,
    objective: 'استخدام الفراغ كأداة تنظيم',
    title: 'الفراغ والشبكة',
    assignment: 'أصلح تصميمًا مزدحمًا باستخدام Grid بسيط.',
    variants: ['كارت خدمة', 'تصميم Story', 'بانر هبوط Landing Hero'],
    deliverable: 'ملف منظّم مع دليل محاذاة بصري ظاهر',
    tool: 'grids',
    weight: 2,
  },
  {
    day: 4,
    objective: 'تطبيق مفاهيم الأيام ١ إلى ٣ في قطعة واحدة',
    title: 'أول تسليم متكامل',
    assignment: 'نفّذ منشورًا ترويجيًا متوازنًا من بريف قصير.',
    variants: ['عرض افتتاح', 'خصم نهاية الأسبوع', 'دعوة ورشة مجانية'],
    deliverable: 'تصميم نهائي + جملة تشرح التسلسل الهرمي الذي اخترته',
    tool: 'grids',
    weight: 2,
  },
  {
    day: 5,
    objective: 'التفريق بين اللون الجميل واللون المناسب',
    title: 'اللون الوظيفي',
    assignment: 'اختر لوحة من ثلاثة ألوان لثلاث حالات استخدام مختلفة.',
    variants: ['علامة تجارية للأطفال', 'عيادة جلدية', 'تطبيق مالي'],
    deliverable: 'لوحة ألوان مع سبب الاختيار لكل لون',
    tool: 'color-systems',
    weight: 2,
  },
  {
    day: 6,
    objective: 'بناء انسجام بين العنوان والنص',
    title: 'زوج الخطوط',
    assignment: 'اختر زوج خطوط عربي مناسب حسب السياق.',
    variants: ['بوستر ثقافي', 'صفحة هبوط تعليمية', 'منشور فاخر لمنتج'],
    deliverable: 'اسم الخطين + لقطة تطبيق عليهما',
    tool: 'arabic-type',
    weight: 2,
  },
  {
    day: 7,
    objective: 'تثبيت مفاهيم اللون والطباعة',
    title: 'محطة: لون وخط',
    assignment: 'أعد تصميم إعلان قديم باستخدام لون أفضل وخط أفضل.',
    variants: ['إعلان مزدحم', 'بانر بخط غير مناسب', 'تصميم رمادي بلا شخصية'],
    deliverable: 'نسخة قبل/بعد + ثلاث ملاحظات تعلّم',
    tool: 'color-systems',
    milestone: true,
    weight: 2,
  },
  {
    day: 8,
    objective: 'ترجمة الصفات إلى قرارات بصرية',
    title: 'من كلمة إلى شكل',
    assignment: 'حوّل خمس صفات لفظية إلى اتجاه بصري.',
    variants: ['علامة شبابية', 'علامة فاخرة', 'علامة ودودة'],
    deliverable: 'Mood Direction مختصر',
    tool: 'moodboard',
    weight: 2,
  },
  {
    day: 9,
    objective: 'تفكيك تصميم احترافي وفهم قراراته',
    title: 'لماذا نجح؟',
    assignment: 'حلّل تصميمًا جاهزًا وحدّد سبب نجاحه.',
    variants: ['منشور علامة تجارية', 'غلاف عرض تقديمي', 'Hero Section'],
    deliverable: 'خمس ملاحظات تحليلية',
    tool: 'design-eye',
    weight: 1,
  },
  {
    day: 10,
    objective: 'تكوين Mini Style Direction',
    title: 'اتجاه مصغّر',
    assignment: 'أعدّ عنوانًا، لونين، زرًّا، وبطاقة محتوى.',
    variants: ['متجر شوكولاتة', 'أكاديمية أونلاين', 'استوديو تصوير'],
    deliverable: 'لوحة عناصر مصغّرة',
    tool: 'design-systems',
    weight: 2,
  },
  {
    day: 11,
    objective: 'إنتاج قطعة متناسقة بصريًا',
    title: 'قطعة بهوية',
    assignment: 'ابنِ منشورًا أو بانرًا وفق هوية مختصرة.',
    variants: ['إطلاق منتج', 'حملة توظيف', 'دعوة ندوة'],
    deliverable: 'تصميم نهائي + سبب كل قرار مهم',
    tool: 'design-systems',
    weight: 3,
  },
  {
    day: 12,
    objective: 'تعلّم التقييم المهني',
    title: 'أن تنقد لا أن تُنقد',
    assignment: 'راجع ثلاثة أعمال وحدّد: ما الذي يصلح؟ وما الذي يجب تغييره؟',
    variants: [
      'عمل متوازن لكنه ممل',
      'عمل جذاب لكنه فوضوي',
      'عمل واضح لكنه ضعيف الهوية',
    ],
    deliverable: 'Feedback Notes مكتوبة',
    tool: 'critique',
    weight: 2,
  },
  {
    day: 13,
    objective: 'توثيق العملية لا النتيجة فقط',
    title: 'العملية كمخرَج',
    assignment: 'لخّص رحلة التحسين في صفحة واحدة.',
    variants: ['قبل/بعد', 'تحليل أخطاء', 'قرار هوية'],
    deliverable: 'صفحة Case Study',
    tool: 'case-study',
    weight: 2,
  },
  {
    day: 14,
    objective: 'تجميع العمل في Portfolio قابل للمشاركة',
    title: 'ملف الأعمال',
    assignment: 'قدّم قطعة نهائية مع وصف المشكلة والحل.',
    variants: ['منشور حملة', 'بانر رئيسي', 'بطاقة هوية بسيطة'],
    deliverable: 'صفحة أو صفحتان PDF',
    tool: 'case-study',
    milestone: true,
    weight: 3,
  },
];

const PHOTOSHOP: DaySeed[] = [
  {
    day: 1,
    objective: 'فهم الطبقات وأدوات التحريك والتحديد',
    title: 'قراءة الطبقات',
    assignment: 'افتح ملف PSD منظّم وحدّد وظيفة كل Layer.',
    variants: ['إعلان بسيط', 'منشور سوشيال', 'بطاقة سعر'],
    deliverable: 'خريطة طبقات مبسّطة',
    tool: 'ps-layers',
    weight: 1,
  },
  {
    day: 2,
    objective: 'استخدام أدوات التحديد المناسبة حسب العنصر',
    title: 'القص الصحيح',
    assignment: 'اقصّ ثلاثة عناصر بدرجات صعوبة مختلفة.',
    variants: [
      'منتج واضح الحواف',
      'شخص بخلفية متوسطة التعقيد',
      'شعر أو عنصر عضوي',
    ],
    deliverable: 'PNG نظيف الخلفية',
    tool: 'ps-selection',
    weight: 2,
  },
  {
    day: 3,
    objective: 'التحرير غير التدميري',
    title: 'الأقنعة',
    assignment: 'أخفِ واستعد أجزاء من الصورة باستخدام Mask.',
    variants: ['دمج نص مع صورة', 'إظهار منتج من خلف شكل', 'تأثير مزج بسيط'],
    deliverable: 'PSD منظّم + معاينة PNG',
    tool: 'ps-masks',
    weight: 2,
  },
  {
    day: 4,
    objective: 'إصلاح الإضاءة واللون بسرعة',
    title: 'تصحيح سريع',
    assignment: 'حسّن ثلاث صور ضعيفة بصريًا.',
    variants: ['صورة باهتة', 'صورة صفراء زيادة', 'صورة منخفضة التباين'],
    deliverable: 'قبل/بعد للصور الثلاث',
    tool: 'ps-color',
    weight: 2,
  },
  {
    day: 5,
    objective: 'دمج النصوص بشكل واضح واحترافي',
    title: 'النص داخل الصورة',
    assignment: 'ابنِ إعلانًا يحتوي عنوانًا وسعرًا وزرًّا بصريًا.',
    variants: ['عرض مطعم', 'دورة تعليمية', 'خصم متجر ملابس'],
    deliverable: 'تصميم Social Post',
    tool: 'ps-type',
    weight: 2,
  },
  {
    day: 6,
    objective: 'عرض العمل بطريقة احترافية',
    title: 'الموك‑أب',
    assignment: 'ضع تصميمًا على Mockup مناسب.',
    variants: ['تيشيرت', 'كوب', 'لوحة متجر'],
    deliverable: 'مشهد عرض نهائي',
    tool: 'mockups',
    weight: 2,
  },
  {
    day: 7,
    objective: 'جمع المهارات السابقة في قطعة واحدة',
    title: 'محطة: إعلان منتج',
    assignment: 'صمّم إعلان منتج مع قص وتلوين ونصوص.',
    variants: ['عطر', 'قهوة', 'هاتف'],
    deliverable: 'ملف نهائي جاهز للمراجعة',
    tool: 'ps-type',
    milestone: true,
    weight: 3,
  },
  {
    day: 8,
    objective: 'دمج أكثر من صورة في مشهد واحد مقنع',
    title: 'التركيب',
    assignment: 'ركّب عنصرًا في بيئة جديدة مع ضبط الضوء والظل.',
    variants: ['منتج على طاولة', 'شخص في خلفية جديدة', 'إعلان خيالي بسيط'],
    deliverable: 'مشهد مركّب أولي',
    tool: 'ps-compositing',
    weight: 3,
  },
  {
    day: 9,
    objective: 'جعل العناصر تبدو من نفس العالم',
    title: 'وحدة المشهد',
    assignment: 'عدّل اللون والـ Blur والـ Contrast لدمج المشهد.',
    variants: [
      'عنصر أمامي بارز جدًا',
      'خلفية بعيدة تحتاج ضبابية',
      'دمج غير متجانس لونيًا',
    ],
    deliverable: 'نسخة محسّنة مع توضيح التعديلات',
    tool: 'ps-compositing',
    weight: 2,
  },
  {
    day: 10,
    objective: 'استخدام أدوات المعالجة بحذر',
    title: 'التنظيف',
    assignment: 'نظّف صورة Portrait أو Product من العيوب المشتتة.',
    variants: ['حبوب أو بقع', 'غبار على المنتج', 'عنصر غير مرغوب بالخلفية'],
    deliverable: 'قبل/بعد',
    tool: 'ps-retouch',
    weight: 2,
  },
  {
    day: 11,
    objective: 'استخدام Generative Fill أو الأدوات الذكية دون إفراط',
    title: 'الذكاء بحساب',
    assignment: 'وسّع مشهدًا أو أزل عنصرًا أو أنتج خلفية مساعدة.',
    variants: ['توسيع كادر إعلان', 'إزالة عنصر مزعج', 'خلفية أبسط لعرض منتج'],
    deliverable: 'نسخة مع شرح أين استخدمت الأداة ولماذا',
    tool: 'ps-generative',
    weight: 2,
  },
  {
    day: 12,
    objective: 'تطبيق القص والتعديل والنصوص والإخراج في قطعة واحدة',
    title: 'Key Visual',
    assignment: 'نفّذ Key Visual لحملة صغيرة.',
    variants: ['تخفيض موسمي', 'إطلاق منتج', 'إعلان تطبيق'],
    deliverable: 'Key Visual نهائي',
    tool: 'ps-type',
    weight: 3,
  },
  {
    day: 13,
    objective: 'محاكاة جلسة Art Director Review',
    title: 'خمس ملاحظات',
    assignment: 'استلم خمس ملاحظات وحسّن العمل بناءً عليها.',
    variants: ['العمل مزدحم', 'العنوان لا يُقرأ جيدًا', 'المنتج غير بارز كفاية'],
    deliverable: 'نسخة ١ ونسخة ٢ بعد المراجعة',
    tool: 'critique',
    weight: 2,
  },
  {
    day: 14,
    objective: 'إنتاج Case Study تطبيقي قصير',
    title: 'ملف الأعمال',
    assignment: 'اعرض البريف والعملية والنتيجة النهائية.',
    variants: ['إعلان منتج', 'بوستر فعالية', 'Branding Mockup'],
    deliverable: 'Portfolio صفحة أو صفحتان PDF',
    tool: 'case-study',
    milestone: true,
    weight: 3,
  },
];

const UX: DaySeed[] = [
  {
    day: 1,
    objective: 'التمييز بين الفكرة والمشكلة',
    title: 'المشكلة الحقيقية',
    assignment: 'اقرأ سيناريو منتج واستخرج المشكلة الحقيقية.',
    variants: ['تطبيق حجز عيادة', 'متجر ملابس أونلاين', 'منصة تعليمية'],
    deliverable: 'صياغة Problem Statement',
    tool: 'ux-problem',
    weight: 1,
  },
  {
    day: 2,
    objective: 'فهم من يستخدم المنتج ولماذا',
    title: 'الـ Persona',
    assignment: 'اكتب Persona سريعة ومهمة أساسية للمستخدم.',
    variants: ['طالب جامعة', 'أم عاملة', 'مستقل Freelance'],
    deliverable: 'بطاقة Persona مختصرة',
    tool: 'ux-persona',
    weight: 1,
  },
  {
    day: 3,
    objective: 'رسم الطريق الأقصر لإنجاز المهمة',
    title: 'الـ Flow',
    assignment: 'صمّم Flow لمهمة واحدة فقط.',
    variants: ['التسجيل', 'إتمام طلب شراء', 'حجز جلسة'],
    deliverable: 'Flow من ٥ إلى ٧ خطوات',
    tool: 'ux-flows',
    weight: 2,
  },
  {
    day: 4,
    objective: 'اكتشاف أين يتعطل المستخدم',
    title: 'نقاط الاحتكاك',
    assignment: 'راجع شاشة أو Flow واستخرج ثلاث نقاط احتكاك.',
    variants: ['نموذج تسجيل طويل', 'Checkout معقد', 'صفحة رئيسية مشتتة'],
    deliverable: 'قائمة friction points',
    tool: 'ux-audit',
    weight: 2,
  },
  {
    day: 5,
    objective: 'التفكير في البنية قبل الشكل',
    title: 'الـ Wireframe',
    assignment: 'ارسم شاشة أساسية بدون ألوان.',
    variants: ['صفحة تسجيل', 'صفحة تفاصيل منتج', 'Dashboard بسيطة'],
    deliverable: 'Wireframe أولي',
    tool: 'ux-wireframe',
    weight: 2,
  },
  {
    day: 6,
    objective: 'جعل الشاشة واضحة وقابلة للمسح البصري',
    title: 'قابلية المسح',
    assignment: 'رتّب العناصر حسب الأهمية.',
    variants: ['Hero Section', 'صفحة دفع', 'نموذج إدخال بيانات'],
    deliverable: 'نسخة محسّنة مع ملاحظات',
    tool: 'hierarchy',
    weight: 2,
  },
  {
    day: 7,
    objective: 'تحويل المشكلة إلى شاشة مفهومة',
    title: 'محطة: من مشكلة إلى شاشة',
    assignment: 'صمّم Wireframe واشرح القرار.',
    variants: ['Onboarding', 'Booking Flow', 'صفحة نتائج بحث'],
    deliverable: 'لقطة + وصف قصير',
    tool: 'ux-wireframe',
    milestone: true,
    weight: 2,
  },
  {
    day: 8,
    objective: 'اختيار أزرار وحقول وألوان تؤدي وظيفة واضحة',
    title: 'Mini UI Kit',
    assignment: 'ابنِ mini UI kit.',
    variants: ['تطبيق تعليمي', 'SaaS Dashboard', 'متجر موبايل'],
    deliverable: 'عناصر أساسية Foundation',
    tool: 'design-systems',
    weight: 2,
  },
  {
    day: 9,
    objective: 'فهم فكرة إعادة الاستخدام',
    title: 'المكوّنات',
    assignment: 'حوّل العناصر إلى Components.',
    variants: ['زر بثلاث حالات', 'بطاقة منتج', 'Header Mobile'],
    deliverable: 'ملف مكوّنات',
    tool: 'ux-components',
    weight: 2,
  },
  {
    day: 10,
    objective: 'بناء واجهة مرنة لا تنهار بسرعة',
    title: 'Auto Layout',
    assignment: 'أعد بناء شاشة باستخدام Auto Layout.',
    variants: ['بطاقة محتوى', 'قائمة رسائل', 'شاشة اشتراك'],
    deliverable: 'نسخة مرنة قابلة للتوسيع',
    tool: 'ux-components',
    weight: 2,
  },
  {
    day: 11,
    objective: 'تحويل الواجهة إلى تجربة قابلة للنقر',
    title: 'الـ Prototype',
    assignment: 'اربط ٣ إلى ٥ شاشات في Flow واحد.',
    variants: ['Sign Up', 'شراء منتج', 'حجز خدمة'],
    deliverable: 'Prototype بسيط',
    tool: 'ux-prototype',
    weight: 3,
  },
  {
    day: 12,
    objective: 'وضع قواعد تمنع التشتت',
    title: 'قواعد النظام',
    assignment: 'عرّف الألوان والنصوص والـ Spacing والمكوّنات الأساسية.',
    variants: ['SaaS B2B', 'EdTech', 'Marketplace'],
    deliverable: 'صفحة قواعد أساسية',
    tool: 'design-systems',
    weight: 3,
  },
  {
    day: 13,
    objective: 'صياغة التفكير لا عرض الشاشة فقط',
    title: 'توثيق التفكير',
    assignment: 'وثّق المشكلة، الفرضية، الحل، وما تم تحسينه.',
    variants: ['تحسين تسجيل', 'تبسيط Checkout', 'رفع وضوح Dashboard'],
    deliverable: 'صفحة Case Study',
    tool: 'case-study',
    weight: 2,
  },
  {
    day: 14,
    objective: 'تقديم مشروع قصير قابل للعرض على LinkedIn أو Portfolio',
    title: 'ملف الأعمال',
    assignment: 'اجمع Persona + Flow + Wireframe + النتيجة.',
    variants: ['تطبيق حجز', 'منصة تعليمية', 'صفحة اشتراك SaaS'],
    deliverable: 'PDF نهائي',
    tool: 'case-study',
    milestone: true,
    weight: 3,
  },
];

const TRACK_DAYS: Record<TrackSlug, DaySeed[]> = {
  foundations: FOUNDATIONS,
  photoshop: PHOTOSHOP,
  ux: UX,
};

/* -------------------------------------------------------------------------- */
/* Derived values                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Price and time scale with deliverable weight, then by track.
 *
 * These are *costs*: what the learner spends to open the challenge. The tutorial
 * that goes with the day is included in that price, which is why there is no
 * separate hint column any more — one thing, one charge.
 */
const WEIGHT_TABLE: Record<1 | 2 | 3, { credits: number; minutes: number }> = {
  1: { credits: 50, minutes: 30 },
  2: { credits: 80, minutes: 55 },
  3: { credits: 130, minutes: 90 },
};

const round5 = (n: number) => Math.round(n / 5) * 5;

function dayId(track: TrackSlug, day: number): string {
  const t = TRACK_ORDER.indexOf(track) + 1;
  return `d${t}000000-0000-4000-8000-${day.toString(16).padStart(12, '0')}`;
}

function taskId(track: TrackSlug, day: number): string {
  const t = TRACK_ORDER.indexOf(track) + 1;
  return `b${t}000000-0000-4000-8000-${day.toString(16).padStart(12, '0')}`;
}

export const SPRINTS: Sprint[] = TRACK_ORDER.map((slug) => {
  const meta = TRACKS[slug];
  return {
    id: meta.id,
    slug,
    title: meta.title,
    subtitle: meta.subtitle,
    description: meta.description,
    discipline: meta.discipline,
    duration_days: 14,
    difficulty: meta.difficulty,
    cover_gradient: meta.accent,
    is_published: true,
    created_at: iso(now),
    updated_at: iso(now),
  };
});

export const DAYS: SprintDay[] = TRACK_ORDER.flatMap((slug) =>
  TRACK_DAYS[slug].map((d) => ({
    id: dayId(slug, d.day),
    sprint_id: TRACKS[slug].id,
    day_number: d.day,
    title: d.title,
    theme: d.objective,
    unlock_offset: d.day - 1,
    is_milestone: Boolean(d.milestone),
  })),
);

function toVariants(seed: DaySeed): TaskVariant[] {
  return seed.variants.map((label, index) => ({
    id: `v${index + 1}`,
    label,
    /* The scenario doubles as the client name in the brief header. */
    client: label,
  }));
}

export const TASKS: Task[] = TRACK_ORDER.flatMap((slug) => {
  const meta = TRACKS[slug];
  return TRACK_DAYS[slug].map((d) => {
    const w = WEIGHT_TABLE[d.weight];
    return {
      id: taskId(slug, d.day),
      sprint_day_id: dayId(slug, d.day),
      order_index: 0,
      kind: d.day === 14 ? 'capstone' : d.milestone ? 'live_review' : d.day === 1 ? 'micro' : 'brief',
      title: d.assignment.replace(/\.$/, ''),
      skill_objective: d.objective,
      assignment: d.assignment,
      variants: toVariants(d),
      deliverable: d.deliverable,
      client_name: null,
      client_logo_hint: meta.title.charAt(0),
      client_brief: '',
      deliverable_spec: {
        format: 'mixed',
        accepts: ['png', 'jpg', 'pdf'],
        count: 1,
      },
      acceptance_criteria: [
        `المخرَج مطابق للمطلوب: ${d.deliverable}`,
        `يعالج الهدف المهاري: ${d.objective}`,
        'اخترتَ سيناريو عميل واحدًا ونفّذته بالكامل',
        'مكتوب معه سطر واحد يشرح أهم قرار اتخذته',
      ],
      estimated_minutes: Math.round(w.minutes * meta.creditScale),
      credit_cost: round5(w.credits * meta.creditScale),
      tool_slug: d.tool,
      is_day_one_shock: false,
      payload: {},
      requires_upload: true,
      created_at: iso(now),
      updated_at: iso(now),
    } satisfies Task;
  });
});

export const TRACK_TASK_COUNT = 14;

/**
 * What a whole track costs to unlock, day by day.
 *
 * This number is the anchor for pricing: one month of the subscription is sized
 * to clear roughly one track, so "a track a month" is a promise the plan can
 * actually keep. See `src/lib/data/billing.ts`.
 */
export const TOTAL_CREDITS_BY_TRACK: Record<TrackSlug, number> = Object.fromEntries(
  TRACK_ORDER.map((slug) => [
    slug,
    TASKS.filter((t) => t.sprint_day_id.startsWith(`d${TRACK_ORDER.indexOf(slug) + 1}`)).reduce(
      (sum, t) => sum + t.credit_cost,
      0,
    ),
  ]),
) as Record<TrackSlug, number>;

/* -------------------------------------------------------------------------- */
/* Live review calendar — led by the art director                             */
/* -------------------------------------------------------------------------- */

const daysFromNow = (n: number, hour: number, minute = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() + n);
  d.setHours(hour, minute, 0, 0);
  return iso(d);
};

export const SESSIONS: ReviewSession[] = [
  {
    id: 'e0000000-0000-4000-8000-000000000001',
    cohort_id: COHORT_ID,
    sprint_id: TRACKS.foundations.id,
    title: 'جلسة النقد المباشر · الأسبوع الأول',
    agenda: [
      { minutes: 10, label: 'افتتاح: ما الذي نقيسه اليوم' },
      { minutes: 45, label: 'نقد مفتوح — ٦ أعمال من الدفعة' },
      { minutes: 20, label: 'تفكيك قرار: الشبكة قبل الجمال' },
      { minutes: 15, label: 'أسئلة مباشرة' },
    ],
    director_name: ART_DIRECTOR.name,
    director_role: ART_DIRECTOR.role,
    director_avatar: null,
    starts_at: daysFromNow(2, 19),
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
    id: 'e0000000-0000-4000-8000-000000000002',
    cohort_id: null,
    sprint_id: TRACKS.ux.id,
    title: 'ماستر كلاس مفتوحة · التايبوغرافي العربي في الواجهات',
    agenda: [
      { minutes: 30, label: 'لماذا تفشل الواجهات العربية' },
      { minutes: 30, label: 'تفكيك ٥ واجهات حقيقية' },
      { minutes: 20, label: 'أسئلة' },
    ],
    director_name: ART_DIRECTOR.name,
    director_role: ART_DIRECTOR.role,
    director_avatar: null,
    starts_at: daysFromNow(5, 20),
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
    id: 'e0000000-0000-4000-8000-000000000003',
    cohort_id: COHORT_ID,
    sprint_id: TRACKS.photoshop.id,
    title: 'مراجعة الـ Key Visual · الأسبوع الثاني',
    agenda: [
      { minutes: 15, label: 'مراجعة تركيب المشاهد' },
      { minutes: 45, label: 'نقد فردي — ٨ أعمال' },
      { minutes: 20, label: 'كيف تدافع عن قرار أمام عميل' },
    ],
    director_name: ART_DIRECTOR.name,
    director_role: ART_DIRECTOR.role,
    director_avatar: null,
    starts_at: daysFromNow(9, 19),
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
    sprint_id: TRACKS.foundations.id,
    title: 'جلسة تمهيدية · كيف يعمل الاستوديو',
    agenda: [
      { minutes: 20, label: 'قواعد الاستوديو' },
      { minutes: 25, label: 'كيف نقرأ بريف' },
      { minutes: 15, label: 'أسئلة' },
    ],
    director_name: ART_DIRECTOR.name,
    director_role: ART_DIRECTOR.role,
    director_avatar: null,
    starts_at: daysFromNow(-3, 19),
    ends_at: daysFromNow(-3, 20),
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

/**
 * What a new account starts with: nothing.
 *
 * The free tier is not a pile of credits — it is the 60-second taster plus one
 * complete challenge, whichever the learner opens first. Handing out a starting
 * balance would blur exactly the line this platform needs to be sharp about.
 * See `FIRST_CHALLENGE_FREE` in `src/lib/data/billing.ts`.
 */
export const WELCOME_GRANT = 0;
