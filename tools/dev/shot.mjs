// node tools/dev/shot.mjs <entry.js> <out.png>: bundle a dev view and screenshot it.
import { build } from 'esbuild'; import { createRequire } from 'module'; import { execSync } from 'child_process';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'); }
const [, , entry, out, w = 1500, h = 900] = process.argv;
const js = (await build({ entryPoints: [entry], bundle: true, write: false, format: 'iife', loader: { '.woff2': 'base64', '.mp3': 'base64' } })).outputFiles[0].text;
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', m => console.log('[page]', m.text())); p.on('pageerror', e => console.log('[error]', e.stack));
await p.setContent('<body style="margin:0;background:#000"></body>'); await p.addScriptTag({ content: js });
await p.waitForFunction('window.done', null, { timeout: 50000 }); console.log('sculptMs', await p.evaluate('window.sculptMs|0')); await p.screenshot({ path: out }); await b.close();
