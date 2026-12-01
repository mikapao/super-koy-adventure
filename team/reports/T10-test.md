# T10 test report (rework run 2)

**Verdict:** PASS

Scope: the reworked `scripts/patch-android.mjs` (F1 launch style + NoActionBar, F2 explicit debug buildType signingConfig, F3 throw on miss) and the new "Verify APK signature" step in `.github/workflows/build.yml`. Checked with a fresh Capacitor 7 Android scaffold in a scratch folder (repo `android/` not touched). No app or script file was changed. No test file was added to `tests/`.

Run history: run 1 was FAIL (F1 fullscreen item in the unused style; F2 debug signing not explicit; F3 silent skips). This run 2 confirms all three are fixed. Remaining notes are below, none of them blocks the scripts.

Scratch folders (all work done here):
- Fresh dry run: `C:\Users\IHSAND~1\AppData\Local\Temp\claude\273fec3e55f3b44c\c81d9f53-b178-43a9-8891-47890b05b94d\scratchpad\t10-rework`
- Pre-patch copy: `...\scratchpad\t10-rework-prepatch`
- Negative cases: `...\scratchpad\t10-neg1`, `t10-neg2`, `t10-neg3`, `t10-neg4b`, `t10-neg5` (same scratchpad folder)

## Commands run
```
(scratch) cp package.json package-lock.json capacitor.config.json scripts signing dist -> t10-rework
(scratch) npm ci                                  (exit 0)
(scratch) npx cap add android                     (exit 0, no Java needed)
(scratch) npx cap sync android                    (exit 0)
(scratch) cp -r . ../t10-rework-prepatch
(scratch) node scripts/patch-android.mjs          (exit 0, "Android project patched.")
(scratch) node scripts/immersive.mjs              (exit 0, "Immersive mode added.")
(scratch) node scripts/patch-android.mjs          (second run on the same tree, idempotency check)
(scratch) python -I -c "xml.dom.minidom.parse(...)"  (manifest and styles.xml)
(scratch) negative copies: sed renames, then node scripts/patch-android.mjs
(scratch) openssl pkcs12 -in signing/debug.p12 -passin pass:android -nokeys | openssl x509 -noout -fingerprint -sha256
(scratch) the signature step's digest snippet, run locally with bash (see Results)
(repo)    npm test
```
Environment: Windows 11, Node v26.13.0, npm 11.20.0, Git for Windows openssl 1.1.1t. No Java, no keytool, no Android SDK.

## Results

| Check | Result |
|---|---|
| `npm ci` with the committed lock file | pass |
| `npx cap add android` without Java | pass |
| `npx cap sync android` | pass |
| `patch-android.mjs` exits 0 on the fresh scaffold | pass |
| `immersive.mjs` exits 0 on the fresh scaffold | pass |
| AndroidManifest: `sensorLandscape` is on the `<activity>` | pass |
| F1: the activity's theme (`AppTheme.NoActionBarLaunch`) gets `windowFullscreen` and `windowLayoutInDisplayCutoutMode` | pass |
| F1: `AppTheme.NoActionBar` also gets the fullscreen items | pass |
| AndroidManifest and styles.xml are well-formed XML after patching | pass |
| F2: build.gradle has `signingConfigs { debug { storeFile file("debug.p12"), storeType "pkcs12", alias superkoydebug, passwords android } }` | pass |
| F2: `buildTypes { debug { signingConfig signingConfigs.debug } }` is present, and the `release` block is kept | pass |
| build.gradle braces balanced (14 open, 14 close) | pass |
| `android/app/debug.p12` is byte-identical to `signing/debug.p12` | pass |
| MainActivity.java has the `onWindowFocusChanged` immersive override | pass |
| F3 negative: `AppTheme.NoActionBarLaunch` renamed in styles.xml: throws "style AppTheme.NoActionBarLaunch pattern not found", exit 1 | pass |
| F3 negative: `AppTheme.NoActionBar` missing: throws "style AppTheme.NoActionBar pattern not found", exit 1 | pass |
| F3 negative: `android {` renamed in build.gradle: throws "android block pattern not found", exit 1 | pass |
| F3 negative: `buildTypes {` renamed in build.gradle: throws "buildTypes pattern not found", exit 1 | pass |
| F3 negative: `<activity` replaced by `<widget` in the manifest: throws "activity pattern not found", exit 1 | pass |
| Signature step: the digest pipeline (`-legacy` with fallback, `x509 -outform der`, `sha256sum`) gives `30f7cc36598afc06dabed572fc257a991430c3249414667a23ad1b9535cc2ced`, the same as `openssl x509 -fingerprint -sha256` of the keystore cert | pass (local openssl 1.1.1, so the `-legacy` branch was rejected and the fallback ran) |
| Signature step: the DN grep `certificate DN: .*CN=Super Koy Debug` matches the expected apksigner line form | pass (simulated line) |
| Signature step: the digest grep matches the expected apksigner line form | pass (simulated line) |
| Idempotency: a second `patch-android.mjs` run on the same tree succeeds but adds a second `signingConfigs {` block | **note** (see below) |
| `npm test` in the repo: 292 of 292 pass | pass |

