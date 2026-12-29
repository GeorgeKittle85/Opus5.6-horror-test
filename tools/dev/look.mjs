// node tools/dev/look.mjs <outdir> <script.js> [WxH]: run a scene script (async fn with G, shot) against the debug build.
import { launch, open } from './browser.mjs'; import { readFileSync, mkdirSync } from 'fs';
const [, , out, script, size = '960x540'] = process.argv, [w, h] = size.split('x').map(Number); mkdirSync(out, { recursive: true });
const b = await launch(), t = Date.now(), p = await open(b, { w, h }); console.log('boot', Date.now() - t, 'ms');
await p.evaluate(() => { const G = NF; G.manual = true; G.gfx.fixed = 1; G.gfx.resize(); window.sim = (s, dt = 1 / 30) => { for (let i = 0; i < s / dt; i++) G.step(dt); }; window.draw = (n = 2) => { for (let i = 0; i < n; i++) { G.mon.tick = 9; G.dirty = 2; G.draw(1 / 30); } }; });
await p.exposeFunction('snap', async n => { await p.screenshot({ path: `${out}/${n}.png` }); }); const t1 = Date.now();
await p.evaluate(`(async()=>{const G=NF,R=G.R,shot=async(n,k=2)=>{draw(k);await snap(n)};${readFileSync(script, 'utf8')}\n})()`); console.log('ran', Date.now() - t1, 'ms'); await b.close();
