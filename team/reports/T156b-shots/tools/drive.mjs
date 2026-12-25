// T156b (copy of T156's drive.mjs; step 3 = a hazard triangle instead of the warm ring): the balloon sky zone in headless Chrome (844 x 390 @2x) on the dev server :5181 (never 5180 = the owner's phone).
//   CHROME=... TMPDIR=... node team/reports/T156b-shots/tools/drive.mjs <mode> [outDir]      env PORT (5181), PHONE=1 (Android UA + touch), GFX=low
// modes:
//   drive    the whole flow with checks + shots: the instructions box with both buttons, Ulangi (the first line again), Lanjut (keyboard Enter
//            on the second visit), the cloud 3-2-1, each section in flight with obstacles ahead (the T155 auto-pilot through the real game), a
//            warm depth-hint ring, a bump (a heart lost), 3 bumps -> the gentle restart after the last checkpoint (+ the banner), a checkpoint
//            arch, the castle at the start vs section 4, the dock arrival, the coming-soon menu, back to Dessert Town (skyDone saved), the
//            Stages panel entry; shader links after the first play frame (must be 0)
//   numbers  ?stats draw calls / triangles at fixed course points per section (numbers<tag>.json)
//   dev      ?cp=2 (no instructions, the gems before it), Esc during the 3-2-1 + Resume, dev "cannot get hurt", title Continue from a sky
//            checkpoint (its line, exactly the saved gems), ?cp=end (the glide -> the clear menu)
//   full     the auto-pilot flies the whole course from the start through the real game (0 bumps, every gem, the clear menu)
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor } from "../../T145-shots/tools/cdp.mjs";
const mode = process.argv[2] || "drive", outDir = process.argv[3] || "team/reports/T156b-shots", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high";
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = (GFX === "low" ? "-low" : "") + (process.env.PHONE ? "-phone" : "");
const KEYP = "superKoyAdventure.progress";
const out = [];
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const jpg = async (name, wait = 300) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 86 }); const f = join(outDir, `${name}${tag}.jpg`); writeFileSync(f, Buffer.from(r.result.data, "base64")); console.log("shot", f); return f; };
const statsText = `[...document.querySelectorAll('div')].filter(d=>d.style.top==='72px').map(d=>d.textContent).join('|')`;
const fpsText = `[...document.querySelectorAll('div')].filter(d=>/^fps/.test(d.textContent) && d.style.position==='fixed').map(d=>d.textContent).join('|')`;
const statsHide = (on) => ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = ${on ? "'hidden'" : "''"}; return true; })()`);
const parse = (t) => ({ dc: +(t.match(/draw calls (\d+)/) || [0, 0])[1], tris: +(t.match(/triangles (\d+)/) || [0, 0])[1], meshes: +(t.match(/meshes (\d+)/) || [0, 0])[1] });
const storyText = `(() => { const t = document.querySelector(".story-text"); return t && t.offsetParent !== null ? t.textContent : ""; })()`;
const lineDone = `(() => { const n = document.querySelector(".story-next"); return !!n && n.offsetParent !== null && n.style.visibility === "visible"; })()`;
const choices = `[...document.querySelectorAll(".story-choice")].filter((b) => b.offsetParent !== null).map((b) => b.textContent)`;
const pressChoice = (label) => ev(`(() => { const b = [...document.querySelectorAll(".story-choice")].find((x) => x.textContent === ${JSON.stringify(label)}); if (!b) return false; b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); return true; })()`);
const tapBox = () => ev(`(() => { const r = document.querySelector(".screen.story"); r.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); return true; })()`);
const key = async (code) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code === "Enter" ? "Enter" : code, windowsVirtualKeyCode: code === "Enter" ? 13 : 0 }); await sleep(80); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code === "Enter" ? "Enter" : code, windowsVirtualKeyCode: code === "Enter" ? 13 : 0 }); };
const fl = () => ev(`${D}.flight()`);
const setSave = (s) => ev(`localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(s))}); true`);
const SAVE = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: [true, true, true, true, false], done: [true, true, true, true, true], introSeen: true, story: 5 } };
async function load(extra = "", save = SAVE) {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(700);
  await ev(`localStorage.removeItem("superKoyAdventure.dev"); true`).catch(() => {});
  if (save) await setSave(save);
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-sky&dev&stats&gfx=${GFX}${extra}` });
  if (!(await waitFor(c, `(() => { try { const f = ${D}.flight(); return ${D}.state() === "playing" && !!f && !${D}.dessert().busy; } catch (e) { return false; } })()`, "flight load", 240))) throw new Error("flight load timed out");
  await sleep(600);
}
async function untilTyped(maxS = 30) { for (let i = 0; i < maxS * 5; i++) { if (await ev(lineDone)) return ev(storyText); if ((await ev(choices)).length) return ev(storyText); await sleep(200); } return ev(storyText); }
async function waitPhase(p, maxS = 30) { return waitFor(c, `(() => { try { return ${D}.flight().phase === ${JSON.stringify(p)}; } catch (e) { return false; } })()`, `phase ${p}`, maxS); }
async function links() { const pf = await ev("window.__playFrame || 0"); const L = await ev("window.__links.map((l) => ({ frame: l.frame, defs: (l.defs || '').slice(0, 140) }))"); return { total: L.length, inPlay: L.filter((l) => l.frame > pf + 1), pf }; }
const course = await (await fetch(`http://localhost:${PORT}/stages/candy-sky.json`)).json();

