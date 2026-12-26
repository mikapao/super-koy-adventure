// T157: the hub balloon take-off in headless Chrome (844 x 390 @2x) on the dev server :5181 (never 5180 = the owner's phone).
//   CHROME=... TMPDIR=... node team/reports/T157-shots/tools/drive.mjs [outDir]      env PORT (5181), PHONE=1, GFX=low
// A save at story step 5 (all 5 spokes done): Koy beside the basket's door -> interact -> the confirm (shot) -> "Nanti dulu" (click) and Esc
// change nothing -> interact -> Enter, Enter ("Ya, terbang!") -> the take-off: lock, ropes, whoosh, rise (shot mid-rise, held), fade (shot),
// the zone candy-sky loads and opens its instructions (shot) -> Lanjut -> 3-2-1 -> jump to the dock -> the clear menu -> back to Dessert Town:
// Tier 3, the balloon tied on its pegs again (shot) -> a second take-off starts. Shader links between "Ya" and the fade: must be 0.
import { writeFileSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor } from "../../T145-shots/tools/cdp.mjs";
import { assembleHub, polar } from "../../../../src/world/dessert/hubPlan.js";
const outDir = process.argv[2] || "team/reports/T157-shots", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high";
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = (GFX === "low" ? "-low" : "") + (process.env.PHONE ? "-phone" : "");
const KEYP = "superKoyAdventure.progress";
const SAVE5 = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: [true, true, true, true, true], done: [true, true, true, true, true], introSeen: true, story: 5 } };
const hub = assembleHub(JSON.parse(readFileSync(new URL("../../../../public/stages/candy.json", import.meta.url), "utf8"))).hub, B = hub.balloon;
const course = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-sky.json", import.meta.url), "utf8"));
const out = [];
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const jpg = async (name, wait = 200) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); const f = join(outDir, `${name}${tag}.jpg`); writeFileSync(f, Buffer.from(r.result.data, "base64")); console.log("shot", f); return f; };
const statsOff = `(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = 'hidden'; return true; })()`;
const statsOn = `(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = ''; return true; })()`;
const key = async (code, vk) => { const k = code.replace("Key", "").toLowerCase(); const kk = code === "Enter" ? "Enter" : code === "Escape" ? "Escape" : k; await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: kk, windowsVirtualKeyCode: vk }); await sleep(120); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: kk, windowsVirtualKeyCode: vk }); };
const tko = () => ev(`${D}.takeoff()`);
const statsText = `[...document.querySelectorAll('div')].filter(d=>d.style.top==='72px').map(d=>d.textContent).join('|')`;
const parse = (t) => ({ dc: +(t.match(/draw calls (\d+)/) || [0, 0])[1], tris: +(t.match(/triangles (\d+)/) || [0, 0])[1] });
const stats = async () => { const q = []; for (let k = 0; k < 4; k++) { q.push(parse(await ev(statsText))); await sleep(300); } return { dc: Math.max(...q.map((v) => v.dc)), tris: Math.max(...q.map((v) => v.tris)) }; };
const dess = () => ev(`${D}.dessert()`);
const asking = `(() => { const b = document.querySelector(".story-choices"); return !!b && b.style.display === "flex" && b.offsetParent !== null; })()`;
const confirmUi = `(() => { const t = document.querySelector(".story-text"), tagN = document.querySelector(".story-name"); return { text: t ? t.textContent : "", who: tagN ? tagN.textContent : "", yes: [...document.querySelectorAll(".story-choices .story-choice")].map((b) => b.textContent), no: [...document.querySelectorAll(".story-choices .story-choice-stop")].map((b) => b.textContent) }; })()`;
const press = (sel, text) => ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent === ${JSON.stringify(text)}); if (!b) return false; b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); return true; })()`);
const touchButtons = `(() => [...document.querySelectorAll(".touch-btn, .tbtn, [class*='btn-jump'], [class*='btn-shoot']")].filter((b) => b.offsetParent !== null).map((b) => b.className))()`;
const at = (r, rel) => { const u = polar(r, B.door + rel); return [B.x + u.x, B.y + 0.3, B.z + u.z]; };
async function loadHub() {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(800);
  await ev(`localStorage.removeItem("superKoyAdventure.dev"); localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(SAVE5))}); true`);
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy&dev&stats&gfx=${GFX}&spawn=t3` });
  if (!(await waitFor(c, ready("candy"), "hub load", 300))) throw new Error("hub load timed out");
  await sleep(1500);
}
async function openConfirm() {
  await key("KeyE", 69);
  return waitFor(c, asking, "confirm", 10);
}
try {
  await loadHub();
  let d = await dess();
  check(d.story === 5 && d.balloon && d.balloon.on && d.balloon.colliders, `the hub at story step 5 with the balloon (${JSON.stringify({ story: d.story, on: d.balloon && d.balloon.on })})`);
  const tb0 = await ev(`${D}.takeoff()`);
  check(tb0.balloon && !tb0.balloon.on && tb0.balloon.tied && tb0.balloon.shown.length === 0, `take-off meshes hidden, the tied basket shown: ${JSON.stringify(tb0.balloon)}`);
  // beside the door (outside the wall): she hops in over the rim when it starts
  await ev(`${D}.teleport(${at(2.05, 0).join(",")}); true`); await sleep(1500);
  check(await waitFor(c, `${D}.interactShown()`, "button", 10), "the interact button shows beside the basket");
  const idleStats = await stats();
  log(`numbers beside the basket (tied): ${JSON.stringify(idleStats)}`);
  // 1. the confirm, "Nanti dulu" (click)
  check(await openConfirm(), "interact opens the confirm");
  await sleep(400);
  const ui = await ev(confirmUi);
  log(`confirm: ${JSON.stringify(ui)}`);
  check(ui.text === "Terbang ke istana Magic Puppupping?" && ui.yes.join() === "Ya, terbang!" && ui.no.join() === "Nanti dulu", "the question and its two buttons");
  check(!(await ev(`${D}.interactShown()`)) && (await tko()).asking, "the interact button is hidden while it asks");
  await ev(statsOff); await jpg("1-confirm"); await ev(statsOn);
  check(await press(".story-choice-stop", "Nanti dulu"), "click Nanti dulu");
  await sleep(800);
  let t = await tko(); d = await dess();
  check(!t.on && !t.asking && !(await ev(asking)) && d.stage === "candy" && (await ev(`${D}.state()`)) === "playing" && t.balloon.tied && !t.balloon.on, `Nanti dulu: closed, nothing happens (${JSON.stringify({ on: t.on, asking: t.asking, stage: d.stage })})`);
  check(await waitFor(c, `${D}.interactShown()`, "button back", 10), "the interact button is back");
  // Esc = Nanti dulu, and no pause menu
  check(await openConfirm(), "interact opens the confirm again");
  await sleep(300); await key("Escape", 27); await sleep(800);
  t = await tko();
  check(!t.on && !t.asking && (await ev(`${D}.state()`)) === "playing", `Esc = Nanti dulu, no pause (state ${await ev(`${D}.state()`)})`);
  // 2. Ya, terbang! (keyboard: Enter focuses it, Enter picks it)
  check(await openConfirm(), "interact opens the confirm a third time");
  await sleep(300);
  const f0 = await ev("window.__frame"), n0 = await ev("window.__links.length");
  await key("Enter", 13); await sleep(200); await key("Enter", 13);
  check(await waitFor(c, `${D}.takeoff().on`, "take-off", 10), "Ya, terbang! starts the take-off");
  t = await tko();
  check(t.stickOnly, `the jump / shoot / interact buttons hidden (stick only), pause stays (${JSON.stringify(await ev(touchButtons))})`);
  check(await ev(`${D}.state()`) === "playing", "still playing (pause allowed)");
  // ropes dropping (a quick look), then hold mid-rise
  await waitFor(c, `${D}.takeoff().t >= 0.55`, "ropes", 20);
  await ev(`${D}.hubHold(true)`); await sleep(900);
  t = await tko();
  log(`t ${t.t}: ${JSON.stringify(t.balloon)}`);
  check(t.balloon.drop > 0.3 && t.balloon.rise === 0 && t.balloon.flame > 1.1 && !t.balloon.tied, `the ropes come loose and the flame grows before the rise (drop ${t.balloon.drop.toFixed(2)}, flame ${t.balloon.flame.toFixed(2)})`);
  await ev(statsOff); await jpg("2-ropes-drop"); await ev(statsOn);
  await ev(`${D}.hubHold(false)`);
  await waitFor(c, `${D}.takeoff().t >= 2.6`, "mid-rise", 30);
  await ev(`${D}.hubHold(true)`); await sleep(1200);
  t = await tko();
  const cam1 = await ev(`${D}.camera()`), pos1 = await ev(`(() => { const s = ${D}.scene(), m = s.getMeshByName("dessert-balloon-lift"); return { basketY: m.position.y }; })()`);
  log(`mid-rise t ${t.t}: ${JSON.stringify(t.balloon)} camera ${JSON.stringify(cam1)} ${JSON.stringify(pos1)}`);
  check(t.balloon.rise > 2 && t.balloon.drop === 1 && t.balloon.shown.length === 3 && Math.abs(t.balloon.envelopeY - (B.y + 1.1 + t.balloon.rise)) < 1e-6, `mid-rise: basket + envelope up ${t.balloon.rise.toFixed(2)} m, the 3 take-off meshes on`);
  check(cam1.ly > B.y + t.balloon.rise + 2, `the camera looks up after it (look y ${cam1.ly.toFixed(2)})`);
  const riseStats = await stats();
  log(`numbers mid-rise (held): ${JSON.stringify(riseStats)} (tied beside it: ${JSON.stringify(idleStats)})`);
  await ev(statsOff); await jpg("3-mid-rise"); await ev(statsOn);
  // the fade shot: held just before the fade (t ~3.35 s), the black fader at 50 % for the picture (headless frames are too slow to catch the
  // real 0.7 s fade part way), then the fader back to 0 and the hold off: the real fade follows
  await ev(`${D}.hubHold(false)`);
  await waitFor(c, `${D}.takeoff().t >= ${(3.33).toFixed(2)}`, "before the fade", 30);
  await ev(`${D}.hubHold(true)`); await sleep(900);
  const tHeld = (await tko()).t;
  await ev(statsOff);
  await ev(`(() => { const f = document.querySelector(".fader"); f.style.transition = "none"; f.style.opacity = "0.5"; return true; })()`);
  await jpg("4-fade", 250);
  await ev(`(() => { const f = document.querySelector(".fader"); f.style.opacity = "0"; return true; })()`);
  await ev(statsOn);
  log(`fade shot: held at t ${tHeld}, the fader at 0.5`);
  await ev(`${D}.hubHold(false)`);
  check(await waitFor(c, `${D}.takeoff().log.some((e) => e.ev === "fade")`, "fade", 40), "the fade starts");
  // the shader log against the take-off's own clock (the page's performance.now() in its log): nothing from "Ya" (lock) to the end of the
  // fade (+700 ms); the zone's own warm-up comes after that, under the black
  const lg0 = (await tko()).log, lockAt = lg0.find((e) => e.ev === "lock").at, fadeAt = lg0.find((e) => e.ev === "fade").at;
  const L = await ev(`window.__links.filter((l) => l.t >= ${lockAt} && l.t < ${fadeAt + 700}).map((l) => (l.defs || "").slice(0, 140))`);
  check(L.length === 0, `0 shader compiles from "Ya" to the end of the fade (${fadeAt + 700 - lockAt} ms; ${n0} links before)${L.length ? " " + JSON.stringify(L.slice(0, 3)) : ""}`);
  // 3. the zone loads with its instructions
  check(await waitFor(c, `(() => { try { const f = ${D}.flight(); return !!f && f.phase === "intro"; } catch (e) { return false; } })()`, "zone intro", 240), "candy-sky loads and opens its instructions");
  const lg = (await tko()).log;
  log(`log: ${JSON.stringify(lg)}`);
  const order = ["lock", "ropes", "whoosh", "rise", "fade"], idx = order.map((e) => lg.findIndex((x) => x.ev === e));
  const zl = await ev(`window.__links.filter((l) => l.t >= ${lockAt}).map((l) => l.t)`), fAt = lg.find((e) => e.ev === "fade").at;
  check(idx.every((i, k) => i >= 0 && (k === 0 || i > idx[k - 1])) && zl.length > 0 && zl.every((tt) => tt >= fAt + 700), `the order: ${order.join(" -> ")} -> load (${idx.join(",")}; the zone's ${zl.length} shader links all after the fade's end: ${zl.length ? Math.min(...zl) - fAt : "-"} ms after it began)`);
  check((await dess()).stage === "candy-sky", "the stage loaded = candy-sky");
  const fl = await ev(`${D}.flight()`);
  check(fl.cp === -1 && fl.s < 5, `from the beginning (cp ${fl.cp}, s ${fl.s})`);
  await sleep(4000);
  await ev(statsOff); await jpg("5-zone-instructions"); await ev(statsOn);
  // Lanjut (Enter until the 3-2-1), then jump to the end of the course
  for (let i = 0; i < 30; i++) { const ph = (await ev(`${D}.flight()`)).phase; if (ph !== "intro") break; await key("Enter", 13); await sleep(500); }
  check(await waitFor(c, `${D}.flight().phase === "fly"`, "fly", 60), "the flight starts after Lanjut and the 3-2-1");
  const end = course.end || {};
  await ev(`${D}.flightPlace(${(end.glideS || 0) - 10}, 0, 0)`);
  check(await waitFor(c, `[...document.querySelectorAll("button")].some((b) => b.offsetParent !== null && b.textContent === "Back to Dessert Town")`, "clear menu", 120), "the dock -> the clear menu");
  await waitFor(c, `!${D}.dessert().busy`, "menu faded in", 30); await sleep(500); // (a click while the menu still fades in is ignored, as for a tap)
  await ev(`[...document.querySelectorAll("button")].find((b) => b.offsetParent !== null && b.textContent === "Back to Dessert Town").click(); true`);
  // 4. back in the hub: the balloon on its pegs again
  check(await waitFor(c, ready("candy"), "hub again", 300), "back in the hub");
  await sleep(1500);
  t = await tko(); d = await dess();
  const me = await ev(`(() => { const s = ${D}.scene(); return { pos: ${D}.camera(), lift: !!s.getMeshByName("dessert-balloon-lift"), n: s.meshes.filter((m) => m.name === "dessert-balloon-envelope").length }; })()`);
  check(!t.on && !t.stickOnly && t.balloon.tied && !t.balloon.on && d.balloon.on && d.balloon.colliders && d.story === 5 && me.n === 1, `the balloon back on its pegs, colliders on, story 5, buttons back (${JSON.stringify({ tied: t.balloon.tied, on: d.balloon.on, story: d.story })})`);
  await ev(`${D}.teleport(${B.x + 0.2}, ${B.y + 0.3}, ${B.z - 0.1}); true`); await sleep(1800);
  await ev(statsOff); await jpg("6-back-in-hub"); await ev(statsOn);
  // 5. a later visit can fly again
  check(await openConfirm(), "the confirm again on the next visit");
  await sleep(300);
  check(await press(".story-choice", "Ya, terbang!"), "click Ya, terbang!");
  check(await waitFor(c, `${D}.takeoff().on`, "take-off 2", 10), "a second take-off starts");
  check(await waitFor(c, `(() => { try { const f = ${D}.flight(); return !!f && f.phase === "intro"; } catch (e) { return false; } })()`, "zone intro 2", 240), "and loads the zone again");
  const ex = c.logs.filter((l) => l.startsWith("EXC"));
  check(ex.length === 0, `no exceptions (${ex.length})${ex.length ? " " + ex[0] : ""}`);
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally {
  c.close();
  await new Promise((r) => setTimeout(r, 1200)); // (let Chrome quit, then remove its own profile folder)
  try { rmSync(c.profile, { recursive: true, force: true }); } catch (e) { /* busy */ }
}
log(fails ? `${fails} CHECK(S) FAILED` : "ALL CHECKS PASSED");
writeFileSync(join(outDir, `drive-log${tag}.txt`), out.join("\n") + "\n");
process.exit(fails ? 1 : 0);
