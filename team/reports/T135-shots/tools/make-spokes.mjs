// T135: writes the 5 greybox spoke stage files public/stages/candy-s1..s5.json (T136-T140 replace the sections with the real spokes).
// Run from the repo root: node team/reports/T135-shots/tools/make-spokes.mjs
import { writeFileSync } from "node:fs";

const SPOKES = [
  { n: 1, name: "Caramel Riverbank", color: "caramel", turn: "left" },
  { n: 2, name: "Marshmallow Meadow", color: "magB", turn: "right" },
  { n: 3, name: "Cupcake Cliffs", color: "straw", turn: "left" },
  { n: 4, name: "Crumbly Biscuit Ruins", color: "graham", turn: "right" },
  { n: 5, name: "Candy Cane Sky-Bridge", color: null, turn: "left" },
];
const other = (d) => (d === "left" ? "right" : "left");
for (const s of SPOKES) {
  const json = {
    id: `candy-s${s.n}`,
    name: s.name,
    version: 2,
    theme: "dessert",
    note: "T135 greybox placeholder run (about 70 m, one checkpoint, a key before the end gate); T136-T140 build the real spoke here.",
    start: { x: 0, y: 0, z: 0, yaw: 0 },
    enemyDensity: 0,
    decor: false,
    dapple: false,
    returnTo: { stage: "candy", spawn: `gate${s.n}` },
    ...(s.color ? { key: { n: s.n, color: s.color } } : {}),
    fog: { color: "#F6D2C8", density: 0.0085 },
    light: { sunDir: [-0.5, -0.7, -0.5], sunColor: "#FFDDBE", sunIntensity: 0.72, sky: "#FFE1EC", ground: "#E2B49C", hemiIntensity: 0.42, rimColor: "#FFC9DE", rimIntensity: 0.42 },
    sky: ["#F3A6C6", "#FFDCC0"],
    goalPad: { length: 10 },
    sections: [
      { type: "straight", length: 8, width: 8 },
      { type: "curve", length: 20, dir: s.turn, waves: 1, amplitude: 18, width: 8 },
      { type: "sideNook", side: other(s.turn), length: 10, gems: 4, width: 8 },
      { type: "checkpointPad", length: 8, width: 8 },
      { type: "bend", dir: other(s.turn), angle: 40, radius: 16, width: 8 },
      { type: "straight", length: 8, width: 8 },
    ],
  };
  writeFileSync(`public/stages/candy-s${s.n}.json`, JSON.stringify(json, null, 1) + "\n");
}
console.log("wrote 5 spoke files");
