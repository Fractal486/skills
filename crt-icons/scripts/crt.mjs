// Builds CRT icons from glyphs: a phosphor-coloured line glyph with a soft glow and scanlines,
// on a small dark screen tile (or bare, for a dark UI). Motion is optional and declared on the
// glyph's elements with data attributes; the script turns it into CSS inside each SVG.
//
//   node <skill>/scripts/crt.mjs <glyph.svg | directory>... --out <dir> [options]
//
//   --preset <name|#hex>[,...]  phosphor colour: cyan green amber red magenta violet white, any
//                               hex, a comma list, or "all". More than one writes a folder each.
//   --frame tile|bare           tile: the glyph on a dark screen (default). bare: glyph, glow and
//                               scanlines only, on a transparent background.
//   --size <px>                 output size (default 48 for tile, 24 for bare)
//   --glyph <ratio>             glyph size as a share of the tile (default 0.6)
//   --screen raised|deep        tile glass: raised for light pages (default), deep for dark ones
//   --motion none|hover|loop    none: static (default). hover: plays on hover, focus or
//                               [data-play]. loop: plays on its own, over and over.
//   --pose rest|hover           bake a pose in as static: render --pose hover to check the end
//                               state of the motion
//   --glow <n>                  scale the glow (default 1; 0 turns it off)
//   --scan <n>                  scale the scanline strength (default 1; 0 turns them off)
//   --page <color>              bare only: fill for occluding shapes, i.e. the page colour behind
//                               the icon (default none: overlapping lines show through)
//
// No dependencies.
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const PRESETS = {
  cyan: "#62cbff",
  green: "#5cff8a",
  amber: "#ffb547",
  red: "#ff6b5e",
  magenta: "#ff7ad9",
  violet: "#a58bff",
  white: "#e4eeff",
};
const SCREENS = {
  raised: { top: "#2a2a26", bottom: "#1b1b18", occlude: "#1f1f1c", inset: 0.7, ring: 0 },
  deep: { top: "#1a1a17", bottom: "#0b0b0a", occlude: "#121210", inset: 0.9, ring: 0.07 },
};
const EASE = {
  out: "cubic-bezier(0.23, 1, 0.32, 1)",
  spring:
    "linear(0, 0.04, 0.142, 0.281, 0.435, 0.589, 0.731, 0.853, 0.953, 1.028, 1.079, 1.111, 1.125, 1.125, 1.116, 1.101, 1.082, 1.062, 1.043, 1.027, 1.012, 1.001, 0.993, 0.988, 0.985, 0.984, 0.985, 0.986, 0.988, 0.991, 0.993, 0.996, 1)",
  anticipate: "linear(0, -0.11, -0.2, -0.26, -0.28, -0.26, -0.17, 0, 0.22, 0.44, 0.63, 0.78, 0.88, 0.95, 0.98, 1)",
};

// ---------------------------------------------------------------- arguments

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  if (index < 0) return fallback;
  const [, value] = args.splice(index, 2);
  return value;
};
const outDir = option("--out");
const presetArg = option("--preset", "cyan");
const frame = option("--frame", "tile");
const size = Number(option("--size", frame === "bare" ? "24" : "48"));
const glyphRatio = Number(option("--glyph", "0.6"));
const screenName = option("--screen", "raised");
const motion = option("--motion", "none");
const pose = option("--pose", "rest");
const glow = Number(option("--glow", "1"));
const scan = Number(option("--scan", "1"));
const page = option("--page", "none");

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
if (!outDir || args.length === 0) {
  fail("Usage: node crt.mjs <glyph.svg | directory>... --out <dir> [--preset cyan] [--frame tile|bare] " +
    "[--size 48] [--screen raised|deep] [--motion none|hover|loop] [--pose rest|hover] [--glow 1] [--scan 1]");
}
if (!["tile", "bare"].includes(frame)) fail(`--frame must be tile or bare, not "${frame}".`);
if (!["none", "hover", "loop"].includes(motion)) fail(`--motion must be none, hover or loop, not "${motion}".`);
if (!["rest", "hover"].includes(pose)) fail(`--pose must be rest or hover, not "${pose}".`);
const screen = SCREENS[screenName] ?? fail(`--screen must be raised or deep, not "${screenName}".`);
const presets = (presetArg === "all" ? Object.keys(PRESETS) : presetArg.split(",")).map((name) => {
  name = name.trim();
  if (PRESETS[name]) return { name, color: PRESETS[name] };
  if (/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(name)) return { name: name.slice(1).toLowerCase(), color: name };
  fail(`Unknown preset "${name}". Use ${Object.keys(PRESETS).join(", ")}, a hex colour, or "all".`);
});
if (pose === "hover" && motion !== "none") fail("--pose hover bakes a static pose; leave --motion out with it.");

