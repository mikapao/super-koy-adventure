// T148 shots + browser checks (headless Chrome, dev server :5181, @2x):
//   P  the Stages panel with a played save: all of it on screen, no scroll (run with W=844 H=390 and W=390 H=844); the dropdown's real entries
//   O  the dropdown opened (Chrome's own list if headless draws it, else the same <select> shown as a list box)
//   C  keyboard: down to "Cupcake Cliffs", Enter (-> Play), Enter: spoke 3 from its start, the progress kept
//   E  every intro started from the title (forest, village, snow, candy fresh) advances with Enter, Space, a tap and gamepad A
//   S  the boss / outro scripts with lines (?story= preview; candy-outro.txt is still empty) advance with Enter, Space, a tap and gamepad A
// Run from the repo root: CHROME=... TMPDIR=/tmp/ska PORT=5181 [W=844 H=390] [ONLY=POCES] node team/reports/T148-shots/tools/shots.mjs team/reports/T148-shots
import { openChrome, D, ready, waitFor } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T148-shots", port = process.env.PORT || 5181, only = process.env.ONLY || "POCES";
const W = Number(process.env.W || 844), H = Number(process.env.H || 390), size = `${W}x${H}`;
let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) fails++; };
const KEYP = "superKoyAdventure.progress";
const played = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], snowMapUnlocked: true, gems: { forest: 50, "candy-s1": 9 },
  dessert: { keys: [true, true, false, false, false], done: [true, true, false, false, false], introSeen: true, riverClean: false } };

function helpers(c) {
  const { send, ev, sleep } = c;
  const keyCodes = { Enter: 13, Space: 32, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, Escape: 27 };
  const key = async (code, mods = 0) => {
    const k = code === "Space" ? " " : code;
    await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: keyCodes[code], modifiers: mods, ...(code === "Space" ? { text: " " } : {}) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: keyCodes[code], modifiers: mods });
    await sleep(120);
  };
  const tap = async (x = W / 2, y = H * 0.4) => {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    await sleep(120);
  };
  const padA = async () => { // a fake gamepad (navigator.getGamepads overridden): A down for a few frames, then up
    await ev(`(() => { if (!window.__pad) { window.__pad = { connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] }; Object.defineProperty(navigator, "getGamepads", { value: () => [window.__pad], configurable: true }); } window.__pad.buttons[0].pressed = true; return true; })()`);
    await sleep(200);
    await ev(`window.__pad.buttons[0].pressed = false; true`);
    await sleep(200);
  };
  const setSave = (o) => ev(`localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(o))}); true`);
  const getSave = () => ev(`JSON.parse(localStorage.getItem(${JSON.stringify(KEYP)}) || "null")`);
  const tapToPlay = async () => {
    await waitFor(c, `!!document.querySelector(".splash, .screen")`, "splash", 20);
    await sleep(600);
    await key("Enter");
    await waitFor(c, `[...document.querySelectorAll(".title button")].some((b) => b.offsetParent && b.textContent === "Stages")`, "title", 20);
    await sleep(1400);
  };
  const boot = async (save) => {
    const url = `http://localhost:${port}/?stats`;
    await send("Page.navigate", { url }); await sleep(1200);
    await ev(`localStorage.clear(); true`);
    if (save) await setSave(save);
    await send("Page.navigate", { url });
    await tapToPlay();
  };
  const click = (expr) => ev(`(() => { const b = ${expr}; if (b) b.click(); return !!b; })()`);
  const openStages = async () => { await click(`[...document.querySelectorAll(".title button")].find((b) => b.offsetParent && b.textContent === "Stages")`); await sleep(1200); };
  const pickValue = () => ev(`document.querySelector(".stage-select").value`);
  // keyboard only: arrows on the focused dropdown until it shows `value`
  const keyTo = async (value) => {
    for (let i = 0; i < 30; i++) {
      const v = await pickValue();
      if (v === value) return true;
      const all = await ev(`[...document.querySelector(".stage-select").options].map((o) => o.value)`);
      await key(all.indexOf(value) > all.indexOf(v) ? "ArrowDown" : "ArrowUp");
    }
    return false;
  };
  const storyState = () => ev(`(() => { const r = document.querySelector(".screen.story"); const t = document.querySelector(".story-text"), n = document.querySelector(".story-next"); return { open: !!r && r.style.display !== "none", text: t ? t.textContent : "", done: !!n && n.style.visibility !== "hidden" }; })()`);
  // waits for a fully shown line, presses, and checks that the story moved on (a new line or the end)
  const advance = async (label, press) => {
    if (!(await waitFor(c, `(() => { const r = document.querySelector(".screen.story"), n = document.querySelector(".story-next"); return !!r && r.style.display !== "none" && document.querySelector(".story-box.on") && n && n.style.visibility !== "hidden"; })()`, `${label}: line shown`, 40))) { fails++; return false; }
    const before = await storyState();
    await press();
    let moved = false;
    for (let i = 0; i < 60 && !moved; i++) { const s = await storyState(); moved = !s.open || s.text !== before.text; if (!moved) await sleep(50); }
    check(moved, `${label}: "${before.text.slice(0, 50)}" -> moved on`);
    return moved;
  };
  return { key, tap, padA, setSave, getSave, boot, click, openStages, pickValue, keyTo, storyState, advance };
}

