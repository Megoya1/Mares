'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { SkeletonCard } from '@/components/ui/skeleton';
import {
  Alert,
  ArrowNext,
  Check,
  Coin,
  ExternalLink,
  Flame,
  Layers,
  Target,
  Trophy,
  Upload,
} from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useRepo } from '@/hooks/use-repo';
import { getProfile, saveProfile, signOutLocal, uploadAvatar, type LocalProfile } from '@/lib/data/profile';
import { getBillingState } from '@/lib/data/billing';
import { getBoard, getSubmissions } from '@/lib/data/repo';
import { TRACKS } from '@/lib/data/curriculum';
import { formatNumber, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Profile.
 *
 * Reached by clicking the avatar, which is where everyone looks for it. It used
 * to open a sign-out dialog — a destructive action behind the most-clicked
 * control on the screen, which is a trap. Sign-out now lives at the bottom of
 * this page, where a destructive action belongs.
 *
 * The fields are the ones a designer is actually asked for when someone likes
 * their work: a name, a line about what they do, a city, and links. Everything
 * else here is read-only proof of what they have done.
 */

const LINK_FIELDS = [
  { key: 'behance', label: 'Behance', placeholder: 'behance.net/username' },
  { key: 'dribbble', label: 'Dribbble', placeholder: 'dribbble.com/username' },
  { key: 'instagram', label: 'Instagram', placeholder: 'instagram.com/username' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'linkedin.com/in/username' },
  { key: 'x', label: 'X', placeholder: 'x.com/username' },
  { key: 'website', label: 'الموقع', placeholder: 'example.com' },
] as const;

/* -------------------------------------------------------------------------- */
/* Field primitives                                                           */
/* -------------------------------------------------------------------------- */

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="overline">{label}</span>
      <span className="mt-2 block">{children}</span>
      {hint ? <span className="mt-1.5 block text-[11px] text-subtle">{hint}</span> : null}
    </label>
  );
}

const inputClass =
  'w-full rounded-xl bg-raised px-3.5 py-2.5 text-[13.5px] outline-none hairline ' +
  'placeholder:text-subtle focus:ring-2 focus:ring-accent/40';

/* -------------------------------------------------------------------------- */
/* Editor                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Keyed on the stored row by the page below, so the initial values come from
 * lazy `useState` initialisers rather than an effect that copies props into
 * state — no cascading render, and the React Compiler stays happy.
 */
