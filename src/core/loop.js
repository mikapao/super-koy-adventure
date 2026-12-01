// Pure fixed-step loop. No Babylon or DOM imports, so tests can import the real code.
// Physics runs at a fixed step so jump height does not depend on the frame rate.
export function createLoop({ fixedDt = 1 / 120, maxSteps = 24 } = {}) {
  let accumulator = 0;
  let pendingJump = false;

  return {
    fixedDt,
    maxSteps,
    // Runs as many fixed steps as `dt` allows and returns how many ran.
    // stepFn(input, fixedDt) is called once per step. `input.jumpPressed` is true on exactly one
    // step per press, and a press survives frames that run no step (refresh rate above 120 Hz).
    frame(dt, input, stepFn) {
      if (input.jumpPressed) pendingJump = true;
      input.jumpPressed = pendingJump;

      accumulator += dt;
      let steps = 0;
      while (accumulator >= fixedDt && steps < maxSteps) {
        stepFn(input, fixedDt);
        pendingJump = false;
        input.jumpPressed = false;
        accumulator -= fixedDt;
        steps++;
      }
      if (steps === maxSteps) accumulator = 0; // at most maxSteps * fixedDt of catch-up per frame
      return steps;
    },
  };
}
