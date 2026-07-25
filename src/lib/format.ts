/**
 * Arabic formatting helpers.
 *
 * Two decisions that matter and are easy to get wrong:
 *
 *  1. `ar-SA` defaults to the **Islamic** calendar in `Intl`, which silently
 *     turns "25 July" into a Hijri date. Every formatter here pins
 *     `ca-gregory` explicitly.
 *  2. `ar` locales default to Arabic-Indic digits (٠١٢٣). Modern Arabic SaaS
 *     dashboards use Latin digits for metrics because they line up in tabular
 *     columns and match the numerals people type. We pin `nu-latn`.
 */

const LOCALE = 'ar-u-ca-gregory-nu-latn';

const dateFull = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const dateShort = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
});

const dateMedium = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
});

/*
 * 24-hour on purpose. An Arabic day period ("م"/"ص") is an Arabic *letter*, and
 * bidi rule W2 turns the digits that follow it into Arabic-Number type — which
 * reorders "19:00 – 20:30" into nonsense inside an LTR-isolated span. Dropping
 * the day period removes the hazard, and matches how Gulf products show time.
 */
const timeShort = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  hourCycle: 'h23',
});

const numberFmt = new Intl.NumberFormat(LOCALE);

const relative = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' });

export function formatNumber(value: number): string {
  return numberFmt.format(value);
}

export function formatDateFull(input: string | Date): string {
  return dateFull.format(new Date(input));
}

export function formatDateShort(input: string | Date): string {
  return dateShort.format(new Date(input));
}

export function formatDateMedium(input: string | Date): string {
  return dateMedium.format(new Date(input));
}

export function formatTime(input: string | Date): string {
  return timeShort.format(new Date(input));
}

/** "١٩:٠٠ – ٢٠:٣٠" in Latin digits, isolated so bidi cannot reorder it. */
export function formatTimeRange(from: string | Date, to: string | Date): string {
  return `${timeShort.format(new Date(from))} – ${timeShort.format(new Date(to))}`;
}

export function formatRelative(input: string | Date): string {
  const target = new Date(input).getTime();
  const diffSeconds = Math.round((target - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);

  if (abs < 60) return relative.format(Math.round(diffSeconds), 'second');
  if (abs < 3600) return relative.format(Math.round(diffSeconds / 60), 'minute');
  if (abs < 86400) return relative.format(Math.round(diffSeconds / 3600), 'hour');
  if (abs < 2592000) return relative.format(Math.round(diffSeconds / 86400), 'day');
  if (abs < 31536000) return relative.format(Math.round(diffSeconds / 2592000), 'month');
  return relative.format(Math.round(diffSeconds / 31536000), 'year');
}

/** mm:ss — for the Day 1 Shock countdown and hint video runtimes. */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** "٢.٤ ثانية" — the Day 1 Shock result headline. */
export function formatSeconds(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(1)} ثانية`;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${formatNumber(minutes)} دقيقة`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `${formatNumber(hours)} ساعة`;
  return `${formatNumber(hours)} ساعة و${formatNumber(rest)} دقيقة`;
}

/**
 * Countdown parts for the Live Review Room.
 *
 * `now` is passed in rather than read from the clock so callers can compute this
 * during render from a `useNow()` snapshot and stay pure.
 */
export function countdownParts(target: string | Date, now: number) {
  const diff = Math.max(0, new Date(target).getTime() - now);
  const totalSeconds = Math.floor(diff / 1000);
  return {
    done: diff === 0,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

/** Arabic pluralisation for the small set of nouns the UI counts. */
export function pluralise(count: number, one: string, two: string, few: string, many: string) {
  const n = Math.abs(count);
  if (n === 1) return one;
  if (n === 2) return two;
  if (n % 100 >= 3 && n % 100 <= 10) return few;
  return many;
}

export function creditsLabel(count: number) {
  return pluralise(count, 'كريدت', 'كريدتان', 'كريدت', 'كريدت');
}

export function daysLabel(count: number) {
  return pluralise(count, 'يوم', 'يومان', 'أيام', 'يومًا');
}

export function tasksLabel(count: number) {
  return pluralise(count, 'مهمة', 'مهمتان', 'مهام', 'مهمة');
}
