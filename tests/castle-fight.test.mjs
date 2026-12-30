// T163: the Magic Show wired into the castle (design team/plans/castle-boss.md; the full bot runs are in tests/stages/castle-fight.test.mjs).
// Checks:
//   - progress: dessert.castleArrived / castleDone / castleHome (saved only when true, kept over a reload, a fresh Dessert Town clears them);
//   - the residents' thank-you talks: dessertTalkRoute(..., castleDone) -> `<script>-thanks` with the normal talk as the fallback; a -thanks
//     file for each of the 13 residents (parses with the cast, the type's speaker, 1-3 short lines);
//   - the stories: candy-castle-arrival (pictures arrival01-03), -boss (boss01-02, [music castle-boss]), -outro (outro01-03), the talk
//     candy-castle-tied; the placeholder pictures (+ their -1920 copies); T166: no friend talk (candy-castle-puppupping is gone), the outro
//     and the thank-you lines without friendship or an apology;
//   - the fight camera (logic/camera.js stepPuppCamera): behind her, the auto heading within yawLimit of north, the view within viewLimit,
//     inside the hall's bounds, the turn rate capped, a hand turn eases back;
//   - the rules' hook setPuppHand (logic/puppuppingBoss.js): balls leave / come back to the given point, null = the old default;
//   - the arena hooks in NullEngine (T166: escape(view) draws only him, the strings fly off, the twinkle; finish() empties the stage;
//     setVisible; the balls drawn where the rules have them with b.hand);
//   - the castle look's ribbon (setRibbon; no new material) and its geometry; T166: the replay mark (setReplayMark, matCastleGlow);
//   - the main.js / devpanel.js wiring (source checks).
// Run: node --test tests/castle-fight.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createProgress, getCastleFlag, setCastleFlag, resetDessert, dessertTalkRoute, thanksRoute, getDessertRiverClean } from "../src/logic/progress.js";
import { PUPP, createPuppBoss, startPuppBoss, updatePuppBoss, damagePuppBoss, setPuppHand } from "../src/logic/puppuppingBoss.js";
import { PUPP_CAMERA, stepPuppCamera, puppCameraSpec, wolfCameraInit } from "../src/logic/camera.js";
import { parseCast, parseScript } from "../src/logic/story.js";
import { castleBalloon } from "../src/world/dessert/castlePlan.js";
import { balloonRibbonGeometry, RIBBON } from "../src/world/dessert/castleGeo.js";
import { BALLOON } from "../src/world/dessert/hubPlan.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const json = JSON.parse(read("../public/stages/candy-castle.json")), A = json.arena;
const memStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const KEY = "superKoyAdventure.progress";
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const cast = parseCast(read("../public/story/cast.txt")).cast;
const script = (name) => parseScript(read(`../public/story/${name}.txt`), cast);

test("progress: castleArrived / castleDone / castleHome saved only when true, kept over a reload, cleared by a fresh Dessert Town", () => {
  const st = memStorage(), p = createProgress(st);
  for (const k of ["castleArrived", "castleDone", "castleHome"]) assert.equal(getCastleFlag(p, k), false, `${k} starts false`);
  assert.equal(st.getItem(KEY), null, "nothing saved for false flags");
  assert.equal(setCastleFlag(p, "nope", true), false, "unknown names are refused");
  assert.equal(getCastleFlag(p, "nope"), false);
  setCastleFlag(p, "castleArrived", true);
  let saved = JSON.parse(st.getItem(KEY));
  assert.deepEqual([saved.dessert.castleArrived, "castleDone" in saved.dessert, "castleHome" in saved.dessert], [true, false, false]);
  setCastleFlag(p, "castleDone", true); setCastleFlag(p, "castleHome", true);
  const q = createProgress(st);
  assert.deepEqual(["castleArrived", "castleDone", "castleHome"].map((k) => getCastleFlag(q, k)), [true, true, true], "kept over a reload");
  setCastleFlag(q, "castleHome", false);
  saved = JSON.parse(st.getItem(KEY));
  assert.ok(!("castleHome" in saved.dessert), "a false flag is not written");
  assert.equal(resetDessert(q), true, "a fresh Dessert Town had castle progress to clear");
  assert.deepEqual(["castleArrived", "castleDone", "castleHome"].map((k) => getCastleFlag(q, k)), [false, false, false]);
  assert.equal(getDessertRiverClean(q), false);
});

