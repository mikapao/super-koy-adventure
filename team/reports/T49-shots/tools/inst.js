(() => {
  const L = window.__links = []; window.__frame = 0; window.__gaps = [];
  let last = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { window.__frame++; try { if (!window.__playFrame && window.skaGame && window.skaGame.debug && window.skaGame.debug.state() === "playing") window.__playFrame = window.__frame; } catch (e) {} if (last && window.__playFrame) window.__gaps.push(t - last); last = t; cb(t); });
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    const src = new WeakMap();
    const ss = C.prototype.shaderSource;
    C.prototype.shaderSource = function (sh, s) { src.set(sh, s); return ss.call(this, sh, s); };
    const lp = C.prototype.linkProgram;
    C.prototype.linkProgram = function (p) {
      let defs = "";
      try { for (const sh of this.getAttachedShaders(p) || []) { const s = src.get(sh) || ""; if (/gl_FragColor|glFragColor|out vec4/.test(s) && /void main/.test(s) && this.getShaderParameter(sh, this.SHADER_TYPE) === this.FRAGMENT_SHADER) defs = (s.match(/#define [A-Z_0-9]+/g) || []).map((d) => d.slice(8)).join(","); if (!/MATERIALPLUGIN|SM_/.test(defs)) defs += " SRC:" + s.split(String.fromCharCode(10)).filter((l) => !l.startsWith("#define")).join(" ").replace(/ +/g, " ").slice(0, 1500); } } catch (e) {}
      const t0 = performance.now(); const r = lp.call(this, p); L.push({ t: Math.round(t0), frame: window.__frame, ms: +(performance.now() - t0).toFixed(1), defs, stack: (new Error().stack || "").split(String.fromCharCode(10)).slice(2, 9).map((x) => x.trim().split("/").pop()).join(" < ") }); return r; };
    const gp = C.prototype.getProgramParameter;
    C.prototype.getProgramParameter = function (p, n) { const t0 = performance.now(); const r = gp.call(this, p, n); const d = performance.now() - t0; if (d > 3 && L.length) L[L.length - 1].wait = +(d.toFixed(1)); return r; };
  }
  document.addEventListener("DOMContentLoaded", () => {
    
  });
})();