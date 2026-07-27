'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { CreditChip } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Check, Coin, Sparkle, Unlock, Video } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useRepo } from '@/hooks/use-repo';
import { getBillingState, unlockChallenge } from '@/lib/data/billing';
import { notifyChange } from '@/lib/data/repo';
import { formatNumber } from '@/lib/format';

/**
 * The paywall, at the only moment it belongs: standing in front of one specific
 * brief the learner has already decided they want.
 *
 * Three things it must never do — hide the price until after a click, hide how
 * short the balance is, or pretend the free challenge is a discount. Each of
 * those buys one conversion and costs the trust that sells the next thirteen.
 */
export function UnlockButton({
  taskId,
  title,
  creditCost,
  size = 'md',
  block = false,
  onUnlocked,
}: {
  taskId: string;
  title: string;
  creditCost: number;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  onUnlocked?: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { data: billing, reload } = useRepo(() => getBillingState(), []);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const balance = billing?.balance ?? 0;
  const free = billing?.freeUnlockAvailable ?? false;
  const shortBy = Math.max(0, creditCost - balance);
  const affordable = free || shortBy === 0;

  const confirm = async () => {
    setBusy(true);
    const result = await unlockChallenge({ taskId, title, creditCost });
    setBusy(false);

    if (!result.ok) {
      setOpen(false);
      toast({
        tone: 'error',
        title: 'الرصيد لا يكفي',
        body: `تحتاج ${result.shortBy ?? shortBy} كريدت إضافية.`,
      });
      router.push('/pricing');
      return;
    }

    setOpen(false);
    reload();
    notifyChange();
    onUnlocked?.();

    toast({
      tone: result.wasFree ? 'success' : 'credit',
      title: result.wasFree ? 'تحديك الأول — على حسابنا' : 'فُتح التحدي',
      body: result.wasFree
        ? 'البريف والشرح ونقد ماجد على تسليمك. بلا مقابل، مرة واحدة.'
        : `خُصم ${creditCost} كريدت. رصيدك الآن ${formatNumber(result.balance ?? 0)}.`,
    });
  };

  return (
    <>
      <Button
        size={size}
        block={block}
        variant={free ? 'accent' : affordable ? 'primary' : 'secondary'}
        icon={free ? <Sparkle className="size-4" /> : <Unlock className="size-4" />}
        onClick={() => setOpen(true)}
      >
        {free ? 'افتحه مجانًا' : `افتح التحدي · ${creditCost} كريدت`}
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={free ? 'تحديك الأول مجاني' : 'فتح التحدي'}
        description={title}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              لاحقًا
            </Button>
            {affordable ? (
              <Button
                variant={free ? 'accent' : 'credit'}
                loading={busy}
                onClick={() => void confirm()}
                data-autofocus
              >
                {free ? 'ابدأ الآن' : `اخصم ${creditCost} كريدت`}
              </Button>
            ) : (
              <Button variant="credit" onClick={() => router.push('/pricing')} data-autofocus>
                اشترِ كريدت
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-3.5">
          {/* What the price includes, itemised. */}
          <ul className="space-y-2">
            {[
              { icon: <Check className="size-3.5" />, label: 'بريف العميل كامل بثلاثة سيناريوهات' },
              { icon: <Video className="size-3.5" />, label: 'فيديو شرح الأداة — مشمول، بلا رسوم' },
              { icon: <Sparkle className="size-3.5" />, label: 'تدقيق آلي فوري على تسليمك' },
              { icon: <Check className="size-3.5" />, label: 'نقد مكتوب من ماجد أحمد وتقييم من ١٠٠' },
            ].map((item) => (
              <li key={item.label} className="flex items-start gap-2.5 text-[12.5px] text-muted">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md bg-accent-wash text-accent-ink">
                  {item.icon}
                </span>
                {item.label}
              </li>
            ))}
          </ul>

          {free ? (
            <div className="rounded-xl bg-accent-wash px-4 py-3 ring-1 ring-inset ring-accent/22">
              <p className="text-[12.5px] leading-[1.75] text-accent-ink">
                هذا التحدي الأول والوحيد المجاني. اختره بعنايةً — والبقية تحتاج رصيدًا، من اشتراك أو
                من حزمة.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-hidden rounded-xl bg-sunken">
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-[12.5px] text-muted">رصيدك الآن</span>
                  <CreditChip amount={balance} />
                </div>
                <div className="hairline-t flex items-center justify-between px-4 py-3">
                  <span className="text-[12.5px] text-muted">بعد الفتح</span>
                  <CreditChip amount={balance - creditCost} />
                </div>
              </div>

              {!affordable ? (
                <div className="flex items-start gap-2.5 rounded-xl bg-warn-500/8 px-3.5 py-3 ring-1 ring-inset ring-warn-500/22">
                  <Coin className="mt-0.5 size-4 shrink-0 text-warn-400" />
                  <p className="text-[12px] leading-[1.7] text-warn-400">
                    تحتاج <span className="num font-semibold">{shortBy}</span> كريدت إضافية. الاشتراك
                    الشهري يمنحك ١٤٠٠ شهريًا، وهو أرخص من الحزم لكل كريدت.
                  </p>
                </div>
              ) : null}

              <p className="text-[11.5px] leading-5 text-subtle">
                الخصم لمرة واحدة. التحدي يبقى مفتوحًا لك بعدها دائمًا، بشرحه وبنقده.
              </p>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
