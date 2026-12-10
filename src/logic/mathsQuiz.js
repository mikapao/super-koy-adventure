// T103: the children's maths quiz (pure: no DOM, no Babylon). Addition and subtraction with numbers 0-10 (the answer is 0-10, never negative),
// 3 answer options (the right one plus two close numbers, no duplicates, all within 0..20), 5 questions in a session.
// Calm rules: a wrong answer changes nothing (the same question stays); a right one moves on and counts +1 for the quest (main.js saves it).
export const QUIZ_QUESTIONS = 5;
export const QUIZ_MAX = 10; // numbers and answers 0..10
export const OPTION_COUNT = 3;
export const OPTION_MAX = 20;

// Small deterministic random generator (mulberry32): the same seed gives the same questions.
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, n) => Math.min(n - 1, Math.floor(r() * n));

// T105: the owner's settings file public/story/village-maths.txt (see public/story/README.md). parseMaths(text) never throws:
//   count: 5       questions per quiz visit (1..20)
//   max: 10        largest number when the questions are random (1..20; the answer stays within 0..20)
//   ops: + -       which signs the random questions use
//   3 + 4          a fixed question (the game works out the answer and the 2 wrong options)
//   9 - 5 = 4 | 3, 6   a fixed question with its own 2 wrong options (the answer after "=" must be right)
// Lines starting with # and blank lines are ignored; a bad line is skipped (listed in `skipped`).
export const DEFAULT_MATHS = { count: QUIZ_QUESTIONS, max: QUIZ_MAX, ops: ["+", "-"], questions: [], skipped: [] };
export function parseMaths(text) {
  const cfg = { count: QUIZ_QUESTIONS, max: QUIZ_MAX, ops: ["+", "-"], questions: [], skipped: [] };
  const num = (v) => (/^\d+$/.test(v) ? Number(v) : NaN);
  String(text == null ? "" : text).split(/\r?\n/).forEach((raw, n) => {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) return;
    const bad = () => cfg.skipped.push(n + 1);
    let m = /^(count|max|ops)\s*:\s*(.*)$/i.exec(line);
    if (m) {
      const key = m[1].toLowerCase(), val = m[2].trim();
      if (key === "ops") {
        const ops = val.split(/[\s,]+/).filter((x) => x === "+" || x === "-");
        if (ops.length) cfg.ops = [...new Set(ops)]; else bad();
      } else {
        const v = num(val);
        if (!(v >= 1 && v <= 20)) bad(); else cfg[key] = v;
      }
      return;
    }
    m = /^(\d+)\s*([+-])\s*(\d+)\s*(?:=\s*(\d+)\s*(?:\|\s*(.*))?)?$/.exec(line);
    if (!m) return bad();
    const a = Number(m[1]), b = Number(m[3]), op = m[2], answer = op === "+" ? a + b : a - b;
    if (answer < 0 || answer > OPTION_MAX || a > OPTION_MAX || b > OPTION_MAX) return bad();
    if (m[4] !== undefined && Number(m[4]) !== answer) return bad();
    let fixed = null;
    if (m[5] !== undefined && m[5].trim() !== "") {
      const w = m[5].split(/[\s,]+/).filter(Boolean).map(num);
      const uniq = [...new Set(w)];
      if (uniq.length !== OPTION_COUNT - 1 || uniq.some((x) => !(x >= 0 && x <= OPTION_MAX) || x === answer)) return bad();
      fixed = uniq;
    }
    cfg.questions.push({ a, b, op, answer, wrong: fixed });
  });
  return cfg;
}

