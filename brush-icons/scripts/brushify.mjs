// Turns skeleton icons into brush-drawn icons. A skeleton is a plain stroked SVG on a 24-unit grid
// where each subpath is one stroke of the pen; every stroke comes out as a filled shape with ink
// pressure that swells and fades, a heavier patch somewhere along it, ragged dry-brush edges, a
// pressed start and a lifting tail. Filled circles, ellipses and rects become solid ink blobs.
//
//   node <skill>/scripts/brushify.mjs <skeleton.svg | directory>... --out <dir> [options]
//
//   --out <dir>      where to write the brushed icons (same file names)
//   --seed <text>    reroll every stroke; the default gives the same result on every run
//   --weight <n>     scale all stroke widths (default 1)
//   --rough <n>      scale wobble and edge raggedness (default 1; 0 gives clean variable strokes)
//   --vary <n>       scale how much the width swells and fades along a stroke (default 1; 0 gives
//                    an even width, 1.5 a lot more contrast)
//
// Per element: stroke-width sets that stroke's width; data-seed="<text>" rerolls just that
// element; data-vary="<n>" scales its width variation; data-overshoot="0" stops an open stroke
// running past its ends.
// Output is plain <path fill="currentColor"> shapes with no filters, so it works anywhere an SVG
// does and takes the colour of the surrounding text. No dependencies.
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  if (index < 0) return fallback;
  const [, value] = args.splice(index, 2);
  return value;
};
const outDir = option("--out");
const globalSeed = option("--seed", "");
const weight = Number(option("--weight", "1"));
const rough = Number(option("--rough", "1"));
const globalVary = Number(option("--vary", "1"));
if (!outDir || args.length === 0) {
  console.error("Usage: node brushify.mjs <skeleton.svg | directory>... --out <dir> [--seed s] [--weight n] [--rough n] [--vary n]");
  process.exit(1);
}

// ---------------------------------------------------------------- randomness

function hash(text) {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return h >>> 0;
}
function rng(seed) {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Smooth 1-D value noise in [-1, 1].
function noise(random) {
  const knots = [];
  const knot = (i) => (knots[i] ??= random() * 2 - 1);
  return (x) => {
    const i = Math.floor(Math.abs(x));
    const f = Math.abs(x) - i;
    const s = f * f * (3 - 2 * f);
    return knot(i) * (1 - s) + knot(i + 1) * s;
  };
}

// ---------------------------------------------------------------- SVG input

const attrs = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map((m) => [m[1], m[2]]));
const num = (value, fallback = 0) => (value === undefined ? fallback : parseFloat(value));
const painted = (value) => value !== undefined && value !== "none" && value !== "transparent";

