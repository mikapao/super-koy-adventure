// ?stats overlay: fps (1 s average), min fps over 10 s, frame ms, time to first frame.
export function createStats(startTime) {
  if (!new URLSearchParams(location.search).has("stats")) return { frame() {} };

  const el = document.createElement("div");
  el.style.cssText = "position:fixed;top:4px;left:4px;z-index:10;padding:4px 6px;background:rgba(0,0,0,.55);color:#fff;font:11px/1.4 monospace;white-space:pre;pointer-events:none;border-radius:4px";
  document.body.appendChild(el);

  let firstFrame = null;
  let frames = 0, acc = 0, fps = 0, lastMs = 0;
  const history = []; // { t, fps } one per second, last 10 s
  let lastText = 0;

  return {
    frame(nowMs) {
      const now = nowMs ?? performance.now();
      if (firstFrame === null) firstFrame = now - startTime;
      if (this.prev !== undefined) {
        lastMs = now - this.prev;
        acc += lastMs;
        frames++;
        if (acc >= 1000) {
          fps = (frames * 1000) / acc;
          history.push({ t: now, fps });
          while (history.length && now - history[0].t > 10000) history.shift();
          frames = 0; acc = 0;
        }
      }
      this.prev = now;
      if (now - lastText > 250) {
        lastText = now;
        const min = history.length ? Math.min(...history.map((h) => h.fps)) : fps;
        el.textContent = `fps ${fps.toFixed(0)}\nmin10s ${min.toFixed(0)}\nframe ${lastMs.toFixed(1)} ms\nfirst frame ${firstFrame.toFixed(0)} ms`;
      }
    },
  };
}
