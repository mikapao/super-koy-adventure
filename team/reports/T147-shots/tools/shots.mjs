// T147 shots (headless Chrome 844 x 390 @2x, dev server :5181):
//   part A  each spoke: start at the new checkpoint (?stage=candy-sN&dev&cp=k), a fixed camera ahead of the pad looking back at the challenge
//           (Mikoy + the totem in front, the challenge behind), the play view, then a walk over the whole rail: 0 shader links in play;
//   part B  the Stages panel with a played save (keys, done spokes, the intro seen, the river clean, a spoke checkpoint), the Dessert Town
//           row's checkpoint buttons; the big Dessert Town button -> the intro's first line -> the hub at the portal, no gate glowing, the
//           save reset; then Hub and Spoke 3 / checkpoint 2 with a played save keep the progress.
// Run from the repo root: CHROME=... TMPDIR=/tmp/ska PORT=5181 node team/reports/T147-shots/tools/shots.mjs team/reports/T147-shots
import { openChrome, D, ready, waitFor, camHook, camFree } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T147-shots", port = process.env.PORT || 5181, only = process.env.ONLY || "AB";
const NEW = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 2 }; // the new checkpoint's index (0-based) per spoke
const NAME = { 1: "s1-cp1b-after-pillars-lift", 2: "s2-cp2b-after-pond", 3: "s3-cp3b-after-summit-climb", 4: "s4-cp4b-after-collapse-run", 5: "s5-cp5c-after-wind-bridge-2" };
const BACK = { 1: 15, 2: 14, 3: 12, 4: 16, 5: 16 }; // how far back along the rail the camera looks (m)
let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) fails++; };
const KEYP = "superKoyAdventure.progress";
const hideHud = `(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`;