// ---------------------------------------------------------------- helpers

const n = (v) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? "0" : String(r);
};
const attrs = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map((m) => [m[1], m[2]]));
const serialize = (a) => Object.entries(a).map(([k, v]) => ` ${k}="${v}"`).join("");

function roundedRect(x, y, w, h, r) {
  return `M${n(x + r)} ${n(y)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}` +
    `A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}H${n(x + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}` +
    `V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}Z`;
}

// "x:-2 y:3 rotate:12 scale:.7 scale-x:0 scale-y:.5 opacity:.35" → an object.
function parsePose(text, where) {
  const out = {};
  for (const part of (text ?? "").trim().split(/[\s;]+/).filter(Boolean)) {
    const [key, value] = part.split(":");
    if (!["x", "y", "rotate", "scale", "scale-x", "scale-y", "opacity"].includes(key) || value === undefined || isNaN(Number(value))) {
      fail(`${where}: can't read "${part}". Use x, y, rotate, scale, scale-x, scale-y, opacity, as key:number.`);
    }
    out[key] = Number(value);
  }
  return out;
}

const poseTransform = (p) => ({
  x: p.x ?? 0,
  y: p.y ?? 0,
  rotate: p.rotate ?? 0,
  sx: p["scale-x"] ?? p.scale ?? 1,
  sy: p["scale-y"] ?? p.scale ?? 1,
});
const isIdentity = (t) => !t.x && !t.y && !t.rotate && t.sx === 1 && t.sy === 1;
// The same transform written for CSS (with transform-origin) and for the SVG attribute.
const cssTransform = (t) => `translate(${n(t.x)}px, ${n(t.y)}px) rotate(${n(t.rotate)}deg) scale(${n(t.sx)}, ${n(t.sy)})`;
const svgTransform = (t, [ox, oy]) =>
  `translate(${n(ox + t.x)} ${n(oy + t.y)}) rotate(${n(t.rotate)}) scale(${n(t.sx)} ${n(t.sy)}) translate(${n(-ox)} ${n(-oy)})`;

// The centre of simple shapes, the default origin for rotate and scale.
function centreOf(tag, a) {
  const v = (k) => Number(a[k] ?? 0);
  if (tag === "rect") return [v("x") + v("width") / 2, v("y") + v("height") / 2];
  if (tag === "circle" || tag === "ellipse") return [v("cx"), v("cy")];
  if (tag === "line") return [(v("x1") + v("x2")) / 2, (v("y1") + v("y2")) / 2];
  return null;
}

// ---------------------------------------------------------------- one icon

