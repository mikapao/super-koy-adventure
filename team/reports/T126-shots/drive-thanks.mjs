// T126 item 2 drive: the giver's thanks play at once when a counter fills. Save seeded with wood 4/5 and maths 4/5 (fish, cook thanked).
// (a) wood: shoot the last tree, pick up the 5th bundle -> the woodcutter's done lines open in the dialog box by themselves (no walk / talk);
// (b) maths: talk to the child, answer the 5th question -> the quiz closes -> the child's done lines play at once; then all four thanked,
// the elder's star. Logs the frames between the fill and the dialog. CHROME=... TMPDIR=/tmp/ska node team/reports/T126-shots/drive-thanks.mjs [high|low]
import { open, sleep } from "./lib.mjs";
import { writeFileSync } from "node:fs";
const GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-low", OUT = "team/reports/T126-shots";
const b = await open("thanks-" + GFX);
const { ev, send, D } = b;
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const press = async (code, k, vk, ms = 80) => { await key("keyDown", code, k, vk); await sleep(ms); await key("keyUp", code, k, vk); };
const Q = (id) => ev(`JSON.parse(localStorage.getItem("superKoyAdventure.progress")).villageQuests.quests.${id}`);
const text = () => ev(`(() => { const t = document.querySelector('.story-text'); const box = t && t.closest('.story, .story-box, .talk') || t; return t && box && getComputedStyle(box).display !== 'none' && box.offsetParent !== null ? t.textContent : ''; })()`);
const list = () => ev(`(() => { const l = document.querySelector('.questlist'); return l ? [...l.querySelectorAll('.ql-row')].map((r) => r.textContent + (r.classList.contains('done') ? ' [tick]' : '')) : null; })()`);
const out = { gfx: GFX };
async function closeDialog(lines) {
  for (let i = 0; i < 40; i++) {
    await sleep(700);
    const t = await text(); if (t && lines[lines.length - 1] !== t) lines.push(t);
    if ((await ev(`${D}.talkIndex()`)) < 0) break;
    await press("Enter", "Enter", 13);
  }
  await sleep(800);
}
try {
  const save = { unlocked: ["forest", "snow"], cleared: ["forest"], gems: {}, checkpoint: null, snowMapUnlocked: false, villageQuests: { v: 2, stage: "questsActive", quests: { wood: { state: "active", count: 4 }, fish: { state: "thanked", count: 3 }, maths: { state: "active", count: 4 }, cook: { state: "thanked", count: 3 } } } };
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `try{ if (!sessionStorage.getItem('t126')) { localStorage.clear(); localStorage.setItem("superKoyAdventure.progress", ${JSON.stringify(JSON.stringify(save))}); sessionStorage.setItem('t126','1'); } }catch(e){}` });
  await b.nav(`http://localhost:5180/?stage=village&stats&gfx=${GFX}`);
  await ev(`(document.querySelector('.tap, .tap-to-play, button.tap') || document.body).click()`);
  await press("Space", " ", 32);
  await b.waitPlay();
  out.listStart = await list();
  // (a) wood: the one tree left
  const w = await ev(`${D}.wood()`); const tr = w.trees.find((t) => t.state !== "gone" && t.hp > 0) || w.trees[0];
  out.tree = tr;
  await ev(`${D}.teleport(${tr.x}, 0.6, ${tr.z - 2.6})`); await sleep(600); await ev(`${D}.facePoint(${tr.x}, ${tr.z})`);
  out.chop = [];
  for (let i = 0; i < 30; i++) { const t = (await ev(`${D}.wood()`)).trees.find((x) => x.id === tr.id); out.chop.push([t && t.hp, t && t.state, JSON.stringify(await ev(`${D}.pos()`))]); if (!t || t.hp <= 0) break; await ev(`${D}.facePoint(${tr.x}, ${tr.z})`); await press("KeyJ", "j", 74); await sleep(450); }
  let bund = null; for (let i = 0; i < 40 && !bund; i++) { await sleep(200); const ww = await ev(`${D}.wood()`); bund = ww && ww.bundles.find((x) => x.state === "drop"); }
  out.bundle = bund;
  await ev(`window.__fillFrame = null; window.__dlgFrame = null; ${D}.scene().onBeforeRenderObservable.add(() => { try { const q = JSON.parse(localStorage.getItem("superKoyAdventure.progress")).villageQuests.quests.wood; if (window.__fillFrame === null && q.count >= 5) window.__fillFrame = window.__frame; if (window.__dlgFrame === null && ${D}.talkIndex() >= 0) window.__dlgFrame = window.__frame; } catch (e) {} })`);
  const tsBundle = Date.now();
  await ev(`${D}.teleport(${bund.x}, 0.6, ${bund.z})`);
  let t = ""; for (let i = 0; i < 60 && !t; i++) { await sleep(150); t = await text(); }
  out.wood = { msToDialog: Date.now() - tsBundle, fillFrame: await ev("window.__fillFrame"), dialogFrame: await ev("window.__dlgFrame"), firstLine: t, stateWhileOpen: await Q("wood"), playerMoved: false };
  await b.shot(`${OUT}/2a-wood-thanks-at-once${TAG}.png`);
  const lines = [t]; await closeDialog(lines);
  out.wood.lines = lines; out.wood.after = await Q("wood"); out.listAfterWood = await list();
  await b.shot(`${OUT}/2b-wood-ticked-list${TAG}.png`);
  // (b) maths: the child (talk once, the quiz, the 5th right answer)
  let v, shown = false;
  for (let k = 0; k < 60 && !shown; k++) { v = (await ev(`${D}.villagers()`)).find((x) => x.type === "child" && (x.copy ?? 1) === 1) || (await ev(`${D}.villagers()`)).find((x) => x.id && /child/.test(x.id)); await ev(`${D}.teleport(${v.x + 1.2}, 0.6, ${v.z - 0.6})`); for (let i = 0; i < 6 && !shown; i++) { await sleep(100); shown = await ev(`${D}.interactShown()`); } }
  await press("KeyE", "e", 69);
  let asked = false;
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    const n = await ev(`document.querySelectorAll('.story-choice:not([disabled])').length`);
    if (n) { asked = true; await b.shot(`${OUT}/2c-maths-question${TAG}.png`); break; }
    await press("Enter", "Enter", 13);
  }
  out.maths = { asked };
  await ev(`window.__mFill = null; ${D}.scene().onBeforeRenderObservable.add(() => { try { const q = JSON.parse(localStorage.getItem("superKoyAdventure.progress")).villageQuests.quests.maths; if (window.__mFill === null && q.count >= 5) window.__mFill = window.__frame; } catch (e) {} })`);
  for (let k = 0; k < 4 && (await Q("maths")).count < 5; k++) { // try the buttons in turn until "Benar" (a wrong one is only "try again")
    await ev(`(() => { const b = document.querySelector('.story-choice:not([disabled])'); if (b) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' })); return true; })()`); await sleep(1500);
  }
  out.maths.countAfter = (await Q("maths")).count;
  // no key / tap from here: the "Benar" note goes on by itself, the quiz closes, the child's thanks must open on their own
  let mt = ""; const t0 = Date.now();
  for (let i = 0; i < 80; i++) { await sleep(250); mt = await text(); if (mt && !/Benar|Berapa|coba/.test(mt)) break; mt = ""; }
  out.maths.msAfterAnswer = Date.now() - t0; out.maths.frameThanksSeen = await ev("window.__frame");
  out.maths.fillFrame = await ev("window.__mFill"); out.maths.firstLine = mt; out.maths.stateWhileOpen = await Q("maths");
  await b.shot(`${OUT}/2d-maths-thanks-after-quiz${TAG}.png`);
  const ml = [mt]; await closeDialog(ml);
  out.maths.lines = ml; out.maths.after = await Q("maths");
  out.listEnd = await list();
  out.stage = await ev(`JSON.parse(localStorage.getItem("superKoyAdventure.progress")).villageQuests.stage`);
  out.elderStar = (await ev(`${D}.questMarks()`)).length;
  await b.shot(`${OUT}/2e-all-ticked-elder-star${TAG}.png`);
  out.compilesAfterPlay = await b.compiles();
  out.errors = b.logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 20);
  console.log(JSON.stringify(out, null, 1));
  writeFileSync(`${OUT}/drive-thanks${TAG}.json`, JSON.stringify(out, null, 1));
} finally { b.close(); }
