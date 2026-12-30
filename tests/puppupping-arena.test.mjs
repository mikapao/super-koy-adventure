// T162: the Magic Show fight visuals. The pure half (src/actors/boss/puppuppingShow.js: figure / shadow / zone / string views, the puppet
// motion, the ?puppdemo bot) in plain Node, and the Babylon half (src/actors/boss/puppuppingArena.js) in a NullEngine scene running the whole
// demo fight on the castle stage's arena. Run: node --test tests/puppupping-arena.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PUPP, createPuppBoss, startPuppBoss, updatePuppBoss, damagePuppBoss, puppRealFigure } from "../src/logic/puppuppingBoss.js";
import {
  SHOW_VIEW, PUPPET_KINDS, starView, figureViews, shadowViews, zoneViews, stringViews, puppetShown, puppetMotion, floorY, stringPath, crowdGeometry, createPuppDemoBot,
} from "../src/actors/boss/puppuppingShow.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const json = JSON.parse(readFileSync(new URL("../public/stages/candy-castle.json", import.meta.url), "utf8"));
const DEF = json.arena;
const DT = 1 / 60;
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// run the demo bot through a fight; each(b, feet, events) every frame
function runDemo(b, each = () => {}, { act = 1, limit = 60 * 600 } = {}) {
  const bot = createPuppDemoBot(b);
  startPuppBoss(b, act);
  let feet = { x: 0, y: DEF.groundY, z: -4.5 }, hits = 0;
  const results = {}, events = {};
  for (let i = 0; i < limit && b.phase !== "defeated"; i++) {
    const r = bot.step(DT, feet);
    feet = r.feet;
    for (const t of r.shots) { const x = damagePuppBoss(b, t); results[x] = (results[x] || 0) + 1; }
    const ev = updatePuppBoss(b, DT, feet, 0.35);
    for (const e of ev) { events[e.type] = (events[e.type] || 0) + 1; if (e.type === "hit") hits++; }
    each(b, feet, ev);
  }
  return { hits, results, events };
}

test("the ?puppdemo bot plays the whole fight (acts 1-3) on the castle arena to defeated with 0 hits; it pops a copy, bonks a sour ball, cuts every string", () => {
  const b = createPuppBoss(DEF, mulberry32(3));
  let maxR = 0;
  const r = runDemo(b, (x, feet) => { maxR = Math.max(maxR, Math.hypot(feet.x - DEF.stage.x, feet.z - DEF.stage.z)); });
  assert.equal(b.phase, "defeated");
  assert.equal(r.hits, 0, "no hearts lost");
  assert.ok(r.results.popped >= 2, "wrong guesses pop copies");
  assert.equal(r.results.dizzy, 3, "the real one found in each Act 1 round");
  assert.ok(r.results.returned >= 6, "moon balls sent back");
  assert.equal(r.results.bounced, 1, "one sour ball shot (the bonk)");
  assert.equal(r.results.cut, 6, "every string cut");
  assert.ok(r.events.stompWindup >= 1 && r.events.puppetSeated >= 2 && r.events.tangled === 1);
  assert.ok(maxR < DEF.stage.r - 1, "the bot stays on the stage floor");
  for (const act of [2, 3]) { const c = createPuppBoss(DEF, mulberry32(act)); assert.equal(runDemo(c, undefined, { act }).hits, 0); assert.equal(c.phase, "defeated", `&act=${act}`); }
});

