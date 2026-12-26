// T158c: the silhouette fit tool for Magic Puppupping. Compares the 8 view silhouettes of the owner's sheet (team/art/puppupping-ref.jpg)
// with our model's (src/actors/boss/puppuppingGeo.js, props "none", the sheet's A-pose) in the same orthographic views at the same scale.
//
// 1. The sheet: decoded once with PIL (python3) to a PPM; the metric lines (0.0 / 1.0 / 2.0 / 2.5 m, the dashed 2.15 m line) are found by
//    their grey rows and painted out (each line pixel that is neutral grey takes the colour of the rows above / below it); the labels lie
//    outside the view cells and the wand callout outside the columns. Each pixel gets an alpha (0 = the off-white paper, 1 = the drawing:
//    its colour distance from the paper over its most different neighbour's, so the edge is found to a fraction of a pixel); the alpha is
//    sampled bilinearly at 4 x 4 points per pixel and cut at 0.5; holes are filled (catchlights, white eyes) and only the biggest blob of
//    each cell is kept.
// 2. Registration: the metric rows are fitted by least squares (y_px = a - b * metres) per sheet row, so both silhouettes are in metres.
//    The model is built in "sheet metres" (puppuppingGeo: scaled x scale so the buns' top is 2.15 m), so it is compared at 1 / scale
//    (the drawing reaches 2.49 on its own grid). The sheet does not mark x = 0: each view's horizontal offset is searched (+-12 px) for the
//    best overlap and reported.
// 3. Our model: every triangle projected (view yaw as the T158 viewer's holder.rotation.y; Babylon left-handed: screen right = -x') and
//    rasterised at the same 4 x 4 sub-pixel grid.
// 4. Scores per view: IoU = |ours and sheet| / |ours or sheet| for the whole body and for the head + hair + buns + bangs (the part above the
//    collar: y > HEAD_CUT sheet metres). Overlays: grey = both, red = ours sticks out, green = ours is missing (over a faint copy of the sheet).
//
// usage: node fit.mjs [--label NAME] [--out DIR] [--geo path/to/puppuppingGeo.js] [--no-png]
//   writes DIR/fit-<view>.png (overlays), DIR/scores-<label>.json, and appends { label, date, views } to DIR/scores.json (the pass log).
// Pure Node + python3/PIL for the jpg decode; no browser.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deflateSync, crc32 } from "node:zlib";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../../..");
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const label = opt("--label", "now"), outDir = resolve(opt("--out", join(here, ".."))), geoPath = resolve(opt("--geo", join(repo, "src/actors/boss/puppuppingGeo.js")));
const writePng = !args.includes("--no-png"), quiet = args.includes("--quiet");
export const SS = +(process.env.FIT_SS || 4); // sub-samples per sheet pixel and axis
export const HEAD_CUT = 0.93; // sheet metres: the head region is above this (the chin / the collar's top edge)
// the sheet's view cells: [view, yaw (the viewer's holder.rotation.y), column centre px (T158), x0, x1, y0, y1 px]
const PI = Math.PI;
export const VIEWS = [
  ["front", 0, 214, 88, 344, 92, 356], ["q45", -PI / 4, 475, 344, 590, 92, 356], ["right", -PI / 2, 705, 590, 824, 92, 356], ["q135", -3 * PI / 4, 943, 824, 1085, 92, 356],
  ["back", PI, 214, 88, 344, 393, 657], ["q225", 3 * PI / 4, 466, 344, 590, 393, 657], ["left", PI / 2, 704, 590, 824, 393, 657], ["q315", PI / 4, 936, 824, 1085, 393, 657],
];

