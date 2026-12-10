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

// One question: { a, b, op: "+" | "-", answer, text: "Berapa 3 + 4?", options: [n, n, n], correctIndex }
export function makeQuestion(r, avoid = null) {
  for (let tries = 0; tries < 50; tries++) {
    const op = r() < 0.5 ? "+" : "-";
    let a, b;
    if (op === "+") { a = pick(r, QUIZ_MAX + 1); b = pick(r, QUIZ_MAX - a + 1); } // a + b <= 10
    else { a = pick(r, QUIZ_MAX + 1); b = pick(r, a + 1); } // b <= a: never negative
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
export function createQuiz({ seed = 1, total = QUIZ_QUESTIONS } = {}) {
  const r = rng(seed);
  const run = { seed, total: Math.max(0, total | 0), done: 0, wrong: 0, question: null, _r: r };
  run.question = run.total > 0 ? makeQuestion(r, null) : null;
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
  run.question = run.done < run.total ? makeQuestion(run._r, prev) : null;
  return { result: "right", finished: run.done >= run.total };
}