test("T164: no shadow tell: every shown Act 1 figure stands in the same blob as hers; mirror copies in rounds 1-2, exact ones in round 3; only she bows", () => {
  for (const seed of [1, 2, 7]) {
    const b = createPuppBoss(DEF, mulberry32(seed)), seen = new Set(), mirrored = new Set(), bowed = new Set();
    runDemo(b, (x) => {
      const fv = figureViews(x), sv = shadowViews(x);
      assert.equal(sv.length, 7, "her, 3 puppets, 3 copies");
      assert.ok(fv.every((v) => v.shadow === v.show), "every shown figure casts a shadow");
      assert.ok(!fv[0].mirror, "the real one is never mirrored");
      if (x.phase !== "idle") { assert.ok(fv[0].show && fv[0].shadow); assert.ok(sv[0].on && Math.abs(sv[0].x - x.her.x) < 1e-9 && Math.abs(sv[0].z - x.her.z) < 1e-9); }
      if (x.phase === "act1") {
        assert.ok(Math.abs(sv[0].r - SHOW_VIEW.shadowR) < 1e-9 && Math.abs(sv[0].a - SHOW_VIEW.shadowA) < 1e-9, "she stands in Act 1");
        for (let i = 1; i < 4; i++) {
          const v = fv[i], s = sv[3 + i];
          assert.equal(s.on, v.show, `copy ${i}'s blob with it`);
          if (v.show) {
            assert.ok(s.x === v.x && s.z === v.z && s.r === sv[0].r && s.a === sv[0].a, "the same blob as hers");
            assert.equal(v.mirror, x.round < 3, `round ${x.round}: copies mirrored only in the mirror rounds`);
            if (v.mirror) mirrored.add(x.round);
            if (x.step !== "reveal") { assert.equal(v.pose, fv[0].pose); assert.equal(v.anim, fv[0].anim); } // in step with her
            else assert.ok(v.pose === "idle" && v.bow === 0, "the copies stand still while she bows");
          }
        }
        if (x.step === "reveal") { assert.equal(x.round, 3); assert.equal(fv[0].pose, "bow"); if (fv[0].bow > 0.9) bowed.add(x.reshuffles); }
        else assert.equal(fv[0].bow, 0);
      }
      if (x.phase === "act1" && x.step === "pose") {
        seen.add(x.round);
        assert.equal(puppRealFigure(x), 0);
        const copies = fv.filter((v, i) => i > 0 && v.show);
        assert.ok(copies.length >= 1 && copies.every((v) => v.shadow));
      }
      if (x.phase !== "act1") assert.ok(fv.slice(1).every((v) => !v.show) && sv.slice(4).every((s) => !s.on), "copies (and their blobs) only in Act 1");
    });
    assert.deepEqual([...seen].sort(), [1, 2, 3], `every Act 1 round reached (seed ${seed})`);
    assert.deepEqual([...mirrored].sort(), [1, 2]);
    assert.deepEqual([...bowed].sort(), [0, 1], "she bows before the split and again before the reshuffle (the demo bot picks a copy in round 3)");
  }
});

test("T164 section 6: starView follows the rules' bolt (wind-up at the shooter, then its arc); the shooter flicks its wand as it flies; nothing in other steps", () => {
  const b = createPuppBoss(DEF, mulberry32(8));
  startPuppBoss(b);
  const feet = { x: 0, y: DEF.groundY, z: -4.5 };
  let windup = 0, fly = 0, bat = 0;
  for (let i = 0; i < 60 * 60; i++) {
    updatePuppBoss(b, DT, feet, 0.35);
    const v = starView(b), fv = figureViews(b);
    if (b.step !== "pose") assert.equal(v.on, false);
    if (v.on) {
      assert.equal(v.i, b.star.i); assert.ok(v.k >= 0 && v.k <= 1);
      if (v.phase === "windup") windup++; else { fly++; assert.ok(v.x === b.star.x && v.z === b.star.z); }
      fv.forEach((f, k) => { if (f.anim === "bat") { assert.equal(k, v.i, "only the shooter"); bat++; } });
    }
  }
  assert.ok(windup > 0 && fly > 0 && bat > 0, JSON.stringify({ windup, fly, bat }));
});

