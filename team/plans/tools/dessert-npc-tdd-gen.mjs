// Generates + validates the per-NPC part / pivot / palette tables and the patrol routes of team/plans/dessert-town-npc-tdd.md.
// Run: node team/plans/tools/dessert-npc-tdd-gen.mjs > /tmp/tables.md  (stderr: OK or the list of problems)
const TRIS = { box: () => 12, cyl: (d) => 4 * d.N, ico2: () => 80, oct: () => 8, tet: () => 4, rim6: () => 24, disc10: () => 10 };
const deg = (a) => (a * Math.PI) / 180;
function halves(p) {
  const d = p.d; let h;
  if (p.prim === "box") h = [d.w / 2, d.h / 2, d.d / 2];
  else if (p.prim === "cyl") { const r = Math.max(d.dt, d.db) / 2; h = [r, d.h / 2, r]; }
  else if (p.prim === "ico2") h = [d.rx, d.ry, d.rz];
  else if (p.prim === "rim6") h = [d.ro, d.ro, d.dep / 2];
  else h = [d.r, d.r, d.r];
  const [rx, ry, rz] = (p.rot || [0, 0, 0]).map((a) => (a === "ff" ? 0 : deg(a)));
  // rotated AABB half extents (Babylon row-vector matrices, order Ry * Rx * Rz applied as yaw-pitch-roll; small tilts only)
  const cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz), cy = Math.cos(ry), sy = Math.sin(ry);
  const Rz = [[cz, sz, 0], [-sz, cz, 0], [0, 0, 1]], Rx = [[1, 0, 0], [0, cx, sx], [0, -sx, cx]], Ry = [[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]];
  const mm = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const M = mm(mm(Rz, Rx), Ry);
  return [0, 1, 2].map((j) => Math.abs(h[0] * M[0][j]) + Math.abs(h[1] * M[1][j]) + Math.abs(h[2] * M[2][j]));
}
const fmt = (v) => (Math.abs(v) < 1e-9 ? "0" : (+v.toFixed(3)).toString());
const v3 = (a) => `(${a.map((x) => (x === "ff" ? "ff" : fmt(x))).join(", ")})`;
function dims(p) {
  const d = p.d;
  switch (p.prim) {
    case "box": return `Box w ${d.w} · h ${d.h} · d ${d.d}`;
    case "cyl": return d.dt === d.db ? `Cylinder Ø ${d.dt} · h ${d.h} · N ${d.N}` : `Frustum Øtop ${d.dt} · Øbot ${d.db} · h ${d.h} · N ${d.N}`;
    case "ico2": return d.rx === d.ry && d.ry === d.rz ? `IcoSphere r ${d.rx} · subdiv 2 · flat` : `IcoSphere rX ${d.rx} · rY ${d.ry} · rZ ${d.rz} · subdiv 2 · flat`;
    case "oct": return `Octahedron (type 1) r ${d.r}`;
    case "tet": return `Tetrahedron (type 0) r ${d.r}`;
    case "rim6": return `Hex rim r_out ${d.ro} · r_in ${d.ri} · depth ${d.dep}`;
  }
}
const primLabel = { box: "CreateBox", cyl: "CreateCylinder", ico2: "CreateIcoSphere", oct: "CreatePolyhedron", tet: "CreatePolyhedron", rim6: "createHexRim (custom)" };

// p(name, group, prim, dims, parent, pos(+X instance), rotDeg, color, n, mirror)
const P = (name, group, prim, d, parent, pos, rot, color, n = 1, mirror = false) => ({ name, group, prim, d, parent, pos, rot, color, n, mirror });
const box = (w, h, d) => ({ w, h, d }), cyl = (dt, db, h, N) => ({ dt, db, h, N }), ico = (rx, ry = rx, rz = rx) => ({ rx, ry, rz }), R = (r) => ({ r });

