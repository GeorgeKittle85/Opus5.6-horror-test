// Bundles everything - engine, voices, fonts - into one index.html that runs from a double-click.
import { build } from 'esbuild'; import { readFileSync, writeFileSync, readdirSync } from 'fs';
const b64 = p => readFileSync(new URL(p, import.meta.url)).toString('base64');
const voices = Object.fromEntries(readdirSync(new URL('assets/voice/', import.meta.url)).filter(f => f.endsWith('.mp3')).sort().map(f => [f.slice(0, -4), b64('assets/voice/' + f)]));
const r = await build({ entryPoints: ['src/main.js'], bundle: true, write: false, format: 'iife', target: 'es2022', minify: !process.argv.includes('--dev'), legalComments: 'none', plugins: [{ name: 'voices', setup(b) { b.onResolve({ filter: /^voices$/ }, () => ({ path: 'voices', namespace: 'v' })); b.onLoad({ filter: /.*/, namespace: 'v' }, () => ({ contents: 'export default ' + JSON.stringify(voices), loader: 'js' })); } }] });
const font = (n, f) => `@font-face{font-family:"${n}";src:url(data:font/woff2;base64,${b64(`node_modules/@fontsource/${f}/files/${f}-latin-400-normal.woff2`)}) format("woff2");font-display:block}`;
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const html = readFileSync(new URL('src/index.html', import.meta.url), 'utf8').replace('/*FONTS*/', () => font('VT323', 'vt323') + font('Special Elite', 'special-elite') + font('Reenie Beanie', 'reenie-beanie')).replace('/*APP*/', () => js);
writeFileSync(new URL('index.html', import.meta.url), html); console.log('index.html', (html.length / 1048576).toFixed(2), 'MB');