test("T167: his Act 3 star bolt: starView on (shooter 0, at his spot), he flicks the wand as it flies (figureViews), the strings stay attached", () => {
  const b = createPuppBoss(DEF, mulberry32(8));
  startPuppBoss(b, 3);
  const feet = { x: 1, y: DEF.groundY, z: DEF.stage.z - 4 };
  let windup = 0, fly = 0, bat = 0;
  for (let i = 0; i < 60 * 30; i++) {
    updatePuppBoss(b, DT, feet, 0.35);
    const v = starView(b), fv = figureViews(b), sv = stringViews(b);
    if (!v.on) continue;
    assert.equal(v.i, 0, "he shoots");
    assert.ok(sv.every((s) => s.attached), "all strings still attached (and shootable)");
    assert.equal(fv[0].pose, "pullStrings", "he keeps pulling the strings");
    if (v.phase === "windup") { windup++; assert.ok(Math.hypot(v.x - b.her.x, v.z - b.her.z) < 1e-9); }
    else { fly++; if (fv[0].anim === "bat") bat++; }
    assert.ok(fv.slice(1).every((f) => !f.show), "no copies in Act 3");
  }
  assert.ok(windup > 0 && fly > 0 && bat > 0, JSON.stringify({ windup, fly, bat }));
});

test("zones map 1:1 from b.zones: radius kept, the inner disc grows with the warning, the pulse in range", () => {
  const b = createPuppBoss(DEF, mulberry32(5));
  const sources = new Set();
  runDemo(b, (x) => {
    const zv = zoneViews(x, x.time);
    assert.equal(zv.length, x.zones.length);
    zv.forEach((v, i) => {
      const z = x.zones[i];
      sources.add(v.source);
      assert.equal(v.x, z.x); assert.equal(v.z, z.z); assert.equal(v.r, z.r);
      assert.ok(v.fill > 0 && v.fill <= v.r + 1e-9, "the fill inside the zone");
      assert.ok(v.alpha >= 0.55 && v.alpha <= 1);
    });
  });
  assert.deepEqual([...sources].sort(), ["ball", "sour", "star", "stomp"]); // (T167: his Act 3 star bolt)
  const lo = zoneViews({ zones: [{ source: "stomp", x: 0, z: 0, r: 2, warn: 0.3 }] })[0], hi = zoneViews({ zones: [{ source: "stomp", x: 0, z: 0, r: 2, warn: 1 }] })[0];
  assert.ok(lo.fill < hi.fill && Math.abs(hi.fill - 2) < 1e-9, "a full warning fills the zone");
});

test("string states: 3 shots each, dimming and fraying with each shot, cut at 0; attached only in the Act 3 show", () => {
  const b = createPuppBoss(DEF, mulberry32(4));
  startPuppBoss(b, 3);
  updatePuppBoss(b, DT, { x: 0, y: DEF.groundY, z: -4 }, 0.35);
  let sv = stringViews(b);
  assert.equal(sv.length, 6);
  assert.ok(sv.every((s) => s.attached && s.left === PUPP.stringShots && s.bright === 1 && s.fray === 0));
  const tg = b.puppets[0].strings[1].target, seen = [];
  for (let k = 0; k < PUPP.stringShots; k++) { damagePuppBoss(b, tg); updatePuppBoss(b, DT, { x: 0, y: DEF.groundY, z: -4 }, 0.35); seen.push(stringViews(b)[1]); }
  for (let k = 1; k < seen.length; k++) assert.ok(seen[k].bright < seen[k - 1].bright && seen[k].fray > seen[k - 1].fray, "dimmer and more frayed");
  assert.ok(seen[2].cut && !seen[2].attached && seen[2].bright === 0);
  sv = stringViews(b);
  assert.ok(sv[0].attached && !sv[1].attached, "only the cut one is off");
  const idle = createPuppBoss(DEF);
  assert.ok(stringViews(idle).every((s) => !s.attached), "no strings outside Act 3");
});