if (only.includes("P")) {
  const c = await openChrome(outDir);
  const h = helpers(c);
  try {
    await h.boot({ ...played, checkpoint: { stage: "candy-s1", index: 0 } });
    await h.openStages();
    await waitFor(c, `[...document.querySelector(".stage-select").options].some((o) => o.value === "at:snow:0")`, "checkpoint counts", 30);
    await c.sleep(500);
    const box = await c.ev(`(() => { const r = document.querySelector(".stage-panel").getBoundingClientRect(), se = document.scrollingElement; return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight, sw: se.scrollWidth, sh: se.scrollHeight }; })()`);
    check(box.l >= 0 && box.t >= 0 && box.r <= box.w && box.b <= box.h, `${size}: the whole panel on screen (${box.l.toFixed(0)}, ${box.t.toFixed(0)}) - (${box.r.toFixed(0)}, ${box.b.toFixed(0)}) of ${box.w} x ${box.h}`);
    check(box.sw <= box.w && box.sh <= box.h, `${size}: no page scroll (${box.sw} x ${box.sh})`);
    const sizes = await c.ev(`[".stage-select", ".stage-panel .btn.play", ".stage-panel .btn.back"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return s + " " + Math.round(r.width) + "x" + Math.round(r.height); })`);
    console.log(`     ${size}: ${sizes.join(", ")}`);
    const groups = await c.ev(`[...document.querySelectorAll(".stage-select optgroup")].map((g) => g.label + ": " + [...g.querySelectorAll("option")].map((o) => o.textContent).join(", "))`);
    for (const g of groups) console.log(`     ${g}`);
    check(groups.length === 3 && /Dessert Town: Dessert Town - start fresh, Hub, Caramel Riverbank, Marshmallow Meadow, Cupcake Cliffs, Crumbly Biscuit Ruins, Candy Cane Sky-Bridge$/.test(groups[2]), "the Dessert Town group: fresh, Hub, the 5 spokes by name, no checkpoints");
    check((await h.pickValue()) === "play:candy-s1", `default = the Continue place (Caramel Riverbank): ${await h.pickValue()}`);
    check(await c.ev(`document.activeElement === document.querySelector(".stage-select")`), "the dropdown has the focus");
    await c.shot(`panel-${size}`, 300);
    // the longest names on the closed dropdown
    await c.ev(`(() => { const s = document.querySelector(".stage-select"); s.value = "fresh:candy"; s.dispatchEvent(new Event("change")); return true; })()`);
    await c.shot(`panel-${size}-longest-name`, 300);
    await c.ev(`(() => { const s = document.querySelector(".stage-select"); s.value = "play:candy-s5"; s.dispatchEvent(new Event("change")); return true; })()`);
    await c.shot(`panel-${size}-sky-bridge`, 300);
    if (W > H) { // a second look: keyboard down to Cupcake Cliffs, focus on Play
      await h.keyTo("play:candy-s3"); await h.key("ArrowRight");
      check(await c.ev(`document.activeElement === document.querySelector(".stage-panel .btn.play")`), "right arrow: Play has the focus");
      await c.shot(`panel-${size}-cupcake-play-focus`, 300);
    }
    const exc = c.logs.filter((l) => l.startsWith("EXC"));
    check(exc.length === 0, `no exceptions${exc.length ? " " + exc.slice(0, 2).join(" | ") : ""}`);
  } finally { c.close(); }
}