function build(source, name, preset) {
  const rootMatch = source.match(/<svg\b([^>]*)>([\s\S]*)<\/svg>/);
  if (!rootMatch) fail(`${name}: no <svg> element.`);
  const root = attrs(rootMatch[1]);
  if ((root.viewBox ?? "0 0 24 24").trim().split(/[\s,]+/).join(" ") !== "0 0 24 24") {
    fail(`${name}: glyphs are drawn on viewBox="0 0 24 24".`);
  }
  const id = `crt-${name.replace(/[^\w-]/g, "-")}-${preset.name}-${frame}`;
  const occlude = frame === "tile" ? screen.occlude : page;
  const css = [];
  let moving = 0;

  // Rewrite each opening tag: resolve the occluding fill, and turn motion attributes into a rest
  // pose (attributes, so static renderers see it) plus CSS for the motion.
  const body = rootMatch[2]
    .replace(/<(?:style|script)\b[\s\S]*?<\/(?:style|script)>/g, "")
    .replace(/<([a-zA-Z]+)\b([^>]*?)(\/?)>/g, (whole, tag, text, selfClose) => {
      const a = attrs(text);
      for (const key of Object.keys(a)) if (a[key].includes("var(--screen")) a[key] = occlude;
      const motionKeys = ["data-rest", "data-hover", "data-origin", "data-delay", "data-duration", "data-ease", "data-draw"];
      const hasMotion = motionKeys.some((k) => k in a);
      if (!hasMotion) return `<${tag}${serialize(a)}${selfClose}>`;
      const where = `${name}: <${tag}>`;
      if (a.transform) fail(`${where} has both a transform and motion. Wrap it in a <g> and put the motion on the <g>.`);

      const rest = parsePose(a["data-rest"], where);
      const hover = parsePose(a["data-hover"], where);
      const restT = poseTransform(rest), hoverT = poseTransform(hover);
      const needsOrigin = restT.rotate || hoverT.rotate || restT.sx !== 1 || restT.sy !== 1 || hoverT.sx !== 1 || hoverT.sy !== 1;
      let origin = a["data-origin"]?.trim().split(/[\s,]+/).map(Number);
      if (!origin) origin = centreOf(tag, a);
      if (!origin && needsOrigin) fail(`${where} rotates or scales: give it data-origin="x y" (in glyph units).`);
      origin ??= [12, 12];
      const base = a.opacity !== undefined ? Number(a.opacity) : 1;
      const restOpacity = rest.opacity ?? base, hoverOpacity = hover.opacity ?? base;
      const draw = a["data-draw"] !== undefined ? Number(a["data-draw"]) : null;
      const delay = Number(a["data-delay"] ?? 0);
      const duration = Number(a["data-duration"] ?? 500);
      const ease = EASE[a["data-ease"] ?? "out"] ?? fail(`${where}: data-ease must be ${Object.keys(EASE).join(", ")}.`);
      for (const k of [...motionKeys, "opacity"]) delete a[k];

      // The pose shown when nothing is playing (or the one asked for with --pose).
      const shown = pose === "hover" ? { t: hoverT, o: hoverOpacity } : { t: restT, o: restOpacity };
      if (!isIdentity(shown.t)) a.transform = svgTransform(shown.t, origin);
      if (shown.o !== 1) a.opacity = n(shown.o);
      if (motion === "none") return `<${tag}${serialize(a)}${selfClose}>`;
      if (draw !== null) a["stroke-dasharray"] = `${n(draw)} ${n(draw + 1)}`;

      const cls = `${id}-p${moving++}`;
      a.class = [a.class, cls].filter(Boolean).join(" ");
      const restRule = `transform: ${cssTransform(restT)}; opacity: ${n(restOpacity)};`;
      const hoverRule = `transform: ${cssTransform(hoverT)}; opacity: ${n(hoverOpacity)};`;
      // A drawn stroke is whole at rest; playing wipes it and draws it again.
      const drawFrames = draw !== null ? `@keyframes ${cls}-draw { from { stroke-dashoffset: ${n(draw)}; } to { stroke-dashoffset: 0; } }` : "";
      css.push(`.${cls} { transform-box: view-box; transform-origin: ${n(origin[0])}px ${n(origin[1])}px; ${restRule} }`);
      if (motion === "hover") {
        css.push(`.${cls} { transition: transform 300ms ${EASE.out}, opacity 300ms ${EASE.out}; }`);
        const sel = [`.${id}:hover`, `.${id}[data-play]`, `[data-play] .${id}`, `.crt-trigger:hover .${id}`, `.crt-trigger:focus-visible .${id}`]
          .map((s) => `${s} .${cls}`).join(",\n");
        const drawPlay = draw !== null ? ` animation: ${cls}-draw ${duration}ms ${ease} ${delay}ms backwards;` : "";
        if (drawFrames) css.push(drawFrames);
        css.push(`${sel} { ${hoverRule} transition-duration: ${duration}ms; transition-delay: ${delay}ms; transition-timing-function: ${ease};${drawPlay} }`);
      } else {
        // Loop: rest, play to the hover pose, hold, return, hold. One cycle is 3.2s.
        const k = `${cls}-loop`;
        if (draw !== null) {
          const end = n(12 + (duration / 3200) * 100);
          css.push(`@keyframes ${k}-draw { 0%, 11.9% { stroke-dashoffset: 0; } 12% { stroke-dashoffset: ${n(draw)}; animation-timing-function: ${ease}; } ${end}%, 100% { stroke-dashoffset: 0; } }`);
          css.push(`.${cls} { animation: ${k}-draw 3200ms linear ${delay}ms infinite; }`);
          return `<${tag}${serialize(a)}${selfClose}>`;
        }
        css.push(`@keyframes ${k} { 0%, 12% { ${restRule} animation-timing-function: ${ease}; } ` +
          `${n(12 + (duration / 3200) * 100)}%, 62% { ${hoverRule} animation-timing-function: ${EASE.out}; } ` +
          `${n(62 + (300 / 3200) * 100)}%, 100% { ${restRule} } }`);
        css.push(`.${cls} { animation: ${k} 3200ms linear ${delay}ms infinite; }`);
      }
      return `<${tag}${serialize(a)}${selfClose}>`;
    });

  if (css.length) css.push(`@media (prefers-reduced-motion: reduce) { .${id} * { transition: none !important; animation: none !important; } }`);

  // Layout.
  const S = size;
  const G = frame === "tile" ? S * glyphRatio : S;
  const offset = (S - G) / 2;
  const unit = S / (frame === "tile" ? 48 : 24); // scale effects designed at 48px tiles / 24px glyphs
  const radius = S * 0.22;
  const glyphAttrs = Object.fromEntries(Object.entries(root).filter(([k]) => /^(fill|stroke|stroke-width|stroke-linecap|stroke-linejoin)$/.test(k)));
  const glyph = `<svg x="${n(offset)}" y="${n(offset)}" width="${n(G)}" height="${n(G)}" viewBox="0 0 24 24" overflow="visible"` +
    `${serialize(glyphAttrs)} color="${preset.color}">${body}</svg>`;

  const defs = [];
  let glowed = glyph;
  if (glow > 0) {
    const blur = n(1 * glow * unit);
    defs.push(`<filter id="${id}-glow" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">` +
      `<feGaussianBlur in="SourceAlpha" stdDeviation="${blur}" result="b"/>` +
      `<feFlood flood-color="${preset.color}" flood-opacity="${n(Math.min(1, 0.6 * glow))}"/>` +
      `<feComposite in2="b" operator="in" result="g"/>` +
      `<feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`);
    glowed = `<g filter="url(#${id}-glow)">${glyph}</g>`;
  }

  // Scanlines: a dark 1px line every 3px at the icon's own size.
  const period = 3;
  const line = 1;
  const scanAlpha = Math.min(1, 0.18 * scan);
  let content;
  if (frame === "tile") {
    defs.push(`<radialGradient id="${id}-bg" gradientUnits="userSpaceOnUse" cx="${n(S / 2)}" cy="0" r="${n(S)}" ` +
      `gradientTransform="translate(${n(S / 2)} 0) scale(1.2 1) translate(${n(-S / 2)} 0)">` +
      `<stop offset="0" stop-color="${screen.top}"/><stop offset="0.7" stop-color="${screen.bottom}"/></radialGradient>`);
    defs.push(`<clipPath id="${id}-clip"><path d="${roundedRect(0, 0, S, S, radius)}"/></clipPath>`);
    defs.push(`<filter id="${id}-inset" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${n(2 * unit)}"/></filter>`);
    if (scan > 0) {
      defs.push(`<pattern id="${id}-scan" width="${n(S)}" height="${n(period)}" patternUnits="userSpaceOnUse">` +
        `<rect width="${n(S)}" height="${n(line)}" fill="#000" fill-opacity="${n(scanAlpha)}"/></pattern>`);
    }
    // Inset shadow: a ring outside the tile, blurred and nudged down, seen through the clip.
    const ring = `M${n(-S)} ${n(-S)}H${n(2 * S)}V${n(2 * S)}H${n(-S)}Z` + roundedRect(0, 0, S, S, radius);
    content = `<g clip-path="url(#${id}-clip)">` +
      `<rect width="${n(S)}" height="${n(S)}" fill="url(#${id}-bg)"/>` +
      glowed +
      (scan > 0 ? `<rect width="${n(S)}" height="${n(S)}" fill="url(#${id}-scan)"/>` : "") +
      `<path d="${ring}" fill="#000" fill-rule="evenodd" fill-opacity="${screen.inset}" transform="translate(0 ${n(0.5 * unit)})" filter="url(#${id}-inset)"/>` +
      `</g>` +
      (screen.ring ? `<path d="${roundedRect(0.5, 0.5, S - 1, S - 1, radius - 0.5)}" fill="none" stroke="#fff" stroke-opacity="${screen.ring}"/>` : "");
  } else {
    // Bare: the scanlines are cut into the glyph itself, so the page behind stays clean.
    if (scan > 0) {
      defs.push(`<pattern id="${id}-scan" width="${n(S)}" height="${n(period)}" patternUnits="userSpaceOnUse">` +
        `<rect width="${n(S)}" height="${n(period)}" fill="#fff"/><rect width="${n(S)}" height="${n(line)}" fill="#000" fill-opacity="${n(scanAlpha)}"/></pattern>`);
      defs.push(`<mask id="${id}-mask" maskUnits="userSpaceOnUse" x="${n(-S)}" y="${n(-S)}" width="${n(3 * S)}" height="${n(3 * S)}">` +
        `<rect x="${n(-S)}" y="${n(-S)}" width="${n(3 * S)}" height="${n(3 * S)}" fill="url(#${id}-scan)"/></mask>`);
      content = `<g mask="url(#${id}-mask)">${glowed}</g>`;
    } else content = glowed;
  }

  const style = css.length ? `<style>\n${css.join("\n")}\n</style>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${id}" width="${n(S)}" height="${n(S)}" viewBox="0 0 ${n(S)} ${n(S)}" fill="none">` +
    `${style}<defs>${defs.join("")}</defs>${content}</svg>\n`;
}

// ---------------------------------------------------------------- files

const files = [];
for (const input of args) {
  const entry = path.resolve(input);
  if ((await stat(entry)).isDirectory()) {
    for (const file of (await readdir(entry)).sort()) if (file.endsWith(".svg")) files.push(path.join(entry, file));
  } else files.push(entry);
}
if (files.length === 0) fail("No .svg files found.");

for (const preset of presets) {
  const dir = path.resolve(outDir, presets.length > 1 ? preset.name : "");
  await mkdir(dir, { recursive: true });
  for (const file of files) {
    const target = path.join(dir, path.basename(file));
    if (target === file) fail(`Refusing to overwrite the glyph ${file}: pick a different --out.`);
    await writeFile(target, build(await readFile(file, "utf8"), path.basename(file, ".svg"), preset));
  }
  console.log(`${files.length} icon${files.length === 1 ? "" : "s"} (${preset.name}) → ${dir}`);
}