const RESIDENTS = ["baker", "elder", "guard-1", "guard-2", "guard-3", "guard-4", "guard-5", "messenger-1", "messenger-2", "child-1", "child-2", "child-3", "child-4"];
const SPEAKER = { baker: "baker", elder: "candy_elder", guard: "mallow_guard", messenger: "messenger", child: "candy_girl" };

test("talk routes: once the castle is done every normal resident talk is <script>-thanks, with the normal talk as the fallback", () => {
  const done = [true, true, true, true, true];
  for (const id of RESIDENTS) {
    const s = `candy-${id}`;
    for (const step of [4, 5]) {
      const normal = dessertTalkRoute(step, id, s, done);
      if (normal.kind === "scene") continue; // (the elder's balloon scene at step 4: checked below)
      const r = dessertTalkRoute(step, id, s, done, true);
      assert.deepEqual(r, { kind: "normal", script: `${s}-thanks`, fallback: normal.script }, `${id} at step ${step}`);
      assert.deepEqual(dessertTalkRoute(step, id, s, done, false), normal, "castleDone false = as before");
    }
  }
  // a scene still wins (the elder's balloon scene at step 4 with all spokes done)
  assert.equal(dessertTalkRoute(4, "elder", "candy-elder", done, true).kind, "scene");
  for (const id of RESIDENTS) { const s = `candy-${id}`, r = dessertTalkRoute(5, id, s, done); assert.deepEqual(thanksRoute(r, s, true), dessertTalkRoute(5, id, s, done, true), "thanksRoute = the castleDone route"); assert.equal(thanksRoute(r, s, false), r); }
  assert.ok(read("../src/main.js").includes(`thanksRoute(dessertTalkRoute(getDessertStory(progress), v.id, v.script, getDessertDone(progress)), v.script, getCastleFlag(progress, "castleDone"))`), "main.js applies castleDone");
});

test("the 13 residents' -thanks scripts: parse with the cast, the type's speaker, 1-3 lines under 140 characters", () => {
  for (const id of RESIDENTS) {
    const { steps, errors } = script(`candy-${id}-thanks`);
    assert.deepEqual(errors, [], id);
    const says = steps.filter((s) => s.type === "say");
    assert.ok(says.length >= 1 && says.length <= 3, `${id}: ${says.length} lines`);
    for (const s of says) { assert.equal(s.who, SPEAKER[id.replace(/-\d$/, "")], `${id}: speaker`); assert.ok(s.text.length <= 140); }
  }
});

test("the castle stories: arrival (01-03), boss (01-02 + the castle boss music), outro (01-03); the tied balloon's line", () => {
  const pics = (name) => script(name).steps.filter((s) => s.type === "scene").map((s) => s.name);
  assert.deepEqual(pics("candy-castle-arrival"), ["dessert-castle-arrival01", "dessert-castle-arrival02", "dessert-castle-arrival03"]);
  assert.deepEqual(pics("candy-castle-boss"), ["dessert-castle-boss01", "dessert-castle-boss02"]);
  assert.deepEqual(pics("candy-castle-outro"), ["dessert-castle-outro01", "dessert-castle-outro02", "dessert-castle-outro03"]);
  assert.ok(script("candy-castle-boss").steps.some((s) => s.type === "music" && s.name === "castle-boss"), "[music castle-boss]");
  for (const name of ["candy-castle-arrival", "candy-castle-boss", "candy-castle-outro", "candy-castle-tied"]) {
    const { steps, errors } = script(name);
    assert.deepEqual(errors, [], name);
    assert.ok(steps.some((s) => s.type === "say"), name);
  }
  assert.ok(script("candy-castle-arrival").steps.some((s) => s.who === "puppupping"), "Puppupping speaks (cast key puppupping)");
  for (const n of ["arrival01", "arrival02", "arrival03", "boss01", "boss02", "outro01", "outro02", "outro03"]) for (const f of [`dessert-castle-${n}.jpeg`, `dessert-castle-${n}-1920.jpg`]) assert.ok(existsSync(new URL(`../public/keyarts/${f}`, import.meta.url)), f);
});