const NPCS = [
  {
    id: "npc_gingerbread_baker", name: "Gingerbread Baker", H: 1.32, collider: 0.34, speed: 0.65, target: 608,
    pivots: { pelvis_pivot: ["root", [0, 0.40, 0]], torso_pivot: ["pelvis_pivot", [0, 0, 0]], head_pivot: ["torso_pivot", [0, 0.44, 0]],
      arm_R_pivot: ["torso_pivot", [0.24, 0.40, 0]], forearm_R_pivot: ["arm_R_pivot", [0, -0.20, 0]], prop_socket_R: ["forearm_R_pivot", [0, -0.19, 0.03]],
      leg_R_pivot: ["pelvis_pivot", [0.09, 0, 0]] },
    parts: [
      P("torso body", "Torso", "cyl", cyl(0.40, 0.50, 0.46, 8), "torso_pivot", [0, 0.21, 0], [0, "ff", 0], "dough"),
      P("apron front", "Torso", "box", box(0.30, 0.26, 0.03), "torso_pivot", [0, 0.12, 0.232], [0, 0, 0], "apron"),
      P("apron pocket", "Torso", "box", box(0.12, 0.07, 0.02), "torso_pivot", [0, 0.06, 0.255], [0, 0, 0], "frosting"),
      P("collar bow wing", "Torso", "box", box(0.07, 0.05, 0.03), "torso_pivot", [0.04, 0.42, 0.195], [0, 0, -15], "apron", 2, true),
      P("apron tie bow (back)", "Torso", "box", box(0.08, 0.05, 0.03), "torso_pivot", [0.045, 0.12, -0.232], [0, 0, -20], "apron", 2, true),
      P("icing button", "Torso", "oct", R(0.02), "torso_pivot", [0, 0.29, 0.20], [0, 0, 0], "frosting", 3),
      P("cookie head slab", "Head", "cyl", cyl(0.36, 0.36, 0.16, 8), "head_pivot", [0, 0.19, 0], [90, 0, 0], "dough"),
      P("icing brow ridge (outer)", "Head", "box", box(0.12, 0.03, 0.03), "head_pivot", [0.09, 0.30, 0.095], [0, 0, -20], "frosting", 2, true),
      P("icing brow ridge (centre)", "Head", "box", box(0.12, 0.03, 0.03), "head_pivot", [0, 0.32, 0.095], [0, 0, 0], "frosting"),
      P("dot eye", "Head", "box", box(0.036, 0.062, 0.020), "head_pivot", [0.068, 0.205, 0.080], [0, 0, 0], "eye", 2, true),
      P("icing smile", "Head", "box", box(0.10, 0.018, 0.012), "head_pivot", [0, 0.125, 0.084], [0, 0, 0], "frosting"),
      P("nose button", "Head", "oct", R(0.022), "head_pivot", [0, 0.165, 0.088], [0, 0, 0], "berry"),
      P("toque band", "Hat", "cyl", cyl(0.28, 0.30, 0.07, 8), "head_pivot", [0, 0.385, -0.01], [0, "ff", 0], "chef"),
      P("toque puff crown", "Hat", "ico2", ico(0.13, 0.09, 0.13), "head_pivot", [0, 0.39, -0.01], [0, 0, 0], "chef"),
      P("upper arm", "Limbs", "cyl", cyl(0.10, 0.10, 0.20, 6), "arm_R_pivot", [0, -0.10, 0], [0, 0, 0], "dough", 2, true),
      P("forearm", "Limbs", "cyl", cyl(0.09, 0.09, 0.16, 6), "forearm_R_pivot", [0, -0.08, 0], [0, 0, 0], "dough", 2, true),
      P("hand", "Limbs", "box", box(0.10, 0.08, 0.10), "forearm_R_pivot", [0, -0.19, 0], [0, 0, 0], "frosting", 2, true),
      P("leg", "Limbs", "cyl", cyl(0.11, 0.11, 0.32, 6), "leg_R_pivot", [0, -0.16, 0], [0, 0, 0], "dough", 2, true),
      P("boot", "Limbs", "box", box(0.12, 0.10, 0.20), "leg_R_pivot", [0, -0.35, 0.03], [0, 0, 0], "boot", 2, true),
      P("rolling pin barrel", "Prop", "cyl", cyl(0.07, 0.07, 0.30, 8), "prop_socket_R", [0, 0, 0], [90, 0, 0], "wood"),
      P("rolling pin handle (front)", "Prop", "cyl", cyl(0.03, 0.03, 0.07, 4), "prop_socket_R", [0, 0, 0.185], [90, 0, 0], "woodDark"),
      P("rolling pin handle (back)", "Prop", "cyl", cyl(0.03, 0.03, 0.07, 4), "prop_socket_R", [0, 0, -0.185], [90, 0, 0], "woodDark"),
    ],
    palette: [["dough", "#A96838", "baked gingerbread body, head, arms, legs"], ["frosting", "#FFF5E6", "icing brows, smile, buttons, hands, pocket"], ["chef", "#F4EFEA", "toque band + puff"], ["apron", "#C84B5B", "berry apron, collar bow, back bow"], ["berry", "#D9606E", "nose button (lighter than apron so it reads on brown)"], ["boot", "#5A3420", "toasted boots"], ["wood", "#D49C62", "rolling pin barrel"], ["woodDark", "#B07A45", "rolling pin handles"], ["eye", "#18141C", "dot eyes"]],
  },
  {
    id: "npc_marshmallow_guard", name: "Marshmallow Guard", H: 1.45, collider: 0.36, speed: 0.85, target: 688,
    pivots: { pelvis_pivot: ["root", [0, 0.44, 0]], torso_pivot: ["pelvis_pivot", [0, 0, 0]], head_pivot: ["torso_pivot", [0, 0.43, 0]],
      arm_R_pivot: ["torso_pivot", [0.30, 0.38, 0]], forearm_R_pivot: ["arm_R_pivot", [0, -0.20, 0]], prop_socket_R: ["forearm_R_pivot", [0, -0.20, 0.02]],
      arm_L_pivot: ["torso_pivot", [-0.30, 0.38, 0]], forearm_L_pivot: ["arm_L_pivot", [0, -0.20, 0]], prop_socket_L: ["forearm_L_pivot", [-0.07, -0.08, 0]],
      leg_R_pivot: ["pelvis_pivot", [0.11, 0, 0]] },
    parts: [
      P("lower marshmallow drum", "Torso", "cyl", cyl(0.52, 0.52, 0.22, 8), "torso_pivot", [0, 0.11, 0], [0, "ff", 0], "marsh"),
      P("upper marshmallow drum", "Torso", "cyl", cyl(0.52, 0.52, 0.22, 8), "torso_pivot", [0, 0.32, 0], [0, "ff", 0], "marsh"),
      P("wafer chestplate", "Torso", "box", box(0.34, 0.22, 0.04), "torso_pivot", [0, 0.30, 0.26], [0, 0, 0], "wafer"),
      P("cross-strap", "Torso", "box", box(0.05, 0.46, 0.02), "torso_pivot", [0, 0.24, 0.29], [0, 0, -35], "pepper"),
      P("belt", "Torso", "box", box(0.46, 0.06, 0.03), "torso_pivot", [0, 0.05, 0.255], [0, 0, 0], "pepper"),
      P("belt buckle", "Torso", "box", box(0.08, 0.07, 0.02), "torso_pivot", [0, 0.05, 0.278], [0, 0, 0], "wafer"),
      P("pauldron (in arm mesh)", "Torso", "cyl", cyl(0.12, 0.20, 0.08, 6), "arm_R_pivot", [0, 0.03, 0], [0, 0, 0], "wafer", 2, true),
      P("marshmallow head", "Head", "cyl", cyl(0.40, 0.40, 0.30, 10), "head_pivot", [0, 0.16, 0], [0, "ff", 0], "marsh"),
      P("dot eye", "Head", "box", box(0.04, 0.07, 0.02), "head_pivot", [0.075, 0.17, 0.190], [0, 0, 0], "eye", 2, true),
      P("rosy cheek chip", "Head", "oct", R(0.025), "head_pivot", [0.12, 0.115, 0.15], [0, 0, 0], "cheek", 2, true),
      P("gumdrop helmet dome", "Helmet", "ico2", ico(0.22, 0.15, 0.22), "head_pivot", [0, 0.33, 0], [0, 0, 0], "mint"),
      P("helmet brim / chinstrap ring", "Helmet", "cyl", cyl(0.44, 0.48, 0.04, 8), "head_pivot", [0, 0.31, 0], [0, "ff", 0], "mintDark"),
      P("licorice plume fin (top)", "Helmet", "box", box(0.03, 0.14, 0.10), "head_pivot", [0, 0.51, -0.02], [0, 0, 0], "licorice"),
      P("licorice plume fin (back)", "Helmet", "box", box(0.03, 0.14, 0.10), "head_pivot", [0, 0.49, -0.10], [-25, 0, 0], "licorice"),
      P("licorice plume fin (front)", "Helmet", "box", box(0.03, 0.12, 0.08), "head_pivot", [0, 0.48, 0.05], [20, 0, 0], "licorice"),
      P("upper arm", "Limbs", "cyl", cyl(0.12, 0.12, 0.20, 6), "arm_R_pivot", [0, -0.10, 0], [0, 0, 0], "marsh", 2, true),
      P("forearm", "Limbs", "cyl", cyl(0.11, 0.11, 0.16, 6), "forearm_R_pivot", [0, -0.08, 0], [0, 0, 0], "marsh", 2, true),
      P("mitten hand", "Limbs", "box", box(0.12, 0.10, 0.12), "forearm_R_pivot", [0, -0.20, 0], [0, 0, 0], "pepper", 2, true),
      P("leg", "Limbs", "cyl", cyl(0.13, 0.13, 0.34, 6), "leg_R_pivot", [0, -0.17, 0], [0, 0, 0], "marsh", 2, true),
      P("chunky boot", "Limbs", "box", box(0.15, 0.12, 0.23), "leg_R_pivot", [0, -0.38, 0.03], [0, 0, 0], "licorice", 2, true),
      P("halberd shaft", "Prop", "cyl", cyl(0.04, 0.04, 1.20, 6), "prop_socket_R", [0, 0.20, 0], [0, 0, 0], "pepperW"),
      P("cane hook (rise)", "Prop", "box", box(0.04, 0.10, 0.04), "prop_socket_R", [0, 0.85, 0], [0, 0, 0], "pepper"),
      P("cane hook (crown)", "Prop", "box", box(0.04, 0.04, 0.12), "prop_socket_R", [0, 0.92, 0.05], [0, 0, 0], "pepperW"),
      P("cane hook (drop)", "Prop", "box", box(0.04, 0.10, 0.04), "prop_socket_R", [0, 0.87, 0.10], [0, 0, 0], "pepper"),
      P("blade tip", "Prop", "oct", R(0.06), "prop_socket_R", [0, 0.83, -0.06], [0, 0, 0], "wafer"),
      P("wafer buckler", "Prop", "cyl", cyl(0.36, 0.36, 0.04, 8), "prop_socket_L", [-0.02, 0, 0], [0, 0, 90], "wafer"),
      P("buckler boss", "Prop", "oct", R(0.04), "prop_socket_L", [-0.05, 0, 0], [0, 0, 0], "pepper"),
    ],
    palette: [["marsh", "#FAF5F0", "marshmallow body, head, limbs"], ["wafer", "#D29B5E", "chestplate, pauldrons, buckle, buckler, blade"], ["pepper", "#D93D4E", "strap, belt, mittens, cane red, boss"], ["pepperW", "#FFF8F4", "halberd white stripes (shaft + crown box)"], ["mint", "#68C3A3", "gumdrop helmet"], ["mintDark", "#4FA88A", "helmet brim ring"], ["licorice", "#2B2530", "plume, boots"], ["cheek", "#F2A7B5", "rosy cheek chips"], ["eye", "#18141C", "dot eyes"]],
  },
  {
    id: "npc_frosting_messenger", name: "Frosting Messenger", H: 1.28, collider: 0.30, speed: 1.20, target: 632,
    pivots: { pelvis_pivot: ["root", [0, 0.42, 0]], torso_pivot: ["pelvis_pivot", [0, 0, 0]], head_pivot: ["torso_pivot", [0, 0.35, 0]],
      arm_R_pivot: ["torso_pivot", [0.21, 0.31, 0]], forearm_R_pivot: ["arm_R_pivot", [0, -0.17, 0]], prop_socket_R: ["forearm_R_pivot", [0, -0.175, 0.02]],
      secondary_pivot: ["torso_pivot", [0, 0.33, -0.15]], leg_R_pivot: ["pelvis_pivot", [0.085, 0, 0]] },
    parts: [
      P("tapered tunic", "Torso", "cyl", cyl(0.30, 0.40, 0.36, 6), "torso_pivot", [0, 0.17, 0], [0, "ff", 0], "tunic"),
      P("piped capelet collar", "Torso", "cyl", cyl(0.26, 0.38, 0.08, 6), "torso_pivot", [0, 0.33, 0], [0, "ff", 0], "icing"),
      P("capelet tail (secondary)", "Torso", "box", box(0.07, 0.20, 0.02), "secondary_pivot", [0.05, -0.10, -0.01], [0, 0, -8], "icing", 2, true),
      P("waist belt band", "Torso", "cyl", cyl(0.41, 0.41, 0.05, 6), "torso_pivot", [0, 0.04, 0], [0, "ff", 0], "leather"),
      P("belt buckle", "Torso", "box", box(0.07, 0.06, 0.02), "torso_pivot", [0, 0.04, 0.19], [0, 0, 0], "butter"),
      P("satchel body (left hip)", "Satchel", "box", box(0.16, 0.14, 0.07), "torso_pivot", [-0.25, 0.06, 0.03], [0, 0, 0], "leather"),
      P("satchel flap", "Satchel", "box", box(0.17, 0.06, 0.08), "torso_pivot", [-0.25, 0.12, 0.035], [0, 0, 0], "leatherDark"),
      P("satchel strap", "Satchel", "box", box(0.04, 0.46, 0.02), "torso_pivot", [-0.04, 0.20, 0.163], [0, 0, -35], "leatherDark"),
      P("letter tube", "Satchel", "cyl", cyl(0.04, 0.04, 0.16, 6), "torso_pivot", [-0.25, 0.17, 0.03], [0, 0, 90], "vanilla"),
      P("round head", "Head", "ico2", ico(0.17), "head_pivot", [0, 0.17, 0], [0, 0, 0], "skin"),
      P("dot eye", "Head", "box", box(0.036, 0.064, 0.020), "head_pivot", [0.062, 0.18, 0.160], [0, 0, 0], "eye", 2, true),
      P("rosy cheek dot", "Head", "oct", R(0.022), "head_pivot", [0.10, 0.12, 0.125], [0, 0, 0], "cheek", 2, true),
      P("swirl tuft 1", "Hair + cap", "cyl", cyl(0.16, 0.22, 0.06, 6), "head_pivot", [0, 0.36, -0.01], [0, 0, 0], "vanilla"),
      P("swirl tuft 2", "Hair + cap", "cyl", cyl(0.10, 0.15, 0.05, 6), "head_pivot", [0, 0.415, -0.02], [0, "ff", 0], "vanilla"),
      P("swirl tuft 3 (tip)", "Hair + cap", "cyl", cyl(0.02, 0.09, 0.06, 6), "head_pivot", [0, 0.47, -0.03], [-15, 0, 0], "vanilla"),
      P("courier cap crown", "Hair + cap", "cyl", cyl(0.30, 0.30, 0.08, 6), "head_pivot", [0, 0.30, -0.005], [0, "ff", 0], "icing"),
      P("cap visor", "Hair + cap", "box", box(0.22, 0.02, 0.12), "head_pivot", [0, 0.275, 0.19], [-10, 0, 0], "butter"),
      P("upper arm", "Limbs", "cyl", cyl(0.085, 0.085, 0.17, 6), "arm_R_pivot", [0, -0.085, 0], [0, 0, 0], "tunic", 2, true),
      P("forearm", "Limbs", "cyl", cyl(0.08, 0.08, 0.14, 6), "forearm_R_pivot", [0, -0.07, 0], [0, 0, 0], "tunic", 2, true),
      P("hand", "Limbs", "box", box(0.085, 0.07, 0.085), "forearm_R_pivot", [0, -0.175, 0], [0, 0, 0], "skin", 2, true),
      P("leg", "Limbs", "cyl", cyl(0.095, 0.095, 0.35, 6), "leg_R_pivot", [0, -0.175, 0], [0, 0, 0], "vanilla", 2, true),
      P("cuffed boot", "Limbs", "box", box(0.11, 0.09, 0.19), "leg_R_pivot", [0, -0.375, 0.03], [0, 0, 0], "leather", 2, true),
      P("boot wing tab", "Limbs", "tet", R(0.035), "leg_R_pivot", [0.065, -0.35, -0.03], [0, 0, 0], "butter", 2, true),
      P("scroll rod", "Prop", "cyl", cyl(0.03, 0.03, 0.34, 6), "prop_socket_R", [0, 0.12, 0], [0, 0, 0], "vanilla"),
      P("pennant ribbon", "Prop", "box", box(0.16, 0.10, 0.01), "prop_socket_R", [0.08, 0.24, 0], [0, 0, 0], "icing"),
    ],
    palette: [["tunic", "#5C8AD6", "blueberry tunic, sleeves"], ["icing", "#F28FB0", "strawberry capelet, tails, cap, pennant"], ["vanilla", "#FFF3DD", "swirl hair, legs, scroll rod, letter tube"], ["leather", "#8E5730", "satchel body, belt band, boots"], ["leatherDark", "#6B3F22", "satchel flap + strap"], ["butter", "#F4C95D", "visor, buckle, wing tabs"], ["skin", "#F3D3B8", "face, hands"], ["cheek", "#F5A3B7", "cheek dots"], ["eye", "#18141C", "dot eyes"]],
  },
  {
    id: "npc_wafer_elder", name: "Wafer Elder", H: 1.20, collider: 0.32, speed: 0.45, target: 536,
    pivots: { pelvis_pivot: ["root", [0, 0.36, 0]], torso_pivot: ["pelvis_pivot", [0, 0, 0]], head_pivot: ["torso_pivot", [0, 0.30, 0]],
      arm_R_pivot: ["torso_pivot", [0.20, 0.26, 0]], forearm_R_pivot: ["arm_R_pivot", [0, -0.20, 0]], prop_socket_R: ["forearm_R_pivot", [0, -0.035, 0.03]],
      leg_R_pivot: ["pelvis_pivot", [0.07, 0, 0]] },
    parts: [
      P("robe skirt (flared)", "Robe", "cyl", cyl(0.38, 0.56, 0.35, 6), "torso_pivot", [0, -0.175, 0], [0, "ff", 0], "robe"),
      P("robe upper", "Robe", "cyl", cyl(0.28, 0.38, 0.30, 6), "torso_pivot", [0, 0.15, 0], [0, "ff", 0], "robe"),
      P("stole front panel", "Robe", "box", box(0.08, 0.34, 0.02), "torso_pivot", [0.07, 0.12, 0.16], [0, 0, 6], "stole", 2, true),
      P("mantle shoulder panel", "Robe", "box", box(0.14, 0.03, 0.30), "torso_pivot", [0.11, 0.29, 0], [0, 0, 0], "stole", 2, true),
      P("key medallion", "Robe", "cyl", cyl(0.09, 0.09, 0.015, 6), "torso_pivot", [0, 0.20, 0.175], [90, 0, 0], "amber"),
      P("back hood / shawl", "Robe", "box", box(0.26, 0.14, 0.06), "torso_pivot", [0, 0.27, -0.15], [0, 0, 0], "stole"),
      P("wafer head block", "Head", "cyl", cyl(0.32, 0.32, 0.26, 8), "head_pivot", [0, 0.13, 0], [0, "ff", 0], "skin"),
      P("dot eye", "Head", "box", box(0.034, 0.058, 0.020), "head_pivot", [0.065, 0.145, 0.148], [0, 0, 0], "eye", 2, true),
      P("spectacle rim (open hex)", "Head", "rim6", { ro: 0.052, ri: 0.040, dep: 0.008 }, "head_pivot", [0.065, 0.145, 0.177], [0, 0, 0], "amber", 2, true),
      P("spectacle bridge", "Head", "box", box(0.05, 0.012, 0.008), "head_pivot", [0, 0.16, 0.177], [0, 0, 0], "amber"),
      P("icing eyebrow", "Head", "box", box(0.08, 0.025, 0.03), "head_pivot", [0.065, 0.225, 0.16], [0, 0, -8], "beard", 2, true),
      P("beard tier 1", "Head", "box", box(0.24, 0.08, 0.06), "head_pivot", [0, 0.055, 0.15], [0, 0, 0], "beard"),
      P("beard tier 2", "Head", "box", box(0.18, 0.08, 0.05), "head_pivot", [0, -0.01, 0.15], [0, 0, 0], "beard"),
      P("beard tier 3", "Head", "box", box(0.10, 0.08, 0.04), "head_pivot", [0, -0.075, 0.14], [0, 0, 0], "beard"),
      P("sugar-cone mitre (lower)", "Hat", "cyl", cyl(0.22, 0.30, 0.12, 6), "head_pivot", [0, 0.32, -0.01], [0, "ff", 0], "mitre"),
      P("sugar-cone mitre (upper)", "Hat", "cyl", cyl(0.04, 0.20, 0.12, 6), "head_pivot", [0, 0.44, -0.02], [0, "ff", 0], "mitre"),
      P("cherry finial", "Hat", "oct", R(0.025), "head_pivot", [0, 0.515, -0.02], [0, 0, 0], "cherry"),
      P("wide sleeve", "Limbs", "cyl", cyl(0.10, 0.16, 0.20, 6), "arm_R_pivot", [0, -0.10, 0], [0, 0, 0], "robe", 2, true),
      P("hand", "Limbs", "box", box(0.07, 0.06, 0.07), "forearm_R_pivot", [0, -0.035, 0], [0, 0, 0], "skin", 2, true),
      P("foot (peeking)", "Limbs", "box", box(0.10, 0.06, 0.16), "leg_R_pivot", [0, -0.33, 0.06], [0, 0, 0], "stole", 2, true),
      P("staff shaft", "Prop", "cyl", cyl(0.04, 0.04, 1.00, 8), "prop_socket_R", [0, 0.115, 0], [0, 0, 0], "pretzel"),
      P("pretzel loop (base bar)", "Prop", "box", box(0.12, 0.03, 0.03), "prop_socket_R", [0, 0.63, 0], [0, 0, 0], "pretzel"),
      P("pretzel loop (side)", "Prop", "box", box(0.03, 0.10, 0.03), "prop_socket_R", [0.05, 0.68, 0], [0, 0, 15], "pretzel", 2, true),
      P("sugar star", "Prop", "oct", R(0.035), "prop_socket_R", [0, 0.76, 0], [0, 0, 0], "amber"),
    ],
    palette: [["robe", "#E3BA78", "golden wafer robe, sleeves"], ["stole", "#6E3E5C", "plum-cocoa stole, mantle, hood, feet"], ["beard", "#F5EEE1", "beard + eyebrows"], ["skin", "#E8C9A4", "wafer face, hands"], ["mitre", "#8C4E78", "sugar-plum mitre"], ["cherry", "#C9303E", "finial"], ["amber", "#D99B38", "spectacle rims + bridge, medallion, star"], ["pretzel", "#9C5A2E", "staff shaft + pretzel loop"], ["eye", "#18141C", "dot eyes"]],
  },
  {
    id: "npc_macaron_child", name: "Macaron Child", H: 1.00, collider: 0.26, speed: 1.35, target: 596,
    pivots: { pelvis_pivot: ["root", [0, 0.30, 0]], torso_pivot: ["pelvis_pivot", [0, 0, 0]], head_pivot: ["torso_pivot", [0, 0.23, 0]],
      arm_R_pivot: ["torso_pivot", [0.16, 0.20, 0]], forearm_R_pivot: ["arm_R_pivot", [0, -0.12, 0]], prop_socket_R: ["forearm_R_pivot", [0, -0.12, 0.02]],
      pinwheel_spin_pivot: ["prop_socket_R", [0, 0.34, 0.02]], leg_R_pivot: ["pelvis_pivot", [0.07, 0, 0]] },
    parts: [
      P("short tunic", "Torso", "cyl", cyl(0.26, 0.32, 0.24, 6), "torso_pivot", [0, 0.11, 0], [0, "ff", 0], "tunic"),
      P("macaron pack shell (inner)", "Torso", "cyl", cyl(0.26, 0.26, 0.05, 8), "torso_pivot", [0, 0.13, -0.15], [90, 0, 0], "pistachio"),
      P("macaron pack cream", "Torso", "cyl", cyl(0.23, 0.23, 0.03, 8), "torso_pivot", [0, 0.13, -0.19], [90, 0, 0], "lemon"),
      P("macaron pack shell (outer)", "Torso", "cyl", cyl(0.26, 0.26, 0.05, 8), "torso_pivot", [0, 0.13, -0.23], [90, 0, 0], "pistachio"),
      P("pack strap", "Torso", "box", box(0.04, 0.20, 0.02), "torso_pivot", [0.07, 0.13, 0.135], [0, 0, 0], "lemon", 2, true),
      P("chibi head", "Head", "ico2", ico(0.21, 0.20, 0.21), "head_pivot", [0, 0.20, 0], [0, 0, 0], "skin"),
      P("dot eye (chibi)", "Head", "box", box(0.045, 0.085, 0.022), "head_pivot", [0.075, 0.19, 0.195], [0, 0, 0], "eye", 2, true),
      P("blush chip", "Head", "oct", R(0.026), "head_pivot", [0.12, 0.135, 0.158], [0, 0, 0], "blush", 2, true),
      P("beret cream band", "Beret + hair", "cyl", cyl(0.28, 0.28, 0.03, 8), "head_pivot", [0, 0.345, -0.02], [0, "ff", 0], "lemon"),
      P("beret macaron shell", "Beret + hair", "cyl", cyl(0.31, 0.31, 0.06, 8), "head_pivot", [0, 0.39, -0.02], [-12, "ff", 0], "raspberry"),
      P("beret pip", "Beret + hair", "oct", R(0.025), "head_pivot", [0, 0.445, -0.03], [0, 0, 0], "raspberry"),
      P("side hair puff", "Beret + hair", "cyl", cyl(0.10, 0.10, 0.08, 6), "head_pivot", [0.20, 0.22, -0.03], [0, 0, 90], "hair", 2, true),
      P("upper arm", "Limbs", "cyl", cyl(0.075, 0.075, 0.12, 5), "arm_R_pivot", [0, -0.06, 0], [0, 0, 0], "tunic", 2, true),
      P("forearm", "Limbs", "cyl", cyl(0.07, 0.07, 0.09, 5), "forearm_R_pivot", [0, -0.045, 0], [0, 0, 0], "skin", 2, true),
      P("hand", "Limbs", "box", box(0.07, 0.06, 0.07), "forearm_R_pivot", [0, -0.12, 0], [0, 0, 0], "skin", 2, true),
      P("short leg", "Limbs", "cyl", cyl(0.09, 0.09, 0.24, 5), "leg_R_pivot", [0, -0.12, 0], [0, 0, 0], "tunic", 2, true),
      P("oversized sneaker", "Limbs", "box", box(0.12, 0.08, 0.19), "leg_R_pivot", [0, -0.26, 0.035], [0, 0, 0], "coral", 2, true),
      P("pinwheel stick", "Prop", "cyl", cyl(0.02, 0.02, 0.36, 5), "prop_socket_R", [0, 0.16, 0], [0, 0, 0], "lemon"),
      P("pinwheel blade (×4 at ±X, ±Y)", "Prop", "tet", R(0.05), "pinwheel_spin_pivot", [0.05, 0, 0], [0, 0, 0], "raspberry", 4),
      P("pinwheel hub", "Prop", "oct", R(0.018), "pinwheel_spin_pivot", [0, 0, 0.01], [0, 0, 0], "lemon"),
    ],
    palette: [["pistachio", "#9BD18B", "macaron backpack shells"], ["lemon", "#FFF0A8", "cream filling, beret band, straps, stick, hub"], ["raspberry", "#E46B8C", "beret shell + pip, pinwheel blades"], ["tunic", "#7D8CE0", "lavender-blue tunic, sleeves, legs"], ["coral", "#E67A63", "sneakers"], ["skin", "#F3D3B8", "face, forearms, hands"], ["blush", "#F4A0A8", "blush chips"], ["hair", "#8A5A3C", "side hair puffs"], ["eye", "#18141C", "dot eyes"]],
  },
];

