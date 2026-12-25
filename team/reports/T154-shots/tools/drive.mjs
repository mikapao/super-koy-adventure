// T154: the giant cotton-candy balloon in headless Chrome (844 x 390 @2x) on the dev server :5181 (never 5180 = the owner's phone).
//   CHROME=... TMPDIR=... node team/reports/T154-shots/tools/drive.mjs <mode> [outDir]      env PORT (5181), PHONE=1, GFX=low
// modes:
//   qa      the viewer's QA sheet (?model=balloon&view=sheet) -> team/art/dessert-balloon-qa.jpg (+ the single views in outDir)
//   art     the two placeholder key arts (game shots, 2688 x 1512, a small "placeholder" note) -> public/keyarts/dessert-town-balloon01/02.jpeg
//   drive   a save at story step 4 with all 5 spokes done: the star over the elder, her balloon scene (first line on picture 01), step 5, the
//           balloon there (meshes + colliders) under the black screen, shots near Koy / from Tier 1 / across the courtyard / Koy in the basket /
//           the coming-soon banner, the dev Step 4 / 5 buttons live, a reload at step 5, the T147 fresh start (no balloon); shader links in play
//   numbers ?stats draw calls / triangles at fixed views with the balloon off (Step 4) and on (Step 5): numbers<tag>.json
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor, camHook, camFree } from "../../T145-shots/tools/cdp.mjs";
const mode = process.argv[2] || "drive", outDir = process.argv[3] || "team/reports/T154-shots", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high";
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = (GFX === "low" ? "-low" : "") + (process.env.PHONE ? "-phone" : "");
const KEYP = "superKoyAdventure.progress";
const ALL = [true, true, true, true, true];
const SAVE4 = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: [true, true, true, true, false], done: ALL, introSeen: true, story: 4 } };
const SAVE5 = { ...SAVE4, dessert: { ...SAVE4.dessert, story: 5 } };
const B = { x: -6.2, y: 28, z: -4.2 }; // hub.balloon (candy.json)
const out = [];
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const jpg = async (name, dir = outDir, wait = 300) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); const f = join(dir, name.endsWith(".jpg") || name.endsWith(".jpeg") ? name : name + ".jpg"); writeFileSync(f, Buffer.from(r.result.data, "base64")); console.log("shot", f); return f; };
const hideUi = `(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`;
const statsOff = `(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = 'hidden'; return true; })()`;
const statsOn = `(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = ''; return true; })()`;
const statsText = `[...document.querySelectorAll('div')].filter(d=>d.style.top==='72px').map(d=>d.textContent).join('|')`;
const parse = (t) => ({ dc: +(t.match(/draw calls (\d+)/) || [0, 0])[1], tris: +(t.match(/triangles (\d+)/) || [0, 0])[1] });
const storyText = `(() => { const t = document.querySelector(".story-text"); return t && t.offsetParent !== null ? t.textContent : ""; })()`;
const storyPic = `(() => { const ims = [...document.querySelectorAll(".story-pic")].filter((i) => i.offsetParent !== null && getComputedStyle(i).opacity > 0.5); return ims.map((i) => (i.getAttribute("src") || "").split("/").pop()).join(","); })()`;
const marks = `[...document.querySelectorAll(".questmark")].filter((m) => m.style.display !== "none").map((m) => ({ x: parseFloat(m.style.left), y: parseFloat(m.style.top) }))`;
const tap = async () => { await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 422, y: 300, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 422, y: 300, button: "left", clickCount: 1 }); };
const key = async (code, vk) => { const k = code.replace("Key", "").toLowerCase(); await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code === "Enter" ? "Enter" : k, windowsVirtualKeyCode: vk }); await sleep(120); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code === "Enter" ? "Enter" : k, windowsVirtualKeyCode: vk }); };
const lineDone = `(() => { const n = document.querySelector(".story-next"); return !!n && n.offsetParent !== null && n.style.visibility === "visible"; })()`;
const typed = async () => { for (let i = 0; i < 80; i++) { if (await ev(lineDone)) return ev(storyText); if (i > 3 && !(await ev(storyText))) return ""; await sleep(300); } return ev(storyText); };
const playing = `(() => { try { return ${D}.state() === "playing" && !${D}.dessert().busy && ${D}.talkIndex() < 0; } catch (e) { return false; } })()`;
async function through(stopAt = null) {
  const pics = [], lines = [];
  for (let i = 0; i < 400; i++) {
    if (await ev(playing)) break;
    const p = await ev(storyPic); if (p && !pics.includes(p)) pics.push(p);
    const t = await typed(); if (t && !lines.includes(t)) lines.push(t);
    if (stopAt && t && stopAt(t)) return { pics, lines, stopped: true };
    await tap(); await sleep(500);
  }
  return { pics, lines };
}
const dess = () => ev(`${D}.dessert()`);
const setSave = (s) => ev(`localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(s))}); true`);
async function loadHub(save, spawn = "t3", extra = "") {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(800);
  await setSave(save);
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy&dev&stats&gfx=${GFX}&spawn=${spawn}${extra}` });
  if (!(await waitFor(c, ready("candy"), "hub load", 300))) throw new Error("hub load timed out");
  await sleep(1500);
  return ev("window.__playFrame || window.__frame");
}
const view = async (at, cam, wait = 2200) => { await ev(`${D}.teleport(${at.join(",")}); true`); if (cam) await ev(camHook(...cam)); await sleep(wait); };
const stats = async () => { const s = []; for (let k = 0; k < 4; k++) { s.push(parse(await ev(statsText))); await sleep(300); } return { dc: Math.max(...s.map((q) => q.dc)), tris: Math.max(...s.map((q) => q.tris)) }; };
const clickStory = (n) => ev(`(() => { const b = document.querySelector('button[data-story="${n}"]'); if (!b) return null; b.click(); return b.closest(".dev-section").querySelector(".dev-msg").textContent; })()`);
// the views (Koy's spot, the camera [px, py, pz, tx, ty, tz])
const VIEWS = {
  near: { at: [-2.9, 28.3, -2.6], cam: [5.2, 33.6, -10.6, -5.2, 31.2, -3.6] },          // the balloon on Tier 3 near Koy (from the gangplank side)
  tier1: { at: [1.5, 0.3, -24.5], cam: [3.2, 3.6, -31.5, -3.2, 27, -2.5] },              // from Tier 1 (the courtyard's south side, looking up)
  courtyard: { at: [20.5, 0.3, -9.5], cam: [27.5, 7.5, -21.5, -4.5, 31.5, -3.5] },       // across the courtyard (from its south-east corner)
  bridge: { at: [0, 3.7, -40], cam: [2.5, 9.5, -52, -2.5, 28, -2] },                     // the portal / bridge view of the cake top (the cherry stays clear)
  basket: { at: [B.x + 0.2, B.y + 0.3, B.z - 0.1], cam: [B.x + 5.8, B.y + 4.6, B.z - 5.2, B.x, B.y + 0.9, B.z] }, // Koy standing in the basket
  elder: { at: [4.2, 28.3, -2.9], cam: [8.6, 32.4, -8.6, 1.4, 29.8, -1.9] },             // the elder's star (step 4 + all done)
};
try {
  if (mode === "qa") {
    for (const v of ["sheet", "front", "side", "top", "basket"]) {
      await send("Page.navigate", { url: `http://localhost:${PORT}/?model=balloon&view=${v}` });
      await waitFor(c, "!!(window.skaBalloon && window.skaBalloon.ready)", "viewer", 60); await sleep(2500);
      if (v === "sheet") { const t = await ev("window.skaBalloon.tris"); log(`viewer: ${t} tris`); await jpg("dessert-balloon-qa", "team/art"); }
      await jpg(`qa-${v}`);
    }
  } else if (mode === "art") {
    await send("Emulation.setDeviceMetricsOverride", { width: 1344, height: 756, deviceScaleFactor: 2, mobile: false });
    await loadHub(SAVE5);
    await ev(hideUi);
    const note = (n) => ev(`(() => { const d = document.createElement("div"); d.id = "ph-note"; d.textContent = "PLACEHOLDER - key art to come (dessert-town-balloon0${n})"; d.style.cssText = "position:fixed;right:18px;bottom:14px;z-index:99;padding:6px 14px;border-radius:10px;background:rgba(255,255,255,.78);color:#8a4a62;font:600 15px system-ui,sans-serif;visibility:visible"; document.body.append(d); return true; })()`);
    // 01: Koy and the Wafer Elder on Tier 3, the giant balloon behind them
    await view([1.15, 28.3, -2.85], [7.4, 30.6, -8.6, -1.6, 31.2, -2.6], 3000);
    await ev(`${D}.teleport(1.15, 28.3, -2.85); true`); await sleep(400);
    await note(1); await jpg("dessert-town-balloon01.jpeg", "public/keyarts", 600);
    await ev(`document.getElementById("ph-note").remove(); true`);
    // 02: the balloon in full (Koy beside its door)
    await view([-3.6, 28.3, -3.5], [9.5, 31.2, -15.5, -5.8, 34.4, -4.0], 3000);
    await note(2); await jpg("dessert-town-balloon02.jpeg", "public/keyarts", 600);
  } else if (mode === "numbers") {
    const res = { views: {} };
    const pf = await loadHub(SAVE5);
    await ev(statsOn);
    for (const [name, v] of Object.entries(VIEWS)) {
      await clickStory(5); await view(v.at, v.cam, 2600); const on = await stats();
      await clickStory(4); await sleep(1500); const off = await stats();
      res.views[name] = { on, off, dDc: on.dc - off.dc, dTris: on.tris - off.tris };
      log(`${name}: ${JSON.stringify(res.views[name])}`);
    }
    await ev(camFree);
    const links = await ev("window.__links.map((l) => ({ frame: l.frame }))");
    res.links = { total: links.length, inPlay: links.filter((l) => l.frame > pf + 1).length };
    log(`shader links: ${res.links.total} total, ${res.links.inPlay} in play (Step 4 / 5 clicked ${Object.keys(VIEWS).length * 2} times)`);
    res.exceptions = c.logs.filter((l) => l.startsWith("EXC")).slice(0, 5);
    writeFileSync(join(outDir, `numbers${tag}.json`), JSON.stringify(res, null, 1));
  } else { // drive
    const pf = await loadHub(SAVE4);
    let d = await dess();
    check(d.story === 4 && d.storyNpc === "elder", `step 4 + all spokes done: the star waits over ${d.storyNpc}`);
    check(d.balloon && d.balloon.on === false && d.balloon.colliders === false, `no balloon before step 5 (meshes ${d.balloon && d.balloon.on}, colliders ${d.balloon && d.balloon.colliders})`);
    await ev(statsOff);
    await view(VIEWS.elder.at, VIEWS.elder.cam);
    const m = await ev(marks);
    check(m.length === 1, `one star on screen (${m.length})${m[0] ? ` at (${m[0].x.toFixed(0)}, ${m[0].y.toFixed(0)})` : ""}`);
    await jpg(`1-star-over-elder-step4-alldone${tag}`);
    await ev(camFree);
    // the balloon scene
    const ed = (await ev(`${D}.residents()`)).list.find((v) => v.id === "elder"), yw = 106.76 * Math.PI / 180;
    await ev(`${D}.teleport(${ed.x + Math.sin(yw) * 1.4}, ${ed.y + 0.3}, ${ed.z + Math.cos(yw) * 1.4}); true`); await sleep(1200);
    check(await ev(`${D}.interactShown()`), "the talk button shows at the elder");
    await key("KeyE", 69);
    check(await waitFor(c, `(${storyPic}).includes("dessert-town-balloon01")`, "balloon scene", 25), "talking to the elder plays picture dessert-town-balloon01");
    check((await ev(marks)).length === 0, "the star is gone while the scene plays");
    const first = await typed(); log(`scene first line: ${first}`);
    await jpg(`2-scene-first-line${tag}`, outDir, 200);
    const sc = await through();
    log(`scene pictures: ${sc.pics.join(" | ")}; lines ${sc.lines.length + 1}`);
    check(sc.pics.some((p) => p.includes("balloon01")) && sc.pics.some((p) => p.includes("balloon02")) && sc.pics.every((p) => /dessert-town-balloon0[12]/.test(p)), "the scene = pictures balloon01 + 02");
    await sleep(1500); d = await dess();
    check(d.story === 5 && d.storyNpc === null && (await ev(marks)).length === 0, `step 5 after the scene, no star (step ${d.story}, star ${d.storyNpc})`);
    check(d.balloon.on && d.balloon.colliders, `the balloon is there: meshes ${d.balloon.on}, colliders ${d.balloon.colliders} (${d.balloon.pieces} pieces, ${d.balloon.tris} tris, materials ${d.balloon.materials.join(" / ")})`);
    const saved = await ev(`JSON.parse(localStorage.getItem(${JSON.stringify(KEYP)}))`);
    check(saved.dessert && saved.dessert.story === 5, `saved story ${saved.dessert && saved.dessert.story}`);
    // the elder's talk at step 5
    await ev(`${D}.teleport(${ed.x + Math.sin(yw) * 1.4}, ${ed.y + 0.3}, ${ed.z + Math.cos(yw) * 1.4}); true`); await sleep(1200);
    await key("KeyE", 69); await sleep(1500);
    const et = await through();
    check(!et.pics.length && et.lines.some((l) => /balon/i.test(l)), `the elder at step 5 points to the balloon (${et.lines[0] || ""})`);
    // shots
    for (const name of ["near", "tier1", "courtyard", "bridge"]) { await view(VIEWS[name].at, VIEWS[name].cam, 2600); await jpg(`3-${name}${tag}`); }
    // Koy in the basket (she stands on the tier top inside the wall), the coming-soon message
    await view(VIEWS.basket.at, VIEWS.basket.cam, 2600);
    const pos = await ev(`${D}.pos()`);
    check(Math.hypot(pos.x - B.x, pos.z - B.z) < 1.0 && Math.abs(pos.y - B.y) < 0.05, `Koy stands in the basket on the tier top (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`);
    check(await ev(`${D}.interactShown()`), "the interact button shows in the basket");
    await jpg(`4-koy-in-basket${tag}`);
    await key("KeyE", 69);
    await waitFor(c, `${D}.dessert().bannerOn`, "banner", 3); // (the banner fades in on the next animation frame: slower on the phone profile)
    const ban = await dess();
    check(ban.bannerOn && /segera hadir/.test(ban.banner) && ban.stage === "candy" && ban.story === 5, `the coming-soon banner: "${ban.banner}" (still in the hub)`);
    await jpg(`5-coming-soon${tag}`, outDir, 100);
    // the dev Step buttons (live)
    const m4 = await clickStory(4); await sleep(900); d = await dess();
    check(!d.balloon.on && !d.balloon.colliders && d.storyNpc === "elder", `dev Step 4: the balloon goes, the star is back over the elder (${m4})`);
    const m5 = await clickStory(5); await sleep(900); d = await dess();
    check(d.balloon.on && d.balloon.colliders && d.storyNpc === null, `dev Step 5: the balloon is back (${m5})`);
    await ev(camFree);
    const links = await ev("window.__links.map((l) => ({ frame: l.frame, defs: l.defs.slice(0, 160) }))");
    const inPlay = links.filter((l) => l.frame > pf + 1);
    check(inPlay.length === 0, `shader links: ${links.length} at load, ${inPlay.length} in play (the scene, the balloon appearing, Step 4 / 5)${inPlay.length ? " " + JSON.stringify(inPlay.slice(0, 2)) : ""}`);
    // a reload at step 5: the balloon is there from the load
    await loadHub(SAVE5, "t3"); d = await dess();
    check(d.story === 5 && d.balloon.on && d.balloon.colliders, "a reload at step 5: the balloon is there from the start");
    // the T147 fresh start (title -> Stages -> Dessert Town - start fresh): step 0, no balloon
    await send("Page.navigate", { url: `http://localhost:${PORT}/?dev&stats` });
    await waitFor(c, `!!document.querySelector(".splash, .screen")`, "splash", 30); await sleep(800);
    await key("Enter", 13);
    await waitFor(c, `[...document.querySelectorAll(".title button")].some((b) => b.offsetParent && b.textContent === "Stages")`, "title", 30); await sleep(1400);
    await ev(`[...document.querySelectorAll(".title button")].find((b) => b.offsetParent && b.textContent === "Stages").click(); true`); await sleep(1200);
    await ev(`(() => { const [s, w] = document.querySelectorAll(".stage-panel select"); s.value = "candy"; s.dispatchEvent(new Event("change")); w.value = "fresh:candy"; w.dispatchEvent(new Event("change")); return true; })()`);
    await ev(`[...document.querySelectorAll(".stage-panel button")].find((b) => b.textContent === "Play").click(); true`);
    await waitFor(c, `(${storyText}).length > 10`, "intro", 40);
    await through();
    check(await waitFor(c, ready("candy"), "hub after the fresh start", 300), "the hub loads after the fresh start's arrival scene");
    await sleep(1200); d = await dess();
    check(d.story === 1 && d.balloon && !d.balloon.on && !d.balloon.colliders, `the fresh start: step ${d.story}, no balloon (meshes ${d.balloon && d.balloon.on}, colliders ${d.balloon && d.balloon.colliders})`);
    const ex = c.logs.filter((l) => l.startsWith("EXC"));
    check(ex.length === 0, `no exceptions (${ex.length})${ex.length ? " " + ex[0] : ""}`);
  }
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally { c.close(); }
log(fails ? `${fails} CHECK(S) FAILED` : "ALL CHECKS PASSED");
writeFileSync(join(outDir, `${mode}-log${tag}.txt`), out.join("\n") + "\n");
