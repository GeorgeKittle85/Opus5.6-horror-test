// Shared: open the built game in headless Chromium with the debug hooks on.
import { createRequire } from 'module'; import { execSync } from 'child_process'; import { pathToFileURL } from 'url'; import { resolve } from 'path';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'); }
export async function launch() { return pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', ...(process.env.DENY ? ['--deny-permission-prompts'] : ['--use-fake-ui-for-media-stream'])] }); }
export async function open(b, { w = 960, h = 540, hash = '#debug', ctx = {}, init, log = true, wait = true } = {}) {
  const c = await b.newContext({ viewport: { width: w, height: h }, ...ctx }), p = await c.newPage(); p.errors = [];
  p.on('pageerror', e => { p.errors.push(e.message); if (log) console.log('[error]', e.stack); }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text(); if (/GPU stall|swiftshader|GL Driver/i.test(t)) return; if (m.type() === 'error') p.errors.push(t); if (log) console.log('[' + m.type() + ']', t.slice(0, 3000)); } });
  if (init) await c.addInitScript(init); await p.goto(pathToFileURL(resolve('index.html')).href + hash); if (wait) { const t = Date.now(); while (!(await p.evaluate('!!window.READY||document.querySelector("#fatal").classList.contains("on")'))) { if (p.errors.length) throw Error('page failed to load: ' + p.errors[0]); if (Date.now() - t > 60000) throw Error('load timed out'); await new Promise(r => setTimeout(r, 250)); } } return p;
}