function worldOf(npc, name) {
  if (name === "root") return [0, 0, 0];
  let n = name, w = [0, 0, 0];
  while (n !== "root") {
    let piv = npc.pivots[n];
    if (!piv && n.includes("_L_")) { const r = npc.pivots[n.replace("_L_", "_R_")]; piv = [r[0].replace("_R_", "_L_"), [-r[1][0], r[1][1], r[1][2]]]; }
    if (!piv && n === "prop_socket_L") { const r = npc.pivots.prop_socket_R; piv = ["forearm_L_pivot", [-r[1][0], r[1][1], r[1][2]]]; }
    w = [w[0] + piv[1][0], w[1] + piv[1][1], w[2] + piv[1][2]];
    n = piv[0];
  }
  return w;
}

const out = [];
const problems = [];
let combined = 0;
for (const npc of NPCS) {
  let sum = 0, minY = Infinity, maxYbody = -Infinity, maxYall = -Infinity;
  const groupSum = {};
  const rows = [];
  for (const p of npc.parts) {
    const t1 = TRIS[p.prim](p.d), t = t1 * p.n;
    sum += t; groupSum[p.group] = (groupSum[p.group] || 0) + t;
    const pw = worldOf(npc, p.parent), hh = halves(p);
    const xs = p.mirror ? [p.pos[0], -p.pos[0]] : [p.pos[0]];
    for (const x of xs) {
      const cy = pw[1] + p.pos[1];
      minY = Math.min(minY, cy - hh[1]);
      if (p.group !== "Prop") maxYbody = Math.max(maxYbody, cy + hh[1]);
      maxYall = Math.max(maxYall, cy + hh[1]);
    }
    const pos = p.mirror && p.pos[0] !== 0 ? `(±${fmt(Math.abs(p.pos[0]))}, ${fmt(p.pos[1])}, ${fmt(p.pos[2])})` : v3(p.pos);
    const par = p.mirror ? p.parent.replace("_R_", "_L/R_").replace("prop_socket_R", "prop_socket_R") : p.parent;
    rows.push(`| ${p.name} | ${primLabel[p.prim]} | ${dims(p)} | \`${par}\` | ${pos} | ${v3(p.rot)} | ${p.color} | ${p.n > 1 ? `${p.n} × ${t1} = ` : ""}**${t}** |`);
  }
  if (sum !== npc.target) problems.push(`${npc.id}: sum ${sum} != target ${npc.target}`);
  if (sum + 10 > 750) problems.push(`${npc.id}: over 750`);
  if (Math.abs(minY) > 0.011) problems.push(`${npc.id}: minY ${minY.toFixed(3)}`);
  if (Math.abs(maxYbody - npc.H) > 0.011) problems.push(`${npc.id}: body top ${maxYbody.toFixed(3)} vs H ${npc.H}`);
  combined += sum;
  out.push(`<!-- GEN:${npc.id}:parts -->`);
  out.push(`| Part | Builder | Dimensions (m) | Parent pivot | Local centre (x, y, z) | Rotation (°, x y z) | Colour role | Tris |`);
  out.push(`| :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |`);
  out.push(...rows);
  out.push(`| **Mesh total** | | | | | | | **${sum}** |`);
  out.push(`| contact_shadow_disc | CreateDisc | r ${(npc.collider * 0.9).toFixed(2)} · tessellation 10 | \`npc_${npc.id.slice(4)}_root\` | (0, 0.015, 0) | (90, 0, 0) | shadow | **10** |`);
  out.push(`| **NPC total** | | | | | | | **${sum + 10}** (headroom +${750 - sum - 10}) |`);
  out.push("");
  out.push(`Group subtotals: ${Object.entries(groupSum).map(([g, t]) => `${g} ${t}`).join(" · ")} = **${sum}**. Rest-pose bounds (generator): minY ${fmt(minY)} m, body top ${fmt(maxYbody)} m, top incl. prop ${fmt(maxYall)} m.`);
  out.push("");
  // pivots table
  out.push(`<!-- GEN:${npc.id}:pivots -->`);
  out.push(`| Pivot | Parent | Local offset (m) | Rest world position (m) |`);
  out.push(`| :--- | :--- | :--- | :--- |`);
  const names = ["pelvis_pivot", "torso_pivot", "head_pivot", "arm_L_pivot", "arm_R_pivot", "forearm_L_pivot", "forearm_R_pivot", "prop_socket_L", "prop_socket_R", "secondary_pivot", "pinwheel_spin_pivot", "leg_L_pivot", "leg_R_pivot"];
  for (const n of names) {
    let piv = npc.pivots[n];
    if (!piv && n.includes("_L_")) { const r = npc.pivots[n.replace("_L_", "_R_")]; if (r) piv = [r[0].replace("_R_", "_L_"), [-r[1][0], r[1][1], r[1][2]]]; }
    if (!piv && n === "prop_socket_L") { const r = npc.pivots.prop_socket_R; piv = ["forearm_L_pivot", [-r[1][0], r[1][1], r[1][2]]]; }
    if (!piv) continue;
    out.push(`| \`${n}\` | \`${piv[0] === "root" ? npc.id + "_root" : piv[0]}\` | ${v3(piv[1])} | ${v3(worldOf(npc, n))} |`);
  }
  out.push(`| \`prompt_anchor\` | \`${npc.id}_root\` | (0, ${fmt(npc.H + 0.35)}, 0) | (0, ${fmt(npc.H + 0.35)}, 0) |`);
  out.push("");
  // palette
  out.push(`<!-- GEN:${npc.id}:palette -->`);
  out.push(`| Role | Hex | Used on |`);
  out.push(`| :--- | :--- | :--- |`);
  for (const [r, h, u] of npc.palette) out.push(`| ${r} | \`${h}\` | ${u} |`);
  out.push(`| shadow | \`#2E1E28\` | contact shadow disc (fallback path, §2.B) |`);
  out.push("");
  // eye check
  const eye = npc.parts.find((p) => p.name.startsWith("dot eye"));
  const ew = worldOf(npc, "head_pivot");
  out.push(`<!-- GEN:${npc.id}:eye --> eye centre world (±${eye.pos[0]}, ${fmt(ew[1] + eye.pos[1])}, ${fmt(eye.pos[2])}); top ${fmt(ew[1] + eye.pos[1] + eye.d.h / 2)}; outer face z ${fmt(eye.pos[2] + eye.d.d / 2)}`);
  out.push("");
  // palette colour roles used must exist
  const roles = new Set(npc.palette.map((x) => x[0]));
  for (const p of npc.parts) if (!roles.has(p.color)) problems.push(`${npc.id}: colour role ${p.color} missing`);
}
if (combined !== 3060) problems.push(`combined ${combined}`);