if (only.includes("O")) {
  const c = await openChrome(outDir);
  const h = helpers(c);
  try {
    await h.boot(played);
    await h.openStages();
    await waitFor(c, `[...document.querySelector(".stage-select").options].some((o) => o.value === "at:snow:0")`, "checkpoint counts", 30);
    // Chrome's own list: click the dropdown (headless may draw the popup outside the page picture)
    const r = await c.ev(`(() => { const r = document.querySelector(".stage-select").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await h.tap(r.x, r.y);
    await c.shot(`dropdown-open-chrome-popup-${size}`, 600); // (headless Chrome draws the popup outside the page picture: this shot shows only the closed dropdown)
    await c.ev(`document.querySelector(".stage-select").blur(); true`);
    // the same entries as a list box (size = number of rows), scrolled to the Dessert Town group
    await c.ev(`(() => { const s = document.querySelector(".stage-select"); s.size = ${W > H ? 7 : 12}; s.style.height = "auto"; s.style.borderRadius = "20px"; s.style.padding = "6px 10px"; document.querySelector(".stage-select-arrow").style.display = "none"; document.querySelector(".stage-panel").style.bottom = "8px"; const og = [...s.querySelectorAll("optgroup")].pop(); s.value = "play:candy-s3"; s.scrollTop = og.offsetTop - 4; return true; })()`);
    await c.shot(`dropdown-list-dessert-group-${size}`, 400);
  } finally { c.close(); }
}

if (only.includes("C")) {
  const c = await openChrome(outDir);
  const h = helpers(c);
  try {
    await h.boot(played);
    await h.openStages();
    check(await h.keyTo("play:candy-s3"), "keyboard: down to Cupcake Cliffs");
    await h.key("Enter");
    check(await c.ev(`document.activeElement === document.querySelector(".stage-panel .btn.play")`), "Enter on the dropdown: Play has the focus");
    await c.shot("cupcake-cliffs-chosen-play-focus", 200);
    await h.key("Enter");
    check(await waitFor(c, ready("candy-s3"), "candy-s3 load", 300), "Enter on Play: Cupcake Cliffs (candy-s3) loads");
    await c.sleep(2500);
    const info = await c.ev(`(() => { const g = ${D}.gems(), p = ${D}.pos(), r = ${D}.rail(); return { cps: g.checkpoints.length, pos: { x: p.x, y: p.y, z: p.z }, start: r[0], d: ${D}.dessert() }; })()`);
    const dist = Math.hypot(info.pos.x - info.start[0], info.pos.z - info.start[2]);
    check(dist < 4, `she stands at the spoke start (${dist.toFixed(2)} m from the rail start)`);
    check(info.d.keys.filter(Boolean).length === 2 && info.d.done.filter(Boolean).length === 2 && info.d.introSeen, `progress kept (2 keys, 2 spokes done, intro seen)`);
    await c.shot("cupcake-cliffs-spoke3-start", 300);
    const exc = c.logs.filter((l) => l.startsWith("EXC"));
    check(exc.length === 0, `no exceptions${exc.length ? " " + exc.slice(0, 2).join(" | ") : ""}`);
  } finally { c.close(); }
}

if (only.includes("E")) {
  const runs = [
    { name: "forest", value: "play:forest", save: { unlocked: ["forest"] } },
    { name: "village", value: "play:village", save: { unlocked: ["forest", "snow"], cleared: ["forest"] } },
    { name: "snow", value: "play:snow", save: { unlocked: ["forest", "snow"], cleared: ["forest"], snowMapUnlocked: true }, empty: true }, // snow-intro.txt has no lines yet: straight into the stage
    { name: "candy fresh", value: "fresh:candy", save: played },
  ];
  for (const run of runs) {
    const c = await openChrome(outDir);
    const h = helpers(c);
    try {
      await h.boot(run.save);
      await h.openStages();
      await c.sleep(800);
      check(await h.keyTo(run.value), `${run.name}: keyboard to ${run.value}`);
      await h.key("Enter"); // -> Play
      await h.key("Enter"); // play
      if (run.empty) {
        check(await waitFor(c, `${D}.state() === "playing"`, `${run.name}: stage`, 300), `${run.name}: no intro lines in the script yet: the stage loads straight away`);
        check(await c.ev(`${D}.dessert().stage`) === "snow", `${run.name}: the snow map loaded`);
        continue;
      }
      const tag = run.name.replace(" ", "-");
      if (await h.advance(`${run.name} intro from the title: Enter`, async () => { await c.shot(`intro-${tag}-1-before-enter`, 0); await h.key("Enter"); })) {
        await c.sleep(250);
        if (run.name === "forest" || run.name === "candy fresh") await c.shot(`intro-${tag}-2-after-enter`, 0);
      }
      await h.advance(`${run.name} intro: Enter again`, () => h.key("Enter"));
      await h.advance(`${run.name} intro: Space`, () => h.key("Space"));
      await h.advance(`${run.name} intro: tap`, () => h.tap());
      await h.advance(`${run.name} intro: gamepad A`, () => h.padA());
      const exc = c.logs.filter((l) => l.startsWith("EXC"));
      check(exc.length === 0, `${run.name}: no exceptions${exc.length ? " " + exc.slice(0, 2).join(" | ") : ""}`);
    } finally { c.close(); }
  }
}

if (only.includes("S")) {
  for (const id of ["forest-boss", "forest-outro", "snow-boss", "snow-outro"]) {
    const c = await openChrome(outDir);
    const h = helpers(c);
    try {
      await c.send("Page.navigate", { url: `http://localhost:${port}/?story=${id}` });
      await c.sleep(1500);
      await h.advance(`${id}: Enter`, () => h.key("Enter"));
      await h.advance(`${id}: Space`, () => h.key("Space"));
      await h.advance(`${id}: tap`, () => h.tap());
      await h.advance(`${id}: gamepad A`, () => h.padA());
    } finally { c.close(); }
  }
}
console.log(fails ? `${fails} CHECK(S) FAILED` : "ALL CHECKS PASSED");
