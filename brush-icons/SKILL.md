---
name: brush-icons
description: Draw icons in a hand-drawn ink-brush style — rough marker strokes whose weight swells and fades, one heavier stretch per stroke, ragged dry-brush edges, pressed starts and lifting tails, all as plain SVG paths in currentColor. You sketch each icon as simple skeleton strokes on a 24px grid and a bundled script brushes them. Use whenever the user wants brush, ink, marker, sketchy, hand-drawn, scribbled, doodle, "drawn" or "draw-y" icons, an icon set with a human or handmade feel, or new icons to match a set drawn this way, even if they only show a picture of the style.
---

# Brush icons

Icons that look painted with a small, slightly dry brush: confident single strokes, thick where the
brush was pressed and thinner where it lifted, with ragged edges. The shapes underneath stay simple
and almost geometric; the character comes from the ink, not from wobbly drawing.

You don't draw the brush marks yourself. You write a **skeleton**: a clean stroked SVG where each
subpath is one stroke of the brush. `scripts/brushify.mjs` turns every stroke into a filled ink
shape. It needs only Node, no packages. The result is plain `<path fill="currentColor">` with no
filters, so it works anywhere an SVG does and takes the colour of the text around it.

## Workflow

1. **Write a skeleton** for each icon, one `.svg` per icon in a `skeletons/` folder (rules below).
2. **Brush them:**
   ```text
   node <skill-directory>/scripts/brushify.mjs <skeletons-dir | file.svg>... --out <icons-dir>
   ```
   Output keeps the file names. The same skeleton always gives the same result, so rerunning after
   an edit only changes what you changed.
3. **Look at them** (see "Check by rendering") and tune. Fix the skeleton for problems of shape.
   For the ink, use the options below: the whole set with flags, one stroke with an attribute. The
   usual moves:
   - An unlucky stroke (a blob in the wrong place, a tail that faded too far): reroll it with
     `data-seed="2"` (any text) on that element.
   - Too even, too mechanical: raise `--vary`. Too blotchy, or small parts swelling: lower it, or
     set `data-vary="0.5"` on just the small parts.
   - Too heavy or too light overall: `--weight`. Edges too torn or too clean: `--rough`.
   - If the user asked for a look ("more contrast", "calmer", "bolder"), translate it into these
     settings rather than redrawing the skeletons.

   Use the same flags for every icon in a set, and note them where the icons live (a comment in the
   build script, a README line) so the set can be rebuilt the same way.
4. Ship the brushed files. Keep the skeletons next to them: they are the source, and the only easy
   way to change an icon later.

## The skeleton

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
     stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
  <path d="M6.5 8h11l1.5 11.5H5Z"/>                                    <!-- bag body: one loop -->
  <path d="M9.5 8V6.5a2.5 2.5 0 0 1 5 0V8" stroke-width="1.3"/>        <!-- handle: one stroke -->
</svg>
```

The outer element is always this one. A skeleton is a normal SVG, so it previews as a clean line
icon, which is a handy check of the shapes before brushing.

**One subpath is one stroke of the brush.** That is the most important idea. Each `M` starts a new
stroke with its own pressed start, its own heavy stretch and its own lifting tail. Decide the
strokes the way a person with a brush would:

- A closed shape (`Z`, `rect`, `circle`, `ellipse`) is one loop. The script starts it somewhere
  random and runs a little past its start, so the overlap shows as a darker spot, as in real ink.
- For a more hand-made box, draw it as two L-shaped strokes (`M4 19.5V4.5h16` and `M20 4.5v15H4`)
  rather than one rect: the corners where they meet overlap slightly.
- Details inside a shape (a clock's hands, a label on a box, a tick) are separate strokes.
- Don't split a straight line into several subpaths, and don't draw a shape twice to thicken it.
  Each extra stroke adds its own blobby ends.

Elements: `path` (all commands, arcs included), `line`, `polyline`, `polygon`, `rect` (with or
without `rx`), `circle`, `ellipse`. Groups and transforms are ignored, so put coordinates straight
on each element.

### Weight

Set by `stroke-width`, on the root or per element. The ink varies around it by itself, so keep the
hierarchy simple:

| Part | `stroke-width` |
| --- | --- |
| Main outline | 1.4 (the root default) |
| Inner details: hands, handles, small parts | 1.1–1.3 |
| A dot or small solid mark | a filled `circle`, `r` 1–1.3 |

**Fills:** an element with a `fill` (any colour) becomes a solid blob of ink instead of a stroke:
use it for dots, the knob of a toggle, a small solid square. Keep blobs small. A big filled area
looks like a stain in this style, so draw large surfaces as outlines.

### Fitting the grid

- Keep everything within about 2–22. The brush widens strokes by up to about 1 unit and runs open
  strokes a little past their ends.
- Leave **at least 2 units** between parallel strokes; ink spreads and they merge.
- Avoid parts shorter than about 2 units: a stroke that short is mostly its two ends and turns into a
  dab. A deliberate dab is fine (a dot, a sun's ray).
- Fewer, bolder strokes than you would use for a line icon. Three to six strokes is typical; past
  ten, the icon gets busy.
- Shapes can be exact. Don't add hand wobble to the skeleton: the brush adds enough.

## Options

| Flag | Effect |
| --- | --- |
| `--seed <text>` | Reroll every stroke of every icon (an alternative take on the whole set) |
| `--weight <n>` | Scale all widths, e.g. `0.85` for lighter icons, `1.2` for a bolder set |
| `--rough <n>` | Scale the wobble and ragged edges; `0.5` is calmer, `0` gives clean strokes that still vary in weight |
| `--vary <n>` | Scale how much the width swells, presses and fades along each stroke; `0` is an even width, `1.5` strong contrast; higher gets blotchy |
| `data-vary="<n>"` on an element | Scale the variation of just that stroke (multiplies `--vary`) |
| `data-seed="<text>"` on an element | Reroll just that stroke |
| `data-overshoot="0"` on an element | Stop an open stroke running past its ends (where it must meet something exactly) |

## Size

The style is made for **24–64px**, where the weight changes and rough edges read as ink. At 16px
they blur into a slightly uneven line; brush with `--weight 0.85 --rough 0.6` if the icons must go
that small. For a dense UI at 16px a clean line style suits better.

## Examples

Browse [all 156 icons](assets/examples.png) at 24px and 96px on light and dark backgrounds.
Use the label below each pair to find the matching SVG in [assets/examples/](assets/examples/)
and its editable source in [assets/skeletons/](assets/skeletons/). The shopping bag is named `bag.svg`.

For a new icon, start with a similar skeleton. Look at `panel-left` for overlapping corners,
`globe` for intersecting loops, `list` for ink dots and `moon` for a tapered crescent.
To rebuild the set from this directory, use the default brush settings.

```text
node scripts/brushify.mjs assets/skeletons --out assets/examples
node scripts/render-icons.mjs assets/examples.png assets/examples
```

## Check by rendering

Look at the brushed icons before calling them done: at 4× to judge the ink and at real size to judge
legibility, on both a dark and a light background:

```text
node <skill-directory>/scripts/render-icons.mjs <out.png> <icons-dir | icon.svg>... [--size 24]
```

This script needs Sharp in the current project (Next.js projects include it). Read the PNG and look
for strokes that merged into their neighbours, ends that became blobs, and an icon that is
noticeably darker or lighter than the rest of the set. Fix the skeleton, or reroll the one stroke.