## Notes (not failures of the current CI path)

### N1. Second run duplicates the signingConfigs block
- `patch-android.mjs` lines 38-52 no longer check `g.includes("signingConfigs")` (the old guard was removed). Running the script twice on one tree gives two `signingConfigs {` blocks, which Gradle will reject.
- CI runs on a fresh `cap add android`, so this does not affect the workflow. Suggest restoring the guard for safety.

### N2. Regex escape nit
- `patch-android.mjs` line 27: `name.replace(/\./g, "\.")` inserts an unescaped `.` (in a JS string `"\."` is just `.`). It still matches the names used here, but it is meant to be `"\\."`.

### N3. Signature step: shell options and a missing "Verifies" check (ubuntu-latest)
- The step has no `shell:` and no `set -o pipefail`. On GitHub's default Linux shell (`bash -e`), `apksigner verify ... | tee sig.txt` returns tee's exit code, so a failed verify is not caught by the step's exit code. The two greps would still fail the step in most cases, but not all: a failed verify that still prints a DN and digest would pass.
- Suggest: add `shell: bash` (which sets `-eo pipefail`), and also grep for the line `^Verifies` in `sig.txt`.

### N4. Signature step: apksigner lookup
- `ls $ANDROID_HOME/build-tools/*/apksigner | sort -V | tail -1`: on the standard ubuntu-latest image `ANDROID_HOME` is set and several build-tools versions are installed, so this should resolve. If `ANDROID_HOME` were empty, the path would be `/build-tools/...`, `APKSIGNER` would be empty, and the step fails with a "command not found" message (it fails, but the message is unclear). Not run here (no Android SDK).

### N5. Signature step: openssl 3 on ubuntu-latest
- Ubuntu 24.04 ships OpenSSL 3.0, where `pkcs12 -legacy` exists and is tried first, with the plain command as fallback. This is the expected path on the runner, but I could not run OpenSSL 3 here, so it is unverified. The local openssl is 1.1.1, which rejects `-legacy`, so the fallback path was what I exercised.
- The `2>/dev/null` hides errors from the first attempt, which is fine because of the fallback.

### N6. Signature step: grep wording
- apksigner prints `Signer #1 certificate DN: CN=Super Koy Debug, O=Super Koy Adventure` and `Signer #1 certificate SHA-256 digest: <lowercase hex>`. The grep patterns match these forms (simulated, not from a real apksigner run). The DN grep requires `CN=` with no spaces, which is how apksigner prints it. This should be confirmed on the first CI run.

## Not run
- `./gradlew assembleDebug`: no JDK or Android SDK on this PC. The first CI run is the test.
- The `Verify APK signature` step itself: needs a built APK and apksigner. Only its digest logic and grep patterns were simulated locally (see Results).
- OpenSSL 3 `pkcs12 -legacy` on the runner: local openssl is 1.1.1 (see N5).
- Java's PKCS12 reader on the keystore: not run (no JDK). The keystore uses legacy RC2-40 cert encryption, so the first CI run is the real check.
- Node 22 (CI version): local is Node 26.
- MainActivity.java compile: no JDK.
- The repo `android/` folder was not created or touched.

## For the user's browser checklist
- After the first CI run (`build-N` release), download the APK on the tablet, install it, and check it opens in landscape.
- Check the game fills the screen with no status bar or navigation bar, and the bars stay hidden after a swipe or notification.
- If the APK is installed over an older build from this keystore, check it updates without an uninstall.
- Check the first-launch splash colour (the launch theme now carries the fullscreen items).