test("puppets: shown in Act 3 and (freed) after the defeat; stomp lifts then slams; seated ones cheer; floor heights", () => {
  const b = createPuppBoss(DEF, mulberry32(6));
  let lifted = 0, slam = Infinity, seatedLift = 0, shownOutside = false;
  runDemo(b, (x) => {
    for (const pu of x.puppets) {
      if (x.phase !== "act3" && x.phase !== "defeated" && puppetShown(x, pu)) shownOutside = true;
      const m = puppetMotion(pu, x.time, x);
      if (pu.state === "stompWindup") lifted = Math.max(lifted, m.lift);
      if (pu.state === "stompRecover" && pu.t > SHOW_VIEW.slamTime) slam = Math.min(slam, m.sy);
      if (pu.state === "seated") seatedLift = Math.max(seatedLift, m.lift);
    }
  });
  assert.ok(!shownOutside, "no puppets in Acts 1-2");
  assert.ok(lifted > 0.6 && slam < 0.9 && seatedLift > 0.05, JSON.stringify({ lifted, slam, seatedLift }));
  assert.equal(floorY(DEF, 0, 0), DEF.groundY);
  assert.equal(floorY(DEF, DEF.stage.r + 0.4, 0), DEF.groundY / 2);
  assert.equal(floorY(DEF, DEF.seats[0].x, DEF.seats[0].z), 0, "the seats are on the hall floor");
  const P = stringPath({ x: 0, y: 3, z: 0 }, { x: 4, y: 5, z: 0 }, 10, 0.3, 0, 0, 0);
  assert.equal(P.length, 11);
  assert.deepEqual([P[0].x, P[0].y, P[10].x, P[10].y], [0, 3, 4, 5]);
  assert.ok(P[5].y < 4, "a slight sag");
});

test("audience puppets are small and cheap (3 looks, < 100 triangles each)", () => {
  for (const k of PUPPET_KINDS) {
    const g = crowdGeometry(k);
    assert.ok(g.tris > 20 && g.tris < 100, `${k} ${g.tris} tris`);
    let top = 0; for (let i = 1; i < g.positions.length; i += 3) top = Math.max(top, g.positions[i]);
    assert.ok(top > 0.5 && top < 0.85, `${k} ${top.toFixed(2)} m tall`);
    assert.equal(g.colors.length / 4, g.positions.length / 3);
  }
});