const spokes = (process.env.SPOKES || "1,2,3,4,5").split(",").map(Number); // (SPOKES=1 = only spoke 1)
if (only.includes("A")) for (const n of spokes) {
  const c = await openChrome(outDir);
  try {
    const id = `candy-s${n}`, k = NEW[n];
    await c.send("Page.navigate", { url: `http://localhost:${port}/?stage=${id}&dev&stats&cp=${k + 1}` });
    if (!(await waitFor(c, ready(id), `${id} load`, 300))) { fails++; continue; }
    await c.sleep(2500);
    const info = await c.ev(`(() => { const g = ${D}.gems(), p = ${D}.pos(); return { cps: g.checkpoints, pos: { x: p.x, y: p.y, z: p.z }, saved: ${D}.dessert().checkpoint }; })()`);
    const cp = info.cps[k];
    check(Math.hypot(info.pos.x - cp.x, info.pos.z - cp.z) < 1.5, `${id}: starts at checkpoint ${k + 1} (${cp.x.toFixed(1)}, ${cp.y.toFixed(1)}, ${cp.z.toFixed(1)}), she is at (${info.pos.x.toFixed(1)}, ${info.pos.y.toFixed(1)}, ${info.pos.z.toFixed(1)})`);
    check(info.saved && info.saved.stage === id && info.saved.index === k, `${id}: saved for Continue ${JSON.stringify(info.saved)}`);
    check(Math.abs(info.pos.y - cp.y) < 0.2, `${id}: standing on the pad (y ${info.pos.y.toFixed(2)} vs ${cp.y})`);
    await c.shot(`${NAME[n]}-play`, 300);
    // the fixed view: from ahead of the pad (and a little to the side), looking back along the rail at the challenge
    const v = await c.ev(`(() => { const r = ${D}.rail().map((q) => ({ x: q[0], y: q[1], z: q[2] })), cp = ${JSON.stringify(cp)}; let bi = 0, bd = 1e9; r.forEach((p, i) => { const d = Math.hypot(p.x - cp.x, p.z - cp.z); if (d < bd) { bd = d; bi = i; } });
      const cum = [0]; for (let i = 1; i < r.length; i++) cum.push(cum[i - 1] + Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z));
      const at = (d) => { let i = 1; while (i < r.length - 1 && cum[i] < d) i++; const a = r[i - 1], b = r[i], f = Math.max(0, Math.min(1, (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1))); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, tx: (b.x - a.x), tz: (b.z - a.z) }; };
      const d0 = cum[bi], ahead = at(d0 + 7), back = at(d0 - ${BACK[n]}), L = Math.hypot(ahead.tx, ahead.tz) || 1, lx = -ahead.tz / L, lz = ahead.tx / L;
      return { cam: [ahead.x + lx * 2.5, cp.y + 4.2, ahead.z + lz * 2.5], tgt: [back.x, back.y + 0.5, back.z] }; })()`);
    await c.ev(hideHud);
    await c.ev(camHook(...v.cam, ...v.tgt));
    await c.shot(NAME[n], 2500);
    // a wide view from higher up, further back along the challenge
    const w = await c.ev(`(() => { const r = ${D}.rail().map((q) => ({ x: q[0], y: q[1], z: q[2] })), cp = ${JSON.stringify(cp)}; let bi = 0, bd = 1e9; r.forEach((p, i) => { const d = Math.hypot(p.x - cp.x, p.z - cp.z); if (d < bd) { bd = d; bi = i; } });
      const cum = [0]; for (let i = 1; i < r.length; i++) cum.push(cum[i - 1] + Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z));
      const at = (d) => { let i = 1; while (i < r.length - 1 && cum[i] < d) i++; const a = r[i - 1], b = r[i], f = Math.max(0, Math.min(1, (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1))); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, tx: (b.x - a.x), tz: (b.z - a.z) }; };
      const d0 = cum[bi], ahead = at(d0 + 11), back = at(d0 - ${BACK[n] + 10}), L = Math.hypot(ahead.tx, ahead.tz) || 1, lx = -ahead.tz / L, lz = ahead.tx / L;
      return { cam: [ahead.x + lx * 4, cp.y + 9, ahead.z + lz * 4], tgt: [back.x, back.y, back.z] }; })()`);
    await c.ev(camHook(...w.cam, ...w.tgt));
    await c.shot(NAME[n] + "-wide", 2500);
    await c.ev(camFree);
    // walk the whole rail (every cell built): no shader compiles in play
    const playFrame = await c.ev("window.__playFrame || window.__frame");
    const rail = await c.ev(`${D}.rail()`); // ([x, y, z] points)
    let walked = 0;
    for (let i = 0; i < rail.length; i += 3) { await c.ev(`${D}.teleport(${rail[i][0]}, ${rail[i][1] + 0.6}, ${rail[i][2]}); true`); await c.sleep(90); const q = await c.ev(`${D}.pos()`); if (Math.hypot(q.x - rail[i][0], q.z - rail[i][2]) < 1.5) walked++; }
    check(walked >= Math.floor(rail.length / 3) - 1, `${id}: walked the rail (${walked} of ${Math.ceil(rail.length / 3)} teleports landed)`);
    await c.sleep(800);
    const links = await c.ev("window.__links.map((l) => ({ frame: l.frame, defs: l.defs.slice(0, 120) }))");
    const inPlay = links.filter((l) => l.frame > playFrame + 1);
    check(inPlay.length === 0, `${id}: ${inPlay.length} shader links during play (rail walk, ${links.length} in all)${inPlay.length ? " " + JSON.stringify(inPlay.slice(0, 2)) : ""}`);
    const exc = c.logs.filter((l) => l.startsWith("EXC"));
    check(exc.length === 0, `${id}: no exceptions${exc.length ? " " + exc.slice(0, 2).join(" | ") : ""}`);
  } finally { c.close(); }
}

