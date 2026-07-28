#!/usr/bin/env node
/**
 * Exports the design system to Figma.
 *
 *     npm run tokens:export     → design/design-tokens.json
 *
 * The stylesheet is the source of truth, not Figma. `src/app/globals.css` is
 * what actually ships, so a Figma library maintained by hand beside it would be
 * wrong within a week. This goes one way on purpose: edit the CSS, re-run this,
 * re-import in Figma.
 *
 * Output format is Tokens Studio (the `figma-tokens` plugin), which reads a
 * token set per theme and can publish them as real Figma variables and styles.
 *
 * ## Why the conversion exists
 *
 * The palette is authored in OKLCH — a perceptual space, which is why the
 * accent stays readable across both themes and why the greys have no colour
 * cast. Figma has no OKLCH input, so every colour is converted to sRGB hex here.
 *
 * That conversion is lossy in one specific way worth knowing: a handful of the
 * accent ramp's high-chroma steps sit outside the sRGB gamut, and browsers
 * render them wider than sRGB on a P3 display. Those are gamut-clipped to the
 * nearest sRGB colour, so Figma will show them very slightly duller than Chrome
 * does on a modern screen. Clipped entries are listed at the end of the run.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CSS = join(ROOT, 'src/app/globals.css');
const OUT_DIR = join(ROOT, 'design');
const OUT = join(OUT_DIR, 'design-tokens.json');

/* -------------------------------------------------------------------------- */
/* OKLCH → sRGB hex                                                           */
/* -------------------------------------------------------------------------- */

const clipped = [];

/** OKLab → linear sRGB. Björn Ottosson's matrices. */
function oklabToLinearSrgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Linear → gamma-encoded sRGB channel. */
function encode(channel) {
  return channel <= 0.0031308
    ? 12.92 * channel
    : 1.055 * Math.pow(channel, 1 / 2.4) - 0.055;
}

/**
 * `oklch(L% C H)` or `oklch(L% C H / A)` → `#rrggbb` (or `#rrggbbaa`).
 *
 * Out-of-gamut channels are clamped rather than chroma-reduced. Clamping is
 * cruder than a proper gamut mapping, but it keeps hue exactly where the design
 * put it, and the affected steps are all decorative fills rather than text.
 */
function oklchToHex(raw) {
  const match = /oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+))?\s*\)/i.exec(raw);
  if (!match) return null;

  const L = Number(match[1]) / 100;
  const C = Number(match[2]);
  const H = (Number(match[3]) * Math.PI) / 180;
  const alpha = match[4] === undefined ? 1 : Number(match[4]);

  const [lr, lg, lb] = oklabToLinearSrgb(L, C * Math.cos(H), C * Math.sin(H));
  const channels = [lr, lg, lb].map(encode);

  const wasClipped = channels.some((c) => c < -0.0005 || c > 1.0005);
  const hex = channels
    .map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0'))
    .join('');

  const alphaHex = alpha < 1
    ? Math.round(alpha * 255).toString(16).padStart(2, '0')
    : '';

  return { hex: `#${hex}${alphaHex}`, wasClipped };
}

function colourToken(raw, name) {
  const converted = oklchToHex(raw);
  if (!converted) return null;
  if (converted.wasClipped) clipped.push(`${name} — ${raw.trim()}`);
  return converted.hex;
}

/* -------------------------------------------------------------------------- */
/* Parse globals.css                                                          */
/* -------------------------------------------------------------------------- */

/** Grabs the declarations inside the first block matching `selector`. */
function blockOf(css, selector) {
  const start = css.indexOf(selector);
  if (start === -1) return '';
  const open = css.indexOf('{', start);
  const close = css.indexOf('\n}', open);
  return css.slice(open + 1, close);
}

/** `--name: value;` pairs, comments and nested rules ignored. */
function declarations(block) {
  const out = new Map();
  for (const line of block.split('\n')) {
    const match = /^\s*(--[\w-]+)\s*:\s*([^;]+);/.exec(line);
    if (match?.[1] && match[2]) out.set(match[1], match[2].trim());
  }
  return out;
}

const css = await readFile(CSS, 'utf8');

const light = declarations(blockOf(css, ':root {'));
const dark = declarations(blockOf(css, "[data-theme='dark'] {"));
const ramps = declarations(blockOf(css, '@theme {'));

/* -------------------------------------------------------------------------- */
/* Shape the token sets                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Only the semantic names cross over. Shadows, blurs and easing curves are
 * deliberately left behind: Figma models them differently enough that importing
 * them produces something that looks approximately right and then drifts.
 */
const SEMANTIC_GROUPS = {
  surface: ['canvas', 'canvas-deep', 'surface', 'surface-raised', 'surface-sunken'],
  text: ['fg', 'fg-muted', 'fg-subtle', 'fg-inverted'],
  action: ['action', 'action-fg', 'action-hover'],
  line: ['line', 'line-strong', 'hairline'],
  accent: ['accent', 'accent-on', 'accent-ink', 'accent-wash'],
  overlay: ['glass-bg', 'glass-line', 'scrim', 'grid-line'],
};

