// T161: the ways in and out of the castle in headless Chrome on :5181 (never 5180):
//   1. the sky zone's end: ?stage=candy-sky&dev&cp=end, the auto-pilot glides into the dock -> fade -> the castle stage loads (skyDone saved);
//   2. the moored balloon at the castle's dock: interact -> "Pulang ke Kota Permen?" (Ya, pulang! / Nanti dulu) -> Nanti dulu: nothing; again ->
//      Ya -> fade -> the hub at Tier 3 (spawn t3).
//   CHROME=... TMPDIR=/tmp/ska node team/reports/T161-shots/tools/drive-way.mjs [outDir]
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor } from "../../T145-shots/tools/cdp.mjs";
const outDir = process.argv[2] || "team/reports/T161-shots", PORT = Number(process.env.PORT || 5181);
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const out = []; let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const shot = async (name, wait = 400) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); const f = join(outDir, `${name}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`shot ${f}`); };
const key = async (code, k, vk) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: vk }); await sleep(120); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: vk }); };
const asking = `(() => { const b = document.querySelector(".story-choices"); return !!b && b.style.display === "flex" && b.offsetParent !== null; })()`;
const ui = `(() => { const t = document.querySelector(".story-text"); return { text: t ? t.textContent : "", yes: [...document.querySelectorAll(".story-choices .story-choice")].map((b) => b.textContent), no: [...document.querySelectorAll(".story-choices .story-choice-stop")].map((b) => b.textContent) }; })()`;
const press = (sel, text) => ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent === ${JSON.stringify(text)}); if (!b) return false; b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); b.click && b.click(); return true; })()`);
const stageIs = (id) => `(() => { try { const d = ${D}.dessert(); return ${D}.state() === "playing" && !d.busy && d.stage === ${JSON.stringify(id)}; } catch (e) { return false; } })()`;
try {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
  await ev(`(() => { localStorage.clear(); localStorage.setItem("superKoyAdventure.progress", JSON.stringify({ unlocked: ["forest", "snow", "candy"], dessert: { keys: [true, true, true, true, false], done: [true, true, true, true, true], introSeen: true, story: 5 } })); return true; })()`);
  // 1. the sky zone's end
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-sky&stats&dev&cp=end` }); await sleep(800);
  check(await waitFor(c, `(() => { try { const f = ${D}.flight(); return !!f && (f.phase === "fly" || f.phase === "count"); } catch (e) { return false; } })()`, "flight", 60), "the sky zone at its end zone");
  await waitFor(c, `${D}.flight() && ${D}.flight().phase === "fly"`, "fly", 20);
  await ev(`${D}.flightAuto(true)`);
  check(await waitFor(c, stageIs("candy-castle"), "castle after the glide", 90), "the glide into the dock -> fade -> the castle stage loads");
  const d = await ev(`${D}.flight() || null`), p = await ev(`${D}.pos()`), sky = await ev(`(() => JSON.parse(localStorage.getItem("superKoyAdventure.progress")).dessert.skyDone)()`);
  check(d === null && sky === true && Math.hypot(p.x - 1, p.z + 171.4) < 1, `skyDone saved (${sky}), Koy on the castle's dock (${JSON.stringify(p)})`);
  await sleep(800); await shot("14-sky-end-castle-arrival");
  // 2. the balloon's question
  const B = await ev(`${D}.castle().balloon && { x: -3.2, z: -174.2 }`);
  await ev(`${D}.teleport(${B.x + 1.7}, 0.1, ${B.z + 1.7})`); await ev(`${D}.facePoint(${B.x}, ${B.z})`); await sleep(700);
  check(await ev(`${D}.interactShown()`), "the interact button at the balloon");
  await key("KeyE", "e", 69);
  check(await waitFor(c, asking, "ask", 10), "E asks");
  const u = await ev(ui);
  check(/Pulang ke Kota Permen\?/.test(u.text) && u.yes.includes("Ya, pulang!") && u.no.includes("Nanti dulu"), `the question: ${JSON.stringify(u)}`);
  await shot("15-balloon-go-home-question");
  await press(".story-choices .story-choice-stop", "Nanti dulu"); await sleep(900);
  check(!(await ev(asking)) && (await ev(`${D}.dessert().stage`)) === "candy-castle", "Nanti dulu: nothing happens");
  await key("KeyE", "e", 69);
  await waitFor(c, asking, "ask again", 10);
  await press(".story-choices .story-choice", "Ya, pulang!");
  check(await waitFor(c, stageIs("candy"), "hub", 60), "Ya, pulang! -> fade -> the hub");
  const ph = await ev(`${D}.pos()`), sp = await ev(`${D}.hub().spawns.t3`);
  check(Math.hypot(ph.x - sp.x, ph.z - sp.z) < 1.5, `at Tier 3 (spawn t3): ${JSON.stringify(ph)}`);
  await sleep(800); await shot("16-home-hub-tier3");
  log(`logs: ${c.logs.filter((l) => /EXC|rror/.test(l)).slice(0, 8).join(" | ") || "no errors"}`);
} finally {
  writeFileSync(join(outDir, "drive-way.txt"), out.join("\n") + `\n${fails} fails\n`);
  console.log(`${fails} fails`);
  c.close();
}
