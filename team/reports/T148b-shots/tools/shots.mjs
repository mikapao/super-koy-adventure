// T148b shots + checks: the Stages panel with two dropdowns (Stage, Where). Dev server :5181 only.
// CHROME=... TMPDIR=/tmp/ska PORT=5181 [W=844 H=390] node team/reports/T148b-shots/tools/shots.mjs team/reports/T148b-shots
import { openChrome, waitFor } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T148b-shots", port = process.env.PORT || 5181;
const W = Number(process.env.W || 844), H = Number(process.env.H || 390), size = `${W}x${H}`;
let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) fails++; };
const save = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], snowMapUnlocked: true, gems: { forest: 50 },
  dessert: { keys: [true, true, false, false, false], done: [true, true, false, false, false], introSeen: true, riverClean: false } };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const codes = { Enter: 13, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39 };
const key = async (code) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code, windowsVirtualKeyCode: codes[code] }); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: codes[code] }); await sleep(120); };
const q = (i) => `document.querySelectorAll(".stage-select")[${i}]`;
try {
  const url = `http://localhost:${port}/?stats`;
  await send("Page.navigate", { url }); await sleep(1200);
  await ev(`localStorage.clear(); localStorage.setItem("superKoyAdventure.progress", ${JSON.stringify(JSON.stringify(save))}); true`);
  await send("Page.navigate", { url });
  await waitFor(c, `!!document.querySelector(".splash, .screen")`, "splash", 20); await sleep(600); await key("Enter");
  await waitFor(c, `[...document.querySelectorAll(".title button")].some((b) => b.offsetParent && b.textContent === "Stages")`, "title", 20); await sleep(1400);
  await ev(`[...document.querySelectorAll(".title button")].find((b) => b.textContent === "Stages").click(); true`);
  await waitFor(c, `[...${q(1)}.options].length > 1`, "where filled", 10); await sleep(1000);
  const info = async (tag) => {
    const box = await ev(`(() => { const r = document.querySelector(".stage-panel").getBoundingClientRect(), se = document.scrollingElement; return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight, sw: se.scrollWidth, sh: se.scrollHeight }; })()`);
    check(box.l >= 0 && box.t >= 0 && box.r <= box.w && box.b <= box.h, `${size} ${tag}: panel on screen (${box.l | 0},${box.t | 0})-(${box.r | 0},${box.b | 0}) of ${box.w}x${box.h}`);
    check(box.sw <= box.w && box.sh <= box.h, `${size} ${tag}: no page scroll`);
    console.log("    ", (await ev(`[".stage-select", ".stage-select:nth-of-type(1)", ".btn.play", ".btn.back"].slice(0,1).concat([".btn.play", ".btn.back"]).map((s) => { const r = document.querySelector(".stage-panel " + s).getBoundingClientRect(); return s + " " + Math.round(r.width) + "x" + Math.round(r.height); })`)).join(", "));
  };
  console.log("Stage:", await ev(`[...${q(0)}.options].map((o) => o.textContent).join(" | ")`), "| value", await ev(`${q(0)}.value`));
  console.log("Where:", await ev(`[...${q(1)}.options].map((o) => o.textContent).join(" | ")`), "| value", await ev(`${q(1)}.value`));
  check(await ev(`${q(0)}.value === "candy" && ${q(1)}.value === "play:candy"`), "default: Dessert Town / Hub");
  check(await ev(`document.activeElement === ${q(0)}`), "Stage has the focus first");
  await info("dessert");
  await c.shot(`panel-${size}-dessert`, 300);
  // keyboard: up to Snow Mountain, Where follows
  await key("ArrowUp");
  check(await ev(`${q(0)}.value === "snow" && ${q(1)}.value === "play:village"`), "up on Stage: Snow Mountain / Village");
  await key("ArrowUp");
  check(await ev(`${q(0)}.value === "forest" && ${q(1)}.value === "play:forest"`), "up again: Magical Forest / Start");
  console.log("Where:", await ev(`[...${q(1)}.options].map((o) => o.textContent).join(" | ")`));
  await key("Enter"); check(await ev(`document.activeElement === ${q(1)}`), "Enter on Stage -> Where has the focus");
  await key("ArrowDown"); await key("ArrowDown");
  await key("Enter"); check(await ev(`document.activeElement.classList.contains("play")`), "Enter on Where -> Play has the focus");
  await info("forest");
  await c.shot(`panel-${size}-forest-play-focus`, 300);
  check(c.logs.filter((l) => l.startsWith("EXC")).length === 0, "no exceptions");
} finally { c.close(); }
console.log(fails ? `FAILED ${fails}` : "ALL CHECKS PASSED");
