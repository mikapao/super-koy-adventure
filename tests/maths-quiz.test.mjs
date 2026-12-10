// T103: the maths quiz logic and its quest counter. Run: node --test tests/maths-quiz.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { QUIZ_QUESTIONS, rng, makeQuestion, buildOptions, createQuiz, answerQuiz, isRight } from "../src/logic/mathsQuiz.js";
import { createQuests, startQuests, acceptQuest, addProgress, thankQuest, validateQuests, routeTalk } from "../src/logic/quests.js";

test("questions: numbers 0-10, answer 0-10, never negative, both + and - appear", () => {
  const ops = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(seed);
    for (let i = 0; i < 10; i++) {
      const q = makeQuestion(r);
      ops.add(q.op);
      assert.ok(q.a >= 0 && q.a <= 10 && q.b >= 0 && q.b <= 10, q.text);
      assert.ok(q.answer >= 0 && q.answer <= 10, q.text);
      assert.equal(q.answer, q.op === "+" ? q.a + q.b : q.a - q.b);
      assert.equal(q.text, `Berapa ${q.a} ${q.op} ${q.b}?`);
    }
  }
  assert.deepEqual([...ops].sort(), ["+", "-"]);
});

test("options: 3, unique, include the answer, close, within 0..20", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = rng(seed);
    for (let answer = 0; answer <= 10; answer++) {
      const o = buildOptions(r, answer);
      assert.equal(o.options.length, 3);
      assert.equal(new Set(o.options).size, 3);
      assert.equal(o.options[o.correctIndex], answer);
      for (const n of o.options) { assert.ok(n >= 0 && n <= 20); assert.ok(Math.abs(n - answer) <= 3); }
    }
  }
});

test("same seed = same questions; no question twice in a row", () => {
  const a = createQuiz({ seed: 9 }), b = createQuiz({ seed: 9 });
  assert.deepEqual(a.question, b.question);
  for (let seed = 1; seed <= 100; seed++) {
    const run = createQuiz({ seed, total: 40 });
    let prev = null;
    while (run.question) { assert.notEqual(run.question.text, prev); prev = run.question.text; answerQuiz(run, run.question.correctIndex); }
  }
});

test("wrong keeps the same question and loses nothing; right advances", () => {
  const run = createQuiz({ seed: 4 });
  const q = run.question;
  const wrongIdx = [0, 1, 2].find((i) => i !== q.correctIndex);
  const w = answerQuiz(run, wrongIdx);
  assert.equal(w.result, "wrong");
  assert.equal(run.question, q);
  assert.equal(run.done, 0);
  assert.equal(answerQuiz(run, wrongIdx).result, "wrong");
  assert.equal(run.done, 0);
  const r = answerQuiz(run, q.correctIndex);
  assert.equal(r.result, "right");
  assert.equal(run.done, 1);
  assert.notEqual(run.question, q);
  assert.equal(answerQuiz(run, 7).result, "none");
  assert.equal(answerQuiz(run, 1.5).result, "none");
  assert.ok(isRight(q, q.correctIndex) && !isRight(q, wrongIdx));
});

test("5 right answers finish the session; nothing after that", () => {
  const run = createQuiz({ seed: 2 });
  let res;
  for (let i = 0; i < QUIZ_QUESTIONS; i++) res = answerQuiz(run, run.question.correctIndex);
  assert.equal(res.finished, true);
  assert.equal(run.question, null);
  assert.equal(answerQuiz(run, 0).result, "none");
  assert.equal(createQuiz({ seed: 1, total: 0 }).question, null);
});

test("quest counter: a right answer = +1 (saved shape), wrong = nothing, 5/5 = done then thanked", () => {
  const q = createQuests();
  startQuests(q);
  assert.equal(routeTalk(q, "child", 1).kind, "giver-offer");
  acceptQuest(q, "maths");
  assert.equal(routeTalk(q, "child", 1).kind, "giver-progress"); // main.js starts the quiz on this route
  const run = createQuiz({ seed: 3, total: 5 - q.quests.maths.count });
  const wrong = [0, 1, 2].find((i) => i !== run.question.correctIndex);
  answerQuiz(run, wrong);
  assert.equal(q.quests.maths.count, 0);
  for (let i = 0; i < 2; i++) { if (answerQuiz(run, run.question.correctIndex).result === "right") addProgress(q, "maths", 1); }
  assert.equal(q.quests.maths.count, 2);
  assert.equal(validateQuests(JSON.parse(JSON.stringify(q))).quests.maths.count, 2); // survives a save / load
  const rest = createQuiz({ seed: 4, total: 5 - q.quests.maths.count }); // closing mid-quiz keeps 2; the next visit asks the 3 left
  assert.equal(rest.total, 3);
  while (rest.question) { answerQuiz(rest, rest.question.correctIndex); addProgress(q, "maths", 1); }
  assert.equal(q.quests.maths.count, 5);
  assert.equal(q.quests.maths.state, "done");
  assert.equal(routeTalk(q, "child", 1).kind, "giver-done");
  assert.ok(thankQuest(q, "maths"));
  assert.equal(q.quests.maths.state, "thanked");
});
