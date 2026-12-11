// T126 item 1: Mikoy's blob shadow on the village paths. Teleports her onto the south road (the owner's shot), the plaza ring, the east
// path, the hall path, the path to the (closed) north gate, the bridge crest, the clearing and plain snow; logs the disc height / alpha and the path height
// under her, and shoots the first three. CHROME=... TMPDIR=/tmp/ska node team/reports/T126-shots/drive-shadow.mjs [high|low] [before|after]
import { open, sleep } from "./lib.mjs";
import { writeFileSync } from "node:fs";
const GFX = process.argv[2] || "high", WHEN = process.argv[3] || "after", TAG = (GFX === "high" ? "" : "-low"), OUT = "team/reports/T126-shots";
const b = await open("shadow-" + GFX + WHEN);
const { ev, D } = b;
const spots = [["south-road", 0, -18.9, 0.035], ["plaza-ring", -2.5, -11.2, 0.03], ["east-path", 10.8, -6.3, 0.055], ["hall-path", -0.9, -2.5, 0.04], ["north-gate-path", 0, 30, null], ["bridge-crest", null, null, null], ["clearing", 2, -50, 0], ["plain-snow", -5, -20, 0]];
const out = { gfx: GFX, when: WHEN, spots: [] };
try {
  await b.nav(`http://localhost:5180/?stage=village&stats&gfx=${GFX}`);
  await ev(`(document.querySelector('.tap, .tap-to-play, button.tap') || document.body).click()`);
  await b.waitPlay();
  const fs = await ev(`${D}.fish()`);
  for (const [name, x0, z0, pathY] of spots) {
    const x = x0 ?? (fs.spot ? fs.spot.x : 0), z = z0 ?? (fs.spot ? fs.spot.z : -30);
    await ev(`${D}.teleport(${x}, ${name === "bridge-crest" && fs.spot ? fs.spot.y + 0.6 : 0.6}, ${z})`); await sleep(1600);
    const r = await ev(`(() => { const sc = ${D}.scene(), s = sc.getMeshByName('shadow'); return { on: s.isEnabled(), discY: +s.position.y.toFixed(3), alpha: +s.material.alpha.toFixed(2), feet: ${D}.pos() }; })()`);
    out.spots.push({ name, x, z, pathY, ...r, visible: r.on && r.alpha > 0 && (pathY === null || r.discY > pathY + 0.005) });
    if (["south-road", "plaza-ring", "east-path"].includes(name)) await b.shot(`${OUT}/1-${name}-${WHEN}${TAG}.png`);
  }
  out.blobsY = await ev(`(() => { const m = ${D}.scene().getMeshByName('villager-blobs'); return m ? +m.getVerticesData('position')[1].toFixed(3) : null; })()`);
  out.trackMeshes = await ev(`${D}.scene().meshes.filter((m) => m.metadata && m.metadata.track).map((m) => m.name)`);
  out.drawMeshes = await ev(`${D}.scene().meshes.filter((m) => m.name.startsWith('village')).length`);
  out.compilesAfterPlay = await b.compiles();
  out.errors = b.logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 10);
  console.log(JSON.stringify(out));
  writeFileSync(`${OUT}/drive-shadow-${WHEN}${TAG}.json`, JSON.stringify(out, null, 1));
} finally { b.close(); }