// ---- the Babylon half (NullEngine) ----
test("puppuppingArena: builds hidden (audience + steam out), draws a whole demo fight: 4 figures on 2 materials, the same blob under every figure, mirrored copies, zones, balls, strings, tangle, stars, the cauldron cleans", async () => {
  const env = await loadMikoyEnv();
  const engine = new env.NullEngine(), scene = new env.Scene(engine);
  const { createPuppArena } = await import("../src/actors/boss/puppuppingArena.js");
  const sparkles = { n: 0, burst() { this.n++; } };
  let castleClean = false;
  const { StandardMaterial } = await import("@babylonjs/core/Materials/standardMaterial.js");
  const mist = new StandardMaterial("matCastleMist", scene);
  const castle = { mistMaterial: mist, cauldronTop: { x: 8, y: 1.62, z: 6.9, r: 0.98 }, setClean(on) { castleClean = on; }, clean: () => castleClean };
  const matsBefore = scene.materials.length;
  const arena = createPuppArena(scene, DEF, { sparkles, castle, seats: json.seats });
  const newMats = scene.materials.slice(matsBefore);
  assert.equal(new Set(newMats.map((m) => m.name)).size, newMats.length, "each material made once, never cloned");
  assert.ok(newMats.length <= 8, `${newMats.length} new materials: ${newMats.map((m) => m.name).join(", ")}`);
  const figMats = new Set(arena.figures.flatMap((f) => f.meshes.map((m) => m.material)));
  assert.equal(arena.figures.length, 4);
  assert.equal(figMats.size, 2, "4 figures share 2 materials");
  assert.equal(arena.root.isEnabled(), false, "the fight pieces hidden until the fight starts");
  assert.equal(arena.crowd.length, json.seats.length, "every audience seat filled");
  assert.ok(arena.counts().audienceTris < 9000, `audience ${arena.counts().audienceTris} tris`);
  assert.ok(scene.getMeshByName("pupp-cauldron-steam").material === mist, "the steam uses the castle's smoke material");
  const b = createPuppBoss(DEF, mulberry32(9));
  arena.show();
  let feet = { x: 0, y: DEF.groundY, z: -4.5 };
  const seen = { zones: false, ball: false, bright: false, sour: false, strings: false, tangle: false, stars: false, confetti: false, puppets: false, copies: false, starWindup: false, starFly: false, starAct3: false };
  let poseChecks = 0, maxTris = 0;
  const bot = createPuppDemoBot(b, { poseWait: 7 }); // (T164: it watches each pose 7 s: the star bolts fly, it dodges them)
  startPuppBoss(b);
  let hits = 0;
  for (let i = 0; i < 60 * 500 && b.phase !== "defeated"; i++) {
    const r = bot.step(DT, feet);
    feet = r.feet;
    for (const t of r.shots) { const res = damagePuppBoss(b, t); if (res === "bounced") arena.flash("sour"); else if (res === "dizzy" || (res === "hit" && t.kind === "body")) arena.flash("body"); }
    for (const e of updatePuppBoss(b, DT, feet, 0.35)) if (e.type === "hit") hits++;
    arena.update(DT, b, feet);
    const inf = arena.info();
    if (inf.star) { // T164 section 6: the bolt = the moon-ball mesh, at the shooter's wand while it winds up, then flying
      seen.starWindup ||= inf.star === "windup"; seen.starFly ||= inf.star === "fly";
      assert.ok(inf.ball && ((b.phase === "act1" && b.step === "pose") || (b.phase === "act3" && b.step === "show")) && b.zones.length === 1 && b.zones[0].source === "star"); // (T167: his Act 3 bolt too)
      seen.starAct3 ||= b.phase === "act3";
      const bp = scene.getMeshByName("pupp-moon-ball").position, f = b.phase === "act3" ? b.her : b.figures[inf.starShooter];
      if (inf.star === "windup") assert.ok(Math.hypot(bp.x - f.x, bp.z - f.z) < 1.2 && bp.y > DEF.groundY + 0.6, "on the shooter's wand");
    }
    seen.zones ||= inf.zones; seen.ball ||= inf.ball; seen.bright ||= inf.ballLook === "bright"; seen.sour ||= inf.sour; seen.strings ||= inf.strings;
    seen.tangle ||= inf.tangle; seen.stars ||= inf.stars; seen.confetti ||= inf.confetti > 0; seen.puppets ||= inf.puppets.some((p) => p.shown);
    seen.copies ||= inf.figures.filter((f) => f.shown).length === 4;
    maxTris = Math.max(maxTris, arena.counts().tris);
    if (b.phase === "act1" && b.step === "pose") {
      // T164: the same blob under every shown figure; the copies' roots mirrored in rounds 1-2 only; every shown figure has the same pose
      const sh = inf.shadows[0];
      assert.ok(Math.abs(sh.x - b.figures[0].x) < 1e-3 && Math.abs(sh.z - b.figures[0].z) < 1e-3 && sh.r > 0.5);
      assert.equal(inf.shadows.length, 7);
      assert.equal(inf.figures[0].mirror, false);
      for (let k = 1; k < 4; k++) if (inf.figures[k].shown) {
        const c = inf.shadows[3 + k];
        assert.ok(Math.abs(c.x - inf.figures[k].x) < 1e-3 && Math.abs(c.z - inf.figures[k].z) < 1e-3 && Math.abs(c.r - sh.r) < 1e-3, "a copy's blob = hers");
        assert.equal(inf.figures[k].mirror, b.round < 3, `round ${b.round} copy ${k} mirrored`);
        arena.figures[k].root.computeWorldMatrix(true);
        const m = arena.figures[k].mesh; m.computeWorldMatrix(true);
        assert.equal(m._getWorldMatrixDeterminant() < 0, b.round < 3, "a mirrored copy's world matrix flips (Babylon then flips its face culling)");
        assert.equal(arena.figures[k].mesh.material, arena.figures[0].mesh.material, "the same material (never cloned)");
      }
      const bones = (f) => f.skeleton.bones.map((bn) => { const q = bn.rotationQuaternion || bn.rotation; return [q.x, q.y, q.z].map((v) => +v.toFixed(5)).join(","); }).join("|");
      const ref = bones(arena.figures[0]);
      if (!(b.star.active && (b.star.phase === "fly" || b.star.phase === "linger"))) for (let k = 1; k < 4; k++) if (inf.figures[k].shown) assert.equal(bones(arena.figures[k]), ref, "copies in step with her"); // (but a shooter's wand flick, T164; T165: the 0.5 s bolt lands before the flick has let go: the linger too)
      poseChecks++;
    }
    if (b.phase === "act3" && b.step === "show" && b.t > 0.1) assert.ok(inf.shadows.slice(1).some((s) => s.r > 1), "puppets have blobs");
  }
  assert.equal(b.phase, "defeated");
  assert.equal(hits, 0, "the demo bot dodged every attack (the star bolts too)");
  for (let i = 0; i < 60 * 4; i++) { updatePuppBoss(b, DT, feet, 0.35); arena.update(DT, b, feet); }
  for (const [k, v] of Object.entries(seen)) assert.ok(v, `${k} drawn`);
  assert.ok(poseChecks > 30);
  assert.ok(castleClean === true && arena.info().clean && arena.info().cleanK > 0.9, "the cauldron is clean after the defeat");
  assert.ok(!arena.info().ball && !arena.info().sour && !arena.info().zones && !arena.info().strings, "fight pieces gone after the defeat");
  assert.ok(arena.info().puppets.every((p) => p.shown), "the freed puppets sit in their seats");
  assert.ok(maxTris < 30000, `the fight draws at most ${maxTris} tris (with the audience)`);
  assert.ok(sparkles.n > 50);
  const a = arena.barAnchor();
  assert.ok(a.y > DEF.groundY + 2.2 && a.y < DEF.groundY + 3.4, `bar anchor ${a.y.toFixed(2)}`);
  arena.dispose();
  engine.dispose();
});

