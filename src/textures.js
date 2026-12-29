// Every surface in the house is painted here at load time. No image files.
import * as THREE from 'three';
import { noise2, fbm2, clamp, lerp, smooth, rng, TAU } from './util.js';

const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255];

// fn(u, v, x, y) -> [r, g, b, height, rough] ; optional overlay drawn first with canvas 2D.
function surface(size, fn, { overlay, bump = 2, rough } = {}) {
  const [c, g] = cv(size), im = g.createImageData(size, size), H = new Float32Array(size * size), R = rough ? new Uint8ClampedArray(size * size * 4) : null;
  let ov; if (overlay) { const [oc, og] = cv(size); overlay(og, size); ov = og.getImageData(0, 0, size, size).data; }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = fn(x / size, y / size, x, y, ov ? [ov[i * 4], ov[i * 4 + 1], ov[i * 4 + 2], ov[i * 4 + 3] / 255] : null);
    im.data[i * 4] = o[0]; im.data[i * 4 + 1] = o[1]; im.data[i * 4 + 2] = o[2]; im.data[i * 4 + 3] = 255; H[i] = o[3] || 0;
    if (R) { R[i * 4 + 1] = clamp(o[4]) * 255; R[i * 4 + 3] = 255; }
  }
  g.putImageData(im, 0, 0);
  const [nc, ng] = cv(size), ni = ng.createImageData(size, size), at = (x, y) => H[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * bump, dy = (at(x, y + 1) - at(x, y - 1)) * bump, l = 1 / Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    ni.data[i] = (dx * l * .5 + .5) * 255; ni.data[i + 1] = (-dy * l * .5 + .5) * 255; ni.data[i + 2] = (l * .5 + .5) * 255; ni.data[i + 3] = 255;
  }
  ng.putImageData(ni, 0, 0);
  const T = (k, srgb) => { const t = new THREE.CanvasTexture(k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const out = { map: T(c, true), normalMap: T(nc) };
  if (R) { const [rc, rg] = cv(size); rg.putImageData(new ImageData(R, size, size), 0, 0); out.roughnessMap = T(rc); }
  return out;
}

const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const N = (u, v, f, o = 4, s = 0) => fbm2(u * f, v * f, o, f, s);

function wallpaper(base, ink, seed, motif) {
  base = hex(base); ink = hex(ink);
  const S = 512, bird = (g, x, y, s, flip) => {
    g.save(); g.translate(x, y); g.scale(flip ? -s : s, s); g.beginPath(); // a small bird on a twig
    g.ellipse(0, 0, 15, 9, -.35, 0, TAU); g.fill(); g.beginPath(); g.arc(13, -9, 6.6, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(18, -11); g.lineTo(27, -8); g.lineTo(18, -6); g.fill(); g.beginPath(); g.moveTo(-10, 2); g.lineTo(-34, 13); g.lineTo(-30, 17); g.lineTo(-6, 8); g.fill();
    g.lineWidth = 1.6; g.beginPath(); g.moveTo(2, 8); g.lineTo(4, 17); g.moveTo(-3, 8); g.lineTo(-2, 17); g.stroke();
    g.lineWidth = 2.4; g.beginPath(); g.moveTo(-34, 20); g.quadraticCurveTo(0, 14, 38, 20); g.stroke();
    for (const [lx, ly, a] of [[-24, 15, -.9], [26, 14, -2.2], [36, 24, .6], [-36, 26, 2.4]]) { g.beginPath(); g.ellipse(lx, ly, 9, 3.6, a, 0, TAU); g.fill(); }
    g.restore();
  };
  return surface(S, (u, v, x, y, o) => {
    const age = N(u, v, 4, 5, seed), stain = smooth(.56, .74, N(u, v, 3, 4, seed + 20)), grain = noise2(x * .9, y * .9, 0, 0, seed), tear = smooth(.7, .72, N(u, v, 6, 5, seed + 40));
    let c = mix(base, ink, o[3] * (.55 + age * .35)); c = c.map(k => k * (.72 + age * .4 + grain * .06)); c = mix(c, [62, 44, 24], stain * .55); c = mix(c, [118, 104, 84], tear * .85);
    return [...c, o[3] * .25 - tear * 1.2 + age * .5 + grain * .12];
  }, { bump: 1.4, overlay: (g, s) => {
    g.fillStyle = g.strokeStyle = '#000';
    if (motif === 'stripe') { g.globalAlpha = .5; for (let i = 0; i < 8; i++) g.fillRect(i * 64, 0, 26, s); g.globalAlpha = .9; for (let i = 0; i < 8; i++) { g.fillRect(i * 64 - 4, 0, 1.5, s); g.fillRect(i * 64 + 29, 0, 1.5, s); } }
    else for (const [x, y, f] of [[70, 74, 0], [326, 74, 1], [198, 202, 1], [454, 202, 0], [70, 330, 1], [326, 330, 0], [198, 458, 0], [454, 458, 1]]) bird(g, x, y, 1.12, f);
  } });
}

export function makeTextures() {
  const r = rng(77), T = {};
  T.birds = wallpaper(0x5d6b5c, 0x232d27, 1);
  T.rose = wallpaper(0x7c625a, 0x4a302e, 5, 'stripe');
  T.yellow = wallpaper(0x9c8c5f, 0x5c4c28, 9);
  T.ochre = wallpaper(0x6f5a3c, 0x35271a, 13, 'stripe');
  const planks = (a, b, n, seed) => { const tone = Array.from({ length: n * 3 }, () => r()), off = Array.from({ length: n }, () => r()); a = hex(a); b = hex(b);
    return surface(512, (u, v) => {
      const p = Math.floor(u * n), f = u * n - p, q = (v + off[p]) % 1, e = Math.min(f, 1 - f), jt = Math.min(q, 1 - q) < .004 ? 1 : 0;
      const g = fbm2(u * n * 7 + p * 9, v * 5, 4, 0, seed + p), ring = Math.pow(Math.abs(Math.sin((g * 9 + u * 24) * 2)), 8), wear = N(u, v, 3, 4, seed + 30), gap = smooth(.045, .012, e) + jt;
      let c = mix(a, b, clamp(tone[p] * .7 + g * .6 - .15)); c = c.map(k => k * (1 - ring * .16) * (.68 + wear * .5) * (1 - Math.min(1, gap) * .82));
      return [...c, g * .5 - Math.min(1, gap) * 2.4, .42 + wear * .35 + gap * .3];
    }, { bump: 1.6, rough: true }); };
  T.floor = planks(0x4b3020, 0x2c1a11, 5, 50); T.boards = planks(0x59483a, 0x33281f, 4, 80);
  T.plaster = surface(256, (u, v, x, y) => { const a = N(u, v, 4, 5, 60), s = smooth(.55, .75, N(u, v, 2, 4, 66)), cr = smooth(.018, 0, Math.abs(N(u, v, 3, 5, 71) - .5)); let c = mix([128, 121, 108], [70, 52, 32], s * .7).map(k => k * (.75 + a * .4) * (1 - cr * .5)); return [...c, a * 1.4 + noise2(x * .7, y * .7) * .3 - cr * 1.5]; }, { bump: 1.8 });
  T.tile = surface(512, (u, v) => { const n = 8, x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, e = Math.min(fx, 1 - fx, fy, 1 - fy), gr = smooth(.05, .02, e), d = N(u, v, 5, 5, 90), t = noise2(i, j, n, n, 4); let c = mix([150, 156, 148], [120, 122, 108], t); c = mix(c, [74, 62, 40], smooth(.45, .8, d) * .75); c = mix(c, [34, 30, 24], gr * .9); return [...c, -gr * 2 + t * .1, .16 + gr * .6 + d * .25]; }, { bump: 2, rough: true });
  T.lino = surface(512, (u, v, x, y) => { const n = 4, i = Math.floor(u * n), j = Math.floor(v * n), d = N(u, v, 5, 5, 97), k = (i + j) % 2, e = Math.min(u * n - i, 1 - u * n + i, v * n - j, 1 - v * n + j); let c = k ? [120, 112, 92] : [42, 44, 40]; c = mix(c.map(q => q * (.6 + d * .7)), [56, 42, 24], smooth(.55, .8, d) * .6); if (e < .012) c = c.map(q => q * .5); return [...c, e < .012 ? -1 : noise2(x * .5, y * .5) * .12, .3 + d * .4]; }, { bump: 1.2, rough: true });
  T.concrete = surface(512, (u, v, x, y) => { const a = N(u, v, 5, 6, 110), w = smooth(.5, .7, N(u, v, 2, 5, 118)), cr = smooth(.012, 0, Math.abs(N(u, v, 4, 5, 123) - .5)); let c = mix([98, 94, 88], [38, 34, 30], w * .75).map(k => k * (.65 + a * .6) * (1 - cr * .6)); return [...c, a * 2.2 - cr * 2.5 + noise2(x * .8, y * .8) * .35, .85 - w * .5]; }, { bump: 2, rough: true });
  T.brick = surface(512, (u, v, x, y) => { const R = 14, C = 6, j = Math.floor(v * R), o = j % 2 * .5, i = Math.floor(u * C + o), fx = u * C + o - i, fy = v * R - j, e = Math.min(fx * 2.3, (1 - fx) * 2.3, fy, 1 - fy), m = smooth(.14, .07, e), t = noise2(i % C, j, 0, 0, 8), d = N(u, v, 4, 5, 131); let c = mix([92, 52, 40], [52, 34, 30], t).map(k => k * (.5 + d * .8)); c = mix(c, [72, 68, 62], m * .8); return [...c, -m * 2.2 + noise2(x * .6, y * .6) * .5 + t]; }, { bump: 1.8 });
  const paint = (col, seed) => { col = hex(col); return surface(256, (u, v, x, y) => { const g = fbm2(u * 24, v * 3, 4, 0, seed), w = smooth(.62, .7, N(u, v, 5, 5, seed + 3)); let c = mix(col.map(k => k * (.78 + g * .35)), [58, 42, 30], w * .8); return [...c, g * .6 - w * 1.2]; }, { bump: 1.2 }); };
  T.trim = paint(0x8a8270, 140); T.door = paint(0x6f6a5a, 146);
  T.wood = surface(256, (u, v) => { const g = fbm2(u * 16, v * 2.5, 5, 0, 150), k = Math.pow(Math.abs(Math.sin(g * 16)), 4); return [...mix([64, 38, 24], [34, 19, 12], g).map(q => q * (1 - k * .3)), g]; }, { bump: 1.2 });
  T.cloth = surface(256, (u, v, x, y) => { const w = (Math.sin(x * Math.PI / 2) * Math.sin(y * Math.PI / 2) * .5 + .5), f = N(u, v, 4, 5, 160); const k = 168 * (.62 + f * .5) * (.86 + w * .14); return [k, k * .985, k * .95, w * .5 + f * 3]; }, { bump: 1.2 });
  T.rug = surface(256, (u, v, x, y) => { const s = Math.abs(((u * 8) % 1) - .5) + Math.abs(((v * 8) % 1) - .5), d = N(u, v, 4, 5, 170), k = s < .28 ? 1 : 0, n = noise2(x * .9, y * .9); return [...mix([72, 22, 20], [104, 78, 48], k * .6).map(q => q * (.55 + d * .6) * (.8 + n * .35)), n * 1.5]; }, { bump: 1.6 });
  T.rust = surface(256, (u, v, x, y) => { const a = N(u, v, 5, 6, 180), w = smooth(.42, .62, a); return [...mix([74, 76, 74], [84, 42, 20], w).map(q => q * (.55 + a * .7)), a * 2 + noise2(x, y) * .3 * w, .35 + w * .55]; }, { bump: 1.8, rough: true });
  T.nest = surface(512, (u, v) => [...mix([40, 28, 18], [16, 10, 8], N(u, v, 6, 4, 190)), 0], { bump: 2 });
  { // hair, twigs, torn cloth
    const c = T.nest.map.image, g = c.getContext('2d'), cols = ['#5b4630', '#2a1c12', '#7d6a4a', '#120c08', '#46352a', '#8d8068', '#5e1f1a'];
    for (let i = 0; i < 2600; i++) { const x = r() * 512, y = r() * 512, a = r() * TAU, l = 20 + r() * 90; g.strokeStyle = cols[r() * cols.length | 0]; g.globalAlpha = .35 + r() * .5; g.lineWidth = .6 + r() * 2.2; for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * .5 + (r() - .5) * 30, y + oy + Math.sin(a) * l * .5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
    T.nest.map.needsUpdate = true;
    const d = g.getImageData(0, 0, 512, 512).data; T.nest.normalMap = surface(512, (u, v, x, y) => [0, 0, 0, d[(y * 512 + x) * 4] / 60], { bump: 1.6 }).normalMap;
  }
  T.dirt = surface(512, (u, v, x, y) => { const a = N(u, v, 6, 6, 200), n = noise2(x * .9, y * .9); return [...mix([30, 34, 20], [18, 15, 11], a).map(q => q * (.6 + n * .6)), a * 3 + n * 2]; }, { bump: 1.8 });
  T.asphalt = surface(512, (u, v, x, y) => { const n = noise2(x * .8, y * .8), a = N(u, v, 4, 5, 210); return [...[34, 35, 38].map(q => q * (.5 + n * .6 + a * .3)), n * 1.6, .5 + a * .4]; }, { bump: 1.8, rough: true });
  return T;
}

// Small one-off labels, clocks, pages, frames.
export function label(w, h, draw, opts = {}) {
  const [c, g] = cv(w, h); draw(g, w, h, c); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.redraw = d => { d(g, w, h, c); t.needsUpdate = true; }; return Object.assign(t, opts);
}
