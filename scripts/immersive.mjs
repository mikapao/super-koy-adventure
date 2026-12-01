// Run in CI after `npx cap add android`. Adds immersive (hide system bars) to MainActivity.
import { readFileSync, writeFileSync } from "node:fs";
import { globSync } from "node:fs";

const [file] = globSync("android/app/src/main/java/**/MainActivity.java");
if (!file) throw new Error("MainActivity.java not found");
let src = readFileSync(file, "utf8");
if (!src.includes("onWindowFocusChanged")) {
  src = src
    .replace(/public class MainActivity extends BridgeActivity \{\s*\}/, `public class MainActivity extends BridgeActivity {
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            getWindow().getDecorView().setSystemUiVisibility(
                android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | android.view.View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | android.view.View.SYSTEM_UI_FLAG_FULLSCREEN
                | android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }
}`);
  if (!src.includes("onWindowFocusChanged")) throw new Error("MainActivity pattern not matched");
  writeFileSync(file, src);
}
console.log("Immersive mode added.");
