// T59 browser checks via CDP against http://localhost:5180. node t59.mjs <test> ; writes PNGs next to this file.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, copyFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const BASE = "http://localhost:5180/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = "") => { results.push({ name, ok: !!ok, info }); console.log((ok ? "PASS " : "FAIL ") + name + (info ? "  -- " + info : "")); };

async function session(w, h, fn) {
  const port = 9800 + Math.floor(Math.random() * 300);
  const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t59-chrome-" + port);
  const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader", `--window-size=${w},${h}`, "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
  let ws, id = 0; const pending = new Map(); const logs = [];
  for (let i = 0; i < 50; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {}
    await sleep(200);
  }
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
    else if (m.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400));
    else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") logs.push("LOG-error: " + m.params.entry.text + " " + (m.params.entry.url || ""));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const api = {
    logs, send, ev,
    goto: (q) => send("Page.navigate", { url: BASE + q }),
    shot: async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(here, name + ".png"), Buffer.from(r.result.data, "base64")); },
    tap: async (x = Math.round(w / 2), y = Math.round(h / 3)) => { await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1, pointerType: "mouse" }); await sleep(30); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }); },
    waitFor: async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(expr)) return true; } catch (e) {} await sleep(100); } return false; },
    story: () => ev(`(()=>{const s=document.querySelector('.screen.story');if(!s)return null;const ws=[...s.querySelectorAll('.story-word')];const imgs=[...s.querySelectorAll('.story-pic')].map(i=>({src:(i.getAttribute('src')||'').split('/').pop(),op:+getComputedStyle(i).opacity}));const cur=imgs.sort((a,b)=>b.op-a.op)[0];return {shown:getComputedStyle(s).display!=='none',words:ws.length,on:ws.filter(x=>getComputedStyle(x).opacity>0.5).length,name:s.querySelector('.story-name').textContent,alias:s.querySelector('.story-alias').textContent,text:s.querySelector('.story-text').textContent,pic:cur&&cur.src,picOp:cur&&cur.op,buttons:s.querySelectorAll('button,.btn,[class*=skip i]').length,arrow:getComputedStyle(s.querySelector('.story-next')).visibility,errs:getComputedStyle(s.querySelector('.story-errors')).display}})()`),
    close: () => { try { ws.close(); } catch (e) {} chrome.kill(); },
  };
  try { await fn(api); } finally { api.close(); }
  return logs;
}
const ready = (a) => a.waitFor(`!![...document.querySelectorAll('button')].find(b=>b.textContent==='Start')`);
const clickText = (a, t) => a.ev(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='${t}');if(b){b.click();return true}return false})()`);

const tests = {
  async t1() { // title -> Start -> intro
    const logs = await session(1280, 720, async (a) => {
      await a.goto("?stats"); check("1 title shows Start", await ready(a));
      await sleep(1500); await a.shot("t1-title");
      await clickText(a, "Start");
      check("1 story screen appears", await a.waitFor(`(()=>{const s=document.querySelector('.screen.story');return s&&getComputedStyle(s).display!=='none'&&document.querySelectorAll('.story-word').length>0})()`, 20000));
      const exp = [["forest_scene01", "Mikha", "Hello, forest!"], ["forest_scene02", "Dea", "Be careful"], ["forest_scene02", "Andi", "We believe"], ["forest_scene03", "Akamin", "Hehehe"], ["forest_scene04", "Mikha", "Let's go"], ["forest_scene05", "Mikha", "Here I come"]];
      const seenScenes = [];
      for (let i = 0; i < exp.length; i++) {
        // wait until line i shown
        const ok = await a.waitFor(`(()=>{const t=document.querySelector('.story-text');return t&&t.textContent.includes(${JSON.stringify(exp[i][2])})&&getComputedStyle(document.querySelector('.screen.story')).display!=='none'})()`, 10000);
        await sleep(i == 0 ? 400 : 150);
        const s1 = await a.story();
        if (i === 0) await a.shot("t1-line0-typing");
        const typing = s1.on < s1.words;
        // wait for pic crossfade to settle
        await sleep(900);
        const s = await a.story();
        seenScenes.push(s.pic);
        check(`1 line ${i + 1} shows (${exp[i][1]}, ${exp[i][0]})`, ok && s.name === exp[i][1] && (s.pic || "").includes(exp[i][0]), `name=${s.name} alias=${s.alias} pic=${s.pic} words ${s1.on}/${s1.words} then ${s.on}/${s.words}`);
        check(`1 line ${i + 1} no Skip/button in story`, s.buttons === 0);
        if (i === 0 || i === 1) { check(`1 line ${i + 1} words appear progressively (on<total early)`, typing, `${s1.on}/${s1.words} at ~${i == 0 ? 400 : 150}ms`); }
        // one tap finishes the line (if still typing) 
        if (s.on < s.words) { await a.tap(); await sleep(150); const f = await a.story(); check(`1 line ${i + 1} one tap finishes line`, f.on === f.words && f.text.includes(exp[i][2]) && f.arrow === "visible", `on=${f.on}/${f.words} arrow=${f.arrow} text=${f.text}`); const stillSame = f.text === s.text; check(`1 line ${i + 1} first tap did not advance`, stillSame); }
        else { // already complete: wait full
          await a.shot(`t1-line${i}-done`);
        }
        await a.shot(`t1-line${i}-full`);
        await a.tap(); await sleep(300); // advance
      }
      check("1 scenes in order", JSON.stringify([...new Set(seenScenes)]) === JSON.stringify(["forest_scene01-1920.jpg", "forest_scene02-1920.jpg", "forest_scene03-1920.jpg", "forest_scene04-1920.jpg", "forest_scene05-1920.jpg"]), seenScenes.join(","));
      await sleep(1500);
      const end = await a.story();
      check("1 story hidden after last tap", end && !end.shown);
      await a.shot("t1-after-story");
      check("1 stage loads after story", await a.waitFor(`!!(window.skaGame&&window.skaGame.debug&&window.skaGame.debug.rail())`, 90000));
      await sleep(2500); await a.shot("t1-stage");
    });
    console.log("CONSOLE", JSON.stringify(logs));
  },

  async t1b() { // tap finishes line / next tap advances (precise timing)
    const logs = await session(1280, 720, async (a) => {
      await a.goto('?story=forest-intro&stats');
      await a.waitFor('document.querySelectorAll(".story-word").length>0 && getComputedStyle(document.querySelector(".screen.story")).display!=="none"');
      await sleep(800);
      await a.tap(); await sleep(200); // finish line 1 / (or advance if already complete)
      let s = await a.story();
      // make sure we are at line 1 complete, then advance to line 2 (Dea)
      if (s.name === 'Mikha') { await a.tap(); }
      // poll for Dea line mid-typing
      let mid = null;
      for (let i = 0; i < 200; i++) { s = await a.story(); if (s && s.name === 'Dea' && s.words > 0 && s.on < s.words && s.on > 0) { mid = s; break; } await sleep(15); }
      check('1 caught Dea line mid-typing', !!mid, JSON.stringify(mid && {on: mid.on, words: mid.words}));
      if (mid) {
        await a.tap(); await sleep(80);
        const f = await a.story();
        check('1 one tap finishes the line (all words on, same line, arrow visible)', f.on === f.words && f.name === 'Dea' && f.arrow === 'visible', JSON.stringify({on: f.on, words: f.words, name: f.name, arrow: f.arrow}));
        await a.shot('t1b-finished');
        await a.tap(); await sleep(600);
        const n = await a.story();
        check('1 next tap advances to next line (Andi)', n.name === 'Andi', 'name=' + n.name + ' text=' + n.text);
      }
    });
    console.log('CONSOLE', JSON.stringify(logs));
  },
  async t2() {
    const cases = [[4, "Hello, forest", "forest_scene01"], [17, "We believe", "forest_scene02"], [20, "Hehehe", "forest_scene03"], [26, "Here I come", "forest_scene05"]];
    for (const [line, txt, pic] of cases) {
      const logs = await session(1280, 720, async (a) => {
        await a.goto("?story=forest-intro&line=" + line + "&stats");
        await a.waitFor('document.querySelectorAll(".story-word").length>0 && getComputedStyle(document.querySelector(".screen.story")).display!=="none"');
        await sleep(2500); const s = await a.story(); if (line === 20) await a.shot("t2-line20");
        check("2 line=" + line + " starts at '" + txt + "' on " + pic, s.text.includes(txt) && (s.pic || "").includes(pic), "text=" + s.text + " pic=" + s.pic);
      });
      const bad = logs.filter((l) => !/favicon/.test(l)); if (bad.length) console.log("CONSOLE", JSON.stringify(bad));
    }
    const logs2 = await session(1280, 720, async (a) => {
      await a.goto("?story=forest-intro&stats");
      await a.waitFor('document.querySelectorAll(".story-word").length>0 && getComputedStyle(document.querySelector(".screen.story")).display!=="none"');
      let n = 0;
      for (let i = 0; i < 30; i++) { const s = await a.story(); if (!s || !s.shown) break; await a.tap(); await sleep(700); n++; }
      check("2b story ends and returns to title (no stage load)", await a.waitFor('!![...document.querySelectorAll("button")].find(b=>b.textContent==="Start"&&b.offsetParent!==null)&&getComputedStyle(document.querySelector(".screen.story")).display==="none"', 20000), "taps=" + n);
      const stage = await a.ev("!!(window.skaGame&&window.skaGame.debug&&window.skaGame.debug.rail())");
      check("2b no stage loaded", !stage);
      await sleep(1500); await a.shot("t2-title-after");
    });
    const bad2 = logs2.filter((l) => !/favicon/.test(l)); console.log("CONSOLE", JSON.stringify(bad2));
  },
  async t3() {
    const logs = await session(915, 412, async (a) => {
      await a.goto("?story=forest-intro&stats");
      await a.waitFor(`document.querySelectorAll('.story-word').length>0 && getComputedStyle(document.querySelector('.screen.story')).display!=='none'`);
      await sleep(300); await a.tap(); await sleep(300);
      // go to scene 2 with 2 speakers for the alias tag
      await a.tap(); await sleep(2500); await a.tap(); await sleep(300);
      await sleep(800);
      await a.shot("dialog-915");
      const g = await a.ev(`(()=>{const r=(q)=>{const e=document.querySelector(q).getBoundingClientRect();return {l:e.left,t:e.top,r:e.right,b:e.bottom}};return {box:r('.story-box'),tag:r('.story-tag'),text:r('.story-text'),vw:innerWidth,vh:innerHeight,fs:getComputedStyle(document.querySelector('.story-text')).fontSize,t:document.querySelector('.story-text').textContent,name:document.querySelector('.story-name').textContent,alias:document.querySelector('.story-alias').textContent}})()`);
      console.log(JSON.stringify(g));
      const inside = (r) => r.l >= 0 && r.t >= 0 && r.r <= g.vw && r.b <= g.vh;
      check("3 box fully on screen 915x412", inside(g.box), JSON.stringify(g.box));
      check("3 name tag fully on screen", inside(g.tag), JSON.stringify(g.tag));
      check("3 text inside box, font >= 12px", g.text.b <= g.box.b && parseFloat(g.fs) >= 12, g.fs);
      await a.tap(); await sleep(300);
    });
    console.log("CONSOLE", JSON.stringify(logs));
    const logs2 = await session(1280, 720, async (a) => {
      await a.goto("?story=forest-intro&stats");
      await a.waitFor(`document.querySelectorAll('.story-word').length>0 && getComputedStyle(document.querySelector('.screen.story')).display!=='none'`);
      await sleep(2500); await a.shot("dialog-1280");
    });
  },
  async t4() { // missing music
    const mp3 = existsSync(join(root, "public/audio/story/forest-a.mp3"));
    console.log("forest-a.mp3 present:", mp3);
    const logs = await session(1280, 720, async (a) => {
      await a.goto("?story=forest-intro&stats");
      check("4 story plays with missing music", await a.waitFor(`document.querySelectorAll('.story-word').length>0 && getComputedStyle(document.querySelector('.screen.story')).display!=='none'`));
      for (let i = 0; i < 6; i++) { await sleep(2500); await a.tap(); await sleep(300); await a.tap(); await sleep(300); }
      await sleep(3000);
      check("4 ends at title", await ready(a));
    });
    console.log("CONSOLE", JSON.stringify(logs));
    check("4 music file absent (precondition)", !mp3);
    check("4 no console errors/exceptions", logs.filter((l) => !/Failed to load resource/.test(l)).length === 0, JSON.stringify(logs));
    check("4 (info) resource-404 messages", true, JSON.stringify(logs.filter((l) => /Failed to load resource/.test(l))));
  },
  async t5() { // outro
    const f = join(root, "public/story/forest-outro.txt");
    const orig = readFileSync(f, "utf8");
    writeFileSync(f, "# temp\n[scene forest_scene05]\nmikha: Outro line one!\nandi: Outro line two!\n");
    try {
      const logs = await session(1280, 720, async (a) => {
        await a.goto("?stats&stage=forest");
        check("5 stage loads", await a.waitFor(`!!(window.skaGame&&window.skaGame.debug&&window.skaGame.debug.rail())`, 90000));
        await sleep(2500);
        const goal = await a.ev(`JSON.stringify(window.skaGame.debug.goal())`); console.log("goal", goal);
        await a.ev(`(()=>{const g=window.skaGame.debug.goal();const p=Array.isArray(g)?g:[g.x,g.y,g.z];window.skaGame.debug.teleport(p[0],p[1]+0.5,p[2]);})()`);
        check("5 outro story appears", await a.waitFor(`document.querySelectorAll('.story-word').length>0 && getComputedStyle(document.querySelector('.screen.story')).display!=='none'`, 30000));
        await sleep(2000); let s = await a.story(); await a.shot("t5-outro1");
        check("5 outro line 1", s.text.includes("Outro line one"), s.text);
        await a.tap(); await sleep(200); await a.tap(); await sleep(300);
        await sleep(1500); s = await a.story(); await a.shot("t5-outro2");
        check("5 outro line 2", s.text.includes("Outro line two"), s.text);
        await a.tap(); await sleep(200); await a.tap(); await sleep(300);
        check("5 clear screen with buttons after outro", await a.waitFor(`!![...document.querySelectorAll('button')].find(b=>b.textContent==='Back to title')&&getComputedStyle([...document.querySelectorAll('button')].find(b=>b.textContent==='Back to title')).visibility!=='hidden'`, 15000));
        await sleep(2500); await a.shot("t5-clear");
        const info = await a.ev(`[...document.querySelectorAll('button')].map(b=>b.textContent+':'+(b.offsetParent!==null))`); console.log(JSON.stringify(info));
        // Back to title
        await clickText(a, "Back to title");
        check("5 Back to title works", await a.waitFor(`!![...document.querySelectorAll('button')].find(b=>b.textContent==='Start'&&b.offsetParent!==null)`, 20000));
      });
      console.log("CONSOLE", JSON.stringify(logs));
      check("5 no console errors", logs.length === 0, JSON.stringify(logs));
      // Next button: forest -> next stage (snow). 
      const logs2 = await session(1280, 720, async (a) => {
        await a.goto("?stats&stage=forest");
        await a.waitFor(`!!(window.skaGame&&window.skaGame.debug&&window.skaGame.debug.rail())`, 90000); await sleep(2500);
        await a.ev(`(()=>{const g=window.skaGame.debug.goal();const p=Array.isArray(g)?g:[g.x,g.y,g.z];window.skaGame.debug.teleport(p[0],p[1]+0.5,p[2]);})()`);
        await a.waitFor(`document.querySelectorAll('.story-word').length>0 && getComputedStyle(document.querySelector('.screen.story')).display!=='none'`, 30000);
        for (let i = 0; i < 2; i++) { await sleep(1800); await a.tap(); await sleep(200); await a.tap(); await sleep(300); }
        await a.waitFor(`!![...document.querySelectorAll('button')].find(b=>b.textContent==='Next'&&b.offsetParent!==null)`, 15000);
        await sleep(1500);
        const had = await clickText(a, "Next");
        await sleep(3000);
        const st = await a.ev(`JSON.stringify({story:getComputedStyle(document.querySelector('.screen.story')).display, loading:!!document.querySelector('.loading.on'), start:!![...document.querySelectorAll('button')].find(b=>b.textContent==='Start'&&b.offsetParent!==null), nextVisible:!![...document.querySelectorAll('button')].find(b=>b.textContent==='Next'&&b.offsetParent!==null)})`);
        console.log("after Next:", had, st);
        await a.shot("t5-after-next");
        check("5 Next button clicked and leaves clear screen", had && !JSON.parse(st).nextVisible, st);
      });
      console.log("CONSOLE2", JSON.stringify(logs2));
    } finally { writeFileSync(f, orig); }
  },
  async t6() { // checkpoint restart does not replay intro
    const logs = await session(1280, 720, async (a) => {
      await a.goto("?stats");
      await ready(a); await sleep(1000); await clickText(a, "Start");
      await a.waitFor(`document.querySelectorAll('.story-word').length>0 && getComputedStyle(document.querySelector('.screen.story')).display!=='none'`);
      await a.ev(`window.__storyShown=0;window.__mo=new MutationObserver(()=>{const s=document.querySelector('.screen.story');if(s&&getComputedStyle(s).display!=='none')window.__storyShown++});window.__mo.observe(document.querySelector('.screen.story'),{attributes:true,subtree:true,attributeFilter:['style']});`);
      for (let i = 0; i < 7; i++) { await sleep(1800); await a.tap(); await sleep(200); await a.tap(); await sleep(250); }
      check("6 stage loads", await a.waitFor(`!!(window.skaGame&&window.skaGame.debug&&window.skaGame.debug.rail())`, 90000));
      await sleep(3000);
      await a.ev(`window.__storyShown=0`);
      // fall into a gap: teleport far below the rail start
      const p = await a.ev(`JSON.stringify(window.skaGame.debug.pos())`); console.log("pos", p);
      const r = await a.ev(`JSON.stringify(window.skaGame.debug.rail().slice(0,40)[30])`);
      const rr = JSON.parse(r);
      await a.ev(`window.skaGame.debug.teleport(${rr[0]},${rr[1]-60},${rr[2]})`);
      await sleep(5000);
      const pos2 = await a.ev(`JSON.stringify(window.skaGame.debug.pos())`);
      const state = await a.ev(`window.skaGame.debug.state()`);
      const sh = await a.ev(`window.__storyShown`);
      const disp = await a.ev(`getComputedStyle(document.querySelector('.screen.story')).display`);
      console.log("after fall pos", pos2, "state", state, "storyShownEvents", sh, "display", disp);
      await a.shot("t6-after-fall");
      const movedBack = JSON.parse(pos2).y > rr[1] - 30;
      check("6 fell and was respawned (y back near rail)", movedBack, pos2);
      check("6 story not replayed after respawn", disp === "none" && sh === 0, `display=${disp} events=${sh}`);
      // damage via skaGame
      await a.ev(`(()=>{for(let i=0;i<4;i++){try{window.skaGame.damagePlayer()}catch(e){}}})()`);
      await sleep(4000);
      const sh2 = await a.ev(`window.__storyShown`);
      check("6 story not replayed after hearts depleted", sh2 === 0, `events=${sh2} state=${await a.ev('window.skaGame.debug.state()')}`);
      await a.shot("t6-after-damage");
    });
    console.log("CONSOLE", JSON.stringify(logs));
    check("6 no console errors", logs.length === 0, JSON.stringify(logs));
  },
};
const which = process.argv[2];
await tests[which]();
writeFileSync(join(here, `result-${which}.json`), JSON.stringify(results, null, 1));
process.exit(0);