// ---------- patrol routes (hub placeholders from the Stage 3 flow map) ----------
const HUB = {
  tiers: { t1: { y: 0, inner: [10, 12, 15], outer: [16, 8, 22.5] }, t2: { y: 12, inner: [6, 12, 15], outer: [10, 12, 15] }, t3: { y: 28, inner: null, outer: [6, 12, 15] } },
  obstacles: {
    t1: [["BOUNCE_PAD", -6.2, -12.2, 2.0], ["KEY_PEDESTAL_T1", -12.6, -6.2, 1.4], ["SPAWN_ARRIVAL", 0, -14.0, 2.0]],
    t2: [["ELEVATOR_PEDESTAL", 5.4, -6.4, 1.1], ["ELEVATOR_SHAFT (box 5.7..8.1 × -3.4..-1.0)", "box", 5.7, 8.1, -3.4, -1.0]],
    t3: [["CHERRY_LANDMARK", 0, 0.5, 1.4], ["KEY_GATE_PEDESTAL", -3.2, 2.6, 0.9], ["ELEVATOR_LANDING", 5.0, -1.6, 1.2]],
  },
};
const yawTo = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]);
const ROUTES = [
  { id: "npc_gingerbread_baker", tier: "t1", r: 0.34, pts: [[-10.9, -2.4, 3.0, "PLAZA_OVEN", [-3, 0]], [-10.3, -5.4, 0], [-8.4, -7.8, 2.0, "TREAT_HINT", [0, -14]], [-9.6, -9.0, 0], [-11.6, -1.2, 0]] },
  { id: "npc_marshmallow_guard", tier: "t1", r: 0.36, pts: [] },
  { id: "npc_frosting_messenger", tier: "t2", r: 0.30, pts: [] },
  { id: "npc_wafer_elder", tier: "t3", r: 0.32, pts: [[-0.6, 3.4, 3.0, "PEDESTAL_LORE", [-3.2, 2.6]], [2.2, 2.6, 2.0, "SKYBRIDGE_VIEW", [0, 14]], [2.9, -1.0, 0], [0.6, -3.1, 0], [-2.6, -1.8, 0], [0.9, -3.9, 0], [3.4, 0.4, 0], [2.0, 3.4, 0]] },
  { id: "npc_macaron_child", tier: "mixed", r: 0.26, pts: [] },
];
// guard: points around the inner side of the pad
{
  const pad = [-6.2, -12.2], dir = [6.2 / 13.68, 12.2 / 13.68], rot = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
  const at = (a, d) => { const r = rot(dir, (a * Math.PI) / 180); return [+(pad[0] + r[0] * d).toFixed(2), +(pad[1] + r[1] * d).toFixed(2)]; };
  const g = ROUTES[1].pts;
  const pol = (a, r) => [+(r * Math.cos((a * Math.PI) / 180)).toFixed(2), +(r * Math.sin((a * Math.PI) / 180)).toFixed(2)];
  g.push([...pol(-132, 12.3), 2.5, "GATE_POST_W", pad]); g.push([...pol(-121, 10.85), 0]); g.push([...pol(-112, 10.85), 0]); g.push([...pol(-104.5, 12.3), 2.5, "GATE_POST_E", pad]); g.push([...pol(-112, 10.95), 0]); g.push([...pol(-123, 10.95), 0]);
}
// messenger: there-and-back arc on tier 2 (angles in degrees from +x toward +z)
{
  const pol = (a, r) => [+(r * Math.cos((a * Math.PI) / 180)).toFixed(2), +(r * Math.sin((a * Math.PI) / 180)).toFixed(2)];
  const m = ROUTES[2].pts;
  m.push([...pol(-78, 8.3), 1.5, "SPOKE3_SIGN", pol(-78, 12)]); m.push([...pol(-117, 8.3), 3.0, "CROSSROADS", pol(-117, 13)]); m.push([...pol(-160, 8.3), 1.5, "SPOKE4_SIGN", pol(-160, 12)]);
  m.push([...pol(-200, 8.0), 0]); m.push([...pol(-175, 7.2), 0]); m.push([...pol(-135, 7.2), 0]); m.push([...pol(-95, 7.2), 0]);
}
// child: tier-1 arc -> bounce pad -> HOP up to tier 2 -> tier-2 lookout -> HOP down to the pad -> back
{
  const pol = (a, r) => [+(r * Math.cos((a * Math.PI) / 180)).toFixed(2), +(r * Math.sin((a * Math.PI) / 180)).toFixed(2)];
  const c = ROUTES[4].pts;
  c.push([...pol(-60, 12.4), 0, 0, null, null, "t1"]);
  c.push([...pol(-88, 11.2), 0, 0, null, null, "t1"]);
  c.push([-6.2, -12.2, 0.6, 0.3, "PAD_BOUNCE", null, "pad", "HOP"]);
  c.push([...pol(-122, 8.0), 12, 2.5, "ROOFTOP_HINT", [6.9, -2.2], "t2"]);
  c.push([...pol(-100, 7.4), 12, 0, null, null, "t2", "HOP"]);
  c.push([-6.2, -12.2, 0.6, 0.3, "PAD_LAND", null, "pad"]);
  c.push([...pol(-80, 11.6), 0, 0, null, null, "t1"]);
  c.push([...pol(-40, 12.2), 0, 1.5, "SHOP_WINDOW", [0, 0], "t1"]);
}

