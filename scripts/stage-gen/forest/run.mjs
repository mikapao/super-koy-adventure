import { buildJson } from "./gen.mjs";
import { runBot } from "./bot.mjs";
const dens = Number(process.argv[2] || 0.6);
const json = buildJson({ enemyDensity: dens });
for (const m of (process.argv[3] || "length,lengthm,walk,sprint").split(",")) {
  const t0 = Date.now();
  const r = runBot(json, m);
  console.log(m, r.outcome, "sim", r.simT, "jumps", r.jumps, "rides", r.rides, "falls", r.falls, "rail", r.railLen, "off", r.maxOff, "segs", JSON.stringify(r.segs), r.note, ((Date.now()-t0)/1000).toFixed(0)+"s");
}
