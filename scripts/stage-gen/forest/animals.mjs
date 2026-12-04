// T32b: place the forest animals beside the path (stage `animals`), standing on the real ground/knolls.
const P = "file:///E:/Dev/project-hq/super-koy-adventure/";
const { assembleStage } = await import(P + "src/world/assemble.js");
const { scatterDecor, pathTest } = await import(P + "src/world/decor/scatter.js");
const { createGroundField } = await import(P + "src/world/decor/ground.js");
const { closestOnRail } = await import(P + "src/logic/rail.js");
const { mulberry32, placeAnimals } = await import(P + "src/logic/animals.js");

const r2 = (v) => Math.round(v * 100) / 100;

// Per segment wish list.
const PER_SEG = [["bunny", 3], ["fawn", 1], ["owl", 2], ["butterfly", 2], ["firefly", 1]];

export function makeAnimals(json) {
  const st = assembleStage(json);
  const rail = st.rail.map((p) => [p.x, p.y || 0, p.z]);
  const solid = st.pieces.filter((p) => !p.barrier && !p.seam);
  const onPath = pathTest(rail, solid);
  const field = createGroundField({ rail, pieces: st.pieces, killY: st.killY });
  const decor = json.decor || {};
  const { items } = scatterDecor({ rail, pieces: st.pieces, seed: decor.seed ?? 1, density: decor.density ?? 1, stageId: st.id });
  const trees = items.filter((i) => i.kind === "tree");
  const knolls = items.filter((i) => i.kind === "knoll");
  const flowers = items.filter((i) => i.kind === "flower");
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][2] - rail[i - 1][2]));
  const total = cum[cum.length - 1];
  const at = (t) => {
    let i = 1; while (i < rail.length - 1 && cum[i] < t) i++;
    const a = rail[i - 1], b = rail[i], L = cum[i] - cum[i - 1] || 1, u = Math.max(0, Math.min(1, (t - cum[i - 1]) / L));
    const dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L;
    return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, z: a[2] + (b[2] - a[2]) * u, rx: dz, rz: -dx };
  };
  const cpT = st.checkpoints.map((c) => closestOnRail(rail, c).t);
  const bounds = [0, ...cpT, total];
  const placed = [];

  // Ground under (x, z): knoll top when well inside a knoll, forest floor otherwise; null when unusable.
  function standAt(x, z) {
    for (const k of knolls) {
      const d = Math.hypot(x - k.x, z - k.z);
      if (d < k.r * 0.6) return { y: k.y, knoll: k };
      if (d < k.r + 0.4) return null; // on a knoll's slope
    }
    const g = field.height(x, z);
    if (!g || g.kind === "ravine") return null;
    for (const [ox, oz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) {
      const q = field.height(x + ox, z + oz);
      if (!q || q.kind === "ravine") return null;
    }
    return { y: g.h };
  }
  function ok(kind, x, z) {
    if (onPath(x, z, 5.5, kind === "owl" ? 2 : 2.5)) return false;      // well off the path, side paths and clearings
    if (!onPath(x, z, 14, 9)) return false;                              // but still beside it (seen from the path)
    for (const t of trees) if (Math.hypot(x - t.x, z - t.z) < 1.3 * t.scale + 0.6) return false;
    for (const a of placed) if (Math.hypot(x - a.x, z - a.z) < (a.kind === kind ? 10 : 5)) return false;
    for (const e of st.enemies) if (Math.hypot(x - e.x, z - e.z) < 4) return false;
    return true;
  }
  function tryPlace(kind, seg, rng) {
    const t0 = bounds[seg] + 30, t1 = bounds[seg + 1] - 30;
    for (let tries = 0; tries < 4000; tries++) {
      // spread the kind's members over the segment: pick a slot window
      const t = t0 + rng() * (t1 - t0);
      const p = at(t), side = rng() < 0.5 ? -1 : 1;
      let x, z;
      if (kind === "bunny" && tries < 2500) { // a glade knoll with flowers
        const cands = knolls.filter((k) => Math.abs(k.t - t) < 40 && flowers.some((f) => Math.hypot(f.x - k.x, f.z - k.z) < k.r));
        if (!cands.length) continue;
        const k = cands[Math.floor(rng() * cands.length)];
        x = k.x + (rng() - 0.5) * k.r * 0.6; z = k.z + (rng() - 0.5) * k.r * 0.6;
      } else if (kind === "butterfly" && tries < 2500) { // over a flower patch
        const cands = flowers.filter((f) => Math.abs(f.t - t) < 40);
        if (!cands.length) continue;
        const f = cands[Math.floor(rng() * cands.length)];
        x = f.x + (rng() - 0.5); z = f.z + (rng() - 0.5);
      } else if ((kind === "owl" || kind === "firefly") && tries < 2500) { // next to a tree, in the shade
        const cands = trees.filter((tr) => Math.abs(tr.t - t) < 40 && !tr.deep);
        if (!cands.length) continue;
        const tr = cands[Math.floor(rng() * cands.length)];
        const a = rng() * Math.PI * 2, d = 1.3 * tr.scale + 0.8 + rng() * 1.5;
        x = tr.x + Math.cos(a) * d; z = tr.z + Math.sin(a) * d;
      } else {
        const lat = 7 + rng() * 6;
        x = p.x + p.rx * side * lat; z = p.z + p.rz * side * lat;
      }
      if (!ok(kind, x, z)) continue;
      const s = standAt(x, z);
      if (!s) continue;
      const near = closestOnRail(rail, { x, y: 0, z });
      if (near.t < t0 || near.t > t1) continue;
      if (s.y < near.point.y - 4 || s.y > near.point.y + 0.3) continue;
      // keep same-kind members apart along the rail too (spread over the segment)
      if (placed.some((a) => a.kind === kind && a.seg === seg && Math.abs(a.t - near.t) < (t1 - t0) / 5)) continue;
      const yaw = Math.atan2(near.point.x - x, near.point.z - z) + (rng() - 0.5) * 0.8; // roughly facing the path
      const def = { kind, x: r2(x), z: r2(z), y: r2(s.y), yaw: r2(yaw) };
      if (kind === "firefly") def.count = 6;
      placed.push({ ...def, seg, t: near.t });
      return true;
    }
    return false;
  }
  const misses = [];
  for (let seg = 0; seg < bounds.length - 1; seg++) {
    const rng = mulberry32(101 + seg * 31);
    for (const [kind, n] of PER_SEG) for (let i = 0; i < n; i++) if (!tryPlace(kind, seg, rng)) misses.push(`${kind}@${seg}`);
  }
  placed.sort((a, b) => a.t - b.t);
  const defs = placed.map(({ seg, t, ...d }) => d);
  const kept = placeAnimals(defs, { rail, pieces: st.pieces });
  return { defs, misses, kept: kept.length, segs: placed.map((a) => a.seg) };
}