const polyOf = ([r, n, rotDeg]) => Array.from({ length: n }, (_, i) => { const t = (rotDeg * Math.PI) / 180 + (i * 2 * Math.PI) / n; return [r * Math.cos(t), r * Math.sin(t)]; });
function edgeDist(p, poly) { let d = Infinity; for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(p, poly[i], poly[(i + 1) % poly.length])); return d; }
function inside(p, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }
function bandGap(p, T) { // free distance to the walkable band edges (negative = outside the band)
  const out = polyOf(T.outer); let g = inside(p, out) ? edgeDist(p, out) : -edgeDist(p, out);
  if (T.inner) { const inn = polyOf(T.inner); g = Math.min(g, inside(p, inn) ? -edgeDist(p, inn) : edgeDist(p, inn)); }
  return g;
}
function segDist(p, a, b) { const ab = [b[0] - a[0], b[1] - a[1]], ap = [p[0] - a[0], p[1] - a[1]]; const L = ab[0] ** 2 + ab[1] ** 2; const t = L ? Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1]) / L)) : 0; return Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1]); }
function boxDist(p, x0, x1, z0, z1) { const dx = Math.max(x0 - p[0], 0, p[0] - x1), dz = Math.max(z0 - p[1], 0, p[1] - z1); return Math.hypot(dx, dz); }
const routeOut = [];
for (const r of ROUTES) {
  routeOut.push(`<!-- GEN:${r.id}:route -->`);
  routeOut.push(`| # | x | y | z | dwellSec | tag | lookYaw (rad) | segment mode → next |`);
  routeOut.push(`| ---: | ---: | ---: | ---: | ---: | :--- | ---: | :--- |`);
  const n = r.pts.length;
  r.pts.forEach((p, i) => {
    let x, z, y, dwell, tag, look, mode = "WALK", tier = r.tier;
    if (r.id === "npc_macaron_child") { [x, z, y, dwell, tag, look, tier] = p; if (p[7]) mode = p[7]; }
    else { [x, z, dwell, tag, look] = p; y = HUB.tiers[r.tier].y; }
    const ly = look ? yawTo([x, z], look) : null;
    routeOut.push(`| ${i} | ${x} | ${y} | ${z} | ${dwell} | ${tag || "—"} | ${ly === null ? "—" : ly.toFixed(2)} | ${mode} → ${(i + 1) % n} |`);
    // checks
    const next = r.pts[(i + 1) % n];
    const nx = r.id === "npc_macaron_child" ? [next[0], next[1]] : [next[0], next[1]];
    const nTier = r.id === "npc_macaron_child" ? next[6] : r.tier;
    if (tier === "pad") { const T = HUB.tiers.t1; for (let k = 4; k < 20; k++) { const q = [x + (nx[0] - x) * k / 20, z + (nx[1] - z) * k / 20], gq = bandGap(q, T); if (nTier === "t1" && gq < r.r + 0.3) { problems.push(`${r.id} pad seg ${i} band gap ${gq.toFixed(2)}`); break; } } return; }
    const T = HUB.tiers[tier], gap = bandGap([x, z], T);
    if (gap < r.r + 0.6 - 1e-9) problems.push(`${r.id} wp${i} band gap ${gap.toFixed(2)} < ${(r.r + 0.6).toFixed(2)}`);
    r.minGap = Math.min(r.minGap ?? 9, gap - r.r);
    for (const o of HUB.obstacles[tier]) {
      if (o[1] === "box") { const d = boxDist([x, z], o[2], o[3], o[4], o[5]); if (d < r.r + 0.4) problems.push(`${r.id} wp${i} near ${o[0]} ${d.toFixed(2)}`); continue; }
      const need = o[3] + r.r + 0.4;
      const d = mode === "WALK" && nTier === tier ? segDist([o[1], o[2]], [x, z], nx) : Math.hypot(o[1] - x, o[2] - z);
      const isPadEndpoint = o[0] === "BOUNCE_PAD" && (nTier === "pad");
      if (d < need && !isPadEndpoint) problems.push(`${r.id} wp${i}->${(i + 1) % n} ${o[0]} ${d.toFixed(2)} < ${need.toFixed(2)}`);
      if (!isPadEndpoint) r.minObs = Math.min(r.minObs ?? 9, d - o[3] - r.r);
    }
    // segment inside the tier band (sample)
    if (mode === "WALK" && nTier === tier) for (let k = 1; k < 20; k++) { const q = [x + (nx[0] - x) * k / 20, z + (nx[1] - z) * k / 20], gq = bandGap(q, T); if (gq < r.r + 0.3) { problems.push(`${r.id} seg ${i} band gap ${gq.toFixed(2)}`); break; } r.minGap = Math.min(r.minGap, gq - r.r); }
  });
  routeOut.push(`Clearance (generator): nearest band edge ${r.minGap.toFixed(2)} m, nearest landmark keep-out ${r.minObs.toFixed(2)} m (both measured from the collider surface).`);
  routeOut.push("");
}
console.log(out.join("\n"));
console.log(routeOut.join("\n"));
console.error(problems.length ? "PROBLEMS:\n" + problems.join("\n") : `OK combined ${combined} + 50 = ${combined + 50}`);