test("the fight camera: behind Koy, auto heading within yawLimit of north, the view within viewLimit, inside the hall, capped turn, hand turn eases back", () => {
  const B = PUPP_CAMERA.bounds;
  // Koy at the stage's front, the figures at the back: the camera behind her (south), looking north toward them
  let s = wolfCameraInit(0), r = null;
  for (let k = 0; k < 120; k++) { r = stepPuppCamera(s, { player: { x: 0, y: A.groundY, z: -4.5 }, interest: [{ x: -4, z: 2 }, { x: 0, z: 3 }, { x: 4, z: 2 }] }, 1 / 60); s = r.state; }
  assert.ok(Math.abs(r.yaw) < 1e-6 && r.position.z < -4.5 - PUPP_CAMERA.distance + 0.01 && r.position.y > A.groundY + PUPP_CAMERA.height - 0.01, `behind and over her: ${JSON.stringify(r.position)}`);
  assert.ok(r.lookAt.z > -4.5, "it looks ahead toward the show");
  // Koy behind the show (by the curtain), the show south of her: the auto heading stops at yawLimit (never looking out from behind the curtain)
  let max = 0;
  s = wolfCameraInit(0);
  for (let k = 0; k < 900; k++) {
    const prev = s.yaw;
    r = stepPuppCamera(s, { player: { x: 1, y: A.groundY, z: 6.5 }, interest: [{ x: 0, z: -3 }] }, 1 / 60); s = r.state;
    max = Math.max(max, Math.abs(wrap(s.yaw - prev)) * 60);
    assert.ok(Math.abs(wrap(r.yaw - PUPP_CAMERA.yawCenter)) <= PUPP_CAMERA.yawLimit + 1e-9, `yaw ${r.yaw}`);
    assert.ok(r.position.x >= B.x0 - 1e-9 && r.position.x <= B.x1 + 1e-9 && r.position.z >= B.z0 - 1e-9 && r.position.z <= B.z1 + 1e-9, `inside the hall ${JSON.stringify(r.position)}`);
    for (const v of [r.position.x, r.position.y, r.position.z, r.lookAt.x, r.lookAt.y, r.lookAt.z]) assert.ok(Number.isFinite(v));
  }
  assert.ok(max <= PUPP_CAMERA.turnRate + 1e-6, `turn rate ${max}`);
  assert.ok(Math.abs(Math.abs(s.yaw) - PUPP_CAMERA.yawLimit) < 1e-6, "held at the limit");
  // near the side wall looking east: the camera slides in along the view line, stays in the hall
  s = { yaw: PUPP_CAMERA.yawLimit, offset: 0, idle: 0 };
  r = stepPuppCamera(s, { player: { x: -7.5, y: A.groundY, z: -2 }, interest: [{ x: 8, z: 4 }] }, 1 / 60);
  assert.ok(r.position.x >= B.x0 - 1e-9, `x ${r.position.x}`);
  // a hand turn: an offset within viewLimit, eased back after manualHold
  s = wolfCameraInit(0);
  r = stepPuppCamera(s, { player: { x: 0, y: A.groundY, z: -4 }, interest: [{ x: 0, z: 3 }], turn: 3 }, 1 / 60); s = r.state;
  assert.ok(Math.abs(r.yaw) <= PUPP_CAMERA.viewLimit + 1e-9 && s.offset > 0, `hand turn view ${r.yaw}`);
  for (let k = 0; k < 60 * 12; k++) { r = stepPuppCamera(s, { player: { x: 0, y: A.groundY, z: -4 }, interest: [{ x: 0, z: 3 }] }, 1 / 60); s = r.state; }
  assert.equal(s.offset, 0, "eased back to auto");
  // Act 2 (she floats): the view looks higher
  assert.deepEqual(puppCameraSpec("act1"), {});
  const lo = stepPuppCamera(wolfCameraInit(0), { player: { x: 0, y: A.groundY, z: -4 }, interest: [{ x: 0, z: 4 }] }, 1 / 60);
  const hi = stepPuppCamera(wolfCameraInit(0), { player: { x: 0, y: A.groundY, z: -4 }, interest: [{ x: 0, z: 4 }] }, 1 / 60, puppCameraSpec("act2"));
  assert.ok(hi.lookAt.y > lo.lookAt.y + 0.9, "Act 2 looks higher");
});

