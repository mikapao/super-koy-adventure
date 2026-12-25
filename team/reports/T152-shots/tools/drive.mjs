// T152: the Dessert Town story chain in headless Chrome (844 x 390 @2x) on the dev server :5181 (never 5180 = the owner's phone).
//   CHROME=... TMPDIR=... node team/reports/T152-shots/tools/drive.mjs team/reports/T152-shots
// A fresh start from the title (Stages: Dessert Town - start fresh) -> picture 01 only -> the hub (step 1, the star over the baker) -> a stranger
// talk (child-3) -> the baker's scene (02-03, step 2) -> the star over guard-3 -> his scene (04-05, step 3) -> the star over the elder -> her
// scene (06-07, step 4) -> no star, child-3 knows Super Koy; the dev panel's Dessert story buttons; 0 shader links in play, no exceptions.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor, camHook, camFree } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T152-shots", PORT = Number(process.env.PORT || 5181);
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
const KEYP = "superKoyAdventure.progress";
const out = [];
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep, shot } = c;
const statsOff = `(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = 'hidden'; return true; })()`; // the ?stats overlays
const storyText = `(() => { const t = document.querySelector(".story-text"); return t && t.offsetParent !== null ? t.textContent : ""; })()`;
const storyPic = `(() => { const ims = [...document.querySelectorAll(".story-pic")].filter((i) => i.offsetParent !== null && getComputedStyle(i).opacity > 0.5); return ims.map((i) => (i.getAttribute("src") || "").split("/").pop()).join(","); })()`;
const marks = `[...document.querySelectorAll(".questmark")].filter((m) => m.style.display !== "none").map((m) => ({ x: parseFloat(m.style.left), y: parseFloat(m.style.top) }))`;
const tap = async () => { await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 422, y: 300, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 422, y: 300, button: "left", clickCount: 1 }); };
const key = async (code, vk) => { const k = code.replace("Key", "").toLowerCase(); await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code === "Enter" ? "Enter" : k, windowsVirtualKeyCode: vk }); await sleep(120); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code === "Enter" ? "Enter" : k, windowsVirtualKeyCode: vk }); };
// the line on screen once it is fully typed (the ▼ "next" mark shows), or whatever is there after ~25 s (a [wait] / a picture change)
const lineDone = `(() => { const n = document.querySelector(".story-next"); return !!n && n.offsetParent !== null && n.style.visibility === "visible"; })()`;
const typed = async () => { for (let i = 0; i < 80; i++) { if (await ev(lineDone)) return ev(storyText); if (i > 3 && !(await ev(storyText))) return ""; await sleep(300); } return ev(storyText); };
const res = async () => (await ev(`${D}.residents()`)).list;
const byId = async (id) => (await res()).find((v) => v.id === id);
const dess = () => ev(`${D}.dessert()`);
const playing = `(() => { try { return ${D}.state() === "playing" && !${D}.dessert().busy && ${D}.talkIndex() < 0; } catch (e) { return false; } })()`;
// taps through a story / talk; returns { pics: [...], lines: [...] }; `stopAt(text)` = stop (and return) while that line is on screen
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
const front = (v, d) => [v.x + Math.sin(v.yaw0 ?? v.yaw) * d, v.y + 0.3, v.z + Math.cos(v.yaw0 ?? v.yaw) * d];
const YAW = { baker: 77.42, "guard-3": -86.62, elder: 106.76, "child-3": -36.69 };
async function goTo(id, d) { const v = await byId(id); v.yaw0 = YAW[id] * Math.PI / 180; const p = front(v, d); await ev(`${D}.teleport(${p.join(",")}); true`); await sleep(400); return { v, p }; }
async function starView(id, d, name) {
  const { v, p } = await goTo(id, d);
  const bx = p[0] - v.x, bz = p[2] - v.z, L = Math.hypot(bx, bz);
  await ev(camHook(p[0] + (bx / L) * 4.5 + (bz / L) * 1.2, v.y + 3.2, p[2] + (bz / L) * 4.5 - (bx / L) * 1.2, v.x, v.y + 1.6, v.z));
  await sleep(2200);
  const m = await ev(marks), dd = await dess();
  check(dd.storyNpc === id && m.length === 1, `step ${dd.story}: one star (${m.length}), over ${dd.storyNpc}${m[0] ? ` at screen (${m[0].x.toFixed(0)}, ${m[0].y.toFixed(0)})` : ""}`);
  await ev(statsOff); await shot(name, 300);
  await ev(camFree);
}
async function talkTo(id) { await goTo(id, id === "child-3" ? -1.2 : 1.4); /* child-3 faces the baker: talk to her from behind, away from him */ await sleep(1200); const shown = await ev(`${D}.interactShown()`); await key("KeyE", 69); await sleep(1500); const ti = await ev(`${D}.talkIndex()`), l = await res(); check(ti >= 0 && l[ti] && l[ti].id === id, `the talk opens with ${id} (${ti >= 0 && l[ti] ? l[ti].id : "none"})`); return shown; }
try {
  const url = `http://localhost:${PORT}/?dev&stats`;
  await send("Page.navigate", { url }); await sleep(1500);
  await ev(`localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify({ unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: [true, false, false, false, false], done: [true, false, false, false, false], introSeen: true } }))}); true`);
  await send("Page.navigate", { url });
  await waitFor(c, `!!document.querySelector(".splash, .screen")`, "splash", 30); await sleep(800);
  await key("Enter", 13);
  await waitFor(c, `[...document.querySelectorAll(".title button")].some((b) => b.offsetParent && b.textContent === "Stages")`, "title", 30); await sleep(1400);
  const old = await dess();
  check(old.story === 4, `an old save (intro seen + key 1) loads as step 4 (got ${old.story})`);
  await ev(`[...document.querySelectorAll(".title button")].find((b) => b.offsetParent && b.textContent === "Stages").click(); true`); await sleep(1200);
  await ev(`(() => { const [s, w] = document.querySelectorAll(".stage-panel select"); s.value = "candy"; s.dispatchEvent(new Event("change")); w.value = "fresh:candy"; w.dispatchEvent(new Event("change")); return true; })()`);
  await ev(`[...document.querySelectorAll(".stage-panel button")].find((b) => b.textContent === "Play").click(); true`);
  check(await waitFor(c, `(${storyText}).length > 10`, "intro", 40), "Dessert Town - start fresh: the arrival scene plays");
  const first = await typed();
  log(`intro first line: ${first}`);
  check(/gerbang batu/.test(first) && (await ev(storyPic)).includes("dessert-town-intro01"), `picture 01 with its first line (${await ev(storyPic)})`);
  await shot("1-fresh-intro01-first-line", 200);
  const intro = await through();
  log(`intro pictures: ${intro.pics.join(" | ")}; lines ${intro.lines.length}`);
  check(intro.pics.every((p) => p.includes("intro01")), "the arrival scene shows only picture 01");
  check(await waitFor(c, ready("candy"), "hub", 300), "the hub loads after the arrival scene");
  const playFrame = await ev("window.__playFrame || window.__frame");
  await sleep(2500);
  let d = await dess();
  check(d.story === 1 && d.storyNpc === "baker", `step 1 after the arrival, the star waits over ${d.storyNpc}`);
  await starView("baker", 7, "2-star-over-baker");
  // a stranger: child-3 at step 1
  await talkTo("child-3");
  const before = await through();
  log(`child-3 before: ${before.lines.join(" / ")}`);
  check(before.lines.length && !before.lines.some((l) => /Super Koy/.test(l)) && before.lines.some((l) => /Paman Koki/.test(l)), "child-3 at step 1: a stranger, points to the baker");
  await talkTo("child-3"); await typed(); await shot("8a-talk-before-child3", 200); await through();
  // scene 2: the baker
  check(await talkTo("baker"), "the talk button shows at the baker");
  check(await waitFor(c, `(${storyPic}).includes("intro02")`, "scene 2", 20), "talking to the baker at step 1 plays picture 02");
  check((await ev(marks)).length === 0, "the star is gone while the scene plays");
  const s2first = await typed(); log(`scene 2 first line: ${s2first}`);
  await shot("3-scene2-baker-first-line", 200);
  const s2 = await through();
  log(`scene 2 pictures: ${s2.pics.join(" | ")}`);
  check(s2.pics.some((p) => p.includes("intro02")) && s2.pics.some((p) => p.includes("intro03")) && s2.pics.every((p) => /intro0[23]/.test(p)), "scene 2 = pictures 02 + 03");
  await sleep(1500); d = await dess();
  check(d.story === 2 && d.storyNpc === "guard-3", `step 2, the star moves to ${d.storyNpc}`);
  // the baker again (no scene: his step-2 talk)
  await talkTo("baker"); const b2 = await through();
  check(!b2.pics.length && b2.lines.some((l) => /jembatan cokelat/.test(l)), `the baker again at step 2: his normal talk (${b2.lines[0] || ""})`);
  // the elder at step 2: no skipping ahead (Tier 3)
  await goTo("elder", 1.4); await sleep(800); await key("KeyE", 69); await sleep(1500);
  const e2 = await through();
  check(!e2.pics.length && (await dess()).story === 2, `the elder at step 2: normal talk, no scene (${e2.lines[0] || ""})`);
  // scene 3: guard-3 on Tier 2
  await starView("guard-3", 4, "4-star-over-guard3");
  await talkTo("guard-3");
  check(await waitFor(c, `(${storyPic}).includes("intro04")`, "scene 3", 20), "talking to guard-3 at step 2 plays picture 04");
  const s3 = await through((t) => /Magic Puppupping/.test(t));
  await shot("5-scene3-guard-line", 200);
  const s3b = await through();
  const pics3 = [...s3.pics, ...s3b.pics];
  log(`scene 3 pictures: ${[...new Set(pics3)].join(" | ")}`);
  check(pics3.some((p) => p.includes("intro04")) && pics3.some((p) => p.includes("intro05")) && pics3.every((p) => /intro0[45]/.test(p)), "scene 3 = pictures 04 + 05");
  await sleep(1500); d = await dess();
  check(d.story === 3 && d.storyNpc === "elder", `step 3, the star moves to ${d.storyNpc}`);
  // scene 4: the elder
  await starView("elder", 5, "6-star-over-elder");
  await talkTo("elder");
  check(await waitFor(c, `(${storyPic}).includes("intro06")`, "scene 4", 20), "talking to the elder at step 3 plays picture 06");
  const s4 = await through((t) => /Petualangan dimulai/.test(t));
  await shot("7-scene4-elder-last-line", 200);
  const s4b = await through();
  const pics4 = [...s4.pics, ...s4b.pics];
  check(pics4.some((p) => p.includes("intro06")) && pics4.some((p) => p.includes("intro07")) && pics4.every((p) => /intro0[67]/.test(p)), "scene 4 = pictures 06 + 07");
  await sleep(1500); d = await dess();
  check(d.story === 4 && d.storyNpc === null && (await ev(marks)).length === 0, "step 4: no star anywhere");
  // after: child-3 knows Super Koy
  await talkTo("child-3"); const t1 = await typed(); await shot("8b-talk-after-child3", 200);
  const after = await through(); after.lines.unshift(t1);
  log(`child-3 after: ${after.lines.join(" / ")}`);
  check(after.lines.some((l) => /Super Koy/.test(l)), "child-3 at step 4 knows Super Koy");
  const saved = await ev(`JSON.parse(localStorage.getItem(${JSON.stringify(KEYP)}))`);
  check(saved.dessert && saved.dessert.story === 4, `saved: ${JSON.stringify(saved.dessert)}`);
  // the dev panel's Dessert story row (live in the hub)
  const click = (n) => ev(`(() => { const b = document.querySelector('button[data-story="${n}"]'); if (!b) return null; b.click(); return b.closest(".dev-section").querySelector(".dev-msg").textContent; })()`);
  const m2 = await click(2); await sleep(800);
  await goTo("guard-3", 4); await sleep(1500);
  check((await dess()).story === 2 && (await ev(marks)).length === 1, `dev Step 2: "${m2}", the star over guard-3 again`);
  const m0 = await click(0); await sleep(800);
  check((await dess()).story === 0 && (await ev(marks)).length === 0, `dev Step 0: "${m0}", no star`);
  // shader links / exceptions
  await sleep(500);
  const links = await ev("window.__links.map((l) => ({ frame: l.frame, defs: l.defs.slice(0, 160) }))");
  const inPlay = links.filter((l) => l.frame > playFrame + 1);
  check(inPlay.length === 0, `0 shader links in play (${links.length} at the load)${inPlay.length ? " " + JSON.stringify(inPlay.slice(0, 2)) : ""}`);
  const exc = c.logs.filter((l) => l.startsWith("EXC"));
  check(exc.length === 0, `no exceptions ${exc.slice(0, 3).join(" | ")}`);
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally {
  log(fails ? `${fails} FAILED` : "ALL CHECKS PASSED");
  writeFileSync(join(outDir, "drive-log.txt"), out.join("\n") + "\n\n" + c.logs.slice(-60).join("\n"));
  c.close();
}