if (only.includes("B")) {
  const played = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], snowMapUnlocked: true, gems: { forest: 50, "candy-s1": 9 },
    dessert: { keys: [true, true, false, false, false], done: [true, true, true, false, false], introSeen: true, riverClean: true }, checkpoint: { stage: "candy-s3", index: 1 } };
  const c = await openChrome(outDir);
  const { send, ev, sleep, shot } = c;
  const setSave = (o) => ev(`localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(o))}); true`);
  const getSave = () => ev(`JSON.parse(localStorage.getItem(${JSON.stringify(KEYP)}) || "null")`);
  const tapToPlay = async () => {
    await waitFor(c, `!!document.querySelector(".splash, .screen")`, "splash", 20);
    await sleep(600);
    await send("Input.dispatchKeyEvent", { type: "keyDown", code: "Enter", key: "Enter", windowsVirtualKeyCode: 13 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", code: "Enter", key: "Enter", windowsVirtualKeyCode: 13 });
    await waitFor(c, `[...document.querySelectorAll(".title button")].some((b) => b.offsetParent && b.textContent === "Stages")`, "title", 20);
    await sleep(1400);
  };
  const click = (expr) => ev(`(() => { const b = ${expr}; if (b) b.click(); return !!b; })()`);
  const openStages = async () => { await click(`[...document.querySelectorAll(".title button")].find((b) => b.offsetParent && b.textContent === "Stages")`); await sleep(1500); };
  try {
    const url = `http://localhost:${port}/?stats`; // (?stats: window.skaGame.debug)
    await send("Page.navigate", { url }); await sleep(1500);
    await setSave(played);
    await send("Page.navigate", { url });
    await tapToPlay();
    const contLine = await ev(`document.querySelector(".continue-line") ? document.querySelector(".continue-line").textContent : ""`);
    check(/Dessert Town/.test(contLine), `title: Continue line "${contLine}"`);
    await openStages();
    const row = await ev(`[...document.querySelectorAll(".cp-row")].map((r) => [...r.querySelectorAll("button")].map((b) => (b.dataset.stage || "") + ":" + b.textContent).join(" ")).join(" || ")`);
    console.log(`stages rows: ${row}`);
    const counts = await ev(`[1, 2, 3, 4, 5].map((n) => [...document.querySelectorAll('.cp-row button[data-stage="candy-s' + n + '"]')].filter((b) => b.dataset.cp !== undefined).length)`);
    check(JSON.stringify(counts) === JSON.stringify([2, 2, 2, 2, 4]), `Stages panel checkpoint buttons per spoke ${JSON.stringify(counts)}`);
    await ev(`(() => { for (const d of document.querySelectorAll('div')) if (d.style.top === '72px') d.style.visibility = 'hidden'; return true; })()`); // (the ?stats line)
    await shot("stages-panel-dessert-row", 600);
    // the big Dessert Town button: from scratch
    await click(`document.querySelector('.stage-panel button.stage[data-stage="candy"]')`);
    const storyUp = await waitFor(c, `(() => { const t = document.querySelector(".story-text"); return !!t && t.offsetParent !== null && t.textContent.length > 12; })()`, "intro", 30);
    check(storyUp, "the big Dessert Town button plays the intro story");
    await sleep(2500);
    const s1 = await getSave();
    check(!s1.dessert && !s1.checkpoint, `save during the intro: no dessert block, no checkpoint ${JSON.stringify({ dessert: s1.dessert, checkpoint: s1.checkpoint })}`);
    check(JSON.stringify(s1.unlocked) === JSON.stringify(played.unlocked) && JSON.stringify(s1.cleared) === JSON.stringify(played.cleared) && s1.snowMapUnlocked === true && JSON.stringify(s1.gems) === JSON.stringify(played.gems), "other progress kept (unlocks, cleared, snow map, gems)");
    await shot("fresh-1-intro-first-line", 300);
    // through the story by taps (a tap finishes a line / goes on). (Enter does not reach the story here: the title menu is still listening
    // while an intro started from the title plays and takes the key first; see the T147 notes.)
    for (let i = 0; i < 700; i++) {
      if (await ev(`(() => { try { return ${D}.state() === "playing" && ${D}.dessert().stage === "candy" && !${D}.dessert().busy; } catch (e) { return false; } })()`)) break;
      if (i % 25 === 0) console.log(`  story ${i}: ${await ev(`(() => { const t = document.querySelector(".story-text"); return t && t.offsetParent !== null ? t.textContent.slice(0, 50) : "(no story box)"; })()`)}`);
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 422, y: 300, button: "left", clickCount: 1 });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 422, y: 300, button: "left", clickCount: 1 });
      await sleep(700);
    }
    const okHub = await waitFor(c, ready("candy"), "hub", 300);
    check(okHub, "the hub loads after the intro");
    const playFrame = await ev("window.__frame");
    await sleep(2500);
    const d = await ev(`${D}.dessert()`), hubPos = await ev(`(() => { const p = ${D}.pos(), h = ${D}.hub(), s = h && h.spawns.portal; return s ? { d: Math.hypot(p.x - s.x, p.z - s.z) } : { d: 99 }; })()`);
    check(hubPos.d < 2, `at the hub portal (${hubPos.d.toFixed(2)} m from its spawn)`);
    check(JSON.stringify(d.done) === "[false,false,false,false,false]" && JSON.stringify(d.keys) === "[false,false,false,false,false]", `no spoke done, no keys ${JSON.stringify({ done: d.done, keys: d.keys })}`);
    check(!d.glowing || d.glowing.every((g) => !g), `no gate glowing ${JSON.stringify(d.glowing)}`);
    check(d.introSeen === true, "the intro counted as seen once it played");
    const river = await ev(`${D}.riverClean ? ${D}.riverClean() : null`);
    check(river && river.saved === false, `the river is polluted again ${JSON.stringify(river && river.saved)}`);
    await ev(hideHud);
    await shot("fresh-2-hub-portal-no-glow", 300);
    const links = await ev("window.__links.filter((l) => l.frame > " + (playFrame + 1) + ").length");
    check(links === 0, `hub after the fresh start: ${links} shader links in play`);

    // Hub keeps the progress
    await send("Page.navigate", { url }); await sleep(1500);
    await setSave(played);
    await send("Page.navigate", { url });
    await tapToPlay(); await openStages();
    await click(`[...document.querySelectorAll('.cp-row button[data-stage="candy"]')].find((b) => b.textContent === "Hub")`);
    check(await waitFor(c, ready("candy"), "hub (Hub button)", 120), "Hub button: the hub loads (no intro: it was seen)");
    await sleep(2000);
    const d2 = await ev(`${D}.dessert()`);
    check(JSON.stringify(d2.done) === "[true,true,true,false,false]" && JSON.stringify(d2.keys) === "[true,true,false,false,false]", `Hub button keeps the progress ${JSON.stringify({ done: d2.done, keys: d2.keys })}`);
    check(d2.glowing && d2.glowing.filter(Boolean).length === 3, `3 gates glow ${JSON.stringify(d2.glowing)}`);

    // Spoke 3, checkpoint 2 keeps the progress
    await send("Page.navigate", { url }); await sleep(1500);
    await setSave(played);
    await send("Page.navigate", { url });
    await tapToPlay(); await openStages();
    await click(`document.querySelector('.cp-row button[data-stage="candy-s3"][data-cp="1"]')`);
    check(await waitFor(c, ready("candy-s3"), "spoke 3 cp 2", 120), "Spoke 3 checkpoint 2 loads");
    await sleep(2000);
    const d3 = await ev(`${D}.dessert()`);
    check(JSON.stringify(d3.done) === "[true,true,true,false,false]" && d3.checkpoint && d3.checkpoint.stage === "candy-s3" && d3.checkpoint.index === 1, `Spoke 3 / 2 keeps the progress, saved there ${JSON.stringify({ done: d3.done, cp: d3.checkpoint })}`);
    await shot("spoke3-cp2-button-play", 300);
    const exc = c.logs.filter((l) => l.startsWith("EXC"));
    check(exc.length === 0, `title flow: no exceptions${exc.length ? " " + exc.slice(0, 2).join(" | ") : ""}`);
  } finally { c.close(); }
}
console.log(fails ? `${fails} FAILS` : "ALL CHECKS PASSED");
