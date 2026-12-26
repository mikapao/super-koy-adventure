// T142: the structure audit of Dessert Town (team/reports/T142-shots/tools/audit.mjs): every static decor piece of the hub and of the spokes
// candy-s1..s5 (the looks' items and ground cells, the hub's geometry / land / river, the dessert signs, the end gate, the checkpoint totems,
// the stage pieces the chunks draw) is built from the same plan / geometry functions as the game and checked:
//   - floating: no piece meant to stand hangs over the surface under it (> 0.05 m at any foot sample) unless a piece it touches holds it;
//   - pathClip: nothing drawn stands in her walking room (0.12 .. 1.2 m over a path / deck / floor) where no collider keeps her out;
//   - zfight: no two pieces share a plane (4 mm) with overlapping faces of different colours / materials (not under opaque water);
//   - sliver: no free, closed, knife-thin (< 0.03 m) upright plate; wallGap: every wall kind closed up its height at both ends;
//   - sink: the drawn top over every collider top she can stand on is within 0.03 m (nothing drawn over her feet, nothing invisible).
// Pieces meant to hover (clouds, floating marshmallows, the cave's light strings, ripples, streaks, the lollipop discs, the key, the sugar
// drops) are tagged and listed. T142b: the stone gates, the checkpoint totems, the S1 stepping / pillar stones, the S3 summit ridge, the S3 cap
// drip and the hub's macaron step are checked again (T142 had left them out: outside its files); only two kinds stay left out by design,
// listed with their reasons: the actor-drawn colliders (the drums, the seal medallions: their own tests) and the hub slide (a ride).
// T144: and the joins (check 7, the hub): where a ride or a ramp ends (the slide's chute and run-out, the canopy deck, the drawbridge deck,
// the bridge and its landings) or the slide's chute runs beside the drum, the strip to the floor / wall it meets is drawn (no slot to see
// through) and in collision (no slot to fall into); the slide's way in from the start spot is drawn and walkable at the top.
// Run: node --test tests/dessert-structure.test.mjs        (the full report: node team/reports/T142-shots/tools/audit.mjs --list 5)
import { test } from "node:test";
import assert from "node:assert/strict";
import { auditStage, loadAudit, STAGES, EXEMPT, JOIN } from "../team/reports/T142-shots/tools/audit.mjs";
import { auditCastle, loadCastleAudit, CASTLE_ID, CASTLE_TAGS } from "../team/reports/T161-shots/tools/castle-audit.mjs"; // T161: the castle stage (its own look: its own loader, the same checks)

for (const id of STAGES) {
  test(`T142 structure: ${id} has no floating, gapped, clipping, z-fighting, knife-thin, open-ended or sinking decor`, async () => {
    const r = await auditStage(id);
    const hover = Object.entries(r.hover).map(([k, v]) => `${k} ${v}`).join(", ") || "none";
    const exempt = Object.entries(r.exempt).map(([k, v]) => `${k} ${v.n}`).join(", ") || "none";
    console.log(`# ${id}: ${r.stats.subjects} standing pieces (${r.stats.tris} triangles, ${r.stats.float.samples} foot samples, ${r.stats.float.held} held by another piece), ${r.stats.sink.samples} collider-top samples; hover-tagged: ${hover}; left out by design: ${exempt}`);
    assert.ok(r.stats.subjects > 500 && r.stats.float.samples > 1000, "the audit saw the stage's pieces");
    const show = r.findings.slice(0, 12).map((f) => `${f.check} ${f.kind} at (${f.x}, ${f.y}, ${f.z}): ${f.err} m, ${f.note}`);
    assert.deepEqual(show, [], `${r.findings.length} findings`);
  });
}