// ---------------------------------------------------------------- the sheet ----------------------------------------------------------------
function loadSheet() {
  const ppm = join(tmpdir(), "t158c-sheet.ppm");
  if (!existsSync(ppm)) execFileSync("python3", ["-I", "-c", `from PIL import Image; Image.open(${JSON.stringify(join(repo, "team/art/puppupping-ref.jpg"))}).convert("RGB").save(${JSON.stringify(ppm)})`]);
  const b = readFileSync(ppm);
  let p = 0; const tok = () => { while (b[p] === 0x20 || b[p] === 0x0a || b[p] === 0x0d || b[p] === 0x09) p++; let s = ""; while (b[p] > 0x20) s += String.fromCharCode(b[p++]); return s; };
  if (tok() !== "P6") throw new Error("not a P6 ppm");
  const w = +tok(), h = +tok(); tok(); p++;
  return { w, h, rgb: b.subarray(p, p + w * h * 3) };
}
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
export function sheetMasks() {
  const S = loadSheet(), { w, h } = S, rgb = Float32Array.from(S.rgb);
  const at = (x, y) => (y * w + x) * 3;
  // the paper colour: the median of a clean patch
  const bg = [0, 1, 2].map((k) => { const v = []; for (let y = 200; y < 230; y++) for (let x = 600; x < 640; x++) v.push(rgb[at(x, y) + k]); v.sort((a, b) => a - b); return v[v.length >> 1]; });
  // metric line rows: in the free strip between the FRONT and FRONT-RIGHT views and left of the FRONT view, most pixels are neutral grey
  const lineRows = [];
  for (let y = 0; y < h; y++) {
    let n = 0, k = 0;
    for (const [x0, x1] of [[95, 110], [322, 330], [583, 596], [812, 830], [1060, 1080]]) for (let x = x0; x < x1; x++) { const i = at(x, y), c = Math.max(rgb[i], rgb[i + 1], rgb[i + 2]) - Math.min(rgb[i], rgb[i + 1], rgb[i + 2]), L = lum(rgb[i], rgb[i + 1], rgb[i + 2]); k++; if (c < 14 && L < bg[1] - 9) n++; }
    if (n / k > 0.3) lineRows.push(y);
  }
  // paint the lines out: neutral grey pixels on a line row take the colour of the nearest clean rows above and below
  const isLine = new Set(lineRows);
  for (const y of lineRows) {
    let ya = y - 1; while (isLine.has(ya)) ya--; let yb = y + 1; while (isLine.has(yb)) yb++;
    const t = (y - ya) / (yb - ya);
    for (let x = 0; x < w; x++) {
      const i = at(x, y), c = Math.max(rgb[i], rgb[i + 1], rgb[i + 2]) - Math.min(rgb[i], rgb[i + 1], rgb[i + 2]);
      if (c > 16) continue; // a coloured pixel on the line row is the drawing (drawn over the line)
      const ia = at(x, ya), ib = at(x, yb);
      const ca = rgb.subarray(ia, ia + 3), cb = rgb.subarray(ib, ib + 3);
      // inside dark drawing (charcoal legs) both neighbours are dark: keep the interpolation; on paper both are paper
      for (let k = 0; k < 3; k++) rgb[i + k] = ca[k] * (1 - t) + cb[k] * t;
    }
  }
  // the metric fit per sheet row (top, bottom): the line groups' centre rows -> metres
  const groups = []; for (const y of lineRows) { const g = groups[groups.length - 1]; if (g && y - g[g.length - 1] <= 1) g.push(y); else groups.push([y]); }
  const centres = groups.map((g) => g.reduce((s, v) => s + v, 0) / g.length);
  const fitRow = (lo, hi) => {
    const cs = centres.filter((c) => c > lo && c < hi);
    // expect 5 lines: 2.5, 2.15 (dashed), 2.0, 1.0, 0.0 from the top
    if (cs.length !== 5) throw new Error(`metric lines between ${lo} and ${hi}: ${cs.map((c) => c.toFixed(1))}`);
    const m = [2.5, 2.15, 2.0, 1.0, 0.0], n = m.length, sx = m.reduce((a, b) => a + b, 0), sy = cs.reduce((a, b) => a + b, 0), sxx = m.reduce((a, b) => a + b * b, 0), sxy = m.reduce((a, b, i) => a + b * cs[i], 0);
    const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx), icpt = (sy - slope * sx) / n;
    const resid = cs.map((c, i) => +(c - (icpt + slope * m[i])).toFixed(2));
    return { ground: icpt, pxm: -slope, lines: cs.map((c) => +c.toFixed(1)), resid };
  };
  const metric = { top: fitRow(90, 370), bottom: fitRow(390, 670), bg, lineRows };
  // alpha per pixel: 0 on the paper .. 1 on the drawing
  const dist = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = at(x, y); dist[y * w + x] = Math.hypot(rgb[i] - bg[0], rgb[i + 1] - bg[1], rgb[i + 2] - bg[2]); }
  const alpha = new Float32Array(w * h);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const d = dist[y * w + x];
    if (d < 9) { alpha[y * w + x] = 0; continue; } // paper (JPEG noise)
    let touchesPaper = false, dq = d;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (dist[(y + j) * w + x + i] < 9) touchesPaper = true;
    if (!touchesPaper) { alpha[y * w + x] = 1; continue; }
    // an edge pixel: its colour is part paper, part the drawing next to it (the most different neighbour within 2 px, away from the paper)
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) dq = Math.max(dq, dist[(y + j) * w + x + i]);
    alpha[y * w + x] = Math.min(1, d / Math.max(dq, 30));
  }
  const cells = {};
  for (const [v, , cx, x0, x1, y0, y1] of VIEWS) {
    const W = (x1 - x0) * SS, H = (y1 - y0) * SS, m = new Uint8Array(W * H);
    const A = (x, y) => alpha[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
    for (let sy = 0; sy < H; sy++) for (let sx = 0; sx < W; sx++) {
      const fx = x0 + (sx + 0.5) / SS - 0.5, fy = y0 + (sy + 0.5) / SS - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const a = A(ix, iy) * (1 - tx) * (1 - ty) + A(ix + 1, iy) * tx * (1 - ty) + A(ix, iy + 1) * (1 - tx) * ty + A(ix + 1, iy + 1) * tx * ty;
      m[sy * W + sx] = a >= 0.5 ? 1 : 0;
    }
    keepBiggest(m, W, H); fillHoles(m, W, H);
    cells[v] = { W, H, x0, y0, cx, m, metric: y0 < 370 ? metric.top : metric.bottom };
  }
  return { cells, metric, rgb, w, h };
}
function keepBiggest(m, W, H) {
  const lab = new Int32Array(W * H), sizes = [0]; let n = 0;
  for (let s = 0; s < W * H; s++) if (m[s] && !lab[s]) {
    n++; let size = 0; const st = [s]; lab[s] = n;
    while (st.length) { const p = st.pop(); size++; const x = p % W, y = (p / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const qx = x + dx, qy = y + dy; if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue; const q = qy * W + qx; if (m[q] && !lab[q]) { lab[q] = n; st.push(q); } } }
    sizes.push(size);
  }
  let best = 1; for (let i = 2; i <= n; i++) if (sizes[i] > sizes[best]) best = i;
  // keep the biggest blob and any blob at least 2 % of it (a part drawn apart, e.g. an arm tip cut by a highlight)
  for (let s = 0; s < W * H; s++) m[s] = lab[s] && (lab[s] === best || sizes[lab[s]] > 0.02 * sizes[best]) ? 1 : 0;
}
function fillHoles(m, W, H) {
  const out = new Uint8Array(W * H), st = [];
  for (let x = 0; x < W; x++) { st.push(x, (H - 1) * W + x); } for (let y = 0; y < H; y++) { st.push(y * W, y * W + W - 1); }
  while (st.length) { const p = st.pop(); if (out[p] || m[p]) continue; out[p] = 1; const x = p % W, y = (p / W) | 0; if (x > 0) st.push(p - 1); if (x < W - 1) st.push(p + 1); if (y > 0) st.push(p - W); if (y < H - 1) st.push(p + W); }
  for (let s = 0; s < W * H; s++) m[s] = out[s] ? 0 : 1;
}