// Each path subpath is one stroke: { points: [[x, y], ...], closed }.
function parsePath(d) {
  const strokes = [];
  let i = 0;
  let command = "";
  let x = 0, y = 0, startX = 0, startY = 0;
  let lastControl = null; // for S and T
  let current = null;

  const skip = () => { while (i < d.length && /[\s,]/.test(d[i])) i++; };
  const number = () => {
    skip();
    const re = /[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/y;
    re.lastIndex = i;
    const m = re.exec(d);
    if (!m) throw new Error(`Bad path data near "${d.slice(i, i + 12)}"`);
    i = re.lastIndex;
    return parseFloat(m[0]);
  };
  const flag = () => { skip(); return d[i++] === "1"; };
  const at = (px, py) => {
    if (!current) {
      current = { points: [[x, y]], closed: false };
      strokes.push(current);
    }
    current.points.push([px, py]);
  };
  const steps = (length) => Math.max(6, Math.ceil(length / 0.3));

  while (true) {
    skip();
    if (i >= d.length) break;
    if (/[MmLlHhVvCcSsQqTtAaZz]/.test(d[i])) command = d[i++];
    else if (!command) throw new Error(`Path data must start with a command: "${d}"`);
    const rel = command === command.toLowerCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    switch (command.toUpperCase()) {
      case "M": {
        x = ox + number(); y = oy + number();
        startX = x; startY = y;
        current = null;
        command = rel ? "l" : "L";
        lastControl = null;
        break;
      }
      case "L": { const nx = ox + number(), ny = oy + number(); at(nx, ny); x = nx; y = ny; lastControl = null; break; }
      case "H": { const nx = ox + number(); at(nx, y); x = nx; lastControl = null; break; }
      case "V": { const ny = (rel ? y : 0) + number(); at(x, ny); y = ny; lastControl = null; break; }
      case "C":
      case "S": {
        let x1, y1;
        if (command.toUpperCase() === "C") { x1 = ox + number(); y1 = oy + number(); }
        else if (lastControl?.cubic) { x1 = 2 * x - lastControl.x; y1 = 2 * y - lastControl.y; }
        else { x1 = x; y1 = y; }
        const x2 = ox + number(), y2 = oy + number(), ex = ox + number(), ey = oy + number();
        const n = steps(Math.hypot(x1 - x, y1 - y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(ex - x2, ey - y2));
        for (let k = 1; k <= n; k++) {
          const t = k / n, u = 1 - t;
          at(u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * ex,
             u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * ey);
        }
        lastControl = { x: x2, y: y2, cubic: true };
        x = ex; y = ey;
        break;
      }
      case "Q":
      case "T": {
        let x1, y1;
        if (command.toUpperCase() === "Q") { x1 = ox + number(); y1 = oy + number(); }
        else if (lastControl && !lastControl.cubic) { x1 = 2 * x - lastControl.x; y1 = 2 * y - lastControl.y; }
        else { x1 = x; y1 = y; }
        const ex = ox + number(), ey = oy + number();
        const n = steps(Math.hypot(x1 - x, y1 - y) + Math.hypot(ex - x1, ey - y1));
        for (let k = 1; k <= n; k++) {
          const t = k / n, u = 1 - t;
          at(u * u * x + 2 * u * t * x1 + t * t * ex, u * u * y + 2 * u * t * y1 + t * t * ey);
        }
        lastControl = { x: x1, y: y1, cubic: false };
        x = ex; y = ey;
        break;
      }
      case "A": {
        const rx = number(), ry = number(), rotation = number(), large = flag(), sweep = flag();
        const ex = ox + number(), ey = oy + number();
        for (const [px, py] of arc(x, y, rx, ry, (rotation * Math.PI) / 180, large, sweep, ex, ey)) at(px, py);
        x = ex; y = ey;
        lastControl = null;
        break;
      }
      case "Z": {
        if (current) {
          const [fx, fy] = current.points[0];
          if (Math.hypot(fx - x, fy - y) > 1e-6) current.points.push([fx, fy]);
          current.closed = true;
        }
        x = startX; y = startY;
        current = null;
        lastControl = null;
        break;
      }
    }
  }
  return strokes.filter((s) => s.points.length > 1);
}

function arc(x1, y1, rx, ry, phi, large, sweep, x2, y2) {
  if (!rx || !ry) return [[x2, y2]];
  rx = Math.abs(rx); ry = Math.abs(ry);
  const c = Math.cos(phi), s = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = c * dx + s * dy, yp = -s * dx + c * dy;
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
  const numerator = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const denominator = rx * rx * yp * yp + ry * ry * xp * xp;
  let co = Math.sqrt(Math.max(0, numerator / denominator));
  if (large === sweep) co = -co;
  const cxp = (co * rx * yp) / ry, cyp = (-co * ry * xp) / rx;
  const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
  const angle = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = angle(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = angle((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const n = Math.max(6, Math.ceil((Math.abs(dt) * Math.max(rx, ry)) / 0.3));
  const points = [];
  for (let k = 1; k <= n; k++) {
    const t = t1 + (dt * k) / n;
    points.push([cx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, cy + rx * Math.cos(t) * s + ry * Math.sin(t) * c]);
  }
  return points;
}

function ellipsePoints(cx, cy, rx, ry, start) {
  const n = Math.max(24, Math.ceil((2 * Math.PI * Math.max(rx, ry)) / 0.3));
  const points = [];
  for (let k = 0; k <= n; k++) {
    const t = start + (2 * Math.PI * k) / n;
    points.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  return points;
}

function roundedRect(x, y, w, h, rx, ry) {
  rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
  if (!rx || !ry) return `M${x} ${y}h${w}v${h}h${-w}Z`;
  return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}` +
    `h${-(w - 2 * rx)}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${-(h - 2 * ry)}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`;
}

// Reads a skeleton and returns its viewBox and a list of marks: strokes and blobs.
function readSkeleton(svg) {
  const rootMatch = svg.match(/<svg\b([^>]*)>/);
  if (!rootMatch) throw new Error("No <svg> element.");
  const root = attrs(rootMatch[1]);
  const viewBox = root.viewBox ?? "0 0 24 24";
  const rootWidth = num(root["stroke-width"], 1.4);
  const marks = [];
  const elements = svg.matchAll(/<(path|line|polyline|polygon|rect|circle|ellipse)\b([^>]*?)\/?>/g);
  for (const [, tag, text] of elements) {
    const a = attrs(text);
    const filled = painted(a.fill) && a["fill-opacity"] !== "0";
    const base = { width: num(a["stroke-width"], rootWidth), seed: a["data-seed"] ?? "", vary: num(a["data-vary"], 1), overshoot: a["data-overshoot"] !== "0" };
    let d;
    switch (tag) {
      case "path": d = a.d; break;
      case "line": d = `M${num(a.x1)} ${num(a.y1)}L${num(a.x2)} ${num(a.y2)}`; break;
      case "polyline":
      case "polygon": {
        const values = (a.points ?? "").trim().split(/[\s,]+/).map(Number);
        d = "M" + values.join(" ") + (tag === "polygon" ? "Z" : "");
        break;
      }
      case "rect": {
        const rx = num(a.rx, num(a.ry)), ry = num(a.ry, rx);
        d = roundedRect(num(a.x), num(a.y), num(a.width), num(a.height), rx, ry);
        break;
      }
      case "circle":
      case "ellipse": {
        const cx = num(a.cx), cy = num(a.cy);
        const rx = tag === "circle" ? num(a.r) : num(a.rx), ry = tag === "circle" ? num(a.r) : num(a.ry);
        marks.push({ ...base, kind: filled ? "blob" : "ring", cx, cy, rx, ry });
        continue;
      }
    }
    for (const stroke of parsePath(d)) marks.push({ ...base, kind: filled ? "fill" : "stroke", ...stroke });
  }
  return { viewBox, marks };
}

// ---------------------------------------------------------------- geometry helpers

const lengthOf = (points) => points.slice(1).reduce((sum, p, k) => sum + Math.hypot(p[0] - points[k][0], p[1] - points[k][1]), 0);

function dedupe(points) {
  const out = [points[0]];
  for (const p of points.slice(1)) {
    const q = out[out.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3) out.push(p);
  }
  return out;
}

// The part of a polyline between arc lengths a and b.
function slice(points, a, b) {
  const out = [];
  let s = 0;
  for (let k = 1; k < points.length; k++) {
    const [x0, y0] = points[k - 1], [x1, y1] = points[k];
    const len = Math.hypot(x1 - x0, y1 - y0);
    const lerp = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    if (s + len >= a && s <= b) {
      if (out.length === 0) out.push(lerp(Math.max(0, (a - s) / len)));
      if (s + len <= b) out.push([x1, y1]);
      else { out.push(lerp((b - s) / len)); break; }
    }
    s += len;
  }
  return dedupe(out);
}

// Samples a polyline every `step`, keeping every original vertex so corners stay sharp. Each sample
// carries its arc length and a normal (mitred at corners).
function sample(points, step) {
  const samples = [];
  const dirs = points.slice(1).map((p, k) => {
    const dx = p[0] - points[k][0], dy = p[1] - points[k][1], len = Math.hypot(dx, dy);
    return [dx / len, dy / len, len];
  });
  let s = 0;
  for (let k = 0; k < points.length; k++) {
    const din = dirs[k - 1] ?? dirs[k], dout = dirs[k] ?? dirs[k - 1];
    let tx = din[0] + dout[0], ty = din[1] + dout[1];
    let tl = Math.hypot(tx, ty);
    if (tl < 1e-6) { tx = dout[0]; ty = dout[1]; tl = 1; }
    tx /= tl; ty /= tl;
    const miter = Math.min(2, 1 / Math.max(0.5, tx * din[0] + ty * din[1]));
    samples.push({ x: points[k][0], y: points[k][1], nx: -ty * miter, ny: tx * miter, s });
    if (k === points.length - 1) break;
    const [dx, dy, len] = dirs[k];
    const n = Math.floor(len / step);
    for (let j = 1; j < n; j++) {
      const d = (len * j) / n;
      samples.push({ x: points[k][0] + dx * d, y: points[k][1] + dy * d, nx: -dy, ny: dx, s: s + d });
    }
    s += len;
  }
  return samples;
}

const f = (v) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
};
const toPath = (outline) => "M" + outline.map(([x, y]) => `${f(x)} ${f(y)}`).join("L") + "Z";

// ---------------------------------------------------------------- the brush

function brushStroke(points, closed, width, random, overshoot, vary) {
  points = dedupe(points);
  if (points.length < 2) return null;
  const total = lengthOf(points);

  if (closed) {
    // Start somewhere along the outline, go round once and a little past the start, the way a hand
    // closes a loop: the overlap reads as one darker spot.
    const doubled = [...points, ...points.slice(1)];
    const start = random() * total;
    points = slice(doubled, start, start + total * (1.04 + random() * 0.05));
  } else if (overshoot) {
    // Open strokes run a touch past where they were aimed.
    const extend = (from, to, amount) => {
      const dx = from[0] - to[0], dy = from[1] - to[1], len = Math.hypot(dx, dy);
      return [from[0] + (dx / len) * amount, from[1] + (dy / len) * amount];
    };
    points = [...points];
    points[0] = extend(points[0], points[1], random() * 0.25 * rough);
    const last = points.length - 1;
    points[last] = extend(points[last], points[last - 1], random() * 0.4 * rough);
  }

  const samples = sample(points, 0.22);
  const length = samples[samples.length - 1].s;
  const slow = noise(random), wobble = noise(random), left = noise(random), right = noise(random);
  const leftFine = noise(random), rightFine = noise(random);
  // One stretch pressed harder than the rest: a plateau with soft ends that thickens mostly one
  // side of the stroke, as a tilted brush does. Short strokes get less of every variation, or they
  // turn into blobs.
  const scale = Math.min(1, length / 6);
  const heavyFrom = random() * length * 0.5, heavyTo = heavyFrom + length * (0.3 + random() * 0.4);
  const heavy = random() < 0.85 ? (0.5 + random() * 0.6) * scale * vary : 0;
  const heavyLeft = random() < 0.5 ? 1 : 0.25, heavyRight = 1.25 - heavyLeft;
  const ramp = Math.max(0.4, length * 0.08);
  const soft = (v) => 1 / (1 + Math.exp(-v / ramp));
  const tailFade = 0.35 + random() * 0.25;

  const half = (s, t) => {
    let w = width / 2;
    w *= 1 + vary * (scale * 0.3 * slow(s / 2.5 + 7) - 0.16);
    w *= 1 + 0.12 * vary * Math.exp(-s / 0.4); // ink pooled where the brush touched down
    if (t > 0.75) w *= Math.max(0.15, 1 - (1 - tailFade) * scale * vary * ((t - 0.75) / 0.25)); // lifting off
    return w;
  };
  const press = (s) => heavy * soft(s - heavyFrom) * soft(heavyTo - s);
  // Dry-brush edges: a slow waver, then grain and the odd bristle that missed the paper, both
  // mostly toward the tail where the brush runs dry.
  const edge = (coarse, fine, s, t) => {
    const dry = t * t;
    const nick = random() < 0.01 + 0.08 * dry ? 0.12 + random() * 0.2 : 0;
    return Math.max(0.4, 1 + rough * (0.08 * coarse(s / 1.1) + (0.03 + 0.09 * dry) * fine(s / 0.13) - nick));
  };

  const leftSide = [], rightSide = [];
  let startCap, endCap;
  for (const p of samples) {
    const t = length ? p.s / length : 0;
    const w = half(p.s, t);
    const shift = rough * 0.1 * width * wobble(p.s / 4 + 3);
    const cx = p.x + p.nx * shift, cy = p.y + p.ny * shift;
    const extra = press(p.s);
    const wl = w * (1 + extra * heavyLeft) * edge(left, leftFine, p.s, t);
    const wr = w * (1 + extra * heavyRight) * edge(right, rightFine, p.s, t);
    leftSide.push([cx + p.nx * wl, cy + p.ny * wl]);
    rightSide.push([cx - p.nx * wr, cy - p.ny * wr]);
    if (p === samples[0]) startCap = { x: cx, y: cy, w, nx: p.nx, ny: p.ny };
    endCap = { x: cx, y: cy, w, nx: p.nx, ny: p.ny };
  }

  // Caps: a blunt, slightly squared round where the brush touched down; a smaller, rougher one at
  // the tail where it lifted.
  const capPoints = (end, dirSign, size, squareness) => {
    // dirSign = +1 caps the far end (bulging forward), -1 the near end (bulging backward).
    const nl = Math.hypot(end.nx, end.ny);
    const ux = end.nx / nl, uy = end.ny / nl; // unit normal (to the left side)
    const tx = uy, ty = -ux; // unit tangent along the stroke
    const out = [];
    for (let k = 1; k < 8; k++) {
      const a = (Math.PI * k) / 8; // sweep from the left side round to the right side
      const along = Math.pow(Math.sin(a), 1 / squareness);
      const across = Math.cos(a);
      const r = end.w * (1 + rough * 0.14 * (random() * 2 - 1));
      out.push([
        end.x + ux * across * r * dirSign + tx * along * r * size * dirSign,
        end.y + uy * across * r * dirSign + ty * along * r * size * dirSign,
      ]);
    }
    return out;
  };

  // Outline: left edge forward, round the tail, right edge back, round the start.
  const tailCap = capPoints(endCap, 1, 0.45 + random() * 0.35, 1.4);
  const headCap = capPoints(startCap, -1, 0.7, 2.2);
  return [...leftSide, ...tailCap, ...rightSide.reverse(), ...headCap];
}

// A solid dab of ink: the outline of a filled shape, pushed in and out a little.
function blob(points, random, cx, cy) {
  const n1 = noise(random), n2 = noise(random);
  const total = lengthOf(points);
  let s = 0;
  return dedupe(points).map((p, k, all) => {
    if (k) s += Math.hypot(p[0] - all[k - 1][0], p[1] - all[k - 1][1]);
    const dx = p[0] - cx, dy = p[1] - cy, len = Math.hypot(dx, dy) || 1;
    const push = rough * (0.12 * n1((s / total) * 6) + 0.06 * n2(s / 0.3));
    return [p[0] + (dx / len) * push, p[1] + (dy / len) * push];
  });
}

function brushify(svg, name) {
  const { viewBox, marks } = readSkeleton(svg);
  const paths = marks.map((mark, index) => {
    const random = rng(`${name}|${globalSeed}|${index}|${mark.seed}`);
    const width = mark.width * weight;
    const vary = globalVary * mark.vary;
    if (mark.kind === "ring") {
      const ring = ellipsePoints(mark.cx, mark.cy, mark.rx, mark.ry, random() * Math.PI * 2);
      return brushStroke(ring, true, width, random, false, vary);
    }
    if (mark.kind === "blob") {
      return blob(ellipsePoints(mark.cx, mark.cy, mark.rx, mark.ry, 0), random, mark.cx, mark.cy);
    }
    if (mark.kind === "fill") {
      const xs = mark.points.map((p) => p[0]), ys = mark.points.map((p) => p[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      return blob(mark.points, random, cx, cy);
    }
    return brushStroke(mark.points, mark.closed, width, random, mark.overshoot, vary);
  });
  const body = paths.filter(Boolean).map((outline) => `  <path d="${toPath(outline)}"/>`).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="currentColor">\n${body}\n</svg>\n`;
}

// ---------------------------------------------------------------- files

const files = [];
for (const input of args) {
  const entry = path.resolve(input);
  if ((await stat(entry)).isDirectory()) {
    for (const name of (await readdir(entry)).sort()) if (name.endsWith(".svg")) files.push(path.join(entry, name));
  } else files.push(entry);
}
if (files.length === 0) throw new Error("No .svg files found.");
await mkdir(path.resolve(outDir), { recursive: true });
for (const file of files) {
  const name = path.basename(file);
  const target = path.join(path.resolve(outDir), name);
  if (target === file) throw new Error(`Refusing to overwrite the skeleton ${file}: pick a different --out.`);
  await writeFile(target, brushify(await readFile(file, "utf8"), name.replace(/\.svg$/, "")));
}
console.log(`${files.length} icon${files.length === 1 ? "" : "s"} → ${path.resolve(outDir)}`);