// T161: Magic Puppupping's castle (candy-castle): drawn by world/dessert/castle.js, loaded by team/reports/T161-shots/tools/castle-audit.mjs (the
// door open with its 5 keys in, the moored balloon, the totems; the building shell and the floors are structure, the rest is checked)
test(`T161 structure: ${CASTLE_ID} has no floating, gapped, clipping, z-fighting, knife-thin or sinking decor`, async () => {
  const r = await auditCastle();
  const hover = Object.entries(r.hover).map(([k, v]) => `${k} ${v}`).join(", ") || "none";
  console.log(`# ${CASTLE_ID}: ${r.stats.subjects} standing pieces (${r.stats.tris} triangles, ${r.stats.float.samples} foot samples, ${r.stats.float.held} held by another piece), ${r.stats.sink.samples} collider-top samples; hover-tagged: ${hover}`);
  assert.ok(r.stats.subjects > 500 && r.stats.float.samples > 1000 && r.stats.sink.samples > 500, "the audit saw the castle's pieces");
  const show = r.findings.slice(0, 12).map((f) => `${f.check} ${f.kind} at (${f.x}, ${f.y}, ${f.z}): ${f.err} m, ${f.note}`);
  assert.deepEqual(show, [], `${r.findings.length} findings`);
});

test("T161 structure: the castle audit sees the open door, the keys, the plaques, the cauldron, the seats and the balloon as standing pieces", async () => {
  const S = await loadCastleAudit(), kinds = new Set(S.soup.parts.filter((p) => p.tag === "stand").map((p) => p.kind));
  for (const k of ["doorLeaf", "key", "plaqueGlow", "keyhole", "liquid", "cauldron", "chair", "seatRow", "balloonBasket", "checkpointTotem", "pierRail", "balustrade", "dockRail", "banner"]) assert.ok(kinds.has(k), k);
  assert.ok(!CASTLE_TAGS.structure.some((k) => ["chair", "cauldron", "doorLeaf", "pierRail", "balustrade"].includes(k)), "props are never structure");
  assert.ok(S.pieces.some((p) => p.castle === "doorLeaf") && !S.pieces.some((p) => p.castle === "doorShut"), "the open door's colliders");
});

test("T142 structure: every exception has a reason and names what it covers", () => {
  assert.ok(EXEMPT.length >= 1);
  for (const e of EXEMPT) assert.ok(e.id && typeof e.match === "function" && e.reason.length > 60, `${e.id}: a reason`);
});

test("T142b structure: only the two kinds left out by design remain exceptions (the gates, totems, S1 stones, S3 ridge and drip, hub macaron are checked)", () => {
  assert.deepEqual(EXEMPT.map((e) => e.id).sort(), ["actor-drawn colliders", "hub slide (a ride)"]);
});

test("T144 joins: the hub's ride / ramp ends and the slide chute's sides meet their floor or wall (drawn and in collision); the slide's way in is closed", async () => {
  const r = await auditStage("candy");
  assert.ok(JOIN.kinds.includes("slide-chute") && JOIN.kinds.includes("slide-deck") && JOIN.sides.includes("slide-chute"));
  assert.ok(r.stats.join.edges > 1500 && r.stats.join.samples > 1200, `the join check saw ${r.stats.join.edges} edge points, ${r.stats.join.samples} samples`);
  assert.deepEqual(r.findings.filter((f) => f.check === "joinGap" || f.check === "joinFall"), []);
  console.log(`# candy joins: ${r.stats.join.edges} edge points, ${r.stats.join.samples} strip samples`);
});

test("T144 joins: the check finds the old slot (the canopy deck and the bank taken away: drawn and colliders) at the slide's top and along its drum side", async () => {
  const S = await loadAudit("candy");
  for (const p of S.soup.parts) if (p.kind === "slideDeck" || p.kind === "slideBank") p.tag = "hover"; // (the join check skips hover-tagged drawing)
  S.pieces = S.pieces.filter((p) => !/^slide-(deck|bank)/.test(p.tag || "") && p.tag !== "canopy-post");
  const r = await auditStage("candy", S), joins = r.findings.filter((f) => f.check === "joinGap" || f.check === "joinFall");
  const kinds = new Set(joins.map((f) => f.kind));
  assert.ok(kinds.has("join-slide-chute-side") && kinds.has("join-slide-entry"), `found ${[...kinds]}`);
  const side = joins.filter((f) => f.kind === "join-slide-chute-side");
  assert.ok(side.length > 50 && side.some((f) => f.y > 11.5) && side.some((f) => f.y < 2), `${side.length} slots along the chute (top to bottom)`);
});
