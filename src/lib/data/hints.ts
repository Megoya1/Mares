/**
 * Tool tutorials — the content behind each locked hint.
 *
 * Chapters ship as data rather than being burned into the video, so an unlocked
 * hint is useful the moment it is paid for (even before the media finishes
 * caching) and a learner can jump straight to the forty seconds they need.
 */

export const TOOL_LABELS: Record<string, string> = {
  /* أسس التصميم */
  'design-eye': 'العين النقدية',
  hierarchy: 'التسلسل الهرمي',
  grids: 'الشبكات والفراغ',
  'color-systems': 'أنظمة الألوان',
  'arabic-type': 'التايبوغرافي العربي',
  moodboard: 'لوحة الاتجاه',
  'design-systems': 'أنظمة التصميم',
  critique: 'النقد المهني',
  'case-study': 'دراسة الحالة',

  /* الفوتوشوب */
  'ps-layers': 'الطبقات',
  'ps-selection': 'أدوات التحديد',
  'ps-masks': 'الأقنعة',
  'ps-color': 'تصحيح اللون',
  'ps-type': 'النص في الفوتوشوب',
  mockups: 'الموك‑أب',
  'ps-compositing': 'تركيب المشاهد',
  'ps-retouch': 'المعالجة والتنظيف',
  'ps-generative': 'الأدوات الذكية',

  /* تجربة المستخدم */
  'ux-problem': 'صياغة المشكلة',
  'ux-persona': 'الـ Persona',
  'ux-flows': 'رسم الـ Flow',
  'ux-audit': 'تدقيق الاحتكاك',
  'ux-wireframe': 'الـ Wireframe',
  'ux-components': 'المكوّنات و Auto Layout',
  'ux-prototype': 'الـ Prototype',
};

export const HINT_TITLES: Record<string, string> = {
  'design-eye': 'كيف تفحص شاشة في ٣٠ ثانية',
  hierarchy: 'ما الذي يراه المستخدم أولًا — وكيف تتحكم فيه',
  grids: 'الفراغ ليس فراغًا: الشبكة كأداة تنظيم',
  'color-systems': 'من لوحة ألوان جميلة إلى نظام وظيفي',
  'arabic-type': 'زوج خطوط عربي لا يبدو مترجمًا',
  moodboard: 'اتجاه لا زخرفة: لوحة تدافع عن نفسها',
  'design-systems': 'أصغر نظام تصميم مفيد',
  critique: 'كيف تكتب ملاحظة نقدية قابلة للتنفيذ',
  'case-study': 'قاعدة التسع ثوانٍ',

  'ps-layers': 'قراءة ملف PSD لم تفتحه من قبل',
  'ps-selection': 'أي أداة تحديد لأي حافة',
  'ps-masks': 'التحرير غير التدميري بالـ Mask',
  'ps-color': 'إصلاح صورة ضعيفة في ثلاث خطوات',
  'ps-type': 'نص يُقرأ فوق أي صورة',
  mockups: 'موك‑أب يبدو حقيقيًا بثلاث طبقات',
  'ps-compositing': 'كيف تجعل عنصرين من عالم واحد',
  'ps-retouch': 'المعالجة بحذر: ما يُنظّف وما يُترك',
  'ps-generative': 'Generative Fill دون إفراط',

  'ux-problem': 'الفكرة ليست مشكلة',
  'ux-persona': 'Persona في عشر دقائق تكفي',
  'ux-flows': 'أقصر طريق لإنجاز مهمة واحدة',
  'ux-audit': 'كيف تجد أين يتعطل المستخدم',
  'ux-wireframe': 'البنية قبل الشكل',
  'ux-components': 'مكوّن واحد بدل عشر نسخ',
  'ux-prototype': 'Prototype يُختبر لا يُعرض فقط',
};