function ProfileEditor({ stored, onSaved }: { stored: LocalProfile; onSaved: () => void }) {
  const { toast } = useToast();
  const [fullName, setFullName] = useState(() => stored.full_name ?? '');
  const [handle, setHandle] = useState(() => stored.handle ?? '');
  const [headline, setHeadline] = useState(() => stored.headline ?? '');
  const [bio, setBio] = useState(() => stored.bio ?? '');
  const [city, setCity] = useState(() => stored.city ?? '');
  const [links, setLinks] = useState<Record<string, string>>(
    () => ({ ...stored.links }) as Record<string, string>,
  );
  const [avatarUrl, setAvatarUrl] = useState(() => stored.avatar_url);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const initial = (fullName || 'م').trim().charAt(0);

  /* A handle ends up in a public URL, so it is normalised on the way in rather
     than validated on the way out. */
  const cleanHandle = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 24);

  const pickAvatar = async (file: File) => {
    setUploading(true);
    const result = await uploadAvatar(file);
    setUploading(false);

    if (!result.ok) {
      toast({ tone: 'error', title: 'تعذّر رفع الصورة', body: result.error });
      return;
    }
    setAvatarUrl(result.url ?? null);
  };

  const save = async () => {
    if (fullName.trim().length < 2) {
      toast({ tone: 'error', title: 'الاسم مطلوب', body: 'اكتب اسمك كما تريد أن يظهر في ملفك.' });
      return;
    }

    setSaving(true);
    await saveProfile({
      full_name: fullName.trim(),
      handle: handle ? cleanHandle(handle) : null,
      headline: headline.trim() || null,
      bio: bio.trim() || null,
      city: city.trim() || null,
      avatar_url: avatarUrl,
      // Empty strings would persist as empty keys and show up as broken links.
      links: Object.fromEntries(Object.entries(links).filter(([, value]) => value.trim())),
    });
    setSaving(false);

    onSaved();
    toast({ tone: 'success', title: 'حُفظ ملفك', body: 'ظهورك في دراسات الحالة يتبع هذا الملف.' });
  };

  return (
    <div className="space-y-7">
      {/* ------------------------------------------------------------ avatar */}
      <section className="flex flex-wrap items-center gap-5">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt={fullName}
            className="size-20 shrink-0 rounded-2xl object-cover ring-1 ring-inset ring-[var(--hairline)]"
          />
        ) : (
          <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-accent-wash text-2xl font-semibold text-accent-ink ring-1 ring-inset ring-accent/25">
            {initial}
          </span>
        )}

        <div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-raised px-3.5 py-2 text-[13px] hairline transition-colors hover:bg-sunken">
            <Upload className="size-4" />
            {uploading ? 'يُرفع…' : avatarUrl ? 'استبدل الصورة' : 'أضف صورة'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void pickAvatar(file);
                event.target.value = '';
              }}
            />
          </label>
          {avatarUrl ? (
            <button
              type="button"
              onClick={() => setAvatarUrl(null)}
              className="ms-2 text-[12px] text-subtle transition-colors hover:text-danger-400"
            >
              أزلها
            </button>
          ) : null}
          <p className="mt-2 text-[11px] text-subtle">PNG أو JPG — حتى ٢ ميجابايت</p>
        </div>
      </section>

      {/* -------------------------------------------------------------- basics */}
      <section className="grid gap-5 sm:grid-cols-2">
        <Field label="الاسم">
          <input
            className={inputClass}
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="اسمك كما تريد أن يُنشر"
          />
        </Field>

        <Field label="المعرّف" hint="يظهر في رابط دراسة الحالة العامة">
          <span className="flex items-center gap-0 overflow-hidden rounded-xl bg-raised hairline focus-within:ring-2 focus-within:ring-accent/40">
            <span className="num shrink-0 ps-3.5 text-[12.5px] text-subtle" dir="ltr">
              /case/
            </span>
            <input
              className="w-full bg-transparent px-2 py-2.5 text-[13.5px] outline-none placeholder:text-subtle"
              dir="ltr"
              value={handle}
              onChange={(event) => setHandle(cleanHandle(event.target.value))}
              placeholder="majed-ahmed"
            />
          </span>
        </Field>

        <Field label="السطر التعريفي" hint="جملة واحدة — ما تفعله، لا ما تطمح إليه">
          <input
            className={inputClass}
            value={headline}
            onChange={(event) => setHeadline(event.target.value)}
            placeholder="مصمم هويات بصرية · الرياض"
            maxLength={90}
          />
        </Field>

        <Field label="المدينة">
          <input
            className={inputClass}
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="الرياض"
          />
        </Field>
      </section>

      <Field label="نبذة" hint="تظهر في أعلى دراسة الحالة العامة">
        <textarea
          rows={4}
          className={cn(inputClass, 'resize-y leading-[1.85]')}
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          placeholder="من أين بدأت، وما الذي تحاول أن تصبح جيدًا فيه."
          maxLength={400}
        />
      </Field>

      {/* --------------------------------------------------------------- links */}
      <section>
        <p className="overline">روابطك</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {LINK_FIELDS.map((field) => (
            <label key={field.key} className="block">
              <span className="latin block text-[11.5px] text-subtle" dir="ltr">
                {field.label}
              </span>
              <input
                dir="ltr"
                className={cn(inputClass, 'mt-1.5')}
                value={links[field.key] ?? ''}
                onChange={(event) =>
                  setLinks((current) => ({ ...current, [field.key]: event.target.value }))
                }
                placeholder={field.placeholder}
              />
            </label>
          ))}
        </div>
      </section>

      <div className="hairline-t flex flex-wrap items-center gap-3 pt-5">
        <Button size="md" loading={saving} onClick={() => void save()} icon={<Check className="size-4" />}>
          احفظ الملف
        </Button>
        <ButtonLink href="/portfolio" size="md" variant="secondary">
          دراسة الحالة العامة
        </ButtonLink>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function ProfilePage() {
  const router = useRouter();
  const { data: profile, loading, reload } = useRepo(() => getProfile(), []);
  const { data: billing } = useRepo(() => getBillingState(), []);
  const { data: board } = useRepo(() => getBoard(), []);
  const { data: submissions } = useRepo(() => getSubmissions(), []);
  const [signOutOpen, setSignOutOpen] = useState(false);

  if (loading || !profile) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const approved = (submissions ?? []).filter((s) => s.status === 'approved');
  const scores = approved.map((s) => s.score).filter((n): n is number => n != null);
  const avgScore =
    scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const lastDelivery = (submissions ?? [])
    .filter((s) => s.submitted_at)
    .sort((a, b) => (b.submitted_at ?? '').localeCompare(a.submitted_at ?? ''))[0];

  return (
    <div className="space-y-9">
      {/* ------------------------------------------------------------- header */}
      <header>
        <p className="overline">ملفك</p>
        <h1 className="display-2 mt-2">{profile.full_name ?? 'أكمل ملفك'}</h1>
        <p className="measure mt-3 text-[14.5px] leading-[1.85] text-muted">
          {profile.headline ??
            'هذا الملف هو ما يراه من تُرسل له دراسة حالتك. اكتبه كما لو أن أحدهم على وشك أن يوظّفك.'}
        </p>
      </header>

      {/* ------------------------------------------------------------- proof */}
      <section className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="hairline-t pt-4">
          <p className="overline">أعمال مقبولة</p>
          <p className="num mt-1.5 text-2xl font-semibold text-success-400">{approved.length}</p>
          <p className="mt-1.5 text-[11.5px] text-subtle">من أصل {board?.totalTasks ?? 14} تحديًا</p>
        </div>
        <div className="hairline-t pt-4">
          <p className="overline">متوسط تقييمك</p>
          <p className="num mt-1.5 text-2xl font-semibold">{avgScore ?? '—'}</p>
          <p className="mt-1.5 text-[11.5px] text-subtle">بحكم المدير الفني</p>
        </div>
        <div className="hairline-t pt-4">
          <p className="overline">سلسلة الأيام</p>
          <p className="num mt-1.5 flex items-center gap-1.5 text-2xl font-semibold">
            {board?.streak ?? 0}
            {(board?.streak ?? 0) > 0 ? <Flame className="size-4 text-credit-400" /> : null}
          </p>
          <p className="mt-1.5 text-[11.5px] text-subtle">
            {lastDelivery?.submitted_at
              ? `آخر تسليم ${formatRelative(lastDelivery.submitted_at)}`
              : 'لا تسليمات بعد'}
          </p>
        </div>
        <div className="hairline-t pt-4">
          <p className="overline">رصيدك</p>
          <p className="num mt-1.5 text-2xl font-semibold text-credit-400">
            {formatNumber(billing?.balance ?? 0)}
          </p>
          <p className="mt-1.5 text-[11.5px] text-subtle">
            {billing?.active ? billing.plan.title : 'بلا اشتراك'}
          </p>
        </div>
      </section>

      {/* --------------------------------------------------------------- plan */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-raised p-5 hairline">
        <div className="flex items-start gap-3.5">
          <span
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-xl',
              billing?.active ? 'bg-accent-wash text-accent-ink' : 'bg-credit-500/12 text-credit-400',
            )}
          >
            {billing?.active ? <Target className="size-5" /> : <Coin className="size-5" />}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="title">{billing?.active ? billing.plan.title : 'الخطة المجانية'}</p>
              {billing?.freeUnlockAvailable ? (
                <Badge tone="accent">تحدٍّ مجاني متاح</Badge>
              ) : null}
            </div>
            <p className="mt-1 text-[12.5px] text-muted">
              {billing?.active
                ? `${formatNumber(billing.plan.monthly_credits)} كريدت شهريًا · ${billing.unlockedCount} تحديًا مفتوحًا`
                : 'التحدي الأول مجاني، وما بعده يحتاج رصيدًا.'}
            </p>
          </div>
        </div>
        <ButtonLink
          href={billing?.active ? '/wallet' : '/pricing'}
          size="md"
          variant={billing?.active ? 'secondary' : 'primary'}
          trailing={<ArrowNext className="size-4" />}
        >
          {billing?.active ? 'المحفظة' : 'اشترك'}
        </ButtonLink>
      </section>

      {/* ------------------------------------------------------------- editor */}
      <section>
        <h2 className="display-3">بياناتك</h2>
        <div className="mt-6">
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            {/* Keyed so a server refresh re-seeds the form instead of fighting it. */}
            <ProfileEditor key={profile.updated_at} stored={profile} onSaved={reload} />
          </motion.div>
        </div>
      </section>

      {/* -------------------------------------------------------------- track */}
      {board ? (
        <section className="hairline-t pt-5">
          <p className="overline">مسارك الحالي</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Layers className="size-4 text-accent-ink" />
              <p className="text-[13.5px] font-medium">{TRACKS[board.track].title}</p>
              <span className="text-[12px] text-subtle">
                اليوم <span className="num">{board.currentDay}</span> ·{' '}
                <span className="num">{board.completedTasks}</span>/
                <span className="num">{board.totalTasks}</span> مُسلَّم
              </span>
            </div>
            <ButtonLink href="/dashboard" size="sm" variant="ghost">
              غيّر المسار
            </ButtonLink>
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------------------ exports */}
      <section className="hairline-t flex flex-wrap items-center justify-between gap-4 pt-5">
        <div className="flex items-start gap-3">
          <Trophy className="mt-0.5 size-4 shrink-0 text-credit-400" />
          <div>
            <p className="text-[13.5px] font-medium">دراسة الحالة العامة</p>
            <p className="measure-tight mt-1 text-[12px] leading-[1.7] text-muted">
              اسمك ونبذتك وروابطك تظهر أعلى الصفحة التي تشاركها. حدّثها هنا وستتبعك هناك.
            </p>
          </div>
        </div>
        <ButtonLink
          href="/portfolio"
          size="sm"
          variant="secondary"
          trailing={<ExternalLink className="size-3.5" />}
        >
          افتح المصدّر
        </ButtonLink>
      </section>

      {/* ------------------------------------------------------------ danger */}
      <section className="hairline-t pt-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Alert className="mt-0.5 size-4 shrink-0 text-danger-400" />
            <div>
              <p className="text-[13.5px] font-medium">تسجيل الخروج</p>
              <p className="measure-tight mt-1 text-[12px] leading-[1.7] text-muted">
                يمسح النسخة المحفوظة على هذا الجهاز. تحدياتك المفتوحة ورصيدك محفوظة في حسابك.
              </p>
            </div>
          </div>
          <Button size="sm" variant="danger" onClick={() => setSignOutOpen(true)}>
            اخرج
          </Button>
        </div>
      </section>

      <Modal
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title="تسجيل الخروج"
        description={profile.full_name ?? 'الحساب'}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSignOutOpen(false)}>
              إلغاء
            </Button>
            <Button
              variant="danger"
              data-autofocus
              onClick={async () => {
                await signOutLocal();
                router.replace('/');
              }}
            >
              تسجيل الخروج
            </Button>
          </>
        }
      >
        <p className="text-[13px] leading-[1.85] text-muted">
          تأكّد من أن قائمة الإرسال فارغة قبل الخروج، وإلا فستفقد ما لم يُرسل بعد. تجدها في
          الإعدادات.
        </p>
      </Modal>
    </div>
  );
}