function shuffle(r, list) {
  for (let i = list.length - 1; i > 0; i--) { const j = pick(r, i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
// One of the owner's fixed questions as a quiz question (options shuffled; the 2 wrong ones are the owner's or close numbers).
export function fixedQuestion(r, f) {
  const text = `Berapa ${f.a} ${f.op} ${f.b}?`;
  if (!f.wrong) return { a: f.a, b: f.b, op: f.op, answer: f.answer, text, ...buildOptions(r, f.answer) };
  const options = shuffle(r, f.wrong.concat(f.answer));
  return { a: f.a, b: f.b, op: f.op, answer: f.answer, text, options, correctIndex: options.indexOf(f.answer) };
}

// One question: { a, b, op: "+" | "-", answer, text: "Berapa 3 + 4?", options: [n, n, n], correctIndex }
// cfg (T105, optional): { max, ops } for random questions; avoid = the previous question's text.
export function makeQuestion(r, avoid = null, cfg = DEFAULT_MATHS) {
  const max = cfg.max || QUIZ_MAX, ops = cfg.ops && cfg.ops.length ? cfg.ops : ["+", "-"];
  for (let tries = 0; tries < 50; tries++) {
    const op = ops[pick(r, ops.length)];
    let a, b;
    if (op === "+") { a = pick(r, max + 1); b = pick(r, max - a + 1); } // a + b <= max
    else { a = pick(r, max + 1); b = pick(r, a + 1); } // b <= a: never negative
    const answer = op === "+" ? a + b : a - b;
    const text = `Berapa ${a} ${op} ${b}?`;
    if (avoid && avoid === text && tries < 49) continue; // not the same question twice in a row
    return { a, b, op, answer, text, ...buildOptions(r, answer) };
  }
  return null; // unreachable
}

// answer + two close wrong numbers (answer +-1..3, within 0..OPTION_MAX, no duplicates), shuffled.
export function buildOptions(r, answer) {
  const near = [];
  for (let d = 1; d <= 3; d++) {
    if (answer - d >= 0) near.push(answer - d);
    if (answer + d <= OPTION_MAX) near.push(answer + d);
  }
  const wrong = [];
  while (wrong.length < OPTION_COUNT - 1 && near.length) wrong.push(near.splice(pick(r, near.length), 1)[0]);
  const options = wrong.concat(answer);
  for (let i = options.length - 1; i > 0; i--) { const j = pick(r, i + 1); [options[i], options[j]] = [options[j], options[i]]; }
  return { options, correctIndex: options.indexOf(answer) };
}

export const isRight = (q, index) => !!q && Number.isInteger(index) && index === q.correctIndex;

// A session: `total` questions to go (a resumed quest has fewer left). { seed, total, done, question, last }
// cfg (T105): the parsed settings file; with fixed questions the quiz draws them from a shuffled deck (refilled when it runs out, so a short
// list still fills a quiz); without them the questions are random.
function nextQuestion(run, avoid) {
  const cfg = run.cfg;
  if (!cfg.questions.length) return makeQuestion(run._r, avoid, cfg);
  let q = null;
  for (let tries = 0; tries < 4; tries++) {
    if (!run._deck.length) run._deck = shuffle(run._r, cfg.questions.map((_, i) => i));
    q = fixedQuestion(run._r, cfg.questions[run._deck.pop()]);
    if (!avoid || q.text !== avoid || cfg.questions.length < 2) break; // not the same question twice in a row
  }
  return q;
}
export function createQuiz({ seed = 1, total = QUIZ_QUESTIONS, cfg = DEFAULT_MATHS } = {}) {
  const r = rng(seed);
  const run = { seed, total: Math.max(0, total | 0), done: 0, wrong: 0, question: null, _r: r, cfg, _deck: [] };
  run.question = run.total > 0 ? nextQuestion(run, null) : null;
  return run;
}
// A pick: "right" (counts, the next question comes) | "wrong" (nothing changes, same question) | "none" (bad input / finished).
// finished = the last question was answered right.
export function answerQuiz(run, index) {
  if (!run.question || run.done >= run.total) return { result: "none", finished: run.done >= run.total };
  if (!Number.isInteger(index) || index < 0 || index >= run.question.options.length) return { result: "none", finished: false };
  if (!isRight(run.question, index)) { run.wrong++; return { result: "wrong", finished: false }; }
  run.done++;
  const prev = run.question.text;
  run.question = run.done < run.total ? nextQuestion(run, prev) : null;
  return { result: "right", finished: run.done >= run.total };
}
