// T138b: the acceptance shots (headless Chrome, 844 x 390 @2x, the HUD hidden) of the owner's four places plus the crack and the crevasse.
// node shots.mjs [outDir]   env CHROME, TMPDIR, PORT (dev server, 5180). The view list: views.mjs.
import { openChrome, D, ready, waitFor, camHook, camFree } from "../../T138-shots/tools/cdp.mjs";
import { VIEWS } from "./views.mjs";
const outDir = process.argv[2] || new URL("..", import.meta.url).pathname;
const c = await openChrome(outDir);
const hideUi = () => c.ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
try {
  await c.send("Page.navigate", { url: `http://localhost:${process.env.PORT || 5180}/?stage=candy-s3&dev&stats&gfx=high` });
  await waitFor(c, ready("candy-s3"), "load", 150);
  await c.sleep(1500);
  for (const v of VIEWS) {
    await c.ev(`${D}.teleport(${v.at[0]}, ${v.at[1]}, ${v.at[2]})`);
    if (v.face) await c.ev(`${D}.facePoint(${v.face[0]}, ${v.face[1]})`);
    if (v.cam) await c.ev(camHook(...v.cam)); else await c.ev(camFree);
    await hideUi();
    await c.sleep(v.wait || 2600);
    const p = await c.ev(`${D}.pos()`);
    console.log(`${v.name}: her feet (${p.x.toFixed(2)}, ${p.y.toFixed(3)}, ${p.z.toFixed(2)})`);
    await c.shot(v.name, 0);
  }
  const exc = c.logs.filter((l) => /EXC/.test(l)); console.log(`exceptions: ${exc.length}`, exc.join("\n"));
} finally { c.close(); }
