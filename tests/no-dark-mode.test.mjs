// No dark mode anywhere (owner 2026-12-27): the web page opts out of browser auto-dark, and the Android app (patched in CI by
// scripts/patch-android.mjs on the Capacitor template) uses light themes with forced dark switched off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");

test("index.html keeps the page light only", () => {
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  assert.match(html, /<meta name="color-scheme" content="only light"/);
  assert.match(html, /:root\s*\{\s*color-scheme:\s*only light;/);
  assert.doesNotMatch(html, /prefers-color-scheme:\s*dark/);
});

const TEMPLATE = join(ROOT, "node_modules/@capacitor/cli/assets/android-template.tar.gz");
test("patch-android.mjs makes every app theme light with forced dark off", { skip: !existsSync(TEMPLATE) && "no Capacitor template" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "ska-android-"));
  try {
    mkdirSync(join(dir, "android")); mkdirSync(join(dir, "signing"));
    execFileSync("tar", ["-xzf", TEMPLATE, "-C", join(dir, "android")]);
    copyFileSync(join(ROOT, "signing/debug.p12"), join(dir, "signing/debug.p12"));
    execFileSync(process.execPath, [join(ROOT, "scripts/patch-android.mjs")], { cwd: dir, stdio: "pipe" });
    const styles = readFileSync(join(dir, "android/app/src/main/res/values/styles.xml"), "utf8");
    assert.doesNotMatch(styles, /DayNight/);
    const names = [...styles.matchAll(/<style name="([\w.]+)"[^>]*>([\s\S]*?)<\/style>/g)];
    assert.ok(names.length >= 3);
    for (const [, name, body] of names) assert.match(body, /<item name="android:forceDarkAllowed">false<\/item>/, `${name}: forced dark off`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
