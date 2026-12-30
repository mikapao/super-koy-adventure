// T165: one frame of a star bolt in mid-flight (the 0.5 s zap is hard to catch at swiftshader frame rates): the page stops the render loop
// right after a frame drawn with the bolt between 25% and 75% of its flight, the shot is taken, the loop goes on. Dev Skip story + cannot get
// hurt, ?stage=candy-castle&dev&cp=arena, the fight camera. Also logs the bolt's drawn position that frame (on the arc, between wand and zone).
//   CHROME=... TMPDIR=/tmp/ska node team/reports/T165-shots/tools/flight.mjs <outDir>      env PORT (5181), GFX=high|low
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T165-shots/after", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high";
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = GFX === "low" ? "-low" : "";
const KEYP = "superKoyAdventure.progress", DEVK = "superKoyAdventure.dev";
const ALL = [true, true, true, true, true];
const SAVE = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: ALL, done: ALL, introSeen: true, story: 5, castleDoor: true, skyDone: true, castleArrived: true } };
let fails = 0;
const check = (ok, what) => { if (!ok) fails++; console.log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
try {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
  await ev(`(() => { localStorage.clear(); localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(SAVE))}); localStorage.setItem(${JSON.stringify(DEVK)}, ${JSON.stringify(JSON.stringify({ skipStory: true, invincible: true }))}); return true; })()`);
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&cp=arena&gfx=${GFX}` });
  check(await waitFor(c, `(() => { try { return ${D}.puppInfo().fighting && ${D}.state() === "playing"; } catch (e) { return false; } })()`, "fight", 200), "the fight runs");
  await ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = 'hidden'; return true; })()`);
  await ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 0, shoot: false })); true`);
  let got = null;
  for (let tries = 0; tries < 6 && !got; tries++) {
    await ev(`(() => { const sc = ${D}.scene(), en = sc.getEngine(); window.__frozen = null; window.__loops = en._activeRenderLoops.slice();
      window.__fz = sc.onAfterRenderObservable.add(() => { const R = ${D}.pupp(), s = R.fight.star; if (s.active && s.phase === "fly" && s.t > 0.25 * R.PB.PUPP.starFlight && s.t < 0.75 * R.PB.PUPP.starFlight) {
        const m = sc.getMeshByName("pupp-moon-ball"); window.__frozen = { t: +s.t.toFixed(3), k: +(s.t / R.PB.PUPP.starFlight).toFixed(2), shown: m.isEnabled(), ball: { x: +m.position.x.toFixed(2), y: +m.position.y.toFixed(2), z: +m.position.z.toFixed(2) }, from: { x: +s.fx.toFixed(2), y: +s.fy.toFixed(2), z: +s.fz.toFixed(2) }, zone: { x: +s.zone.x.toFixed(2), z: +s.zone.z.toFixed(2) } };
        sc.onAfterRenderObservable.remove(window.__fz); en.stopRenderLoop(); } }); return true; })()`);
    if (await waitFor(c, "!!window.__frozen", "a frame mid-flight", 40)) got = await ev("window.__frozen");
    else await ev(`(() => { const sc = ${D}.scene(); sc.onAfterRenderObservable.remove(window.__fz); return true; })()`);
  }
  check(!!got && got.shown, `a frame with the bolt mid-flight: ${JSON.stringify(got)}`);
  if (got) {
    await sleep(300);
    const r = await send("Page.captureScreenshot", { format: "png" });
    const f = join(outDir, `a3b-r1-star-midflight${tag}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); console.log(`shot ${f}`);
    await ev(`(() => { const en = ${D}.scene().getEngine(); for (const fn of window.__loops) en.runRenderLoop(fn); return true; })()`);
    writeFileSync(join(outDir, `flight-results${tag}.json`), JSON.stringify(got, null, 1));
  }
} catch (e) { console.log("ERROR " + (e.stack || e)); fails++; } finally { c.close(); }
console.log(fails ? `${fails} CHECK(S) FAILED` : "ALL CHECKS PASSED");