try {
  if (mode === "drive") {
    await load();
    // ---- 1. the instructions ----
    check((await fl()).phase === "intro", "the instructions open on a start from the beginning");
    const l1 = await untilTyped();
    check(/joystick/.test(l1), `line 1: "${l1}"`);
    check((await fl()).stickOnly, "touch: the jump / shoot / interact buttons are hidden (stick only)");
    await tapBox(); await sleep(300);
    const l2 = await untilTyped();
    check(/permata/.test(l2), `line 2: "${l2}"`);
    await sleep(400);
    const ch = await ev(choices);
    check(JSON.stringify(ch) === JSON.stringify(["Ulangi", "Lanjut"]), `the two buttons: ${JSON.stringify(ch)}`);
    await statsHide(true); await jpg("01-instructions-buttons"); await statsHide(false);
    await pressChoice("Ulangi"); await sleep(500);
    const l1b = await untilTyped();
    check(/joystick/.test(l1b) && (await ev(choices)).length === 0, "Ulangi: the first line again (no buttons yet)");
    await statsHide(true); await jpg("02-ulangi-first-line"); await statsHide(false);
    await tapBox(); await sleep(300); await untilTyped(); await sleep(400);
    await key("Enter"); // the usual confirm = Lanjut
    check(await waitPhase("count", 10), "Enter = Lanjut: the instructions close, the cloud 3-2-1 starts");
    check((await fl()).repeats === 1, "one Ulangi counted");
    await sleep(350);
    await statsHide(true); await jpg("03-countdown-3", 0); await statsHide(false);
    check((await fl()).s === 0, "the balloon waits during the 3-2-1");
    check(await waitPhase("fly", 10), "Terbang!: the balloon flies");
    await ev(`${D}.flightAuto(true)`);
    await sleep(3000);
    const f1 = await fl();
    check(f1.s > 5 && f1.fphase === "flying", `flying: s ${f1.s}`);
    // ---- 2. each section in flight with obstacles ahead (auto-pilot on the gem line) ----
    const secAt = { 1: 52, 2: 600, 3: 1125, 4: 1672 };
    for (const [n, s0] of Object.entries(secAt)) {
      await ev(`${D}.flightPlace(${s0}, 0, 0)`); await sleep(2600);
      const f = await fl();
      log(`section ${n}: s ${f.s}, obstacles on ${f.look.obstacles}, hints ${JSON.stringify(f.hints)}`);
      await statsHide(true); await jpg(`04-section-${n}`, 0); await statsHide(false);
    }
    // ---- 3. a hazard triangle: straight at a gumball 2.5 s ahead, held ----
    await ev(`${D}.flightAuto(false)`);
    const gum = course.obstacles.find((o) => o.type === "gumball");
    await ev(`${D}.flightPlace(${gum.s - 24}, ${gum.u}, ${gum.v})`); await sleep(900);
    await ev(`${D}.flightHold(true)`); await sleep(1600);
    const fh = await fl();
    check(fh.hints.some((h) => h.id === gum.id) && fh.look.guide.triangles.some((t) => t.id === gum.id), `a hazard triangle on the gumball ahead: ${JSON.stringify(fh.hints)}`);
    await statsHide(true); await jpg("05-hazard-triangle"); await statsHide(false);
    // ---- 4. a bump: let it fly into the gumball ----
    await ev(`${D}.flightHold(false)`); await sleep(3200);
    const fb = await fl();
    check(fb.bumps >= 1 && fb.hearts === 2, `a bump: bumps ${fb.bumps}, hearts ${fb.hearts}`);
    await statsHide(true); await jpg("06-bump-heart-lost", 0); await statsHide(false);
    // ---- 5. a checkpoint arch (the auto-pilot flies through checkpoint 1) ----
    await ev(`${D}.flightAuto(true)`);
    const cp0 = course.checkpoints[0];
    await ev(`${D}.flightPlace(${cp0.s - 34}, 0, 0)`); await sleep(1500);
    await statsHide(true); await jpg("07-checkpoint-arch", 0); await statsHide(false);
    await sleep(3500);
    const fc = await fl();
    check(fc.cp >= 0 && fc.checkpoint && fc.checkpoint.stage === "candy-sky", `checkpoint crossed: cp ${fc.cp}, saved ${JSON.stringify(fc.checkpoint)}`);
    // ---- 6. lose every heart -> the gentle restart after the last checkpoint ----
    await ev(`${D}.flightAuto(false)`);
    for (let k = 0; k < 6 && (await fl()).phase !== "lost"; k++) {
      const o = course.obstacles.find((x) => x.type === "gumball" && x.s > (k === 0 ? 650 : 0) && x.s < 1100) || gum;
      await ev(`${D}.flightPlace(${o.s - 12}, ${o.u}, ${o.v})`); await sleep(2600);
    }
    check(await waitPhase("lost", 10), "0 hearts: phase lost (the fade)");
    await waitFor(c, `(() => { try { const f = ${D}.flight(); return f.phase === "count" || f.phase === "fly"; } catch (e) { return false; } })()`, "restart", 20);
    const fr = await fl();
    const banner = await ev(`${D}.dessert().banner`);
    check(fr.hearts === 3 && fr.s > cp0.s && fr.s < cp0.s + 12 && fr.lost >= 1, `restart after checkpoint ${fr.cp + 1} with full hearts: s ${fr.s}, hearts ${fr.hearts}`);
    check(banner === "Ayo coba lagi, Super Koy!", `the line: "${banner}"`);
    await statsHide(true); await jpg("08-restart-at-checkpoint", 0); await statsHide(false);
    // ---- 7. the castle: start vs section 4 ----
    await ev(`${D}.flightPlace(2, 0, 0)`); await ev(`${D}.flightHold(true)`); await sleep(1200);
    const ca = (await fl()).look.castle;
    await statsHide(true); await jpg("09-castle-start"); await statsHide(false);
    await ev(`${D}.flightPlace(1850, 0, 6)`); await sleep(1200);
    const cb = (await fl()).look.castle;
    check(cb.scale > ca.scale, `the castle grows: scale ${ca.scale.toFixed(2)} at the start, ${cb.scale.toFixed(2)} in section 4 (real ${cb.dist.toFixed(0)} m)`);
    await statsHide(true); await jpg("10-castle-section-4"); await statsHide(false);
    await ev(`${D}.flightHold(false)`);
    // ---- 8. the dock arrival and the coming-soon menu ----
    await ev(`${D}.flightAuto(true)`);
    await ev(`${D}.flightPlace(${course.end.glideS - 30}, 0, -2)`);
    await waitFor(c, `(() => { try { return ${D}.flight().fphase === "glide"; } catch (e) { return false; } })()`, "glide", 30);
    await sleep(3600);
    await statsHide(true); await jpg("11-dock-arrival", 0); await statsHide(false);
    await waitFor(c, `(() => { try { return ${D}.state() === "clear" && !${D}.dessert().busy; } catch (e) { return false; } })()`, "clear menu", 30);
    const menu = await ev(`(() => { const s = [...document.querySelectorAll(".screen.clear")].find((x) => x.style.display !== "none"); return s ? s.innerText : ""; })()`);
    check(/segera hadir/.test(menu) && /Back to Dessert Town/.test(menu) && !/Next/.test(menu) && /of 85 gems/.test(menu), `the clear menu: ${JSON.stringify(menu)}`);
    const fd = await fl();
    check(fd.skyDone === true, "progress.dessert.skyDone saved");
    await statsHide(true); await jpg("12-coming-soon-menu"); await statsHide(false);
    const lk = await links();
    check(lk.inPlay.length === 0, `shader links: ${lk.total} at load, ${lk.inPlay.length} in play (instructions, 3-2-1, every section, the guide + triangles, bumps, the restart, a checkpoint, the dock)${lk.inPlay.length ? " " + JSON.stringify(lk.inPlay.slice(0, 3)) : ""}`);
    await ev(`(() => { const b = [...document.querySelectorAll(".screen.clear .btn")].find((x) => x.textContent === "Back to Dessert Town"); b.click(); return true; })()`);
    check(await waitFor(c, `(() => { try { return ${D}.state() === "playing" && ${D}.dessert().stage === "candy" && !${D}.dessert().busy; } catch (e) { return false; } })()`, "hub", 120), "Back to Dessert Town: the hub");
    const hubBtns = await ev(`(() => ["btn-jump", "btn-shoot"].map((id) => document.getElementById(id).style.display))()`);
    check(hubBtns.every((d) => d === ""), "the hub: the touch buttons are back");
    // ---- 9. the Stages panel entry ----
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` });
    await waitFor(c, `!!document.querySelector(".splash, .boot, body")`, "page", 20); await sleep(1200);
    await tapAnywhere();
    await sleep(2500);
    await ev(`(() => { const b = [...document.querySelectorAll("#ui .btn")].find((x) => x.textContent === "Stages"); if (b) b.click(); return !!b; })()`); await sleep(800);
    await ev(`(() => { const s = document.querySelectorAll("select")[0]; s.value = "candy"; s.dispatchEvent(new Event("change")); const w = document.querySelectorAll("select")[1]; w.value = "play:candy-sky"; w.dispatchEvent(new Event("change")); return true; })()`); await sleep(400);
    const where = await ev(`[...document.querySelectorAll("select")[1].options].map((o) => o.textContent)`);
    check(where.includes("Sky flight"), `Stages panel: Dessert Town -> Where ${JSON.stringify(where)}`);
    await jpg("13-stages-panel-sky-flight");
  } else if (mode === "numbers") {
    await load();
    // past the instructions straight into a held flight; fixed course points per section (the auto-pilot's u / v there)
    await pressChoiceAfterLines();
    await waitPhase("fly", 15);
    await ev(`${D}.flightAuto(true)`);
    const pts = { 1: [60, 240, 450], 2: [640, 780, 960], 3: [1160, 1300, 1500], 4: [1700, 1850, 2080] }, res = {};
    for (const [n, list] of Object.entries(pts)) {
      res[n] = [];
      for (const s0 of list) {
        const g = gemAt(s0);
        await ev(`${D}.flightPlace(${s0}, ${g.u}, ${g.v})`); await sleep(2200);
        const t = parse(await ev(statsText)), fp = await ev(fpsText), f = await fl();
        res[n].push({ s: f.s, ...t, fps: +(fp.match(/fps (\d+)/) || [0, 0])[1], obstacles: f.look.obstacles, clouds: f.look.clouds, gems: f.look.gems });
        log(`section ${n} s ${f.s}: ${t.dc} draw calls, ${t.tris} tris, ${t.meshes} meshes, ${fp.split("\n")[0]} (obstacles ${f.look.obstacles}, clouds ${f.look.clouds})`);
      }
    }
    const lk = await links();
    res.links = { total: lk.total, inPlay: lk.inPlay.length };
    log(`shader links: ${lk.total} at load, ${lk.inPlay.length} in play`);
    writeFileSync(join(outDir, `numbers${tag}.json`), JSON.stringify(res, null, 1));
  } else if (mode === "dev") {
    // ?cp=2: straight after checkpoint cloud 2 (no instructions), the gems before it counted
    await load("&cp=2");
    let f = await fl();
    const before = course.gems.filter((g) => g.s < course.checkpoints[1].s).length;
    check(f.phase === "count" || f.phase === "fly", `?cp=2: no instructions (phase ${f.phase})`);
    check(Math.abs(f.s - course.checkpoints[1].restart.s) < 1e-6 && f.cp === 1 && f.found === before, `?cp=2: s ${f.s}, cp ${f.cp}, gems ${f.found} = ${before} before it`);
    // pause during the 3-2-1 -> Resume starts it again
    if ((await fl()).phase === "count") {
      await key("Escape"); await sleep(300);
      check((await ev(`${D}.state()`)) === "paused" && (await fl()).phase === "wait", "Esc during the 3-2-1: paused, the count waits");
      await ev(`(() => { const b = [...document.querySelectorAll(".screen.pause .btn")].find((x) => x.textContent === "Resume"); b.click(); return true; })()`);
      check(await waitPhase("fly", 10), "Resume: the 3-2-1 again, then it flies");
    }
    // dev "cannot get hurt": a bump keeps every heart
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
    await ev(`localStorage.setItem("superKoyAdventure.dev", JSON.stringify({ skipStory: false, invincible: true, fps: false })); true`);
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-sky&dev&stats&gfx=${GFX}&cp=1` });
    await waitFor(c, `(() => { try { return ${D}.state() === "playing" && !!${D}.flight() && ${D}.flight().phase === "fly"; } catch (e) { return false; } })()`, "cp1 fly", 120);
    const gum = course.obstacles.find((o) => o.type === "gumball");
    await ev(`${D}.flightPlace(${gum.s - 12}, ${gum.u}, ${gum.v})`); await sleep(3000);
    f = await fl();
    check(f.bumps >= 1 && f.hearts === 3, `cannot get hurt: bumps ${f.bumps}, hearts ${f.hearts}`);
    await ev(`localStorage.removeItem("superKoyAdventure.dev"); true`);
    // Continue from a saved sky checkpoint: no instructions, exactly the saved gems
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
    await setSave({ ...SAVE, checkpoint: { stage: "candy-sky", index: 2, gems: [0, 1, 2, 5, 8], gemTotal: 85 } });
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stats&dev` }); await sleep(1500);
    await tapAnywhere(); await sleep(2500);
    const line = await ev(`(() => { const n = [...document.querySelectorAll("#ui *")].find((x) => /Sky flight - checkpoint/.test(x.textContent) && x.children.length === 0); return n ? n.textContent : ""; })()`);
    check(line === "Dessert Town - Sky flight - checkpoint 3", `the Continue line: "${line}"`);
    await ev(`(() => { const b = [...document.querySelectorAll("#ui .btn")].find((x) => x.textContent === "Continue"); if (b) b.click(); return !!b; })()`);
    await waitFor(c, `(() => { try { return ${D}.state() === "playing" && !!${D}.flight() && !${D}.dessert().busy; } catch (e) { return false; } })()`, "continue", 120);
    f = await fl();
    check(f.phase !== "intro" && f.cp === 2 && f.found === 5 && Math.abs(f.s - course.checkpoints[2].restart.s) < 1e-6, `Continue: after checkpoint 3 (s ${f.s}), the 5 saved gems, no instructions (${f.phase})`);
    // ?cp=end: the glide into the dock -> the clear menu
    await load("&cp=end");
    await waitFor(c, `(() => { try { return ${D}.state() === "clear"; } catch (e) { return false; } })()`, "end", 60);
    check((await ev(`${D}.state()`)) === "clear", "?cp=end: the glide into the dock, the coming-soon menu");
    const lk = await links();
    check(lk.inPlay.length === 0, `shader links in play: ${lk.inPlay.length}`);
  } else if (mode === "full") {
    await load();
    await pressChoiceAfterLines();
    await waitPhase("fly", 15);
    await ev(`${D}.flightAuto(true)`);
    const t0 = Date.now();
    await waitFor(c, `(() => { try { return ${D}.state() === "clear"; } catch (e) { return false; } })()`, "the dock", 1800);
    const f = await fl();
    log(`full flight: ${((Date.now() - t0) / 1000).toFixed(0)} s wall, flight time ${f.time} s, bumps ${f.bumps}, gems ${f.found} / ${f.total}`);
    check(f.bumps === 0 && f.found === f.total, "the auto-pilot through the real game: 0 bumps, every gem");
    const lk = await links();
    check(lk.inPlay.length === 0, `shader links in play: ${lk.inPlay.length}`);
  }
} catch (e) { fails++; log("ERROR " + (e && e.stack || e)); }
finally {
  const errs = c.logs.filter((l) => /EXC|error/i.test(l) && !/favicon|404/.test(l));
  if (errs.length) log("console errors:\n" + errs.slice(0, 12).join("\n"));
  log(`${fails ? "FAILED " + fails : "ALL OK"} (${mode}${tag})`);
  writeFileSync(join(outDir, `${mode}-log${tag}.txt`), out.join("\n") + "\n");
  c.close();
  await new Promise((r) => setTimeout(r, 1200)); // (T156b: let Chrome quit, then remove its profile folder: cdp.mjs close() removes it on a timer that process.exit would cut)
  try { rmSync(c.profile, { recursive: true, force: true }); } catch (e) { /* busy */ }
  process.exit(fails ? 1 : 0);
}
function gemAt(s0) { let best = course.gems[0]; for (const g of course.gems) if (Math.abs(g.s - s0) < Math.abs(best.s - s0)) best = g; return best; }
async function pressChoiceAfterLines() {
  await untilTyped(); await tapBox(); await sleep(300); await untilTyped(); await sleep(300);
  await pressChoice("Lanjut");
}
async function tapAnywhere() { await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 422, y: 200, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 422, y: 200, button: "left", clickCount: 1 }); }