export const HINT_CHAPTERS: Record<string, { at: number; label: string }[]> = {
  'design-eye': [
    { at: 0, label: 'كيف تقرأ العين المحاذاة' },
    { at: 44, label: 'المحاذاة البصرية مقابل الرياضية' },
    { at: 102, label: 'تمرين: افحص شاشة في ٣٠ ثانية' },
  ],
  hierarchy: [
    { at: 0, label: 'ثلاثة مستويات تكفي — لا خمسة' },
    { at: 46, label: 'الحجم والوزن واللون: أيّها أقوى' },
    { at: 104, label: 'اختبار الحَول: أغلق عينيك نصف إغلاق' },
  ],
  grids: [
    { at: 0, label: 'سلّم ٨pt ولماذا يعمل' },
    { at: 40, label: 'أعمدة وهوامش لشاشة ٣٩٠px' },
    { at: 96, label: 'قلب الشبكة إلى RTL بدون كسر التخطيط' },
  ],
  'color-systems': [
    { at: 0, label: 'اللون الوظيفي مقابل التزييني' },
    { at: 44, label: 'محور رمادي من ست درجات' },
    { at: 98, label: 'قياس التباين وتوثيق الرقم' },
    { at: 148, label: 'اختبار النظام في الوضع الليلي' },
  ],
  'arabic-type': [
    { at: 0, label: 'لماذا تفشل معظم السلالم العربية' },
    { at: 48, label: 'نسبة ارتفاع السطر عربي/لاتيني' },
    { at: 106, label: 'اختبار أطول كلمة في العنوان' },
    { at: 152, label: 'الأرقام: هندية أم عربية — واحد لا اثنان' },
  ],
  moodboard: [
    { at: 0, label: 'الاتجاه ليس مجموعة صور جميلة' },
    { at: 42, label: 'مرجع من خارج المجال' },
    { at: 94, label: 'سطر التبرير لكل مرجع' },
  ],
  'design-systems': [
    { at: 0, label: 'أصغر نظام مفيد: لون، نص، مسافة، زر' },
    { at: 50, label: 'الحالات: عادي، تمرير، معطّل' },
    { at: 108, label: 'متى تتوقف عن التوسيع' },
  ],
  critique: [
    { at: 0, label: 'ملاحظة قابلة للتنفيذ مقابل رأي' },
    { at: 46, label: 'صف الأثر لا الذوق' },
    { at: 100, label: 'ترتيب الملاحظات بالأولوية' },
  ],
  'case-study': [
    { at: 0, label: 'قاعدة التسع ثوانٍ' },
    { at: 42, label: 'ابدأ بالنتيجة لا بالعملية' },
    { at: 96, label: 'ثلاثة قرارات فقط' },
    { at: 144, label: 'اذكر القيد الذي أفسد خطتك' },
  ],

  'ps-layers': [
    { at: 0, label: 'تسمية الطبقات كوثيقة' },
    { at: 44, label: 'المجموعات والـ Smart Objects' },
    { at: 98, label: 'كيف تقرأ ملفًا لم تصنعه' },
  ],
  'ps-selection': [
    { at: 0, label: 'حافة صلبة: Pen و Polygonal' },
    { at: 46, label: 'حافة متوسطة: Select Subject و Refine' },
    { at: 104, label: 'الشعر والعناصر العضوية' },
  ],
  'ps-masks': [
    { at: 0, label: 'لماذا الـ Eraser خطأ دائمًا' },
    { at: 40, label: 'Layer Mask بالأسود والأبيض' },
    { at: 92, label: 'Clipping Mask للحصر داخل شكل' },
  ],
  'ps-color': [
    { at: 0, label: 'قراءة الـ Histogram في ثانيتين' },
    { at: 42, label: 'Curves قبل Brightness دائمًا' },
    { at: 96, label: 'تصحيح الميل اللوني (Cast)' },
  ],
  'ps-type': [
    { at: 0, label: 'نص يُقرأ فوق صورة مزدحمة' },
    { at: 44, label: 'الظل والتعتيم بدل الحدود' },
    { at: 98, label: 'العربية في الفوتوشوب: مشاكل الاتجاه' },
  ],
  mockups: [
    { at: 0, label: 'ثلاث طبقات تجعل الموك‑أب مقنعًا' },
    { at: 48, label: 'الإضاءة والظل المطابقان' },
    { at: 104, label: 'اختبار القراءة من مسافة مترين' },
  ],
  'ps-compositing': [
    { at: 0, label: 'اتجاه الضوء أولًا' },
    { at: 46, label: 'الظل الملامس مقابل الظل الساقط' },
    { at: 106, label: 'توحيد اللون والحِبْبة' },
  ],
  'ps-retouch': [
    { at: 0, label: 'ما يُنظّف وما يُترك' },
    { at: 42, label: 'Frequency Separation مبسّط' },
    { at: 96, label: 'حدود المعالجة الأخلاقية' },
  ],
  'ps-generative': [
    { at: 0, label: 'أين تنجح الأداة وأين تفشل' },
    { at: 44, label: 'توسيع الكادر دون تشويه' },
    { at: 92, label: 'الإفصاح: وثّق ما وُلّد' },
  ],

  'ux-problem': [
    { at: 0, label: 'الفكرة ليست مشكلة' },
    { at: 42, label: 'صياغة Problem Statement في سطر' },
    { at: 96, label: 'كيف تعرف أنك وصلت للسبب' },
  ],
  'ux-persona': [
    { at: 0, label: 'Persona بلا حشو ديموغرافي' },
    { at: 40, label: 'المهمة الأساسية والعائق' },
    { at: 90, label: 'متى تكون Persona مضرّة' },
  ],
  'ux-flows': [
    { at: 0, label: 'مهمة واحدة، لا خريطة موقع' },
    { at: 44, label: 'عدّ الخطوات وحذف اثنتين' },
    { at: 98, label: 'الحالات الفاشلة في الـ Flow' },
  ],
  'ux-audit': [
    { at: 0, label: 'أين يتعطل المستخدم فعلًا' },
    { at: 46, label: 'ثلاث نقاط احتكاك قابلة للقياس' },
    { at: 100, label: 'ترتيبها بالأثر لا بالسهولة' },
  ],
  'ux-wireframe': [
    { at: 0, label: 'بلا ألوان — بلا استثناء' },
    { at: 42, label: 'الكتل قبل المحتوى' },
    { at: 94, label: 'متى تنتقل إلى الشكل' },
  ],
  'ux-components': [
    { at: 0, label: 'مكوّن واحد بدل عشر نسخ' },
    { at: 46, label: 'Auto Layout: الحشو والمحاذاة' },
    { at: 104, label: 'الخصائص (Properties) والحالات' },
  ],
  'ux-prototype': [
    { at: 0, label: 'ثلاث شاشات تكفي لاختبار فكرة' },
    { at: 44, label: 'الانتقالات التي تعني شيئًا' },
    { at: 96, label: 'ما تسأله المستخدم أثناء التجربة' },
  ],
};

/** Media descriptor per tool. Paths point into the private `hints` bucket. */
export function hintMediaPath(toolSlug: string): string {
  return `${toolSlug}/tutorial.mp4`;
}
