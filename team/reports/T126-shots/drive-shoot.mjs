// T126 item 3 drive: title -> Stages panel -> forest Start -> long play (the clock set to 600 s, as after ~10 min of play) -> the boss
// fight (shortened: the last round's bear with 1 HP, shot with J) -> end scenes (dev Skip story) -> the gate (E) -> clear menu Next ->
// the village: tap the touch shoot button (CDP touch events at its centre), then J, and count fired shots (sfx.shot calls).
// CHROME=... TMPDIR=/tmp/ska node team/reports/T126-shots/drive-shoot.mjs [high|low]
import { open, sleep } from "./lib.mjs";
import { writeFileSync } from "node:fs";
const GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-low", OUT = "team/reports/T126-shots";
const b = await open("shoot-" + GFX, { mobile: true });
const { ev, send, D } = b;
const log = [];
const note = async (what) => { const s = { what, state: await ev(`${D}.state()`).catch(() => "?"), t: await ev(`window.__shots || 0`) }; log.push(s); console.log(JSON.stringify(s)); };
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const press = async (code, k, vk, ms = 80) => { await key("keyDown", code, k, vk); await sleep(ms); await key("keyUp", code, k, vk); };
const tapEl = async (sel) => {
  const r = await ev(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, vis: getComputedStyle(e).display !== 'none' && r.width > 0, pe: getComputedStyle(e).pointerEvents, top: (document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) || {}).id || '' }; })()`);
  if (!r) return null;
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: r.x, y: r.y, id: 1 }] }); await sleep(120);
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(200);
  return r;
};
const hookShots = () => ev(`(() => { const s = ${D}.sfx(); if (!s.__w) { const f = s.shot.bind(s); s.shot = (...a) => { window.__shots = (window.__shots || 0) + 1; return f(...a); }; s.__w = true; } return true; })()`);
const shotsNow = () => ev(`window.__shots || 0`);
try {
  await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{ if (!sessionStorage.getItem('t126')) { localStorage.clear(); sessionStorage.setItem('t126','1'); } localStorage.setItem("superKoyAdventure.dev", JSON.stringify({ skipStory: true, invincible: true, fps: false })); }catch(e){}` });
  await b.nav(`http://localhost:5180/?stats&dev&gfx=${GFX}`);
  await ev(`(document.querySelector('.tap, .tap-to-play, button.tap') || document.body).click()`);
  await press("Space", " ", 32); await sleep(3000);
  await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Stages')?.click()`); await sleep(1200);
  await ev(`document.querySelector('.stage-panel button.cp.start').click()`); // the first row = the forest
  await b.waitPlay();
  await hookShots();
  await note("forest started from the Stages panel");
  let s0 = await shotsNow(); await tapEl("#btn-shoot"); await sleep(600);
  const forestTap = (await shotsNow()) - s0; console.log("forest: touch shoot fired", forestTap);
  await ev(`${D}.setGameTime(600)`); // ~10 minutes of forest play
  // over the boss trigger line, towards the fence
  await ev(`(()=>{const d=${D}, f=d.boss().def.fence, L=d.boss().def.line; d.teleport(f.x - L.dx*7, d.boss().def.groundY + 0.6, f.z - L.dz*7);})()`);
  for (let i = 0; i < 100 && (await ev(`${D}.boss().phase`)) === "idle"; i++) await sleep(200);
  await sleep(1500);
  await note("boss fight on: " + (await ev(`${D}.boss().phase`)));
  // shortened fight: the last round's open phase with 1 HP left
  await ev(`(()=>{const b=${D}.boss(); b.round=3; b.phase="open"; b.time=0; b.bearHp=1; b.rocks.length=0; b.fenceTarget.alive=false; b.bearTarget.alive=true; ${D}.facePoint(b.def.bear.x, b.def.bear.z); return true;})()`);
  for (let i = 0; i < 20 && (await ev(`${D}.boss().phase`)) !== "defeated"; i++) { await press("KeyJ", "j", 74); await sleep(500); }
  await note("boss: " + (await ev(`${D}.boss().phase`)));
  for (let i = 0; i < 150 && !(await ev(`${D}.bossDone()`)); i++) await sleep(200);
  await sleep(1500);
  await note("end scenes over, bossDone=" + (await ev(`${D}.bossDone()`)));
  const g = await ev(`${D}.goal()`);
  const gp = await ev(`(()=>{const g=${D}.goal(); const yaw=g.yaw||0; return {x:g.x - Math.sin(yaw)*2, y:g.y, z:g.z - Math.cos(yaw)*2};})()`);
  let gateOn = false;
  for (const [dx, dz] of [[0, 0], [0, -2], [0, 2], [2, 0], [-2, 0]]) { await ev(`${D}.teleport(${gp.x + dx}, ${gp.y + 0.6}, ${gp.z + dz})`); await sleep(1200); if (await ev(`${D}.interactShown()`)) { gateOn = true; break; } }
  await note("at the gate, button=" + gateOn + " goal=" + JSON.stringify(g));
  await press("KeyE", "e", 69);
  for (let i = 0; i < 100 && (await ev(`${D}.state()`)) !== "clear"; i++) await sleep(200);
  await sleep(2500);
  await b.shot(`${OUT}/3a-clear-menu${TAG}.png`);
  await note("clear menu");
  await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Next' && b.offsetParent)?.click()`);
  await b.waitPlay();
  const linksAtVillage = await ev("window.__links.length");
  await hookShots();
  await note("after Next: stage " + (await ev(`${D}.scene().meshes.some(m=>m.name.startsWith('village')) ? 'village' : '?'`)));
  const res = {};
  s0 = await shotsNow(); const tr = await tapEl("#btn-shoot"); await sleep(800); res.touch = (await shotsNow()) - s0; res.button = tr;
  await b.shot(`${OUT}/3b-village-after-next-touch-shoot${TAG}.png`);
  s0 = await shotsNow(); await press("KeyJ", "j", 74); await sleep(800); res.key = (await shotsNow()) - s0;
  s0 = await shotsNow(); await tapEl("#btn-shoot"); await sleep(400); await tapEl("#btn-shoot"); await sleep(800); res.touch2 = (await shotsNow()) - s0;
  const y0 = (await ev(`${D}.pos()`)).y; await tapEl("#btn-jump"); await sleep(250); res.jumpUp = +((await ev(`${D}.pos()`)).y - y0).toFixed(2);
  res.compilesForestPlay = await b.compiles(); // after the forest's first play frame (includes the village load + its warm-up)
  res.compilesVillagePlay = (await ev("window.__links.length")) - linksAtVillage; // after the village's first play frame
  await note("village shoot check " + JSON.stringify(res));
  writeFileSync(`${OUT}/drive-shoot${TAG}.json`, JSON.stringify({ gfx: GFX, forestTap, log, result: res, errors: b.logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 20) }, null, 1));
} finally { b.close(); }
