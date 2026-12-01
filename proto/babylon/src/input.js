// Keyboard input (desktop testing). T02 adds touch and gamepad on top of the same shape.
const keys = new Set();
let jumpQueued = false;

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && !keys.has("Space")) jumpQueued = true;
  keys.add(e.code);
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());

const down = (...c) => c.some((k) => keys.has(k));

// Returns raw stick-style input: x right, y up (away from camera).
export function readInput() {
  const x = (down("KeyD", "ArrowRight") ? 1 : 0) - (down("KeyA", "ArrowLeft") ? 1 : 0);
  const y = (down("KeyW", "ArrowUp") ? 1 : 0) - (down("KeyS", "ArrowDown") ? 1 : 0);
  const jumpPressed = jumpQueued;
  jumpQueued = false;
  return {
    x, y,
    jumpPressed,
    jumpHeld: keys.has("Space"),
    sprint: down("ShiftLeft", "ShiftRight"),
    shoot: keys.has("KeyJ"),
  };
}