test("T166: a later visit (castle done): he is gone, the arena is never shown (no fight pieces, no figure); the head point still answers", async () => {
  const env = await loadMikoyEnv();
  const engine = new env.NullEngine(), scene = new env.Scene(engine);
  const { createPuppArena } = await import("../src/actors/boss/puppuppingArena.js");
  const { StandardMaterial } = await import("@babylonjs/core/Materials/standardMaterial.js");
  const mist = new StandardMaterial("matCastleMist2", scene);
  const castle = { mistMaterial: mist, cauldronTop: { x: 8, y: 1.62, z: 6.9, r: 0.98 }, setClean() {}, clean: () => true };
  const arena = createPuppArena(scene, DEF, { sparkles: null, castle, seats: json.seats });
  const fight = createPuppBoss(DEF, mulberry32(3));
  const h0 = arena.headPoint();
  assert.ok(Number.isFinite(h0.x) && Number.isFinite(h0.y) && Number.isFinite(h0.z), "head point before any update");
  for (let i = 0; i < 30; i++) arena.update(DT, fight, { x: 0, y: DEF.groundY, z: -4.5 });
  const inf = arena.info();
  assert.ok(!arena.root.isEnabled() && !inf.shown && !inf.figures.some((f) => f.shown), "no figure on the stage");
  assert.ok(inf.clean && inf.steam, "the cauldron's steam is the clean pink");
  scene.dispose(); engine.dispose();
});