// ---------------------------------------------------------------- our model ----------------------------------------------------------------
// rasterise the body (props "none") of view v into a mask the size of the sheet cell, the model's x = 0 at column px (cx + dx)
export function modelMask(geo, cell, yaw, dx = 0) {
  const { W, H, x0, y0, metric } = cell, m = new Uint8Array(W * H), M = geo.mesh, inv = 1 / geo.scale, c = Math.cos(yaw), s = Math.sin(yaw);
  const ox = (cell.cx + dx - x0) * SS, oy = (metric.ground - y0) * SS, k = metric.pxm * SS * inv;
  const P = (i) => { const x = M.positions[i * 3], y = M.positions[i * 3 + 1], z = M.positions[i * 3 + 2]; return [ox - (x * c + z * s) * k, oy - y * k]; };
  for (let t = 0; t < M.indices.length; t += 3) {
    const a = P(M.indices[t]), b = P(M.indices[t + 1]), d = P(M.indices[t + 2]);
    const area = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]); if (Math.abs(area) < 1e-9) continue;
    const xa = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))), xb = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], d[0])));
    const ya = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))), yb = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], d[1])));
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((b[0] - px) * (d[1] - py) - (d[0] - px) * (b[1] - py)) / area, w1 = ((d[0] - px) * (a[1] - py) - (a[0] - px) * (d[1] - py)) / area;
      if (w0 >= 0 && w1 >= 0 && w0 + w1 <= 1) m[y * W + x] = 1;
    }
  }
  return m;
}
export function iou(a, b, from = 0, to = a.length) { let i = 0, u = 0; for (let s = from; s < to; s++) { if (a[s] && b[s]) i++; if (a[s] || b[s]) u++; } return u ? i / u : 1; }

