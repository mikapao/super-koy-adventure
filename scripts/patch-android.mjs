// Run in CI after `npx cap add android`. Makes the app landscape + fullscreen
// and signs the debug build with the committed signing/debug.p12.
// Every edit throws if its pattern is not found, so a Capacitor template change fails the build loudly.
// Usage: node scripts/patch-android.mjs
import { readFileSync, writeFileSync, copyFileSync } from "node:fs";

const manifestPath = "android/app/src/main/AndroidManifest.xml";
const gradlePath = "android/app/build.gradle";
const stylesPath = "android/app/src/main/res/values/styles.xml";

function edit(path, label, pattern, replacement) {
  const src = readFileSync(path, "utf8");
  if (!pattern.test(src)) throw new Error(`patch-android: ${label} pattern not found in ${path}`);
  writeFileSync(path, src.replace(pattern, replacement));
}

// 1. Manifest: landscape on the activity
{ const s = readFileSync(manifestPath, "utf8"); writeFileSync(manifestPath, s.replace(/\s+android:screenOrientation="[^"]*"/, "")); }
edit(manifestPath, "activity", /<activity/, '<activity\n            android:screenOrientation="sensorLandscape"');

// 2. Fullscreen in every theme the activity can use (launch theme from the manifest + the post-splash theme)
const manifest = readFileSync(manifestPath, "utf8");
const m = manifest.match(/<activity[\s\S]*?android:theme="@style\/([\w.]+)"/);
if (!m) throw new Error("patch-android: activity theme not found in manifest");
const themes = new Set([m[1], "AppTheme.NoActionBar"]);
for (const name of themes) {
  const re = new RegExp(`(<style name="${name.replace(/\./g, "\.")}"[^>]*>)`);
  edit(
    stylesPath,
    `style ${name}`,
    re,
    '$1\n        <item name="android:windowFullscreen">true</item>\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>'
  );
}

// 2b. No dark mode (owner 2026-12-27): the template's AppTheme.NoActionBar is DayNight, so with the phone in dark mode the app ran
// with a dark theme (and the WebView may darken the game). Make it a light theme and forbid forced dark in every theme.
edit(stylesPath, "DayNight theme", /parent="Theme\.AppCompat\.DayNight\.NoActionBar"/, 'parent="Theme.AppCompat.Light.NoActionBar"');
for (const name of [...themes, "AppTheme"]) {
  const re = new RegExp(`(<style name="${name.replace(/\./g, "\\.")}"[^>]*>)`);
  edit(stylesPath, `style ${name} (no dark)`, re, '$1\n        <item name="android:forceDarkAllowed">false</item>');
}

// 3. Signing with the committed PKCS12 debug keystore
copyFileSync("signing/debug.p12", "android/app/debug.p12");
edit(
  gradlePath,
  "android block",
  /android\s*\{/,
  `android {
    signingConfigs {
        debug {
            storeFile file("debug.p12")
            storeType "pkcs12"
            storePassword "android"
            keyAlias "superkoydebug"
            keyPassword "android"
        }
    }`
);
edit(
  gradlePath,
  "buildTypes",
  /buildTypes\s*\{/,
  `buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }`
);
console.log("Android project patched.");
