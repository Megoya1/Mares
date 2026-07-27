import sharp from 'sharp';
import { writeFile, mkdir } from 'node:fs/promises';

// Matches the design system: near-black ink, lime as the single signal colour.
const INK = '#17181C';
const INK_DEEP = '#0C0D10';
const LIME = '#C9F53E';

/**
 * The mark: three bars snapped to a right-hand alignment edge (the document is
 * RTL) plus one amber bar breaking the edge — the Day 1 Shock, as a logo.
 */
function mark({ size = 512, bleed = true, bg = true } = {}) {
  const s = size;
  const u = s / 512;                       // scale unit
  const pad = bleed ? 96 * u : 148 * u;    // maskable icons need a safe zone
  const edge = s - pad;                    // alignment edge (right side)
  const barH = 52 * u;
  const gap = 30 * u;
  const r = barH / 2;
  const top = (s - (barH * 4 + gap * 3)) / 2;

  const widths = [1, 0.72, 0.88, 0.62];    // ragged left, flush right
  const bars = widths.map((w, i) => {
    const y = top + i * (barH + gap);
    const width = (edge - pad) * w;
    const isBroken = i === 2;
    const x = edge - width + (isBroken ? 26 * u : 0);
    return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${barH.toFixed(2)}" rx="${r.toFixed(2)}" fill="${isBroken ? LIME : '#FFFFFF'}" ${isBroken ? '' : 'opacity="0.94"'}/>`;
  });

  const guide = `<rect x="${(edge - 2 * u).toFixed(2)}" y="${(top - 34 * u).toFixed(2)}" width="${(4 * u).toFixed(2)}" height="${(barH * 4 + gap * 3 + 68 * u).toFixed(2)}" rx="${(2 * u).toFixed(2)}" fill="#FFFFFF" opacity="0.42"/>`;

  const backdrop = bg
    ? `<rect width="${s}" height="${s}" rx="${bleed ? (112 * u).toFixed(2) : 0}" fill="url(#g)"/>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${INK}"/>
      <stop offset="1" stop-color="${INK_DEEP}"/>
    </linearGradient>
  </defs>
  ${backdrop}
  ${guide}
  ${bars.join('\n  ')}
</svg>`;
}

/** 1200x630 social card: the mark on a dark canvas with a blueprint grid. */
function ogCard() {
  const w = 1200, h = 630;
  const lines = [];
  for (let x = 0; x <= w; x += 48) lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="#FFFFFF" stroke-opacity="0.035"/>`);
  for (let y = 0; y <= h; y += 48) lines.push(`<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="#FFFFFF" stroke-opacity="0.035"/>`);

  const barH = 34, gap = 22, edge = w - 120, left = 620;
  const widths = [1, 0.7, 0.86, 0.58];
  const top = (h - (barH * 4 + gap * 3)) / 2;
  const bars = widths.map((wr, i) => {
    const y = top + i * (barH + gap);
    const width = (edge - left) * wr;
    const broken = i === 2;
    const x = edge - width + (broken ? 18 : 0);
    return `<rect x="${x}" y="${y}" width="${width}" height="${barH}" rx="${barH / 2}" fill="${broken ? LIME : '#FFFFFF'}" opacity="${broken ? 1 : 0.9}"/>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0C0D10"/>
      <stop offset="1" stop-color="#15171A"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.82" cy="0.2" r="0.7">
      <stop offset="0" stop-color="${INK}" stop-opacity="0.42"/>
      <stop offset="1" stop-color="${INK}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  ${lines.join('\n  ')}
  <rect width="${w}" height="${h}" fill="url(#glow)"/>
  <rect x="${edge - 2}" y="${top - 26}" width="4" height="${barH * 4 + gap * 3 + 52}" rx="2" fill="#FFFFFF" opacity="0.4"/>
  ${bars.join('\n  ')}
  <g transform="translate(96,${h / 2 - 84})">
    <rect width="168" height="168" rx="38" fill="url(#mk)"/>
    <defs><linearGradient id="mk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${INK}"/><stop offset="1" stop-color="${INK_DEEP}"/></linearGradient></defs>
    <rect x="122" y="40" width="3" height="90" rx="1.5" fill="#FFFFFF" opacity="0.45"/>
    <rect x="42" y="46" width="82" height="17" rx="8.5" fill="#FFFFFF" opacity="0.94"/>
    <rect x="66" y="72" width="58" height="17" rx="8.5" fill="#FFFFFF" opacity="0.94"/>
    <rect x="58" y="98" width="74" height="17" rx="8.5" fill="${LIME}"/>
  </g>
</svg>`;
}

await mkdir('public/icons', { recursive: true });

const svgFull = mark({ size: 512, bleed: true, bg: true });
await writeFile('public/icons/mark.svg', svgFull);
await writeFile('public/icons/mark-mono.svg', mark({ size: 512, bleed: false, bg: false }));

const targets = [
  ['public/icons/icon-192.png', 192, { bleed: true }],
  ['public/icons/icon-256.png', 256, { bleed: true }],
  ['public/icons/icon-384.png', 384, { bleed: true }],
  ['public/icons/icon-512.png', 512, { bleed: true }],
  ['public/icons/maskable-512.png', 512, { bleed: false }],
  ['public/icons/apple-touch-icon.png', 180, { bleed: true }],
  ['public/icons/favicon-32.png', 32, { bleed: true }],
  ['public/icons/favicon-16.png', 16, { bleed: true }],
];

for (const [out, size, opts] of targets) {
  const svg = mark({ size: 512, bleed: opts.bleed, bg: true });
  await sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toFile(out);
  console.log('  ', out, size);
}

// Maskable variant needs the gradient to reach the edges (no rounded corners).
const maskableSvg = mark({ size: 512, bleed: false, bg: true }).replace(/rx="0"/, '');
await sharp(Buffer.from(maskableSvg)).resize(512, 512).png({ compressionLevel: 9 }).toFile('public/icons/maskable-512.png');

await sharp(Buffer.from(ogCard())).png({ compressionLevel: 9 }).toFile('public/icons/og-card.png');
console.log('   public/icons/og-card.png 1200x630');

// favicon.ico with the two classic sizes
const ico = await sharp(Buffer.from(mark({ size: 512, bleed: true, bg: true }))).resize(32, 32).png().toBuffer();
await writeFile('public/favicon.ico', ico);
console.log('   public/favicon.ico');