test("setPuppHand: the moon / sour balls leave from (and come back to) the given point; null = over her centre at PUPP.handY", () => {
  const seq = [0.1, 0.9, 0.3, 0.6, 0.2, 0.7, 0.4, 0.8];
  let n = 0;
  const b = createPuppBoss(A, () => seq[n++ % seq.length]);
  startPuppBoss(b, 2);
  const feet = { x: 0, y: A.groundY, z: -4 }, hand = { x: 0.55, y: A.groundY + 3.7, z: 4.6 };
  let thrown = null;
  for (let k = 0; k < 600 && !thrown; k++) { setPuppHand(b, hand); for (const e of updatePuppBoss(b, 1 / 60, feet, 0.35)) if (e.type === "throw") thrown = e; }
  assert.ok(thrown && thrown.kind === "moon");
  assert.deepEqual([b.ball.fx, b.ball.fy, b.ball.fz], [hand.x, hand.y, hand.z], "the ball starts at the hand point");
  assert.equal(damagePuppBoss(b, b.ballTarget), "returned");
  let hitHer = false;
  for (let k = 0; k < 300 && !hitHer; k++) { setPuppHand(b, hand); for (const e of updatePuppBoss(b, 1 / 60, feet, 0.35)) if (e.type === "ballHitsHer") hitHer = true; }
  assert.ok(hitHer, "the returned ball flies back to the hand point and hits her");
  const c = createPuppBoss(A, () => 0.5);
  setPuppHand(c, null);
  startPuppBoss(c, 2);
  let t2 = null;
  for (let k = 0; k < 600 && !t2; k++) for (const e of updatePuppBoss(c, 1 / 60, feet, 0.35)) if (e.type === "throw") t2 = e;
  assert.ok(Math.abs(c.ball.fy - (c.her.y + PUPP.handY)) < 1e-9 && c.ball.fx === c.her.x, "the default: over her centre");
  setPuppHand(c, { x: NaN, y: 0, z: 0 }); assert.equal(c.hand, null, "a bad point = no hook");
});

test("NullEngine: T166 the escape (only him, as the view says; the strings fly off; the twinkle), finish() empties the stage; balls drawn where the rules have them", async () => {
  const env = await loadMikoyEnv();
  const { createPuppArena } = await import("../src/actors/boss/puppuppingArena.js");
  const ES = await import("../src/logic/puppuppingEscape.js");
  const { castleSpireTop } = await import("../src/world/dessert/castlePlan.js");
  const scene = new env.Scene(new env.NullEngine());
  const arena = createPuppArena(scene, A, { sparkles: { burst() {} }, seats: json.seats });
  const mats0 = arena.info().materials.slice();
  const b = createPuppBoss(A, () => 0.3);
  startPuppBoss(b, 2);
  arena.show();
  const feet = { x: 0, y: A.groundY, z: -4 }, hand = { x: 0.4, y: A.groundY + 3.6, z: 4.4 };
  let thrown = false;
  for (let k = 0; k < 600; k++) {
    setPuppHand(b, hand);
    for (const e of updatePuppBoss(b, 1 / 60, feet, 0.35)) if (e.type === "throw" && e.kind === "moon") thrown = true;
    arena.update(1 / 60, b, feet);
    if (thrown && b.ball.active && b.ball.s > 0.05) break;
  }
  const ballMesh = scene.getMeshByName("pupp-moon-ball");
  assert.ok(ballMesh.isEnabled() && Math.hypot(ballMesh.position.x - b.ball.x, ballMesh.position.y - b.ball.y, ballMesh.position.z - b.ball.z) < 1e-6, "with b.hand: the ball drawn at the rules' position");
  // the escape: the view drives figure 0 alone; nothing of the fight shows
  const ctx = { her: { x: A.home.x, z: A.home.z, heading: Math.PI }, koy: { x: 0, z: -4 }, groundY: A.groundY, ceiling: json.castle.hall.h, bounds: { x0: -15, x1: 15, z0: -21, z1: 8.6 }, from: null };
  const root = arena.figures[0].root;
  let v = ES.escapeInsideAt(0.2, ctx);
  arena.escape(v); arena.update(1 / 60, b, feet);
  let inf = arena.info();
  assert.ok(inf.escape && inf.figures[0].shown && !inf.figures.slice(1).some((f) => f.shown), "only him");
  assert.ok(inf.tangle && !inf.zones && !inf.ball && !inf.sour && !inf.strings && !inf.stars, "still wrapped (the loops), no fight pieces");
  assert.ok(Math.hypot(root.position.x - v.her.x, root.position.y - v.her.y, root.position.z - v.her.z) < 1e-9, "on the view's spot");
  v = ES.escapeInsideAt(2.0, ctx); arena.escape(v); arena.update(1 / 60, b, feet);
  assert.equal(arena.info().tangle, false, "the strings are off");
  v = ES.escapeInsideAt(3.0, ctx); arena.escape(v); arena.update(1 / 60, b, feet);
  assert.ok(root.position.y > A.groundY + 1, "he floats up");
  v = ES.escapeInsideAt(4.5, ctx); arena.escape(v); arena.update(1 / 60, b, feet);
  assert.equal(arena.info().figures[0].shown, false, "gone through the ceiling");
  const top = castleSpireTop(json.castle);
  v = ES.escapeOutsideAt(2.5, { top }); arena.escape(v); arena.update(1 / 60, b, feet);
  assert.ok(arena.info().figures[0].shown && Math.abs(root.scaling.x - v.her.scale) < 1e-9 && root.position.y > top.y, "outside: over the spire, drawn bigger");
  v = ES.escapeOutsideAt(ES.ESCAPE.outside.twinkle + 0.2, { top }); arena.escape(v); arena.update(1 / 60, b, feet);
  inf = arena.info();
  assert.ok(inf.twinkle && !inf.figures[0].shown, "the last twinkle");
  const tw = scene.getMeshByName("pupp-escape-twinkle");
  assert.equal(tw.material.name, "pupp-show-glow", "the twinkle on the show's glow material");
  for (const type of ["shake", "rise", "zoom", "poof", "pop", "twinkle", "giggle", "away", "end"]) arena.escapeFx({ type, part: type === "pop" || type === "twinkle" ? "outside" : "inside", x: 0, y: 3, z: 0 });
  assert.deepEqual(arena.info().materials, mats0, "no new material");
  // the end: the stage is empty
  arena.finish();
  inf = arena.info();
  assert.ok(inf.finished && !inf.escape && !arena.root.isEnabled(), "finish() hides every fight piece");
  arena.setVisible(true);
  assert.equal(arena.root.isEnabled(), false, "setVisible(true) does not bring him back after the end");
  assert.ok(!("friend" in inf), "no friend any more");
  arena.dispose();
});

