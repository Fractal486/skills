# Skills

Agent skills I use and share. Each folder is one skill: a `SKILL.md` with the instructions, plus
any scripts, examples, and assets it needs. They work in Claude Code, Codex, and any other agent
that reads the [Agent Skills](https://agentskills.io) format.

## Skills

| Skill | What it does |
| --- | --- |
| [two-tone-icons](two-tone-icons/) | Draws 16px line icons in a two-tone style: 1.25 strokes, surfaces filled at 30%, one solid focal mark, secondary lines at 40%, all in `currentColor`. Includes six worked examples and a script that renders icons to a PNG contact sheet for checking. |

![Two-tone icon examples](two-tone-icons/assets/examples.png)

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

- **two-tone-icons:** the render script (`scripts/render-icons.mjs`) needs Node.js and
  [Sharp](https://sharp.pixelplumbing.com/) installed in the project you run it from. Next.js
  projects already include Sharp. Without it the skill still draws icons; it just can't render a
  preview sheet.
