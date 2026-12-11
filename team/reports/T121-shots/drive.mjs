// T121 headless drive: the owner's four phone views (the lake ice lane near the start, climb legs 1-3) plus two more climb legs and the lake shore,
// as fixed game-camera and free-camera shots. Numbers: tris / draw calls at the lake and on the climb, shader compiles after play.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T121-shots/drive.mjs [high|low] [prefix] [only]   (dev server on :5180)
//   prefix: "before" | "after" (file name prefix), only: comma list of view ids (default all)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { createRibbon, ribbonPointAt } from "../../../src/world/ribbon.js";
const OUT = "team/reports/T121-shots", GFX = process.argv[2] || "high", PRE = process.argv[3] || "after", TAG = GFX === "high" ? "" : "-" + GFX;
const st = assembleStage(JSON.parse(readFileSync("public/stages/snow.json", "utf8")));
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t121-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200); if (["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + t); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const stats = () => ev(`(() => { const sc = ${D}.scene(); const e = sc.getEngine(); return { tris: Math.round(sc.getActiveIndices() / 3), draw: e._drawCalls ? e._drawCalls.current : -1 }; })()`);
async function look(cx, cy, cz, tx, ty, tz, wait = 1000) {
  await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; if (!window.__lookObs) { window.__lookObs = sc.onBeforeRenderObservable.add(() => { if (!window.__look) return; const L = window.__look; cam.position.set(L[0], L[1], L[2]); cam.setTarget(new cam.position.constructor(L[3], L[4], L[5])); }); } window.__look = [${cx}, ${cy}, ${cz}, ${tx}, ${ty}, ${tz}]; return true; })()`);
  await sleep(wait);
}
const out = { gfx: GFX, spots: {} };
const spot = async (name, file) => { await shot(`${PRE}-${file}`); out.spots[file] = { name, ...(await stats()) }; if (process.env.PICK) out.spots[file].pick = await pick(); };
// what lies under a few screen points (debug: PICK=1): mesh name and the hit point
const pick = () => ev(`(() => { const sc = ${D}.scene(), r = []; for (const [u, v] of [[0.5, 0.5], [0.3, 0.6], [0.7, 0.6], [0.5, 0.8], [0.2, 0.3], [0.8, 0.3]]) { const h = sc.pick(sc.getEngine().getRenderWidth() * u, sc.getEngine().getRenderHeight() * v, (m) => m.isEnabled() && m.isVisible, false); r.push(h && h.hit ? [u, v, h.pickedMesh.name, +h.pickedPoint.x.toFixed(1), +h.pickedPoint.y.toFixed(1), +h.pickedPoint.z.toFixed(1)] : [u, v, null]); } return r; })()`);
const walkTo = async (x, y, z, tx, tz, wait = 2200) => { await ev(`window.__look = false`); await ev(`${D}.teleport(${x}, ${y + 0.6}, ${z})`); await ev(`${D}.facePoint(${tx}, ${tz})`); await sleep(wait); };
// a point f (0..1) along ribbon piece i, lat metres to its right (+) / left (-)
const at = (i, f, lat = 0) => { const rb = createRibbon(st.pieces[i]), q = ribbonPointAt(rb, rb.length * f); return { x: q.x + q.tz * lat, y: q.y, z: q.z - q.tx * lat, tx: q.tx, tz: q.tz }; };
// game camera: Mikoy at piece i fraction f (lat), facing `ahead` m along the ribbon (+ turn: degrees to the right)
const game = (i, f, lat = 0, ahead = 10, turn = 0) => async (label, file) => {
  const p = at(i, f, lat), a = turn * Math.PI / 180, fx = p.tx * Math.cos(a) + p.tz * Math.sin(a), fz = p.tz * Math.cos(a) - p.tx * Math.sin(a);
  await walkTo(p.x, p.y, p.z, p.x + fx * ahead, p.z + fz * ahead); await spot(label, file);
};
// free camera: from piece i fraction f, `side` m to the right, `back` m behind, `up` m above, looking at the point `fwd` m ahead, `down` m below
const free = (i, f, { side = 0, back = 0, up = 2.5, fwd = 0, down = 0, tlat = 0 } = {}) => async (label, file) => {
  const p = at(i, f);
  await walkTo(p.x, p.y, p.z, p.x + p.tx * 10, p.z + p.tz * 10, 1200);
  await look(p.x - p.tx * back + p.tz * side, p.y + up, p.z - p.tz * back - p.tx * side, p.x + p.tx * fwd + p.tz * tlat, p.y - down, p.z + p.tz * fwd - p.tx * tlat, 1400); await spot(label, file);
};
const VIEWS = JSON.parse(process.env.VIEWS || "null") || [
  // id, label, view
  ["01", "owner 2: lake section after ice lane 2, a pine and a snow drift on the left bank, the lake to the right", ["game", 4, 0.15, -3, 10, -10]],
  ["02", "owner 3: climb leg 1, the wall on the left, the drop fence on the right", ["game", 10, 0.25, 0, 10, 0]],
  ["03", "owner 4: climb leg 2, the wall on the right, leg 1's wall below on the left", ["game", 14, 0.3, 0, 10, 0]],
  ["04", "owner 5: climb leg 3, leg 2's wall slope on the left, the snowball lane", ["game", 20, 0.4, 0, 10, 0]],
  ["05", "climb leg 4 (game camera)", ["game", 23, 0.3, 0, 10, 0]],
  ["06", "climb leg 5 (game camera)", ["game", 27, 0.3, 0, 10, 0]],
  ["07", "lake shore: the right bank meeting the ice plate (open ice patch)", ["free", 5, 0.5, { side: 7, back: 6, up: 2.2, fwd: 12, tlat: 14, down: 1 }]],
  ["08", "lake shore: the left bank of ice lane 2 from the lake side", ["free", 3, 0.5, { side: 16, back: 4, up: 3, fwd: 6, tlat: -8, down: 1 }]],
  ["09", "from above leg 2 looking down at leg 1's wall (rock blocks and the wall slope from behind)", ["free", 14, 0.5, { side: -4, back: 0, up: 12, fwd: 0, tlat: -24, down: 4 }]],
  ["10", "from above leg 3 looking down at legs 2 and 1", ["free", 18, 0.5, { side: 4, back: 0, up: 14, fwd: 0, tlat: 30, down: 10 }]],
  ["11", "hairpin 1 from above (the inner wall of the switchback)", ["free", 13, 0.5, { side: 0, back: 25, up: 22, fwd: 0, tlat: 0, down: 0 }]],
  ["12", "leg 1 wall from out over the valley (side view of the rock blocks on the wall slope)", ["free", 10, 0.6, { side: 22, back: 0, up: 4, fwd: 0, tlat: -6, down: 0 }]],
];
const only = process.argv[4] ? process.argv[4].split(",") : null;
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  // debug (NOCULL=1): every material drawn two-sided, so a shot diffed against the normal one shows where a back face (a hole) is seen
  if (process.env.NOCULL) await ev(`(() => { for (const m of ${D}.scene().materials) m.backFaceCulling = false; return true; })()`);
  for (const [vid, label, v] of VIEWS) {
    if (only && !only.includes(vid)) continue;
    const fn = v[0] === "game" ? game(...v.slice(1)) : free(v[1], v[2], v[3]);
    await fn(label, `${vid}`);
  }
  await ev("window.__look = false");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 200));
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 30)));
} finally { chrome.kill(); }
