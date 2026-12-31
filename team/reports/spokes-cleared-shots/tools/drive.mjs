import { openChrome, D, ready, waitFor } from "/home/paohaus/Projects/super-koy-adventure/team/reports/T164-shots/tools/cdp.mjs";
const out = process.argv[2];
const c = await openChrome(out);
try {
  await c.send("Page.navigate", { url: "http://localhost:5181/?stats" });
  await c.sleep(4000);
  // a save with Dessert Town unlocked but nothing done there
  await c.ev(`localStorage.setItem("superKoyAdventure.progress", JSON.stringify({ unlocked: ["forest","snow","candy"] })); true`);
  await c.send("Page.navigate", { url: "http://localhost:5181/?stats" });
  await c.sleep(4000);
  const clickText = async (t) => { const r = await c.ev(`(() => { const b = [...document.querySelectorAll("button")].find((e) => e.textContent.trim() === ${JSON.stringify(t)} && e.offsetParent); if (!b) return null; const q = b.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; })()`); if (!r) return false; for (const type of ["mousePressed", "mouseReleased"]) await c.send("Input.dispatchMouseEvent", { type, x: r.x, y: r.y, button: "left", clickCount: 1 }); return true; };
  for (const type of ["mousePressed", "mouseReleased"]) await c.send("Input.dispatchMouseEvent", { type, x: 422, y: 195, button: "left", clickCount: 1 });
  await c.sleep(5000);
  console.log("stages btn", await clickText("Stages"));
  await c.sleep(500);
  const sel = await c.ev(`(() => { const s = [...document.querySelectorAll("select")]; s[0].value = "candy"; s[0].dispatchEvent(new Event("change")); s[1].value = "spokes:candy"; s[1].dispatchEvent(new Event("change")); return [s[1].value, [...s[1].options].map((o) => o.textContent)]; })()`);
  console.log("where", JSON.stringify(sel));
  await c.shot("s1-panel", 300);
  console.log("play", await clickText("Play"));
  console.log("ready", await waitFor(c, ready("candy"), "hub", 60));
  await c.sleep(2500);
  const d = await c.ev(`(() => { const d = ${D}.dessert(); return { story: d.story, storyNpc: d.storyNpc, done: d.done, keys: d.keys, introSeen: d.introSeen, balloon: d.balloon && d.balloon.shown, glowing: d.glowing, state: ${D}.state() }; })()`);
  console.log("dessert", JSON.stringify(d));
  await c.shot("s2-hub", 300);
  // walk up to the elder (tier 3, spot 2.05 / -1.95) and talk
  const groundY = await c.ev(`(() => { const p = ${D}.pos(); return p.y; })()`);
  await c.ev(`${D}.teleport(2.05, 30, -0.6); true`);
  await c.sleep(2500);
  console.log("pos", JSON.stringify(await c.ev(`${D}.pos()`)), "interact", await c.ev(`${D}.interactShown ? ${D}.interactShown() : "n/a"`));
  const key = async (k, code) => { for (const type of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: k === "Enter" ? 13 : k.toUpperCase().charCodeAt(0) }); };
  await key("e", "KeyE");
  await c.sleep(1500);
  await c.shot("s3-elder-talk", 300);
  for (let i = 0; i < 40; i++) { await key("Enter", "Enter"); await c.sleep(700); const d2 = await c.ev(`${D}.dessert()`); if (d2.story === 5 && !d2.busy) { console.log("story 5 after", i, "taps"); break; } }
  await c.sleep(3000);
  const d3 = await c.ev(`(() => { const d = ${D}.dessert(); return { story: d.story, balloon: d.balloon, state: ${D}.state() }; })()`);
  console.log("after", JSON.stringify(d3));
  await c.shot("s4-after", 300);
  console.log("errors", c.logs.filter((l) => l.startsWith("EXC") || l.startsWith("error")).join("\n") || "none");
} finally { c.close(); }
