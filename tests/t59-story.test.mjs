// T59: story script parser, plus a check over every public/story/*.txt (what the owner edits).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { parseCast, parseScript, stepsFrom, splitWords, wordDelay, formatErrors, BOX_LIMIT } from "../src/logic/story.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const CAST = parseCast("mikha = Mikha | Super Koy | #ffd54a\nandi = Andi | Papa | #7ec8ff\nplain = Plain").cast;

test("parseCast: name, alias and colour; no alias is fine; comments ignored", () => {
  const r = parseCast("# hi\n\nmikha = Mikha | Super Koy | #ffd54a\nplain = Plain\n");
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.cast.mikha, { name: "Mikha", alias: "Super Koy", color: "#ffd54a" });
  assert.equal(r.cast.plain.alias, "");
});

test("parseCast: bad lines give line numbers", () => {
  const r = parseCast("ok = A\nno equals here\nx = Name | a | red\n");
  assert.deepEqual(r.errors.map((e) => e.line), [2, 3]);
});

test("parseScript: every step type, with line numbers", () => {
  const { steps, errors } = parseScript("# note\n[music forest-a]\n[scene s1]\nmikha: Hi there!\n[wait 1.5]\n[shake]\n[music off]\n", CAST);
  assert.deepEqual(errors, []);
  assert.deepEqual(steps, [
    { type: "music", line: 2, name: "forest-a" },
    { type: "scene", line: 3, name: "s1" },
    { type: "say", line: 4, who: "mikha", text: "Hi there!" },
    { type: "wait", line: 5, seconds: 1.5 },
    { type: "shake", line: 6 },
    { type: "music", line: 7, name: null },
  ]);
});

test("parseScript: CRLF, BOM, empty and comment-only scripts", () => {
  assert.deepEqual(parseScript("", CAST), { steps: [], errors: [] });
  assert.deepEqual(parseScript("# only a note\n\n", CAST), { steps: [], errors: [] });
  const r = parseScript("﻿[scene a]\r\nmikha: Hello\r\n", CAST);
  assert.equal(r.errors.length, 0);
  assert.equal(r.steps.length, 2);
});

test("parseScript: unknown command, unknown speaker, bad line, missing scene, long line", () => {
  const r = parseScript("[scen a]\n[scene a]\nmika: Hi\nthis is nonsense\nmikha:\n[wait x]\n[scene a.jpg]\nmikha: " + "x".repeat(BOX_LIMIT + 1) + "\n[scene b\n", CAST);
  assert.deepEqual(r.errors.map((e) => e.line), [1, 3, 4, 5, 6, 7, 8, 9]);
  assert.match(r.errors[0].message, /Unknown command \[scen\]/);
  assert.match(r.errors[1].message, /Unknown speaker "mika"/);
  assert.match(r.errors[3].message, /no text/);
  const noScene = parseScript("mikha: Hi\n", CAST);
  assert.match(noScene.errors[0].message, /\[scene/);
});

test("parseScript: without a cast any speaker key is accepted", () => {
  assert.deepEqual(parseScript("[scene a]\nzed: Hi\n").errors, []);
});

test("stepsFrom: start at a line keeps the earlier picture and music", () => {
  const { steps } = parseScript("[music m]\n[scene a]\nmikha: one\n[scene b]\nmikha: two\nmikha: three\n", CAST);
  assert.equal(stepsFrom(steps, 0).length, steps.length);
  assert.deepEqual(stepsFrom(steps, 6).map((s) => s.type + (s.name || s.text || "")), ["musicm", "sceneb", "saythree"]);
  assert.deepEqual(stepsFrom(steps, 4).map((s) => s.type), ["music", "scene", "say", "say"]);
});

test("splitWords / wordDelay / formatErrors", () => {
  assert.deepEqual(splitWords("  a  b\tc "), ["a", "b", "c"]);
  assert.ok(wordDelay("end.") > wordDelay("mid,") && wordDelay("mid,") > wordDelay("word"));
  assert.deepEqual(formatErrors("f.txt", [{ line: 3, message: "bad" }]), ["f.txt line 3: bad"]);
});

// ---- every shipped script ----
const dir = join(root, "public", "story");
const castText = readFileSync(join(dir, "cast.txt"), "utf8");
const shipped = parseCast(castText);

test("public/story/cast.txt parses without errors and has the four characters", () => {
  assert.deepEqual(shipped.errors, []);
  for (const k of ["mikha", "andi", "dea", "akamin"]) assert.ok(shipped.cast[k], k);
  assert.equal(shipped.cast.mikha.alias, "Super Koy");
  assert.equal(shipped.cast.akamin.alias, "Penyihir Jahat");
});

for (const file of readdirSync(dir).filter((f) => f.endsWith(".txt") && f !== "cast.txt" && f !== "village-maths.txt")) {
  test(`public/story/${file}: parses, pictures exist, speakers in the cast, music names are simple`, () => {
    const { steps, errors } = parseScript(readFileSync(join(dir, file), "utf8"), shipped.cast);
    assert.deepEqual(formatErrors(file, errors), []);
    for (const st of steps) {
      if (st.type === "scene") assert.ok(existsSync(join(root, "public", "keyarts", `${st.name}-1920.jpg`)), `${file} line ${st.line}: picture ${st.name}-1920.jpg is missing (run scripts/story-art.ps1)`);
      if (st.type === "say") { assert.ok(st.who === "narrator" || shipped.cast[st.who], `${file} line ${st.line}: speaker ${st.who}`); assert.ok(st.text.length <= BOX_LIMIT, `${file} line ${st.line}: too long`); }
      if (st.type === "music" && st.name) assert.match(st.name, /^[a-z0-9_-]+$/i);
    }
  });
}

test("the forest intro has the five placeholder scenes", () => {
  const { steps } = parseScript(readFileSync(join(dir, "forest-intro.txt"), "utf8"), shipped.cast);
  assert.equal(steps[0].type, "music");
  assert.deepEqual(steps.filter((s) => s.type === "scene").map((s) => s.name), [1, 2, 3, 4, 5].map((n) => `forest_scene0${n}`));
});

test("narrator: built-in speaker, no cast entry needed, any case", () => {
  const src = "[scene a]\nnarrator: Dark clouds came.\nNARRATOR: Then rain.";
  for (const cast of [CAST, {}, null]) {
    const r = parseScript(src, cast);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.steps.slice(1).map((s) => [s.type, s.who, s.text]), [["say", "narrator", "Dark clouds came."], ["say", "narrator", "Then rain."]]);
  }
  assert.equal(parseScript("[scene a]\nmikha: Hi", {}).errors.length, 1); // other speakers still need the cast
  assert.equal(parseScript("[scene a]\nnarrator:", CAST).errors.length, 1); // text still required
  assert.equal(parseScript("[scene a]\nDark clouds came.", CAST).errors.length, 1); // typo check unchanged
});