test("the castle look's ribbon: tied = shown (setRibbon), self-lit on matCastleGlow (no new material), round the moored basket, within budget", async () => {
  const plan = castleBalloon(json.castle), g = balloonRibbonGeometry(plan);
  assert.equal(g.part, "balloonRibbon");
  assert.ok(g.tris > 200 && g.tris < 1500, `${g.tris} triangles`);
  const K = BALLOON.basket;
  for (let i = 0; i < g.positions.length; i += 3) {
    const r = Math.hypot(g.positions[i] - plan.x, g.positions[i + 2] - plan.z), y = g.positions[i + 1] - plan.y;
    assert.ok(r > K.ri - 0.2 && r < K.ro + K.crustOut + RIBBON.out + 0.6 && y > -0.05 && y < K.h + 0.3, `a ribbon vertex off the basket (r ${r.toFixed(2)}, y ${y.toFixed(2)})`);
  }
  const env = await loadMikoyEnv();
  const { buildCastleLook } = await import("../src/world/dessert/castle.js");
  const scene = new env.Scene(new env.NullEngine());
  const look = buildCastleLook(scene, json, {});
  assert.equal(look.ribbon(), false, "built untied");
  look.setRibbon(true); assert.equal(look.ribbon(), true); assert.equal(look.info().ribbon, true);
  assert.equal(scene.getMeshByName("castle-balloon-ribbon").material.name, "matCastleGlow");
  look.setRibbon(false); assert.equal(look.ribbon(), false);
  // T166: the replay mark (the empty stage's glowing star): hidden until set, self-lit on matCastleGlow, in the stage's middle
  assert.equal(look.replayMark(), false, "built hidden");
  look.setReplayMark(true); assert.equal(look.replayMark(), true); assert.equal(look.info().replayMark, true);
  for (const n of ["castle-replay-mark", "castle-replay-star"]) { const m = scene.getMeshByName(n); assert.equal(m.material.name, "matCastleGlow"); assert.ok(m.isEnabled(false)); }
  const st = scene.getMeshByName("castle-replay-star");
  assert.ok(Math.hypot(st.position.x - A.stage.x, st.position.z - A.stage.z) < 1e-9 && st.position.y > A.groundY + 1, "the floating star over the stage's middle");
  look.update(0.5, {}); look.setReplayMark(false); assert.equal(look.replayMark(), false);
  assert.deepEqual(look.info().materials, ["matCastleSky", "matCastleOpaque", "matCastleInner", "matCastleGlaze", "matCastleGlow", "matCastleCloud", "matCastleMist", "matCastleBeam", "matDessertCotton"], "no new material");
  look.dispose();
});

