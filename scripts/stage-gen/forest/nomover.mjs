import { buildJson } from "./gen.mjs";
import { runBot } from "./bot.mjs";
const j = buildJson({ enemyDensity: 0.7 });
j.sections = j.sections.map((s) => s.type === "movingPlatform" ? { type: "straight", length: Math.max(1, s.lead ?? 3) + 3 + (s.travel ?? 3) + (s.tail ?? 3) } : s);
const r = runBot(j, "length");
console.log("pure sprint, platforms replaced by straights:", r.outcome, r.falls, JSON.stringify(r.segs), r.note);
