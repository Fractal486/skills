# Skills

Agent skills I use and share. Each folder is one skill: a `SKILL.md` with the instructions, plus
any scripts, examples, and assets it needs. They work in Claude Code, Codex, and any other agent
that reads the [Agent Skills](https://agentskills.io) format.

## Skills

All three sets cover the 155 subjects in the [icon grid](images/grid-icons.txt).

### <picture><source media="(prefers-color-scheme: dark)" srcset="images/icons/two-tone-dark.svg"><img src="images/icons/two-tone-light.svg" width="32" height="32" alt="" align="center"></picture> two-tone-icons

![Two-tone icons](images/two-tone-icons.jpg)

Draws 16px line icons in a two-tone style: 1.25 strokes, surfaces filled at 30%, one solid focal
mark, secondary lines at 40%, all in `currentColor`. Includes [158 SVGs](two-tone-icons/assets/examples/)
and a script that renders them to a PNG contact sheet for checking.

![Two-tone icon examples](two-tone-icons/assets/examples.png)

### <picture><source media="(prefers-color-scheme: dark)" srcset="images/icons/brush-dark.svg"><img src="images/icons/brush-light.svg" width="32" height="32" alt="" align="center"></picture> brush-icons

![Brush icons](images/brush-icons.jpg)

Draws hand-drawn ink-brush icons: rough marker strokes that swell and fade, with ragged dry-brush
edges, as plain SVG paths in `currentColor`. The agent sketches simple skeleton strokes on a 24px
grid and a bundled script (Node, no dependencies) turns them into brush marks. Includes
[156 SVGs](brush-icons/assets/examples/) and their editable skeletons.

![Brush icon examples](brush-icons/assets/examples.png)

### <img src="images/icons/crt.svg" width="32" height="32" alt="" align="center"> crt-icons

![CRT icons](images/crt-icons.jpg)

Makes small CRT-screen icons: a glowing phosphor line glyph with scanlines on a dark glass tile (or
bare, for dark UIs), in seven colour presets or any hex. Motion is optional: one part of the glyph
moves on hover, or on a loop, with reduced-motion respected. Includes
[155 self-contained SVGs](crt-icons/assets/examples/) with editable 24px glyphs and a Node build
script.

All 155 icons at rest, followed by the colour presets.

![CRT icon examples](crt-icons/assets/examples.png)

![CRT icon presets](crt-icons/assets/presets.png)

## Install

### With the skills CLI

```sh
npx skills add Fractal486/skills
```

You'll be asked which skills to install and for which agents. To install just one skill, add
`--skill two-tone-icons`.

### By hand

Copy a skill's folder into your agent's skills directory:

| Agent | Per project | For all projects |
| --- | --- | --- |
| Claude Code | `.claude/skills/` | `~/.claude/skills/` |
| Codex | `.agents/skills/` | `~/.agents/skills/` |

```sh
git clone https://github.com/Fractal486/skills.git
cp -r skills/two-tone-icons ~/.claude/skills/
```

The agent picks up a skill from its description, so you can just ask, for example, "draw a settings
icon in the two-tone style". In Claude Code you can also run it directly with `/two-tone-icons`.

## Requirements

- **brush-icons:** `scripts/brushify.mjs` needs only Node.js. Its preview script
  (`scripts/render-icons.mjs`) needs Sharp, as below.
- **crt-icons:** `scripts/crt.mjs` needs only Node.js. Its preview script
  (`scripts/render-icons.mjs`) needs Sharp, as below.
- **two-tone-icons:** the render script (`scripts/render-icons.mjs`) needs Node.js and
  [Sharp](https://sharp.pixelplumbing.com/) installed in the project you run it from. Next.js
  projects already include Sharp. Without it the skill still draws icons; it just can't render a
  preview sheet.
