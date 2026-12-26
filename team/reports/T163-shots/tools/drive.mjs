// T163: the Magic Show wired into the castle, in headless Chrome (844 x 390 @2x) on the dev server :5181 (never 5180 = the owner's phone).
//   CHROME=... TMPDIR=/tmp/ska node team/reports/T163-shots/tools/drive.mjs <mode> [outDir]      env PORT (5181), GFX=high|low, PHONE=1
// modes:
//   art   the 8 placeholder key arts (game shots, 2688 x 1512, a small "placeholder" note) -> public/keyarts/dessert-castle-arrival01..03,
//         -boss01..02, -outro01..03 .jpeg (then python3 scripts/story-art.py for the -1920 copies)
//   A     the whole way: the sky flight's end -> the castle (the arrival scene, first visit) -> the tied balloon (its talk) -> the theatre ->
//         onto the stage: the boss story -> the fight played by a page bot (the T162 demo bot's brain steering the stick through
//         debug.setBotInput, real star bolts aimed by facing, main.js's shot lock) with one heart lost on purpose in Act 2 -> the end scenes ->
//         the friendly Puppupping (her talk) + the clean cauldron -> the untied balloon -> "Ya, pulang!" -> the hub: clean river + the banner
//         (once). Shader links counted in every play segment (after each load's warm-up): must be 0.
//   B     dev &act=2, she stands still: the moon balls take her 3 hearts -> fade -> the theatre entrance (checkpoint 2), full hearts -> she walks
//         onto the stage -> Act 1 round 1, no story.
import { writeFileSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor, camHook, camFree } from "./cdp.mjs";
const mode = process.argv[2] || "A", outDir = process.argv[3] || "team/reports/T163-shots", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high";
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = (GFX === "low" ? "-low" : "") + (process.env.PHONE ? "-phone" : "");
const KEYP = "superKoyAdventure.progress", DEVK = "superKoyAdventure.dev";
const ALL = [true, true, true, true, true];
const SAVE = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: ALL, done: ALL, introSeen: true, story: 5, castleDoor: true } };
const out = [], res = { mode, gfx: GFX, segments: [], shots: {}, timeline: [] };
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const shot = async (name, wait = 200) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); const f = join(outDir, `${name}${tag}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`shot ${f}`); res.shots[name] = f; };
const jpg = async (name, dir, wait = 300) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); const f = join(dir, name); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`art ${f}`); };
const key = async (code, k, vk) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: vk }); await sleep(120); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: vk }); };
const keyE = () => key("KeyE", "e", 69);
const tap = async () => { await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 422, y: 300, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 422, y: 300, button: "left", clickCount: 1 }); };
const storyText = `(() => { const t = document.querySelector(".story-text"); return t && t.offsetParent !== null ? t.textContent : ""; })()`;
const storyPic = `(() => { const ims = [...document.querySelectorAll(".story-pic")].filter((i) => i.offsetParent !== null && getComputedStyle(i).opacity > 0.5); return ims.map((i) => (i.getAttribute("src") || "").split("/").pop()).join(","); })()`;
const lineDone = `(() => { const n = document.querySelector(".story-next"); return !!n && n.offsetParent !== null && n.style.visibility === "visible"; })()`;
const asking = `(() => { const b = document.querySelector(".story-choices"); return !!b && b.style.display === "flex" && b.offsetParent !== null; })()`;
const press = (sel, text) => ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent === ${JSON.stringify(text)}); if (!b) return false; b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); b.click && b.click(); return true; })()`);
const typed = async () => { for (let i = 0; i < 80; i++) { if (await ev(lineDone)) return ev(storyText); if (i > 3 && !(await ev(storyText))) return ""; await sleep(250); } return ev(storyText); };
const PI = `${D}.puppInfo()`;
const playing = `(() => { try { return ${D}.state() === "playing" && !${D}.dessert().busy && ${D}.talkIndex() < 0; } catch (e) { return false; } })()`;
// tap through a story / dialog until play; shotAt(text, pics) -> a shot name for the first line typed (once)
async function through(label, shotName = null) {
  const pics = [], lines = [];
  for (let i = 0; i < 300; i++) {
    if (await ev(playing)) break;
    const p = await ev(storyPic); if (p && !pics.includes(p)) pics.push(p);
    const t = await typed();
    if (t && !lines.includes(t)) { lines.push(t); if (shotName && lines.length === 1) await shot(shotName, 50); }
    await tap(); await sleep(350);
  }
  log(`${label}: ${lines.length} lines, pictures ${pics.join(" | ") || "-"}; first: ${lines[0] || "-"}`);
  return { pics, lines };
}
const hideUi = `(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`;
const statsVis = (on) => ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = ${on ? "''" : "'hidden'"}; return true; })()`);
const statsText = `[...document.querySelectorAll('div')].filter(d=>/^(fps|draw calls)/.test(d.textContent)).map(d=>d.textContent).join('|')`;
const parse = (t) => ({ fps: +(t.match(/fps (\d+)/) || [0, 0])[1], dc: +(t.match(/draw calls (\d+)/) || [0, 0])[1], tris: +(t.match(/triangles (\d+)/) || [0, 0])[1] });
const numbers = async (where) => { const q = []; for (let k = 0; k < 3; k++) { q.push(parse(await ev(statsText))); await sleep(250); } const r = { dc: Math.max(...q.map((v) => v.dc)), tris: Math.max(...q.map((v) => v.tris)) }; res[`numbers:${where}`] = r; log(`numbers ${where}: ${JSON.stringify(r)}`); return r; };
const setSave = (s, dev = {}) => ev(`(() => { localStorage.clear(); localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(s))}); localStorage.setItem(${JSON.stringify(DEVK)}, ${JSON.stringify(JSON.stringify(dev))}); return true; })()`);
const saved = () => ev(`JSON.parse(localStorage.getItem(${JSON.stringify(KEYP)}))`);
const stageIs = (id) => `(() => { try { const d = ${D}.dessert(); return ${D}.state() === "playing" && !d.busy && d.stage === ${JSON.stringify(id)}; } catch (e) { return false; } })()`;
// shader links in play segments: begin(name) after a load's warm-up, end() before the next load
let seg = null;
const segBegin = async (name) => { seg = { name, n0: await ev("window.__links.length") }; };
const segEnd = async () => { if (!seg) return; const L = await ev("window.__links.map((l) => ({ frame: l.frame, defs: (l.defs || '').slice(0, 120), stack: l.stack }))"); const extra = L.slice(seg.n0); res.segments.push({ name: seg.name, links: extra.length, first: extra.slice(0, 3) }); check(extra.length === 0, `shader links in play (${seg.name}): ${extra.length}${extra.length ? " " + JSON.stringify(extra.slice(0, 2)) : ""}`); seg = null; };
const info = () => ev(`(() => { const i = ${PI}; if (!i) return null; const p = ${D}.pos(); return { phase: i.phase, act: i.act, round: i.round, step: i.step, hearts: i.hearts, done: i.done, end: i.end, lost: i.lost, fighting: i.fighting, bar: i.bar, zones: i.zones.length, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), cam: i.cam, fov: i.fov, checkpoint: i.checkpoint, state: ${D}.state() }; })()`);

// The page bot: the T162 demo bot's brain (createPuppDemoBot) steering the stick (camera-relative, as a player); its shots = face the target
// (debug.facePoint) and hold Shoot for a few frames (the game's shot lock picks what she faces; real star bolts fly). stand = no stick, no shot.
const BOT = `(async () => {
  const D = window.skaGame.debug;
  const { createPuppDemoBot } = await import('/src/actors/boss/puppuppingShow.js');
  const sc = D.scene();
  const G = window.__bot = { bot: null, fightRef: null, shot: null, shotFrames: 0, stick: { x: 0, y: 0, shoot: false }, shots: 0, stand: false, noBall: false, off: false, goal: null };
  const rail = D.rail().map((q) => (Array.isArray(q) ? { x: q[0], z: q[2] } : { x: q.x, z: q.z }));
  const cum = [0]; for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i].x - rail[i - 1].x, rail[i].z - rail[i - 1].z));
  const railAhead = (p, ahead) => { // the closest point on the rail, then 'ahead' m further along it
    let bt = 0, bd = Infinity;
    for (let i = 1; i < rail.length; i++) { const a = rail[i - 1], q = rail[i], dx = q.x - a.x, dz = q.z - a.z, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)), d = Math.hypot(a.x + dx * u - p.x, a.z + dz * u - p.z); if (d < bd) { bd = d; bt = cum[i - 1] + u * Math.sqrt(l2); } }
    const t = Math.min(cum[cum.length - 1], bt + ahead); let i = 1; while (i < rail.length - 1 && cum[i] < t) i++;
    const a = rail[i - 1], q = rail[i], f = Math.max(0, Math.min(1, (t - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)));
    return { x: a.x + (q.x - a.x) * f, z: a.z + (q.z - a.z) * f };
  };
  let last = performance.now();
  sc.onBeforeRenderObservable.add(() => {
    const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
    const R = D.pupp();
    if (!R || D.state() !== 'playing' || G.off) { G.stick = { x: 0, y: 0, shoot: false }; return; }
    const p = D.pos(), b = R.fight;
    let want = null, shoot = false;
    if (G.goal) want = G.goal;
    else if (R.done) want = null;
    else if (b.phase === 'idle') want = railAhead(p, 1.2); // along the rail: down the right aisle, onto the stage
    else if (!G.stand) {
      if (G.fightRef !== b) { G.bot = createPuppDemoBot(b, { shotEvery: 0.6, think: 0.8 }); G.fightRef = b; }
      const r = G.bot.step(Math.min(dt, 0.1), p);
      want = r.feet;
      const sh = G.holdFire ? [] : r.shots.filter((t) => !(G.noBall && t.kind === 'ball')); // (noBall: she lets the moon ball come: one heart on purpose; holdFire: no shots)
      if (sh.length && G.shotFrames <= 0) { G.shot = sh[0]; G.shotFrames = 3; G.shots++; }
    }
    if (G.shotFrames > 0 && !G.stand) { D.facePoint(G.shot.x, G.shot.z); shoot = true; G.shotFrames--; want = null; }
    let mx = 0, mz = 0;
    if (want) { const dx = want.x - p.x, dz = want.z - p.z, d = Math.hypot(dx, dz); if (d > 0.08) { const m = Math.min(1, d / 0.3); mx = dx / d * m; mz = dz / d * m; } }
    const c = D.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    G.stick = { x: mx * fz - mz * fx, y: mx * fx + mz * fz, shoot };
  });
  D.setBotInput((inp) => ({ ...inp, x: G.stick.x, y: G.stick.y, shoot: !!G.stick.shoot || inp.shoot }));
  return true;
})()`;

try {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
  if (mode === "art") {
    await send("Emulation.setDeviceMetricsOverride", { width: 1344, height: 756, deviceScaleFactor: 2, mobile: false });
    const note = (n) => ev(`(() => { const o = document.getElementById("ph-note"); if (o) o.remove(); const d = document.createElement("div"); d.id = "ph-note"; d.textContent = "PLACEHOLDER - key art to come (${n})"; d.style.cssText = "position:fixed;right:18px;bottom:14px;z-index:99;padding:6px 14px;border-radius:10px;background:rgba(255,255,255,.78);color:#8a4a62;font:600 15px system-ui,sans-serif;visibility:visible"; document.body.append(d); return true; })()`);
    const art = async (n) => { await ev(hideUi); await ev(`(() => { const m = ${D}.scene().getMeshByName("lock-marker"); if (m) { m.setEnabled(false); m.isVisible = false; } return true; })()`); await note(n); await jpg(`${n}.jpeg`, "public/keyarts", 700); };
    const load = async (save, url, cond) => { await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(400); await setSave(save, { skipStory: true, invincible: true }); await send("Page.navigate", { url: `http://localhost:${PORT}/${url}` }); check(await waitFor(c, cond, url, 150), `loaded ${url}`); await sleep(1500); };
    // arrival 01: the dock with the balloon, the castle on its island far up the pier; 03: the balloon tied with her ribbon
    await load({ ...SAVE, dessert: { ...SAVE.dessert, skyDone: true, castleArrived: true } }, "?stage=candy-castle&dev&stats&gfx=high", stageIs("candy-castle"));
    await ev(`${D}.teleport(-0.2, 0.1, -172.2)`); await ev(`${D}.facePoint(0, -60)`); await ev(camHook(-6.5, 3.2, -181, 0.5, 6, -60)); await sleep(2500);
    await art("dessert-castle-arrival01");
    await ev(`${D}.teleport(-0.6, 0.1, -172.4)`); await ev(`${D}.facePoint(-3.2, -174.2)`); await ev(camHook(2.6, 3.0, -168.6, -3.4, 2.2, -174.4)); await sleep(2500);
    await art("dessert-castle-arrival03");
    // arrival 02 + boss 02: her (Act 1's ta-da pose, 3 figures on the stage: only the real one has a shadow); boss 01: she floats over the stage (Act 2)
    await load({ ...SAVE, dessert: { ...SAVE.dessert, skyDone: true, castleArrived: true } }, "?stage=candy-castle&dev&stats&gfx=high&cp=arena", `(() => { try { return ${PI}.step === "pose"; } catch (e) { return false; } })()`);
    await ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 0 })); ${D}.pupp().fight.her.anim = ""; true`);
    const her = await ev(`(() => { const f = ${D}.pupp().fight.figures[0]; return { x: f.x, z: f.z }; })()`);
    await ev(camHook(her.x + 1.2, 2.2, her.z - 3.4, her.x, 1.25, her.z)); await sleep(1800);
    await art("dessert-castle-arrival02");
    await ev(camHook(0, 3.6, -12.5, 0, 1.2, 2)); await sleep(1500);
    await art("dessert-castle-boss02");
    await load({ ...SAVE, dessert: { ...SAVE.dessert, skyDone: true, castleArrived: true } }, "?stage=candy-castle&dev&stats&gfx=high&cp=arena&act=2", `(() => { try { return ${PI}.phase === "act2" && ${D}.pupp().fight.her.y > 2.5; } catch (e) { return false; } })()`);
    await ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 0 }))`);
    await ev(camHook(-5.5, 2.4, -14.5, 0, 3.4, 3)); await sleep(1800);
    await art("dessert-castle-boss01");
    // outro 01: tangled (Act 3: every string cut by hand)
    await load({ ...SAVE, dessert: { ...SAVE.dessert, skyDone: true, castleArrived: true } }, "?stage=candy-castle&dev&stats&gfx=high&cp=arena&act=3", `(() => { try { return ${PI}.phase === "act3"; } catch (e) { return false; } })()`);
    await ev(`(() => { const R = ${D}.pupp(); for (const pu of R.fight.puppets) for (const st of pu.strings) for (let k = 0; k < 3; k++) R.PB.damagePuppBoss(R.fight, st.target); return true; })()`);
    await waitFor(c, `${PI}.step === "dizzy"`, "tangled dizzy", 30);
    await ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 0 }))`);
    const h3 = await ev(`(() => { const h = ${D}.pupp().fight.her; return { x: h.x, z: h.z }; })()`);
    await ev(camHook(h3.x - 1.4, 2.0, h3.z - 3.2, h3.x, 1.1, h3.z)); await sleep(1800);
    await art("dessert-castle-outro01");
    // outro 02 / 03: the friendly Puppupping; the clean cauldron with her
    await load({ ...SAVE, dessert: { ...SAVE.dessert, skyDone: true, castleArrived: true, castleDone: true, riverClean: true } }, "?stage=candy-castle&dev&stats&gfx=high&cp=arena", stageIs("candy-castle"));
    await ev(`${D}.teleport(-1.6, 0.3, 3.2)`); await ev(`${D}.facePoint(0, 5.5)`);
    await ev(camHook(1.0, 1.9, 1.5, -0.3, 1.2, 5.5)); await sleep(2500);
    await art("dessert-castle-outro02");
    await ev(`${D}.teleport(4.2, 0.3, 3.4)`); await ev(`${D}.facePoint(8, 6.9)`);
    await ev(camHook(2.0, 3.2, -1.4, 6.2, 2.0, 6.6)); await sleep(2500);
    await art("dessert-castle-outro03");
  } else if (mode === "A") {
    // ---- the sky flight's end -> the castle (first visit: the arrival scene) ----
    await setSave(SAVE, { skipStory: false, invincible: false });
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-sky&stats&dev&cp=end&gfx=${GFX}` });
    check(await waitFor(c, `(() => { try { const f = ${D}.flight(); return !!f && f.phase === "fly"; } catch (e) { return false; } })()`, "flight", 150), "the sky flight at its end zone");
    await statsVis(false);
    await segBegin("sky flight end");
    await ev(`${D}.flightAuto(true)`);
    check(await waitFor(c, `(() => { try { return ${D}.state() !== "playing" || ${D}.dessert().busy; } catch (e) { return false; } })()`, "glide end", 90), "the glide into the dock");
    await segEnd();
    check(await waitFor(c, `(${storyText}).length > 5`, "arrival", 240), "the castle loads: the arrival scene plays (first visit)");
    const arr = await through("arrival scene", "a01-arrival-scene");
    check(arr.pics.join(",").includes("dessert-castle-arrival01") && arr.pics.join(",").includes("dessert-castle-arrival03") && arr.lines.length >= 8, `arrival: pictures 01-03, ${arr.lines.length} lines`);
    check(await waitFor(c, stageIs("candy-castle"), "castle play", 120), "after the arrival: play at the dock");
    await segBegin("castle: dock -> theatre -> fight -> outro -> balloon");
    let i0 = await info(), sv = await saved();
    check(sv.dessert.castleArrived === true && (await ev(`${PI}.ribbon`)) === true && !i0.done, `castleArrived saved, the ribbon ties the balloon (${await ev(`${PI}.ribbon`)})`);
    await statsVis(false);
    // the tied balloon (its talk)
    await ev(`${D}.teleport(-1.5, 0.1, -172.5)`); await ev(`${D}.facePoint(-3.2, -174.2)`); await ev(camHook(2.4, 2.9, -168.8, -3.3, 1.9, -174.3)); await sleep(1500);
    await shot("a02-tied-balloon");
    check(await ev(`${D}.interactShown()`), "the interact button at the tied balloon");
    await keyE();
    check(await waitFor(c, `(${storyText}).length > 5`, "tied talk", 10), "E at the tied balloon: Koy's line (no question)");
    await sleep(900); await shot("a03-tied-talk");
    const tt = await through("tied talk");
    check(tt.lines.some((l) => /pita/i.test(l)) && (await ev(`${D}.dessert().stage`)) === "candy-castle", "the balloon stays (tied): still in the castle");
    await ev(camFree);
    // to the theatre (the walk itself is the T161 castle-walk bot's): teleport to the theatre entrance, the page bot walks onto the stage
    await ev(`${D}.teleport(0, 0.1, -20.4)`); await sleep(800);
    await ev(BOT);
    check(await waitFor(c, `(${storyText}).length > 5`, "boss story", 120), "stepping onto the stage: the boss story");
    const bs = await through("boss story", "a04-boss-story");
    check(bs.pics.join(",").includes("dessert-castle-boss01") && bs.pics.join(",").includes("dessert-castle-boss02"), "boss story: pictures 01-02");
    check(await waitFor(c, `${PI}.fighting && ${D}.state() === "playing"`, "fight", 30), "the fight runs after the story");
    const mus = await ev(`${PI}.bossMusic`);
    check(mus.active, `the castle boss music (fallback forest-boss) plays: ${JSON.stringify(mus)}`);
    const t0 = Date.now();
    const at = async (name, cond, maxS = 200, after = null) => { const ok = await waitFor(c, `(() => { try { const i = ${PI}; const b = ${D}.pupp().fight; return ${cond}; } catch (e) { return false; } })()`, name, maxS); check(ok, `reached: ${name}`); if (ok) { if (after) await after(); await shot(name, 30); res.timeline.push({ name, ...(await info()) }); } return ok; };
    await at("a05-act1-shuffle", `i.phase === "act1" && i.step === "shuffle"`);
    await at("a06-act1-pose", `i.phase === "act1" && i.step === "pose"`);
    await numbers("act1 pose");
    await at("a07-act1-dizzy", `i.phase === "act1" && i.step === "dizzy"`);
    await waitFor(c, `${PI}.phase === "act2"`, "act 2", 200);
    await ev(`window.__bot.noBall = true; true`); // one heart lost on purpose: she lets the first moon ball land in its ring on her
    await at("a08-act2-ball", `i.phase === "act2" && b.ball.active && b.ball.dir === "in" && b.ball.s > 0.55`);
    await numbers("act2 ball");
    await at("a09-act2-hit-hearts", `i.hearts < 3`, 150, async () => { await sleep(250); });
    await ev(`window.__bot.noBall = false; true`);
    await at("a10-act2-sour", `i.phase === "act2" && b.sour.active && !b.sour.landed && b.sour.t > 0.9`);
    await at("a11-act2-dizzy", `i.phase === "act2" && i.step === "dizzy"`);
    await at("a12-act3-puppets", `i.phase === "act3" && i.step === "show" && b.time > 2.0`);
    await numbers("act3 show");
    // (Act 3 goes fast with the bot: its close-ups are mode C's)
    await at("a15-defeated", `i.phase === "defeated"`);
    const fightReal = (Date.now() - t0) / 1000;
    res.fightRealSeconds = fightReal;
    check(await waitFor(c, `(${storyText}).length > 5`, "outro", 60), "the end scenes play");
    const os = await through("outro", "a16-outro");
    check(os.pics.join(",").includes("dessert-castle-outro01") && os.pics.join(",").includes("dessert-castle-outro03"), "outro: pictures 01-03");
    check(await waitFor(c, playing, "after outro", 60), "back to play after the end scenes");
    await sleep(1500);
    const i1 = await info(); sv = await saved();
    check(i1.done && sv.dessert.castleDone === true && sv.dessert.riverClean === true, `saved castleDone ${sv.dessert.castleDone}, riverClean ${sv.dessert.riverClean}`);
    const a1 = await ev(`${PI}.arena`), cas = await ev(`${D}.castle()`);
    check(!!a1.friend && a1.figures[0].shown && cas.cauldron.clean && (await ev(`${PI}.ribbon`)) === false, `the friend on the stage (${JSON.stringify(a1.friend)}), the cauldron clean, the ribbon off`);
    check(!(await ev(`${PI}.bossMusic`)).active, "the boss music stopped");
    await shot("a17-friend-after-outro", 600);
    await ev(camHook(3.2, 3.0, -1.6, 4.6, 1.6, 6.4)); await sleep(1500);
    await shot("a18-friend-clean-cauldron");
    await ev(camFree); await sleep(500);
    check(await ev(`${D}.interactShown()`), "the talk button at the friendly Puppupping");
    await keyE();
    check(await waitFor(c, `(${storyText}).length > 5`, "friend talk", 10), "her talk");
    await sleep(900); await shot("a19-friend-talk");
    await through("friend talk");
    // later in this load: stepping on the stage does not start it again
    await ev(`${D}.teleport(0, 0.4, -2)`); await sleep(2000);
    check(!(await ev(`${PI}.fighting`)) && (await ev(`${PI}.phase`)) === "defeated", "stepping onto the stage again: no fight");
    // the untied balloon -> home
    await ev(`window.__bot.off = true; true`);
    await ev(`${D}.teleport(-1.5, 0.1, -172.5)`); await ev(`${D}.facePoint(-3.2, -174.2)`); await sleep(1500);
    check(await ev(`${D}.interactShown()`), "the interact button at the untied balloon");
    await keyE();
    check(await waitFor(c, asking, "ask", 10), "E asks: Pulang ke Kota Permen?");
    await shot("a20-balloon-go-home", 300);
    await segEnd();
    await press(".story-choices .story-choice", "Ya, pulang!");
    check(await waitFor(c, stageIs("candy"), "hub", 240), "Ya, pulang! -> the hub");
    await segBegin("hub after the castle");
    await waitFor(c, `${D}.dessert().bannerOn`, "banner", 5);
    const dh = await ev(`${D}.dessert()`), rv = await ev(`${D}.riverClean()`);
    check(dh.bannerOn && dh.banner === "Sungai cokelat bersih lagi!", `the banner: "${dh.banner}"`);
    check(rv.saved === true && rv.mist && rv.mist.clean !== false, `the clean river (${JSON.stringify(rv.mist)})`);
    await sleep(400); await shot("a21-hub-banner");
    await ev(camHook(-14, 22, -38, 4, 2, 6)); await sleep(1800);
    await shot("a22-hub-clean-river");
    await ev(camFree);
    sv = await saved();
    check(sv.dessert.castleHome === true, "castleHome saved (the banner once)");
    // a resident's thank-you talk (the baker, Tier 1)
    const bk = (await ev(`${D}.residents()`)).list.find((v) => v.id === "baker");
    await ev(`${D}.teleport(${bk.x + 1.1}, ${bk.y + 0.3}, ${bk.z - 1.1})`); await ev(`${D}.facePoint(${bk.x}, ${bk.z})`); await sleep(1200);
    const thanks = readdirSync("public/story").filter((f) => f.endsWith("-thanks.txt")).flatMap((f) => readFileSync(join("public/story", f), "utf8").split("\n").filter((l) => /^[a-z_]+: /.test(l)).map((l) => l.replace(/^[a-z_]+: /, "")));
    if (await ev(`${D}.interactShown()`)) { await keyE(); await waitFor(c, `(${storyText}).length > 5`, "resident", 10); await sleep(800); await shot("a23-resident-thanks"); const bt = await through("resident talk"); check(bt.lines.length > 0 && bt.lines.every((l) => thanks.includes(l)), `the resident (nearest the baker's table) says a -thanks line: ${bt.lines[0]}`); }
    else check(false, "a resident's talk button");
    await segEnd();
    // reload the hub: no banner again
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy&dev&stats&gfx=${GFX}` });
    check(await waitFor(c, stageIs("candy"), "hub reload", 200), "hub reload");
    await sleep(2500);
    check(!(await ev(`${D}.dessert()`)).bannerOn, "no banner on the next hub visit");
    // a later castle visit: no arrival, she is friendly, the balloon untied
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&gfx=${GFX}` });
    check(await waitFor(c, stageIs("candy-castle"), "castle again", 200), "the castle again (no arrival scene)");
    await sleep(1500);
    const i2 = await info();
    check(i2.done && !(await ev(`${PI}.ribbon`)) && !!(await ev(`${PI}.arena`)).friend, "later visit: the friend is there, the balloon untied");
  } else if (mode === "C") { // Act 3 close up (dev &act=3, no story): the puppets, a stomp zone (she holds her fire a few seconds), a string cut, the tangle
    await setSave({ ...SAVE, dessert: { ...SAVE.dessert, skyDone: true, castleArrived: true } }, { skipStory: true, invincible: false });
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&cp=arena&act=3&gfx=${GFX}` });
    check(await waitFor(c, `(() => { try { return ${PI}.fighting && ${D}.state() === "playing"; } catch (e) { return false; } })()`, "fight", 200), "dev &cp=arena&act=3: the fight at Act 3");
    await segBegin("castle: Act 3");
    await statsVis(false);
    await ev(BOT); await ev(`window.__bot.holdFire = true; true`);
    const at = async (name, cond, maxS = 90) => { const ok = await waitFor(c, `(() => { try { const i = ${PI}; const b = ${D}.pupp().fight; return ${cond}; } catch (e) { return false; } })()`, name, maxS); check(ok, `reached: ${name}`); if (ok) { await shot(name, 30); res.timeline.push({ name, ...(await info()) }); } return ok; };
    await at("c1-act3-puppets", `i.phase === "act3" && i.step === "show" && b.time > 2.0`);
    await at("c2-act3-stomp-zone", `i.phase === "act3" && b.stomp.active && b.stomp.t > 0.9`);
    await ev(`window.__bot.holdFire = false; true`);
    await at("c3-act3-string-cut", `i.phase === "act3" && b.puppets.some((p) => p.strings.some((s) => s.left === 0))`);
    await at("c4-act3-puppet-seated", `b.puppets.some((p) => p.state === "seated")`);
    await at("c5-act3-tangled", `i.phase === "act3" && (i.step === "tangled" || i.step === "dizzy") && b.t > 0.8`);
    await at("c6-defeated", `i.phase === "defeated"`);
    await segEnd();
  } else if (mode === "B") {
    await setSave({ ...SAVE, dessert: { ...SAVE.dessert, skyDone: true, castleArrived: true } }, { skipStory: true, invincible: false });
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&cp=arena&act=2&gfx=${GFX}` });
    check(await waitFor(c, `(() => { try { return ${PI}.fighting && ${D}.state() === "playing"; } catch (e) { return false; } })()`, "fight", 200), "dev &cp=arena&act=2: the fight at Act 2");
    await segBegin("castle: stand still -> restart");
    await statsVis(false);
    await ev(BOT); await ev(`window.__bot.stand = true; true`);
    check((await info()).act === 2, "Act 2");
    await waitFor(c, `${PI}.hearts === 1`, "1 heart", 120);
    await sleep(300); await shot("b1-hit-one-heart-left");
    check(await waitFor(c, `${PI}.lost === true`, "all hearts lost", 60), "the last heart: the fade starts");
    await ev(`window.__bot.off = true; true`); // (she stands where the restart puts her, for the check and the shot)
    check(await waitFor(c, `(() => { try { return ${D}.state() === "playing" && !${PI}.lost && !${D}.dessert().busy; } catch (e) { return false; } })()`, "back", 30), "back in play");
    await sleep(900);
    const ib = await info();
    check(ib.phase === "idle" && ib.hearts === 3 && Math.hypot(ib.x - 0, ib.z + 20.6) < 1.2 && ib.checkpoint === 1, `at the theatre entrance (checkpoint 2) with full hearts, the show idle: ${JSON.stringify(ib)}`);
    await shot("b2-restart-entrance");
    await ev(`window.__bot.stand = false; window.__bot.off = false; true`);
    check(await waitFor(c, `${PI}.fighting`, "restart", 120), "walking onto the stage starts it again");
    const ir = await info();
    check(ir.act === 1 && ir.round === 1 && !(await ev(`(${storyText}).length > 5`)), `Act 1 round 1, no story (${ir.act}/${ir.round})`);
    await sleep(1500); await shot("b3-act1-again");
    await segEnd();
  }
  const ex = c.logs.filter((l) => l.startsWith("EXC") || /\berror\b/i.test(l));
  check(ex.length === 0, `no exceptions / errors (${ex.length})${ex.length ? " " + ex.slice(0, 3).join(" | ") : ""}`);
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally { c.close(); }
log(fails ? `${fails} CHECK(S) FAILED` : "ALL CHECKS PASSED");
res.fails = fails;
writeFileSync(join(outDir, `${mode}-log${tag}.txt`), out.join("\n") + "\n");
writeFileSync(join(outDir, `${mode}-results${tag}.json`), JSON.stringify(res, null, 1));
