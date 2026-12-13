---
name: crt-icons
description: Make small CRT-screen icons — a glowing phosphor line glyph with scanlines on a dark rounded screen tile (or bare, for dark UIs), in colour presets (cyan, green, amber, red, magenta, violet, white or any hex), with optional hover or looping motion where one part of the glyph moves. You draw the glyph on a 24px grid; a bundled script builds self-contained SVGs. Use whenever the user wants CRT, retro-terminal, phosphor, glowing, neon, scanline or monitor-style icons, app or feature tiles with a screen look, animated or hover-animated icons in this style, or icons to match a set made this way, even if they only describe or show the look.
---

# CRT icons

Small icons that look like they are lit on an old monitor: a thin line glyph in one phosphor
colour with a soft glow, faint horizontal scanlines over it, sitting on a dark, slightly domed
glass tile. The glyphs are plain and calm, almost like a UI line icon; the screen does the
atmosphere. Motion is optional and small: one or two parts of the glyph move to show what the
icon means (a bell swings, a needle sweeps, a lid lifts).

You write a **glyph**, a clean SVG on a 24-unit grid, with any motion declared as data attributes.
`scripts/crt.mjs` builds the icon: screen, glow, scanlines and colour, plus CSS for the motion.
It needs only Node, no packages. Each output is one self-contained SVG that works inline or as an
`<img>` (hover motion needs it inline; see "Motion").

## Workflow

Check [the gallery](assets/examples.png) for a matching icon first. The 155 ready-to-use cyan
tiles in `assets/examples/` have hover motion. Each has a matching source in `assets/glyphs/`
that you can use to change its colour, frame or motion. The filenames `trash`, `sliders` and
`message` correspond to `trash-2`, `sliders-horizontal` and `message-square` in the icon list.

To rebuild the bundled set from the skill directory, run

```sh
node scripts/crt.mjs assets/glyphs --out assets/examples --preset cyan --motion hover
```

For new icons, follow these steps.

1. **Draw the glyphs**, one `.svg` each in a `glyphs/` folder (rules below). Draw the rest pose
   first, as a complete icon on its own: with motion off, that is all anyone sees.
2. **Decide the motion**, if any, and add it as attributes (see "Motion").
3. **Build:**
   ```text
   node <skill-directory>/scripts/crt.mjs glyphs --out icons --preset cyan [--motion hover]
   ```
4. **Check by rendering** both poses (see the last section), fix, rebuild.
5. Ship the built SVGs and keep the glyphs: they are the source. Note the build flags (preset,
   frame, motion) where the icons live so the set can be rebuilt the same way.

## The glyph

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
     stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <rect x="3.5" y="5" width="17" height="14" rx="2.5" fill="var(--screen)"/>
  <path d="M7.5 10l2.5 2-2.5 2"/>
  <path d="M12.5 14h4" data-rest="scale-x:.4" data-hover="scale-x:1" data-origin="12.5 14"/>
