import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { Color4 } from "@babylonjs/core/Maths/math.color";

// Creates the Babylon engine and scene on a canvas. The scene is transparent so the CSS sky shows through.
// quality.hardwareScaling > 1 renders at a lower resolution (1 = full).
export function createEngine(canvas, quality = {}) {
  const engine = new Engine(canvas, true, { alpha: true });
  engine.setHardwareScalingLevel(quality.hardwareScaling || 1);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  window.addEventListener("resize", () => engine.resize());
  return { engine, scene };
}