// ---------------------------------------------------------------- scoring ----------------------------------------------------------------
// the yaw the sheet really draws its 3/4 views at (yawscan.mjs: the yaw where our fitted model matches each drawing best; T158b model:
// 29 / 153 / 209.5 / 329.5 deg, the C2 model: 30 / 151.5 / 209.5 / 330.5 deg, used here): scored as a second column, "drawn"
export const DRAWN = { q45: -30 * PI / 180, q135: -151.5 * PI / 180, q225: -209.5 * PI / 180, q315: -330.5 * PI / 180 };
export function scoreAll(geo, sheet, { search = 12 } = {}) {
  const out = {};
  for (const [v, yaw] of VIEWS) {
    const cell = sheet.cells[v], cut = Math.round((cell.metric.ground - HEAD_CUT * cell.metric.pxm - cell.y0) * SS) * cell.W;
    let best = null;
    const tryDx = (dx) => { const m = modelMask(geo, cell, yaw, dx), whole = iou(m, cell.m); if (!best || whole > best.whole) best = { dx, whole, m }; };
    for (let dx = -search; dx <= search; dx += 1) tryDx(dx); // whole pixels, then quarter pixels (one sub-sample) round the best
    const c0 = best.dx; for (let dx = c0 - 0.75; dx <= c0 + 0.76; dx += 0.25) if (dx !== c0) tryDx(dx);
    const head = iou(best.m, cell.m, 0, cut);
    let red = 0, green = 0, redHead = 0, greenHead = 0;
    for (let s = 0; s < best.m.length; s++) { if (best.m[s] && !cell.m[s]) { red++; if (s < cut) redHead++; } if (!best.m[s] && cell.m[s]) { green++; if (s < cut) greenHead++; } }
    const px2 = SS * SS;
    let drawn = null;
    if (DRAWN[v] !== undefined) { let b2 = null; for (let dx = -search; dx <= search; dx += 0.5) { const m = modelMask(geo, cell, DRAWN[v], dx), s = iou(m, cell.m); if (!b2 || s > b2.s) b2 = { s, m }; } drawn = { whole: +b2.s.toFixed(4), head: +iou(b2.m, cell.m, 0, cut).toFixed(4) }; }
    out[v] = { whole: +best.whole.toFixed(4), head: +head.toFixed(4), dx: best.dx, drawn, redPx: +(red / px2).toFixed(0), greenPx: +(green / px2).toFixed(0), redHeadPx: +(redHead / px2).toFixed(0), greenHeadPx: +(greenHead / px2).toFixed(0), mask: best.m, cut };
  }
  return out;
}
// per-band edge differences (sheet metres): where ours is too wide / narrow (left / right edge per height band) - the fitting guide
export function edgeReport(sc, sheet, bands = [[2.45, 2.3], [2.3, 2.1], [2.1, 1.9], [1.9, 1.7], [1.7, 1.5], [1.5, 1.3], [1.3, 1.1], [1.1, 0.95], [0.95, 0.8], [0.8, 0.65], [0.65, 0.5], [0.5, 0.3], [0.3, 0.1], [0.1, 0.0]]) {
  const rep = {};
  for (const [v] of VIEWS) {
    const cell = sheet.cells[v], { W, metric } = cell, m = sc[v].mask, row = (yM) => Math.round((metric.ground - yM * metric.pxm - cell.y0) * SS);
    const k = 1 / (metric.pxm * SS);
    rep[v] = bands.map(([a, b]) => {
      let dl = 0, dr = 0, n = 0;
      for (let y = row(a); y < row(b); y++) {
        const ext = (mk) => { let l = -1, r = -1; for (let x = 0; x < W; x++) if (mk[y * W + x]) { if (l < 0) l = x; r = x; } return [l, r]; };
        const [sl, sr] = ext(cell.m), [ol, or] = ext(m);
        if (sl < 0 || ol < 0) continue;
        dl += (sl - ol) * k; dr += (or - sr) * k; n++; // positive = ours sticks out on that side (screen left / right)
      }
      return n ? [`${a}-${b}`, +(dl / n).toFixed(3), +(dr / n).toFixed(3)] : [`${a}-${b}`, null, null];
    });
  }
  return rep;
}