</svg>
```

The outer element is always this one; the script refuses any other viewBox. Everything is
`currentColor`, which the build sets to the phosphor colour. Never hardcode a colour.

### Strokes and tones

Depth comes from weight and opacity within the one colour, as on a monochrome screen:

| Part | How |
| --- | --- |
| Main lines | `stroke-width` 1.5 (the default) |
| Inner details | 1.25, or 1.5 if they carry the meaning |
| Guides, tracks, axes, background parts | `stroke-width="1"` with `opacity` .3–.45 |
| The focal mark: a knob, a dot, a needle hub | `fill="currentColor" stroke="none"`, small |
| A shape that sits in front of others | `fill="var(--screen)"` (see below) |

`fill="var(--screen)"` fills a shape with the screen's own colour, so it hides whatever is drawn
behind it, the way the front card of a stack covers the ones behind. Use it for any outline
that overlaps other lines; draw the hidden parts first. Avoid big solid `currentColor` areas: on a
CRT they glare and swallow the scanlines.

### Fitting the grid

- Keep everything within 3–21. The glow needs room, and motion needs space to move into; check that
  the hover pose stays inside too.
- About 2 units between parallel lines, or the glows merge.
- Few parts: three to six elements. The icon is small (about 29px inside a 48px tile) and the
  scanlines already add detail.
- Round, friendly geometry: corner radii 2–3.5 on outer shapes, round caps everywhere.

## Motion

Motion is optional. Build with `--motion none` (the default) and the attributes are ignored, apart
from `data-rest`, which still sets the static pose. Add motion when the user asks for animated or
hover icons, or for interactive UI (navigation, buttons, cards); leave it off for static uses such
as docs, slides and favicons, or when unsure, and offer it.

**Make one idea move.** The motion acts out what the icon means: the bell rings, the arrow lifts,
the lid opens, the cards fan out, the sliders slide. One element, or a small group with a stagger.
Everything else stays still, so the movement reads.

Put these attributes on any element or `<g>`:

| Attribute | Meaning |
| --- | --- |
| `data-hover="…"` | The pose motion plays to |
| `data-rest="…"` | The pose at rest, if it isn't where the element is drawn |
| `data-origin="x y"` | Pivot for rotate and scale, in glyph units. Defaults to the centre of a rect, circle, ellipse or line; paths and groups that rotate or scale need it |
| `data-delay="ms"` | Stagger; 50–120ms steps between parts |
| `data-duration="ms"` | Default 500. 300–450 for small moves, 700–800 with `spring` |
| `data-ease="…"` | `out` (default, quick and smooth), `spring` (overshoots and settles: swings, pops, knobs), `anticipate` (pulls back before moving: pushes, launches) |
| `data-draw="length"` | Draws a stroke on: give a length at least as long as the path. At rest it is drawn; playing wipes and redraws it. Good for ticks and checkmarks |

A pose is a list of `key:number`: `x`, `y` (glyph units), `rotate` (degrees), `scale`, `scale-x`,
`scale-y`, `opacity`. For example `data-hover="y:-1.5 rotate:-12"` or
`data-rest="scale-x:0 opacity:0" data-hover="scale-x:1 opacity:1"` for something that appears.
Keep moves small: 1–3 units, 10–25 degrees. An element can't carry both motion and a `transform`
attribute; wrap it in a `<g>` and put the motion on the `<g>`.

Worked patterns in `assets/glyphs/`: a swing (`bell`), a sweep from a rest angle (`gauge`), a fan
with a rest rotation (`layers`), a staggered group (`sliders`), a swap from one stroke to another
(`message`), a lift with a pivot (`trash`), a draw-on (`check`), a grow (`terminal`).

### Modes

- `--motion hover`: plays when the icon is hovered, when an ancestor with class `crt-trigger` is
  hovered or keyboard-focused (put it on the button or card the icon sits in), or while the icon
  or any ancestor has a `data-play` attribute (set it from JS: on tap, on scroll into view). Hover
  out returns in 300ms. Hover only works when the SVG is inline in the page, not in an `<img>`.
- `--motion loop`: plays on its own every 3.2s: rest, play, hold, return, pause. Works inline and as
  `<img>`. Use it sparingly, for one hero icon or an empty state, never for a whole grid.
- Both respect `prefers-reduced-motion`. Loops stay at rest and hover poses change instantly.

The CSS is scoped by a class per icon, preset and frame, so many icons can sit inline on one page.

## Options

| Flag | Effect |
| --- | --- |
| `--preset <name>` | `cyan` (the default, `#62cbff`), `green`, `amber`, `red`, `magenta`, `violet`, `white`, any hex like `#ffd166`, a comma list, or `all`. More than one writes a folder per preset |
| `--frame tile\|bare` | `tile`: on the screen tile (default). `bare`: glyph, glow and scanlines only, transparent, for placing on a dark UI |
| `--size <px>` | Output size: default 48 for tiles, 24 for bare glyphs. Tiles read best at 40–64 |
| `--glyph <ratio>` | Glyph size within the tile (default 0.6) |
| `--screen raised\|deep` | `raised` (default) is a lifted dark tile for light pages; `deep` is darker glass with a faint edge for dark pages |
| `--motion none\|hover\|loop` | See "Motion" |
| `--pose rest\|hover` | Bake a pose in as static; `hover` shows where the motion ends |
| `--glow <n>` | Scale the glow (default 1, 0 for none) |
| `--scan <n>` | Scale the scanlines (default 1, 0 for none) |
| `--page <color>` | Bare only: what `var(--screen)` fills become (the page colour behind the icon). Default `none`, so overlapping lines show through |

**Choosing a preset:** one colour per set, or per meaning when the colour carries information
(green ok, amber warning, red error). Cyan is the house colour of the style. Mixing many presets in
one row looks like a toy; if the user wants variety, give each section or category its own.

## Check by rendering

Look at the icons before calling them done, at 3× and real size, on a dark and a light page. For
motion, build the hover pose into a second folder and render both, so you can see where every
moving part ends up:

```text
node <skill-directory>/scripts/crt.mjs glyphs --out check/rest
node <skill-directory>/scripts/crt.mjs glyphs --out check/hover --pose hover
node <skill-directory>/scripts/render-icons.mjs check.png check/rest check/hover [--size 48]
```

The render script needs Sharp in the current project (Next.js projects include it). Look for
parts that leave the glyph area or collide in the hover pose, glows that merge, and an icon that
is noticeably brighter or busier than its neighbours. A static render can't show timing; if a
browser is available, open the built SVGs inline in a page and hover them.

See [all 155 icons at rest](assets/examples.png) and [the colour presets](assets/presets.png),
including the deep screen and a bare glyph.