function semanticSet(map, themeName) {
  const colour = {};

  for (const [group, names] of Object.entries(SEMANTIC_GROUPS)) {
    colour[group] = {};
    for (const name of names) {
      const raw = map.get(`--${name}`);
      if (!raw) continue;
      const value = colourToken(raw, `${themeName}/${name}`);
      if (!value) continue;
      // `surface-raised` → `raised`, so the Figma name reads as group/leaf.
      const leaf = name.startsWith(`${group}-`) ? name.slice(group.length + 1) : name;
      colour[group][leaf] = { value, type: 'color' };
    }
  }

  return { color: colour };
}

/** The chroma ramps are theme-independent — one set, shared. */
function rampSet() {
  const colour = {};

  for (const [name, raw] of ramps) {
    const match = /^--color-([a-z]+)-(\d+)$/.exec(name);
    if (!match) continue;
    const [, family, step] = match;
    const value = colourToken(raw, `ramp/${family}-${step}`);
    if (!value) continue;
    colour[family] ??= {};
    colour[family][step] = { value, type: 'color' };
  }

  return { color: colour };
}

/**
 * Type and spacing, transcribed from the utilities in globals.css.
 *
 * These are written out rather than parsed: the display sizes are `clamp()`
 * expressions, which have no Figma equivalent, so what goes across is the
 * size the clamp resolves to on a desktop canvas — the width most design work
 * happens at. The clamp itself stays in CSS where it belongs.
 */
function foundationSet() {
  return {
    fontFamilies: {
      display: { value: 'Readex Pro', type: 'fontFamilies' },
      sans: { value: 'IBM Plex Sans Arabic', type: 'fontFamilies' },
      mono: { value: 'IBM Plex Mono', type: 'fontFamilies' },
    },
    fontSizes: {
      'display-1': { value: '56', type: 'fontSizes' },
      'display-2': { value: '36', type: 'fontSizes' },
      'display-3': { value: '24', type: 'fontSizes' },
      title: { value: '16', type: 'fontSizes' },
      body: { value: '15', type: 'fontSizes' },
      small: { value: '13', type: 'fontSizes' },
      caption: { value: '11.5', type: 'fontSizes' },
      overline: { value: '11', type: 'fontSizes' },
    },
    lineHeights: {
      display: { value: '105%', type: 'lineHeights' },
      title: { value: '140%', type: 'lineHeights' },
      body: { value: '175%', type: 'lineHeights' },
      // Arabic needs the extra leading; the ascenders and descenders collide
      // at anything tighter.
      prose: { value: '185%', type: 'lineHeights' },
    },
    borderRadius: {
      sm: { value: '8', type: 'borderRadius' },
      md: { value: '12', type: 'borderRadius' },
      lg: { value: '16', type: 'borderRadius' },
      xl: { value: '20', type: 'borderRadius' },
      full: { value: '9999', type: 'borderRadius' },
    },
    spacing: Object.fromEntries(
      [2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 56, 72].map((n) => [
        String(n),
        { value: String(n), type: 'spacing' },
      ]),
    ),
  };
}

/* -------------------------------------------------------------------------- */
/* Emit                                                                       */
/* -------------------------------------------------------------------------- */

const tokens = {
  foundation: foundationSet(),
  ramp: rampSet(),
  'theme/dark': semanticSet(dark, 'dark'),
  'theme/light': semanticSet(light, 'light'),

  // Tokens Studio reads these to build the theme switcher inside Figma.
  $themes: [
    {
      id: 'dark',
      name: 'Dark',
      selectedTokenSets: {
        foundation: 'source',
        ramp: 'source',
        'theme/dark': 'enabled',
        'theme/light': 'disabled',
      },
    },
    {
      id: 'light',
      name: 'Light',
      selectedTokenSets: {
        foundation: 'source',
        ramp: 'source',
        'theme/light': 'enabled',
        'theme/dark': 'disabled',
      },
    },
  ],
  $metadata: {
    tokenSetOrder: ['foundation', 'ramp', 'theme/dark', 'theme/light'],
  },
};

await mkdir(OUT_DIR, { recursive: true });
await writeFile(OUT, `${JSON.stringify(tokens, null, 2)}\n`);

const count = (set) =>
  Object.values(set.color ?? {}).reduce((n, group) => n + Object.keys(group).length, 0);

console.log(`[tokens] wrote ${OUT}`);
console.log(
  `         ${count(tokens['theme/dark'])} dark · ${count(tokens['theme/light'])} light · ` +
    `${count(tokens.ramp)} ramp steps`,
);

if (clipped.length > 0) {
  console.log(
    `\n[tokens] ${clipped.length} colour(s) fell outside sRGB and were clipped for Figma.\n` +
      `         They render wider than this on a P3 display, so Figma will show them\n` +
      `         slightly duller than the browser does:`,
  );
  for (const entry of clipped) console.log(`           · ${entry}`);
}
