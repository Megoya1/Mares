# Design → Figma

There is no Figma file for this project, and that is deliberate. **`src/app/globals.css`
is the design system** — it is what ships, so a Figma library maintained beside it by hand
would disagree with the product within a week.

What this folder provides instead is a one-way bridge, so Figma can be used for exploring
and presenting without ever becoming a second source of truth.

---

## 1. Bring the tokens in

```bash
npm run tokens:export      # → design/design-tokens.json
```

In Figma:

1. Install the **Tokens Studio for Figma** plugin (free).
2. Plugin → **Tools → Load from file/folder** → pick `design/design-tokens.json`.
3. Two themes appear, **Dark** and **Light**. Switch between them in the Themes tab.
4. **Export to Figma → Variables** turns them into real Figma variables, so a
   rectangle bound to `color/surface/canvas` flips with the theme.

You get:

| Set | Contents |
| --- | --- |
| `foundation` | Type families, the display/body size ramp, line heights, radii, spacing |
| `ramp` | The six-step accent ramp plus credit / brand / success / danger / info / warn |
| `theme/dark` · `theme/light` | The semantic names the components actually use — `surface`, `text`, `action`, `line`, `accent`, `overlay` |

### One caveat, stated plainly

The palette is authored in **OKLCH**, a perceptual space. That is why the lime accent
stays legible against both a near-black and a near-white canvas, and why the greys have no
colour cast. Figma has no OKLCH input, so the exporter converts to sRGB hex.

Thirteen colours — mostly the saturated accent steps — sit **outside the sRGB gamut** and
are clipped on the way over. On a P3 display the browser renders them a little more vivid
than Figma will. The exporter prints the full list every run. Treat the CSS value as
correct and Figma's as an approximation, not the other way round.

---

## 2. Bring the screens in

Tokens give you the system, not the layouts. For actual screens:

1. Run the app locally (`npm run dev`).
2. Install the **html.to.design** plugin in Figma.
3. Point it at `http://localhost:3000`, `/pricing`, `/dashboard`, `/wallet` — whichever
   screens you want to work on.

It imports live DOM as editable Figma layers with real text and auto-layout. It is not
pixel-perfect on the glass blurs and the Framer Motion states, but it is a far better
starting point than redrawing screens by hand, and the type and spacing come across
intact.

Set the browser to the theme you want **before** importing — the plugin captures whatever
is rendered, and the two themes are genuinely different designs, not a filter.

---

## 3. Send changes back

Changing a colour in Figma changes nothing in the product. To make a change real, edit the
token in `src/app/globals.css`:

```css
:root {                          /* light */
  --accent: oklch(82% 0.2 120);
  --accent-ink: oklch(52% 0.135 125);
}

[data-theme='dark'] {            /* dark */
  --accent: oklch(82% 0.2 120);
  --accent-ink: oklch(87% 0.18 119);
}
```

Then re-run `npm run tokens:export` so Figma catches up.

Two things worth knowing before changing colours:

- **`--accent-ink` is not `--accent`.** The lime is a *fill* colour; as text on a canvas it
  fails contrast. `--accent-ink` is the text-safe version and it flips between themes —
  darker on light, brighter on dark. Anything that reads as a word uses `-ink`.
- **`--action` is an ink inversion, not a colour.** The primary button is near-white on
  near-black in dark mode and the reverse in light. It is the highest-contrast element on
  any screen, and it never competes with the learner's own work — which is the whole point
  in a product where the interesting thing on screen belongs to the user.

Type, spacing and the component shapes live in the same file, under `@utility`. The
`display-1/2/3`, `title`, `overline`, `measure`, `panel`, `hairline` and `guide` utilities
are what the pages are built from — changing one of those changes every screen at once,
which is the fastest way to move the whole design.
