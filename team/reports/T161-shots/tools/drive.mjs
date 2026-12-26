// T161: the castle stage's shots and checks in headless Chrome (844 x 390 @2x, the phone size) on the dev server :5181 (never 5180).
//   CHROME=... TMPDIR=/tmp/ska node team/reports/T161-shots/tools/drive.mjs [outDir]       env PHONE=1 (Android UA: the phone shadow profile)
// A fresh save (the door shut) -> ?stage=candy-castle&stats&dev: the dock with the balloon and the castle, the pier, the door shut (Koy in front
// of it, the forecourt zone camera), the key sequence started through the real interact (E) and held mid-flight (the keys flying), run on to the
// end (the door open, saved), the hallway, the theatre from the entrance / from the stage at the seats / from above, the cauldron polluted / clean,
// the stage floor with a test red zone and a test round shadow (High and Low), a reload (the door still open), the numbers (fps / draw calls /
// triangles at each place) and the shader links after the warm-up (must be 0: also through the door opening and the walk inside).
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor, camHook, camFree } from "../../T145-shots/tools/cdp.mjs";
const outDir = process.argv[2] || "team/reports/T161-shots", PORT = Number(process.env.PORT || 5181);
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = process.env.PHONE ? "-phone" : "";
const out = [], nums = {};
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const shot = async (name, wait = 500) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); const f = join(outDir, `${name}${tag}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`shot ${f}`); };
const statsVis = (on) => ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = ${on ? "''" : "'hidden'"}; return true; })()`);
const statsText = `[...document.querySelectorAll('div')].filter(d=>/^(fps|draw calls)/.test(d.textContent)).map(d=>d.textContent).join('|')`;
const parse = (t) => ({ fps: +(t.match(/fps (\d+)/) || [0, 0])[1], dc: +(t.match(/draw calls (\d+)/) || [0, 0])[1], tris: +(t.match(/triangles (\d+)/) || [0, 0])[1] });
const numbers = async (where) => { const q = []; for (let k = 0; k < 6; k++) { q.push(parse(await ev(statsText))); await sleep(350); } const r = { fps: Math.min(...q.map((v) => v.fps)), dc: Math.max(...q.map((v) => v.dc)), tris: Math.max(...q.map((v) => v.tris)) }; nums[where] = r; log(`numbers ${where}: ${JSON.stringify(r)}`); return r; };
const key = async (code, k) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) }); await sleep(120); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) }); };
const cast = () => ev(`${D}.castle()`);
const tp = (x, y, z) => ev(`${D}.teleport(${x}, ${y}, ${z})`);
const face = (x, z) => ev(`${D}.facePoint(${x}, ${z})`);
const readyExpr = `(() => { try { return ${D}.state() === "playing" && !!${D}.castle() && !${D}.dessert().busy; } catch (e) { return false; } })()`;
async function load(q) {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?${q}` });
  await sleep(600);
  return waitFor(c, readyExpr, "castle ready", 60);
}
try {
  // a fresh save: Dessert Town done up to the balloon (the door shut)
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
  await ev(`(() => { localStorage.clear(); localStorage.setItem("superKoyAdventure.progress", JSON.stringify({ unlocked: ["forest", "snow", "candy"], dessert: { keys: [true, true, true, true, false], done: [true, true, true, true, true], introSeen: true, story: 5, skyDone: true } })); return true; })()`);
  check(await load("stage=candy-castle&stats&dev"), "the castle loads (?stage=candy-castle)");
  const links0 = await ev("window.__links.length"), t0 = await ev("performance.now()");
  let s = await cast();
  check(s.open === false && s.door.keysShown === 0 && s.saved === false, `a fresh save: the door shut, no keys in (${JSON.stringify(s.door)})`);
  check(JSON.stringify(s.materials) === JSON.stringify(["matCastleSky", "matCastleOpaque", "matCastleInner", "matCastleGlaze", "matCastleGlow", "matCastleCloud", "matCastleMist", "matCastleBeam", "matCastleMark", "matDessertCotton"]), `materials ${s.materials.join(", ")}`);
  const p0 = await ev(`${D}.pos()`); log(`spawn ${JSON.stringify(p0)}; checkpoint ${JSON.stringify(await ev(`${D}.dessert().checkpoint`))}`);
  await statsVis(true); await numbers("dock (spawn)");
  await statsVis(false);
  await ev(camHook(9, 4.6, -187, -1.5, 5, -152)); await shot("01-dock-balloon-castle");
  await ev(camHook(-6, 26, -200, 0, 6, -60)); await shot("01b-dock-pier-castle-high");
  await ev(camFree);
  // the pier
  await tp(2.6, 0.2, -110); await face(0, -60); await sleep(600);
  await shot("02-pier");
  await statsVis(true); await numbers("pier"); await statsVis(false);
  await ev(camHook(16, 7, -104, -1, 1, -76)); await shot("02b-pier-side");
  await ev(camFree);
  // the door shut, Koy in front of it (the forecourt camera)
  await tp(0, 0.1, -40.4); await face(0, -30); await sleep(1500);
  s = await cast();
  check(s.zone === "door" && s.near === true, `in front of the door: the forecourt camera zone (${s.zone}), the button's spot (near ${s.near})`);
  check(await ev(`${D}.interactShown()`), "the interact button shows at the door");
  await shot("03-door-shut");
  await statsVis(true); await numbers("forecourt / door"); await statsVis(false);
  // the walking test: the shut door is solid (she cannot walk through it)
  await tp(0, 0.1, -38.9); await sleep(300);
  await ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 1 }))`); await sleep(1600); await ev(`${D}.setBotInput(null)`);
  const pd = await ev(`${D}.pos()`);
  check(pd.z < -37.75, `the shut door is solid: pushing north she stops at z ${pd.z.toFixed(2)} (the door at -37.6)`);
  await tp(0, 0.1, -40.4); await face(0, -30); await sleep(800);
  // the sequence through the real interact key (E)
  const linksSeq = await ev("window.__links.length");
  await key("KeyE", "e"); await sleep(200);
  s = await cast();
  check(!!s.seq && s.stickOnly, `E starts the key sequence (seq ${JSON.stringify(s.seq)}, touch buttons hidden ${s.stickOnly})`);
  await ev(`${D}.castleSeq(1.75)`); await sleep(700);
  await shot("04-keys-flying");
  await ev(`${D}.castleSeq(3.3)`); await sleep(500);
  await shot("04b-keys-in");
  const pLock = await ev(`${D}.pos()`);
  await ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 1 }))`); await sleep(600); await ev(`${D}.setBotInput(null)`);
  const pLock2 = await ev(`${D}.pos()`);
  check(Math.hypot(pLock2.x - pLock.x, pLock2.z - pLock.z) < 0.01, "controls locked during the sequence (the stick does not move her)");
  await ev(`${D}.castleSeq(5.2)`); await sleep(500);
  await shot("04c-door-swinging");
  await ev(`${D}.castleSeq(null)`);
  await waitFor(c, `${D}.castle().open === true`, "door open", 15);
  s = await cast();
  check(s.open && s.saved && s.door.keysShown === 5 && s.door.ringsLit === 5 && !s.stickOnly, `the door opens: saved ${s.saved}, 5 keys in (${s.door.keysShown}), 5 rings lit (${s.door.ringsLit}), leaves ${JSON.stringify(s.door.leafY)}`);
  await sleep(600);
  await shot("05-door-open");
  // through the door: the bot walks north from the forecourt into the hallway (the open leaves' colliders keep the way 3.6 m wide)
  await ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 1 }))`); await sleep(3200); await ev(`${D}.setBotInput(null)`);
  const ph = await ev(`${D}.pos()`);
  check(ph.z > -33, `walked through the open door into the hallway (z ${ph.z.toFixed(2)})`);
  await tp(0, 0.1, -31); await face(0, -10); await sleep(1500);
  await shot("06-hallway");
  await statsVis(true); await numbers("hallway"); await statsVis(false);
  // the theatre
  await tp(0, 0.1, -20.6); await face(0, 0); await sleep(1800);
  s = await cast();
  check(s.zone === "hall", `the theatre camera zone at the entrance (${s.zone})`);
  await shot("07-theatre-from-entrance");
  await statsVis(true); await numbers("theatre entrance"); await statsVis(false);
  check(JSON.stringify(await ev(`${D}.dessert().checkpoint`)).includes('"index":1'), "checkpoint 2 (the entrance) is saved for Continue");
  await ev(camHook(0, 3.2, 6.2, 0, 1.2, -16)); await shot("08-theatre-stage-to-seats");
  await ev(camHook(-13, 12.3, -20.5, 1, 0, 1)); await shot("09-theatre-from-above");
  await ev(camHook(5.2, 2.6, 2.6, 8.4, 1.3, 7.4)); await shot("10-cauldron-polluted");
  await ev(`${D}.castleClean(true)`); await shot("11-cauldron-clean");
  check((await cast()).cauldron.cleanShown === true, "the cauldron switches to clean");
  await ev(`${D}.castleClean(false)`);
  await ev(camFree);
  // the phone shot: Koy on the stage, a test red zone and a test round shadow on the floor
  await tp(0, 0.4, -4.5); await face(0, 3); await sleep(1500);
  await ev(`${D}.castleMarks({ zone: { x: 2.6, z: -0.8, r: 1.7 }, dark: { x: -2.2, z: 0.6, r: 0.7 } })`);
  await shot("12-phone-stage-marks");
  await statsVis(true); await numbers("theatre stage"); await statsVis(false);
  await ev(`${D}.setGraphics ? true : true`);
  await key("KeyG", "g"); // (no-op if G is not bound)
  await ev(`${D}.castleMarks(null)`);
  // the walk inside (every corner of the hall: chunks / streaming must not compile anything)
  for (const [x, z] of [[-12, -16], [12, -16], [-14, 4], [14, 4], [0, 6], [0, -10]]) { await tp(x, 0.4, z); await sleep(500); }
  const linksAfter = await ev(`window.__links.filter((l) => l.t > ${t0}).map((l) => (l.defs || "").slice(0, 100))`);
  check(linksAfter.length === 0, `0 shader links after the warm-up (load ${links0} links; the door sequence, the open door, the walk inside, the cauldron, the marks: ${linksAfter.length})${linksAfter.length ? " " + JSON.stringify(linksAfter.slice(0, 3)) : ""}`);
  log(`(links from the sequence start: ${(await ev("window.__links.length")) - linksSeq})`);
  // a reload: the door is still open (saved)
  check(await load("stage=candy-castle&stats&dev&cp=door"), "reload at &cp=door");
  s = await cast();
  check(s.open && s.door.keysShown === 5, `on a later visit the door is open (keys ${s.door.keysShown})`);
  await sleep(800); await shot("13-later-visit-door-open");
  // dev: the castle door shut again (the debug hook = the dev buttons' handler)
  await ev(`${D}.castleDoor(false)`); s = await cast();
  check(!s.open && !s.saved && s.door.keysShown === 0, "dev: Castle door shut (saved, live)");
  await ev(`${D}.castleDoor(true)`);
  // &cp=arena: on the stage floor
  check(await load("stage=candy-castle&stats&dev&cp=arena"), "&cp=arena");
  const pa = await ev(`${D}.pos()`);
  check(Math.abs(pa.y - 0.28) < 0.05 && Math.hypot(pa.x, pa.z) < 8, `&cp=arena: on the stage floor (${JSON.stringify(pa)})`);
  log(`logs: ${c.logs.filter((l) => /EXC|rror/.test(l)).slice(0, 8).join(" | ") || "no errors"}`);
} finally {
  writeFileSync(join(outDir, `numbers${tag}.json`), JSON.stringify(nums, null, 1) + "\n");
  writeFileSync(join(outDir, `drive${tag}.txt`), out.join("\n") + `\n${fails} fails\n`);
  console.log(`${fails} fails`);
  c.close();
}
