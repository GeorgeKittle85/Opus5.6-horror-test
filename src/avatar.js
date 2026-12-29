// Nora (you) and June. Mostly seen from behind, in the dark, on a bad screen.
import * as THREE from 'three';
import { mesh, smin, smax, ball, egg, cap } from './sdf.js';
import { smooth, lerp, noise3 } from './util.js';

const cache = {};
export function avatar(kind = 'nora') {
  cache[kind] ??= (() => {
    const june = kind === 'june', gown = june ? [.36, .4, .44] : [.52, .5, .47], hair = june ? [.2, .08, .035] : [.085, .055, .042], skin = [.52, .37, .3];
    const strands = (x, y, z) => Math.sin(Math.atan2(x, z + .02) * 34 + noise3(x * 9, y * 3, z * 9) * 7) * .0035;
    const hairF = (x, y, z) => { let d = egg(x, y, z, 0, 1.585, -.012, .103, .125, .118); d = smin(d, egg(x, y, z, 0, 1.42, -.075, .1, june ? .1 : .23, .05), .06); d = smin(d, cap(Math.abs(x), y, z, .085, 1.56, .03, .1, june ? 1.42 : 1.26, .045, .022, .016), .03); d = Math.max(d, -egg(x, y, z, 0, 1.535, .12, .066, .105, .075)); return d - strands(x, y, z); };
    const faceF = (x, y, z) => { const s = Math.abs(x); let d = egg(x, y, z, 0, 1.55, .015, .076, .108, .09); d = smin(d, egg(x, y, z, 0, 1.47, .045, .04, .032, .04), .04); d = smax(d, -ball(s, y, z, .032, 1.565, .122, .026), .02); d = smin(d, cap(x, y, z, 0, 1.565, .098, 0, 1.53, .118, .008, .013), .012); d = smin(d, egg(x, y, z, 0, 1.49, .092, .024, .009, .012), .01); return smin(d, cap(x, y, z, 0, 1.33, -.01, 0, 1.48, .0, .048, .045), .03); };
    const gownF = (x, y, z) => { const s = Math.abs(x); let d = egg(x, y, z, 0, 1.2, 0, .17, .2, .1); const r = lerp(.27, .15, smooth(.25, 1.1, y)); d = smin(d, Math.max(Math.hypot(x, z * 1.35) - r - Math.sin(Math.atan2(x, z) * 11 + y * 2) * .012 * (1.2 - y), Math.max(y - 1.15, .24 - y)), .09); d = smin(d, cap(s, y, z, .15, 1.31, -.01, .215, 1.06, .02, .052, .046), .04); return smin(d, cap(s, y, z, .215, 1.06, .02, .1, 1.1, .24, .045, .042), .02); };
    const handF = (x, y, z) => { const s = Math.abs(x); return smin(cap(s, y, z, .11, 1.1, .22, .045, 1.14, .33, .03, .024), egg(s, y, z, .035, 1.16, .36, .03, .042, .03), .02); };
    const legF = (x, y, z) => { const s = Math.abs(x); return smin(cap(s, y, z, .08, .3, 0, .085, .08, 0, .042, .03), cap(s, y, z, .085, .035, -.03, .095, .03, .13, .033, .024), .03); };
    return mesh((x, y, z) => Math.min(hairF(x, y, z), faceF(x, y, z), gownF(x, y, z), handF(x, y, z), legF(x, y, z)), [-.36, -.02, -.32], [.36, 1.76, .44], .0125, (x, y, z, nx, ny, nz, ao) => {
      const h = hairF(x, y, z), f = Math.min(faceF(x, y, z), handF(x, y, z), legF(x, y, z)), g = gownF(x, y, z), m = Math.min(h, f, g);
      let c = m === h ? hair : m === g ? gown : skin;
      if (m === f && y > 1.45) { const e = Math.hypot(Math.abs(x) - .032, (y - 1.562) * 1.5); if (e < .02) c = [.05, .03, .03]; if (y < 1.5 && y > 1.482 && Math.abs(x) < .025 && z > .08) c = [.22, .08, .08]; }
      return c.map(v => v * ao);
    });
  })();
  const m = new THREE.Mesh(cache[kind], new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }));
  const g = new THREE.Group(); g.add(m); g.body = m; m.castShadow = false; m.receiveShadow = true; return g;
}
