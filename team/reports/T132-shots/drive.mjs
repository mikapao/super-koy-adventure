// T132 headless drive (CHROME=... TMPDIR=/tmp/ska node team/reports/T132-shots/drive.mjs)
// Snow Mountain sled: (1) a bump into the first obstacle -> hearts 3 -> 2; (2) after the blink, a missed ramp at pit 1 -> one more heart
// (2 -> 1), the sled comes back on the lane. The bot steers through D.setBotInput (the real rideStep / damagePlayer path).
// Writes drive.json + shots here; deletes its Chrome profile.
import { open, sleep } from "../T126-shots/lib.mjs";
import { readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { createRide, padPoint } from "../../../src/logic/sled.js";
const OUT = "team/reports/T132-shots";
const st = assembleStage(JSON.parse(readFileSync("public/stages/snow.json", "utf8"))), def = st.sled;
const cleanup = () => { for (const d of readdirSync(process.env.TMPDIR)) if (d.startsWith("t126-t132-")) rmSync(`${process.env.TMPDIR}/${d}`, { recursive: true, force: true }); };
const out = { log: [] };
const b = await open("t132-sled");
const { ev, D } = b;
const sled = () => ev(`(() => { const s = ${D}.sled(); if (!s) return null; const { def, ...rest } = s; return rest; })()`);
const until = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(30); } return null; };
const note = (m, s) => { const line = `${m}: hearts ${s.hearts}, s=${s.s}, lat=${s.lat}, bumps ${s.bumps}, pitfalls ${s.pitfalls}, fall ${s.fall}`; out.log.push(line); console.log(line); };
try {
  await b.nav("http://localhost:5180/?stage=snow&stats&dev&cp=2");
  await b.waitPlay();
  // the bot holds the sled on a target lateral (window.__lat)
  await ev(`(() => { window.__lat = 0; ${D}.setBotInput((inp) => { const s = ${D}.sled(); if (!s || s.phase !== 'riding') return inp; return { ...inp, x: Math.max(-1, Math.min(1, (window.__lat - s.lat) * 2)), jumpPressed: false }; }); return true; })()`);
  // pad: teleport next to the waiting sled, then start the ride
  const p0 = padPoint(createRide(def));
  await ev(`${D}.teleport(${p0.x}, ${p0.y + 0.6}, ${p0.z})`);
  await sleep(800);
  await ev(`${D}.sledStart()`);
  await sleep(300);
  let s = await sled(); note("ride start", s);
  out.heartsStart = s.hearts;
  // 1) bump: the first obstacle, aimed straight at it
  const o = def.obstacles[0];
  await ev(`window.__lat = ${o.lat}; ${D}.sledTo(${o.s - 14})`);
  s = await until(async () => { const q = await sled(); return q && q.bumps > 0 ? q : null; }, 10000);
  note(`bump ${o.kind} at s=${o.s.toFixed(1)}`, s);
  await sleep(150); await b.shot(`${OUT}/1-bump-blink.png`);
  out.bump = { kind: o.kind, heartsAfter: s.hearts, hud: await ev("document.querySelectorAll('.heart:not(.empty)').length") };
  await sleep(2200); // past the 1.5 s blink
  // 2) pit fall: pit 1, outside its ramp
  const pit = def.pits[0], side = pit.ramp.lat1 + 0.5 <= def.width / 2 - 1 ? pit.ramp.lat1 + 0.5 : pit.ramp.lat0 - 0.5;
  await ev(`window.__lat = ${side}; ${D}.sledTo(${pit.ramp.s0 - 18})`);
  const h1 = (await sled()).hearts;
  s = await until(async () => { const q = await sled(); return q && q.fall ? q : null; }, 10000);
  note(`pitfall at pit s=${pit.s0.toFixed(1)} (hearts before ${h1})`, s);
  await sleep(200); await b.shot(`${OUT}/2-pitfall.png`);
  s = await until(async () => { const q = await sled(); return q && !q.fall && q.s < pit.ramp.s0 - 15 ? q : null; }, 8000);
  note("back on the lane", s);
  await sleep(300); await b.shot(`${OUT}/3-back-on-the-lane.png`);
  out.pit = { heartsBefore: h1, heartsAfter: s.hearts, phase: s.phase, hud: await ev("document.querySelectorAll('.heart:not(.empty)').length") };
  out.compilesAfterPlay = await b.compiles();
  out.errors = b.logs.slice(0, 20);
} finally {
  b.close();
  writeFileSync(`${OUT}/drive.json`, JSON.stringify(out, null, 1));
  await sleep(500);
  cleanup();
}
console.log(JSON.stringify(out, null, 1));