// ---------------------------------------------------------------- png ----------------------------------------------------------------
export function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy ? rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3) : raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1); }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td) >>> 0); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
// the overlay at 2 x the sheet's pixels (each output pixel = 2 x 2 sub-samples): grey = both, red = ours only, green = the sheet only
export function overlay(sheet, v, m) {
  const cell = sheet.cells[v], { W, H, x0, y0 } = cell, f = SS / 2, w = W / f, h = H / f, out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let o = 0, sh = 0;
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const s = (y * f + j) * W + x * f + i; o += m[s]; sh += cell.m[s]; }
    const i3 = ((y0 + ((y * f) / SS) | 0) * sheet.w + x0 + ((x * f) / SS | 0)) * 3, src = [sheet.rgb[i3], sheet.rgb[i3 + 1], sheet.rgb[i3 + 2]];
    const faint = src.map((c) => 255 - (255 - c) * 0.35);
    let c = faint;
    const n = f * f;
    if (o && sh) c = [150, 150, 158].map((g, k) => g * 0.55 + faint[k] * 0.45);
    if (o > n / 2 && sh <= n / 2) c = [228, 40, 40];
    if (sh > n / 2 && o <= n / 2) c = [30, 190, 60];
    out[(y * w + x) * 3] = c[0]; out[(y * w + x) * 3 + 1] = c[1]; out[(y * w + x) * 3 + 2] = c[2];
  }
  // the head cut and the metric rows as thin marks at the left edge
  const cutY = Math.round((cell.metric.ground - HEAD_CUT * cell.metric.pxm - y0) * 2);
  for (let x = 0; x < 14; x++) { const i = (cutY * w + x) * 3; out[i] = 40; out[i + 1] = 40; out[i + 2] = 200; }
  return png(w, h, out);
}

// ---------------------------------------------------------------- main ----------------------------------------------------------------
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { puppuppingGeometry } = await import(pathToFileURL(geoPath).href);
  const geo = puppuppingGeometry({ props: "none" });
  const sheet = sheetMasks();
  const sc = scoreAll(geo, sheet);
  mkdirSync(outDir, { recursive: true });
  const views = Object.fromEntries(Object.entries(sc).map(([v, r]) => [v, { whole: r.whole, head: r.head, dx: r.dx, drawn: r.drawn, redPx: r.redPx, greenPx: r.greenPx, redHeadPx: r.redHeadPx, greenHeadPx: r.greenHeadPx }]));
  const minWhole = Math.min(...Object.values(views).map((r) => r.whole)), minHead = Math.min(...Object.values(views).map((r) => r.head));
  const meanWhole = Object.values(views).reduce((s, r) => s + r.whole, 0) / 8, meanHead = Object.values(views).reduce((s, r) => s + r.head, 0) / 8;
  const rec = { label, date: new Date().toISOString(), tris: puppuppingGeometry({}).tris, height: +geo.height.toFixed(4), minWhole, minHead, meanWhole: +meanWhole.toFixed(4), meanHead: +meanHead.toFixed(4), views,
    metric: { top: sheet.metric.top, bottom: sheet.metric.bottom, paper: sheet.metric.bg }, headCut: HEAD_CUT, subsamples: SS };
  const edges = edgeReport(sc, sheet);
  writeFileSync(join(outDir, `scores-${label}.json`), JSON.stringify({ ...rec, edges }, null, 1));
  const logF = join(outDir, "scores.json"), log = existsSync(logF) ? JSON.parse(readFileSync(logF, "utf8")) : [];
  const keep = log.filter((r) => r.label !== label); keep.push(rec); writeFileSync(logF, JSON.stringify(keep, null, 1));
  if (writePng) for (const [v] of VIEWS) writeFileSync(join(outDir, `fit-${v}.png`), overlay(sheet, v, sc[v].mask));
  console.log(`${label}: tris ${rec.tris}, height ${rec.height}  whole min ${minWhole.toFixed(4)} mean ${meanWhole.toFixed(4)}  head min ${minHead.toFixed(4)} mean ${meanHead.toFixed(4)}`);
  for (const [v, r] of Object.entries(views)) console.log(`  ${v.padEnd(6)} whole ${r.whole.toFixed(4)} head ${r.head.toFixed(4)} dx ${String(r.dx).padStart(6)} red ${r.redPx} green ${r.greenPx} (head red ${r.redHeadPx} green ${r.greenHeadPx})${r.drawn ? `  | at the drawn yaw: whole ${r.drawn.whole.toFixed(4)} head ${r.drawn.head.toFixed(4)}` : ""}`);
  if (!quiet) for (const [v, rows] of Object.entries(edges)) console.log(`  ${v.padEnd(6)} edges (screen-left, screen-right; + = ours out, sheet m): ${rows.map(([b, l, r]) => `${b}:${l},${r}`).join("  ")}`);
}
