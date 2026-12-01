// Loads Babylon and src/actors/mikoy.js in Node for tests (T09). Not a test file itself.
// Installs tests/babylon-resolve-hook.mjs (adds ".js" to Babylon deep imports), then imports with
// dynamic import: hooks only apply to imports made after they are installed, so Babylon is never
// imported statically here.
import * as nodeModule from "node:module";
import { resolve as addJsResolve } from "./babylon-resolve-hook.mjs";

let loaded = null;

function installHook() {
  if (typeof nodeModule.registerHooks === "function") {
    nodeModule.registerHooks({ resolve: addJsResolve });   // Node 23.5+ (sync, in-thread)
  } else {
    nodeModule.register("./babylon-resolve-hook.mjs", import.meta.url); // older Node
  }
}

export async function loadMikoyEnv() {
  if (!loaded) {
    loaded = (async () => {
      installHook();
      const { Logger } = await import("@babylonjs/core/Misc/logger.js");
      Logger.LogLevels = Logger.NoneLogLevel;   // silence the "Null engine" banner per engine
      const { NullEngine } = await import("@babylonjs/core/Engines/nullEngine.js");
      const { Scene } = await import("@babylonjs/core/scene.js");
      const { Vector3 } = await import("@babylonjs/core/Maths/math.vector.js");
      const { VertexBuffer } = await import("@babylonjs/core/Buffers/buffer.js");
      const mikoy = await import("../src/actors/mikoy.js");
      return { NullEngine, Scene, Vector3, VertexBuffer, ...mikoy };
    })();
  }
  return loaded;
}

// A fresh NullEngine scene (no GPU, no canvas) with Mikoy in it.
export async function makeMikoy(opts) {
  const env = await loadMikoyEnv();
  const engine = new env.NullEngine();
  const scene = new env.Scene(engine);
  const mikoy = env.createMikoy(scene, opts);
  return { ...env, engine, scene, mikoy };
}