test("main.js wiring: the fight built before the warm-up, the stage trigger, keep-in, hits / restart, the bar (no tell in Act 1), the ending, home, dev", () => {
  const src = read("../src/main.js");
  const at = (s) => { const i = src.indexOf(s); assert.ok(i >= 0, `main.js: ${s}`); return i; };
  assert.ok(at("} else if (data.arena) { // T163") < at("const warm = await warmShaders(scene, { shadows: nearShadows, samples });"), "built before the shader warm-up");
  at('import("./actors/boss/puppuppingArena.js"), import("./logic/puppuppingBoss.js")');
  at("look.setReplayMark(castleDone);"); // T166: later visits: an empty stage with the replay star (no friend)
  at('look.setRibbon(!doneSaved);');
  at('const castleDone = doneSaved && !castleReplay;'); // replay: the replay point's question / dev &cp=arena run the show again
  at('startStage(CASTLE_STAGE, { skipStory: true, checkpoint: 1, castleReplay: true });');
  at('castleReplay: castleCp === "arena"');
  at('if (castleRun && puppRun && !getCastleFlag(progress, "castleArrived") && !devOpts.skipStory && !castleSpot && startCp <= 0)');
  at('if (await playStory("candy-castle-arrival")) setCastleFlag(progress, "castleArrived", true);');
  at("d < S.r - 0.4 && pos.y > puppRun.def.groundY - 0.06 && stage.world.groundedAt(pos)) { beginPuppFight(); return; }");
  at("const lim = S.r - P.radius;");
  at('loadStory("candy-castle-boss", import.meta.env.BASE_URL)');
  at('const castleMusic = createBossMusic(sfx, import.meta.env.BASE_URL, statLog, { track: "castle-boss", fallback: "forest-boss" });');
  at('"castle-boss": castleMusic');
  at("if (result === \"depleted\" && puppRun && puppFighting()) { hud.setHearts(health.hearts); puppAllLost(); return; }");
  at("R.PB.resetPuppBoss(R.fight);");
  at("if (puppRun && puppRun.targets.has(e)) return puppShot(e); // T163");
  at('hide = b.phase === "act1" && b.step !== "dizzy"');
  at("sdt, puppCameraSpec(b.phase));");
  at('loadStory("candy-castle-outro", import.meta.env.BASE_URL)');
  at('setCastleFlag(progress, "castleDone", true);');
  at("setDessertRiverClean(progress, true);");
  assert.ok(!src.includes("candy-castle-puppupping") && !src.includes("talkPuppFriend") && !src.includes("puppFriend") && !/finish\(\{ friend: (?:R|puppRun)\.friend/.test(src), "T166: no friend talk, no friend collider");
  at('if (puppRun && !puppRun.done) openCastleTalk("candy-castle-tied"); else askCastleBalloon();');
  at('const RIVER_BANNER = "Sungai cokelat bersih lagi!";');
  at('if (stage.kind === "hub" && getCastleFlag(progress, "castleDone") && !getCastleFlag(progress, "castleHome")) { banner = banner || RIVER_BANNER; setCastleFlag(progress, "castleHome", true); }');
  at('puppAct: Number(query.get("act")) || 1');
  at("onCastleDone: (on) => devCastleDone(on)");
  assert.ok(!/puppRun[^\n]*\.clone\(/.test(src), "no clone");
  const dev = read("../src/ui/devpanel.js");
  assert.match(dev, /\[\[true, "Castle done"\], \[false, "Castle not done"\]\]/);
  assert.match(dev, /onCastleDone = null \}\)/);
});

// ---------- T165 (owner 2026-12-30): a gloomier theatre, the clue box before each act ----------

test("T165: the clue scripts candy-castle-act1..3 (narrator lines, no picture shown), the boss story no longer repeats the Act 1 hint", () => {
  for (const n of [1, 2, 3]) {
    const { steps, errors } = script(`candy-castle-act${n}`);
    assert.deepEqual(errors, [], `act ${n}`);
    const says = steps.filter((s) => s.type === "say");
    assert.ok(says.length >= 1 && says.length <= 3, `act ${n}: ${says.length} lines`);
    assert.ok(says.every((s) => s.who === "narrator" && s.text.length <= 140), `act ${n}: narrator lines under 140 characters`);
    assert.match(says[0].text, new RegExp(`^Babak ${n}:`), `act ${n} names its act`);
    assert.ok(!steps.some((s) => s.type === "music" || s.type === "wait" || s.type === "shake"), "only lines (talk() shows the say lines over the game)");
  }
  assert.match(script("candy-castle-act1").steps.find((s) => s.type === "say").text, /tangan kanan/, "Act 1: the wand in her right hand");
  assert.ok(!script("candy-castle-boss").steps.some((s) => s.type === "say" && /tangan kanan/.test(s.text)), "the boss story leaves the hint to the Act 1 box");
});

test("T165: main.js wiring of the clue box (the rules hold while it is open; dev Skip story: none)", () => {
  const src = read("../src/main.js");
  const at = (s) => { const i = src.indexOf(s); assert.ok(i >= 0, `main.js: ${s}`); return i; };
  assert.ok(at("R.PB.setPuppIntro(R.fight, !devOpts.skipStory);") < at("R.PB.startPuppBoss(R.fight, R.startAct);"), "the clue hold is set before the start");
  at('else if (ev.type === "actIntro") openPuppClue(ev.act);');
  at("async function openPuppClue(act) {");
  at("if (devOpts.skipStory) { R.PB.closePuppIntro(R.fight); return; }");
  at("R.clue = act; talkIdx = 9000;"); // Koy stands still, no shots, the pause menu shut
  at("loadStory(`candy-castle-act${act}`, import.meta.env.BASE_URL)");
  at("await story.talk(script);");
  at("R.PB.closePuppIntro(R.fight);\n    if (statLog) statLog(`[pupp] clue box act ${act} closed`);");
});

test("T165: the theatre's house lights dimmed (vertex colours of the hall only); the stage floor, the spotlights, the hallway and the outside keep theirs", async () => {
  const kit = await import("../src/world/dessert/kit.js");
  const G = await import("../src/world/dessert/castleGeo.js");
  kit.TRACE.on = true;
  let g;
  try { g = G.castleGeometry(json.castle); } finally { kit.TRACE.on = false; }
  // the colour of each triangle by part (flat-shaded kit geos: every triangle its own 3 vertices)
  const byPart = (geo) => {
    const m = new Map();
    geo.trace.forEach((part, k) => { if (!m.has(part)) m.set(part, new Set()); for (let v = 0; v < 3; v++) { const i = (k * 3 + v) * 4; m.get(part).add(geo.colors.slice(i, i + 3).map((x) => x.toFixed(4)).join(",")); } });
    return m;
  };
  const pal = new Set(Object.values(kit.PALETTE).map((c) => c.map((x) => x.toFixed(4)).join(",")));
  const tinted = (k) => new Set(Object.values(kit.PALETTE).map((c) => c.map((x, j) => (x * k[j]).toFixed(4)).join(",")));
  const only = (set, allowed, what) => { for (const c of set) assert.ok(allowed.has(c), `${what}: colour ${c}`); };
  const T = G.THEATRE_GLOOM, fin = byPart(g.floorIn), inn = byPart(g.inner);
  for (const k of Object.values(T)) {
    const lum = 0.299 * k[0] + 0.587 * k[1] + 0.114 * k[2];
    assert.ok(lum > 0.55 && lum < 1, `a gloom factor keeps it readable (${k})`);
    assert.ok(k[2] >= k[0] && k[2] >= k[1], `cooler / more purple (${k})`);
  }
  const room = 0.299 * T.room[0] + 0.587 * T.room[1] + 0.114 * T.room[2];
  assert.ok(room >= 0.6 && room <= 0.7, `the room about 30-40% less light (${room.toFixed(3)})`);
  only(fin.get("stage"), pal, "the stage floor (its own colours: the zones and the shadow read on it)");
  only(fin.get("hallFloor"), tinted(T.floor), "the hall's floor");
  only(fin.get("stageRing"), tinted(T.ring), "the stage's step ring");
  for (const p of ["hallWall", "ceiling", "truss", "proscenium", "seatRow", "chair"]) only(inn.get(p), tinted(T.room), p);
  only(inn.get("curtain"), tinted(T.curtain), "the curtain");
  for (const p of ["cauldron", "trunk"]) only(inn.get(p), tinted(T.props), p);
  for (const p of ["hallwayWall", "vault", "rib"]) only(inn.get(p), pal, `the hallway (${p})`);
  for (const p of ["hallwayFloor", "carpet"]) only(fin.get(p), pal, `the hallway floor (${p})`);
  const out = byPart(g.out); for (const [p, set] of out) only(set, pal, `the outside (${p})`);
  const glow = byPart(g.glow);
  only(glow.get("spotLens"), pal, "the spotlight lenses stay bright");
  only(glow.get("chandelierGlow"), tinted(T.lamps), "the chandelier dimmed");
  only(glow.get("window"), tinted(T.lamps), "the hall's windows dimmed");
});

// ---------- T166 (owner 2026-12-30): Magic Puppupping stays a villain: he escapes and flies away, no friend talk ----------

test("T166: the outro and the thank-you lines: no friendship, no apology; he flew away, the cauldron turns pink, the river is clean; the friend talk file is gone", () => {
  assert.equal(existsSync(new URL("../public/story/candy-castle-puppupping.txt", import.meta.url)), false, "candy-castle-puppupping.txt deleted");
  const friendly = /\b(teman\w*|berteman|sahabat|maaf\w*|minta maaf)\b/i;
  const out = script("candy-castle-outro"), says = out.steps.filter((s) => s.type === "say");
  assert.deepEqual(out.errors, []);
  for (const s of says) { assert.ok(!friendly.test(s.text), `outro: ${s.text}`); assert.ok(s.text.length <= 140); }
  const all = says.map((s) => s.text).join(" ");
  assert.match(all, /terbang/, "he flew off");
  assert.match(all, /merah muda/, "the cauldron turns pink");
  assert.match(all, /sungai cokelat/i, "the river");
  assert.ok(says.some((s) => s.who === "mikha") && says.some((s) => s.who === "puppupping"), "Koy speaks, he leaves a cheeky line");
  for (const id of RESIDENTS) for (const s of script(`candy-${id}-thanks`).steps.filter((x) => x.type === "say")) assert.ok(!friendly.test(s.text), `${id}: ${s.text}`);
  assert.match(script("candy-guard-3-thanks").steps.find((s) => s.type === "say").text, /terbang/, "guard-3: he flew away");
});

test("T166: main.js wiring: the escape right after the defeat (controls locked, the camera from the timeline, a skip only after 1 s), then the outro; the empty stage's replay point", () => {
  const src = read("../src/main.js");
  const at = (s) => { const i = src.indexOf(s); assert.ok(i >= 0, `main.js: ${s}`); return i; };
  at('import("./logic/puppuppingEscape.js")');
  at('else if (ev.type === "defeated" && !R.escape) { sfx.clear(); startPuppEscape(); }');
  at("talkIdx = 9000; // Koy stands still, cannot shoot, the pause menu stays shut");
  at("if (puppRun && puppRun.escape) { updateEscapeCamera(); return; }");
  assert.ok(at("if (puppRun && puppRun.escape) { updateEscapeCamera(); return; }") < at("if (puppRun && puppFighting()) { updatePuppCamera(dt); return; }"), "the escape camera wins over the fight camera");
  at("!puppRun.ES.canSkipEscape(E.total)) return false;");
  at("ES.escapeInsideAt(E.t, ctx) : ES.escapeOutsideAt(E.t, ctx)");
  at("R.arena.escapeFx(ev);");
  at('else if (ev.type === "poof") { sfx.poof(); R.arena.setClean(true); }');
  at("await fader.fadeOut(ES.ESCAPE.fade * 1000);");
  at("R.arena.finish(); // he flew away: the stage is empty");
  at("castleRun.look.setReplayMark(true);");
  at('setCastleFlag(progress, "castleDone", true);');
  at("if (puppRun && puppRun.done && nearCastleReplay(C.L, pos)) {");
  at('const REPLAY_ASK = "Main pertunjukan sulap lagi?", REPLAY_YES = "Ya, main lagi!";');
  at('ask({ who: "narrator", text: REPLAY_ASK, choices: [REPLAY_YES], closeLabel: BALLOON_LATER, cast: NARRATOR_ASK })');
  at("startStage(CASTLE_STAGE, { skipStory: true, checkpoint: 1, castleReplay: true });");
  at("const a = !puppFighting() || R.lost || R.escape ? null : hide");
  assert.ok(!/PUPP_END|PUPP_TALK/.test(src), "no happy-show timer, no friend talk range");
});

// ---------- T167 (owner 2026-12-30): Act 3 a little harder ----------

test("T167: the Act 3 clue box also warns of his star bolts (the third line)", () => {
  const says = script("candy-castle-act3").steps.filter((s) => s.type === "say");
  assert.equal(says.length, 3);
  assert.equal(says[2].text, "Magic Puppupping juga menembakkan bintang. Lihat lingkaran merah dan menghindar!");
  assert.ok(says[2].who === "narrator" && says[2].text.length <= 140);
});
