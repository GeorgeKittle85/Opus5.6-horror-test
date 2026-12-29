// It. A human-sized cuckoo hatchling: sealed eyes, wet skin, and a gape.
import * as THREE from 'three';
import { mesh, smin, smax, ball, egg, cap } from './sdf.js';
import { clamp, damp, lerp, smooth, noise3, rng, TAU } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const J = { // bind pose, metres, facing +z
  pelvis: V(0, 1.02, 0), spine: V(0, 1.24, -.01), chest: V(0, 1.5, .0), neck: V(0, 1.78, .03), neck2: V(0, 1.93, .06), head: V(0, 2.06, .09),
  armL: V(.19, 1.69, 0), elbowL: V(.62, 1.69, 0), wristL: V(1.09, 1.69, 0),
  hipL: V(.1, .98, 0), kneeL: V(.13, .5, .02), ankleL: V(.14, .07, 0), toeL: V(.15, .02, .2),
};
for (const k of Object.keys(J)) if (k.endsWith('L')) { const p = J[k]; J[k.slice(0, -1) + 'R'] = V(-p.x, p.y, p.z); }
const PARENT = { pelvis: null, spine: 'pelvis', chest: 'spine', neck: 'chest', neck2: 'neck', head: 'neck2',
  armL: 'chest', elbowL: 'armL', wristL: 'elbowL', armR: 'chest', elbowR: 'armR', wristR: 'elbowR',
  hipL: 'pelvis', kneeL: 'hipL', ankleL: 'kneeL', hipR: 'pelvis', kneeR: 'hipR', ankleR: 'kneeR' };
const BONES = Object.keys(PARENT);

function body(x, y, z) {
  const s = Math.abs(x);
  // Rib cage, waist, hatchling pot-belly.
  let d = egg(x, y, z, 0, 1.54, -.01, .165, .235, .115);
  d = smin(d, egg(x, y, z, 0, 1.2, .025, .125, .17, .115), .1);
  d = smin(d, egg(x, y, z, 0, 1.02, -.01, .125, .09, .09), .07);
  if (y > 1.32 && y < 1.76) { // ribs
    const r = Math.sin((y + z * .55 - s * .25) * 92) * .0065 * smooth(1.32, 1.4, y) * (1 - smooth(1.66, 1.76, y)) * smooth(.02, .06, s); d -= r;
  }
  d = smin(d, cap(x, y, z, 0, 1.0, -.09, 0, 1.75, -.1, .02, .016), .04) ;                          // spine
  d -= Math.max(0, Math.sin(y * 88)) * .007 * smooth(.05, .0, s) * (z < 0 ? 1 : 0) * smooth(.98, 1.1, y) * (1 - smooth(1.8, 1.9, y));
  d = smin(d, cap(s, y, z, .02, 1.72, .07, .19, 1.73, .0, .014, .02), .035);                       // collar bones
  d = smin(d, cap(s, y, z, .1, 1.64, -.1, .15, 1.5, -.1, .035, .02), .05);                         // shoulder blades
  d = smin(d, cap(x, y, z, 0, 1.72, .01, 0, 1.93, .06, .052, .043), .06);                          // neck
  d = smin(d, cap(x, y, z, 0, 1.92, .055, 0, 2.08, .08, .043, .05), .04);
  d -= Math.sin(y * 130) * .0022 * smooth(1.78, 1.84, y);
  // Arms: starved, too long.
  d = smin(d, ball(s, y, z, .195, 1.69, 0, .05), .05);
  d = smin(d, cap(s, y, z, .2, 1.69, 0, .62, 1.69, 0, .037, .024), .04);
  d = smin(d, ball(s, y, z, .62, 1.69, -.005, .034), .02);
  d = smin(d, cap(s, y, z, .62, 1.69, 0, .8, 1.69, 0, .033, .03), .02);
  d = smin(d, cap(s, y, z, .8, 1.69, 0, 1.12, 1.69, 0, .03, .019), .03);
  // Legs
  d = smin(d, cap(s, y, z, .1, .98, 0, .13, .5, .02, .058, .032), .05);
  d = smin(d, ball(s, y, z, .13, .5, .035, .04), .025);
  d = smin(d, cap(s, y, z, .13, .5, .02, .135, .3, -.015, .034, .036), .02);
  d = smin(d, cap(s, y, z, .135, .3, -.015, .14, .07, 0, .034, .02), .03);
  d = smin(d, cap(s, y, z, .14, .05, -.03, .15, .025, .17, .026, .018), .03);
  for (const t of [-.03, 0, .035]) d = smin(d, cap(s, y, z, .15 + t * .5, .025, .15, .155 + t * 1.6, .014, .29, .014, .008), .012);
  return d;
}

const MY = .024;                                        // mouth line, head space
const lift = x => x * x * 1.9;                          // it always looks a little pleased
const slit = (x, y, z) => egg(x, y - lift(x), z, 0, MY, .05, .071, .0042, .115);
const maw = (x, y, z) => egg(x, y, z, 0, MY + .002, .04, .058, .026, .076);
const EX = .042, EY = .138;
function headShape(x, y, z) {
  const s = Math.abs(x);
  let d = egg(x, y, z, 0, .208, -.018, .108, .135, .142);                      // swollen cranium
  d = smin(d, egg(x, y, z, 0, .075, .04, .078, .1, .088), .06);                // face
  d = smin(d, egg(x, y, z, 0, -.034, .066, .04, .036, .044), .045);            // long chin
  d = smin(d, cap(s, y, z, .03, -.03, .06, .07, .05, .0, .017, .016), .03);    // jawbone
  d = smin(d, cap(x, y, z, 0, -.05, -.03, 0, .1, -.02, .04, .06), .05);        // neck join
  d = smin(d, cap(s, y, z, .012, .172, .124, .074, .168, .078, .013, .012), .026); // brow
  d = smin(d, ball(s, y, z, .068, .1, .082, .018), .024);                      // cheekbones
  d = smax(d, -egg(s, y, z, .09, .055, .085, .024, .045, .042), .03);           // starved cheeks
  d = smax(d, -egg(s, y, z, EX, EY, .138, .031, .029, .046), .02);             // sockets
  d = smin(d, egg(s, y, z, EX, EY, .092, .025, .023, .022), .005);             // sealed, bulging lids
  d += .003 * smooth(.0035, 0, Math.abs(y - EY + .006 - (s - EX) * (s - EX) * 9)) * smooth(.03, .02, Math.abs(s - EX)) * (z > .09 ? 1 : 0);
  d = smin(d, cap(x, y, z, 0, .14, .112, 0, .088, .128, .007, .011), .018);    // what is left of a nose
  d = smax(d, -egg(s, y, z, .0075, .082, .142, .0032, .009, .012), .004);
  d = smin(d, egg(s, y - lift(x), z, .058, MY, .074, .014, .011, .024), .016);  // gape flange
  d += Math.sin((y - lift(x)) * 260) * .0011 * smooth(.05, .02, Math.abs(y - MY)) * smooth(.03, .06, s) * (z > .02 ? 1 : 0); // stretched skin
  d = smax(d, -slit(x, y, z), .003);
  return smax(d, -maw(x, y, z), .008);
}
const jawWeight = (x, y, z) => {
  const s = Math.abs(x), line = MY + lift(x), open = (1 - smooth(.056, .084, s)) * smooth(-.035, .02, z);
  const w = lerp(.045, .0011, open);
  return smooth(w, -w, y - line) * smooth(-.07, .01, z) * smooth(-.13, -.055, y);
};

const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const SKIN = [.37, .325, .29], BRUISE = [.105, .065, .1], RAW = [.27, .075, .065], GAPE = [.3, .014, .01], FLANGE = [.5, .4, .24], LID = [.035, .016, .026];
function skin(x, y, z, ao) {
  let c = mixc(SKIN, BRUISE, smooth(.36, .74, noise3(x * 6 + 3, y * 6, z * 6)) * .72);
  c = mixc(c, RAW, smooth(.5, .82, noise3(x * 11, y * 11 + 9, z * 11)) * .55);
  return c.map((v, i) => v * lerp([.22, .06, .07][i] * 1.4, 1, ao));            // blood-dark in the creases
}

const GLSL_NOISE = `
float nh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(nh(i),nh(i+vec3(1,0,0)),f.x),mix(nh(i+vec3(0,1,0)),nh(i+vec3(1,1,0)),f.x),f.y),
mix(mix(nh(i+vec3(0,0,1)),nh(i+vec3(1,0,1)),f.x),mix(nh(i+vec3(0,1,1)),nh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
export function fleshMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: 0, ...o });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;' + GLSL_NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 q=vBind+.05*vec3(nn(vBind*9.),nn(vBind*9.+7.),nn(vBind*9.+3.));
        float vein=(pow(1.-abs(nn(q*13.)*2.-1.),30.)*.5+pow(1.-abs(nn(q*31.+5.)*2.-1.),22.)*.3)*smoothstep(.3,.7,nn(vBind*7.+2.));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.34,.2,.4),vein);diffuseColor.rgb*=.72+.5*nn(vBind*17.);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor*=.65+.8*nn(vBind*26.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hh=nn(vBind*120.)*.0011+nn(vBind*42.)*.0016-vein*.0006+nn(vBind*vec3(300.,300.,300.))*.0004; vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
          vec3 r1=cross(py,normal),r2=cross(normal,px); float det=dot(px,r1);
          vec3 gr=sign(det)*(dFdx(hh)*r1+dFdy(hh)*r2); normal=normalize(abs(det)*normal-gr); }`);
  };
  return m;
}

function skinTo(g, bones) {
  const p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4), a = V(0, 0, 0), cl = V(0, 0, 0);
  const segs = bones.map((b, i) => { const A = J[b], kid = { pelvis: 'spine', spine: 'chest', chest: 'neck', neck: 'neck2', neck2: 'head', ankleL: 'toeL', ankleR: 'toeR', armL: 'elbowL', armR: 'elbowR', elbowL: 'wristL', elbowR: 'wristR', hipL: 'kneeL', hipR: 'kneeR', kneeL: 'ankleL', kneeR: 'ankleR' }[b]; return kid ? { i, l: new THREE.Line3(A, J[kid]) } : null; }).filter(Boolean);
  for (let v = 0; v < p.count; v++) {
    a.fromBufferAttribute(p, v);
    const w = segs.map(s => { s.l.closestPointToPoint(a, true, cl); return [s.i, 1 / Math.pow(cl.distanceTo(a) + .004, 5)]; }).sort((m, n) => n[1] - m[1]).slice(0, 4);
    const t = w.reduce((s, q) => s + q[1], 0);
    w.forEach((q, i) => { si[v * 4 + i] = q[0]; sw[v * 4 + i] = q[1] / t; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
}

let cache;
function sculpt() {
  if (cache) return cache;
  const bodyG = mesh(body, [-1.16, -.02, -.2], [1.16, 2.1, .34], .0135, (x, y, z, nx, ny, nz, ao) => skin(x, y, z, ao));
  skinTo(bodyG, BONES);
  const headG = mesh(headShape, [-.15, -.11, -.18], [.15, .36, .2], .0058, (x, y, z, nx, ny, nz, ao) => {
    const s = Math.abs(x); let c = skin(x + 5, y, z, ao * ao);
    c = mixc(c, BRUISE, smooth(.075, .03, Math.hypot(s - EX, (y - EY + .012) * .8)) * (z > .04 ? .8 : 0));
    c = mixc(c, LID, smooth(.04, .026, Math.hypot(s - EX, y - EY)) * (z > .05 ? .96 : 0));
    const sl = slit(x, y, z), inn = smooth(.006, -.001, Math.min(maw(x, y, z), sl)) * smooth(.128, .112, z);
    c = mixc(c, FLANGE, smooth(.02, .006, sl) * (1 - inn) * smooth(.045, .08, s) * .6);
    c = mixc(c, [.09, .02, .02], smooth(.009, .001, sl) * (1 - inn) * .92);
    return mixc(c, GAPE.map(v => v * lerp(.04, 1, smooth(-.02, .1, z))), inn);
  });
  const p = headG.attributes.position, jw = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) jw[i] = jawWeight(p.getX(i), p.getY(i), p.getZ(i));
  headG.setAttribute('jaw', new THREE.BufferAttribute(jw, 1));
  return cache = { bodyG, headG };
}

const JAW_GLSL = `
uniform float uJaw; attribute float jaw;
vec3 openJaw(vec3 p,float w){ float a=uJaw*w*.42; vec3 h=vec3(0.,.07,-.035); vec3 q=p-h; float c=cos(a),s=sin(a);
 q=vec3(q.x,q.y*c-q.z*s,q.y*s+q.z*c); q.y-=.115*uJaw*w; q.x*=1.-.16*uJaw*w; return q+h; }`;

export class Creature {
  constructor() {
    const { bodyG, headG } = sculpt();
    this.root = new THREE.Group(); this.root.name = 'it';
    this.mat = fleshMaterial();
    this.bones = {};
    const list = BONES.map(n => { const b = new THREE.Bone(); b.name = n; this.bones[n] = b; return b; });
    for (const n of BONES) { const par = PARENT[n]; this.bones[n].position.copy(J[n]).sub(par ? J[par] : V(0, 0, 0)); (par ? this.bones[par] : this.root).add(this.bones[n]); }
    this.root.updateMatrixWorld(true);
    this.body = new THREE.SkinnedMesh(bodyG, this.mat); this.body.frustumCulled = false; this.body.castShadow = true;
    this.root.add(this.body); this.body.bind(new THREE.Skeleton(list));
    // Head: same flesh, with a jaw that opens in the vertex shader.
    this.jaw = { value: 0 };
    this.headMat = fleshMaterial({ side: THREE.DoubleSide });
    const base = this.headMat.onBeforeCompile;
    this.headMat.onBeforeCompile = s => { base(s); s.uniforms.uJaw = this.jaw;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + JAW_GLSL).replace('vBind=position;', 'vBind=position; transformed=openJaw(position,jaw);')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n{float a=uJaw*jaw*.42;objectNormal=vec3(objectNormal.x,objectNormal.y*cos(a)-objectNormal.z*sin(a),objectNormal.y*sin(a)+objectNormal.z*cos(a));}`);
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*smoothstep(.2,.45,diffuseColor.r-diffuseColor.g*3.)*.06;'); };
    this.headMat.customProgramCacheKey = () => 'ithead';
    this.head = new THREE.Mesh(headG, this.headMat); this.head.castShadow = true; this.head.frustumCulled = false;
    this.bones.head.add(this.head); this.head.position.set(0, .02, 0);
    this.buildTeeth(); this.buildEyes(); this.buildQuills(); this.buildHands();
    this.p = { hipY: .98, hipZ: 0, lean: .22, curl: .22, neck: .35, headP: -.3, headY: 0, headR: 0, jaw: 0,
      hx: .3, hy: .62, hz: .2, fx: .15, fz: 0, pole: -1, curlF: .35, knee: 1, sway: 1 };
    this.t = { ...this.p }; this.rate = 5; this.time = Math.random() * 50; this.gait = 0; this.speed = 0; this.mode = 'stand'; this.twitch = 0; this.stepRate = 13; this.acc = 0;
    this.handOverride = [null, null]; this.eyesOpen = false; this.lookAt = null; this.lookAmt = 0;
    this.setEyes(false);
  }
  buildTeeth() {
    const m = new THREE.MeshStandardMaterial({ color: 0x8d7a55, roughness: .3 }), r = rng(4);
    this.lowerJaw = new THREE.Group(); this.lowerJaw.position.set(0, .07, -.035); this.head.add(this.lowerJaw);
    const g = new THREE.CapsuleGeometry(.0042, .009, 3, 7);
    for (const up of [1, 0]) for (let i = 0; i < 13; i++) {
      if (r() < .16) continue;                                                // some never came in
      const a = (i - 6) / 6 * 1.12, x = Math.sin(a) * .058, z = .03 + Math.cos(a) * .078, t = new THREE.Mesh(g, m);
      t.scale.set(1, .8 + r() * .8, .7); t.rotation.set((r() - .5) * .4, a, (r() - .5) * .35);
      const y = MY + lift(x) + (up ? .004 : -.004);
      if (up) { t.position.set(x, y, z); this.head.add(t); } else { t.position.set(x, y - .07, z + .035); this.lowerJaw.add(t); }
    }
  }
  buildEyes() {
    this.eyes = new THREE.Group(); this.head.add(this.eyes);
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(9);
    g.fillStyle = '#1c0705'; g.fillRect(0, 0, 256, 256); g.save(); g.translate(64, 128); g.scale(.5, 1); { const q = g.createRadialGradient(0, 0, 20, 0, 0, 78); q.addColorStop(0, '#a89a86'); q.addColorStop(.6, '#8a6f60'); q.addColorStop(.82, '#5a2a20'); q.addColorStop(1, '#1c0705'); g.fillStyle = q; g.fillRect(-90, -90, 180, 180); } g.restore();
    g.strokeStyle = 'rgba(110,10,8,.5)';
    for (let i = 0; i < 70; i++) { let x = r() * 256, y = r() < .5 ? 0 : 256; g.lineWidth = .5 + r() * 1.3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (r() - .5) * 26; y += (y < 128 ? 1 : -1) * r() * 15; g.lineTo(x, y); } g.stroke(); }
    g.save(); g.translate(64, 128); g.scale(.5, 1); { const q = g.createRadialGradient(0, 0, 1, 0, 0, 36); q.addColorStop(0, '#000'); q.addColorStop(.3, '#000'); q.addColorStop(.38, '#3f4d48'); q.addColorStop(.72, '#76877e'); q.addColorStop(.86, '#26302c'); q.addColorStop(1, 'rgba(20,14,12,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 36, 0, TAU); g.fill(); g.strokeStyle = 'rgba(10,14,12,.35)'; for (let i = 0; i < 46; i++) { const a = i / 46 * TAU + r() * .1; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); g.lineTo(Math.cos(a) * 30, Math.sin(a) * 30); g.stroke(); } } g.restore();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.eyeMat = new THREE.MeshStandardMaterial({ map: tex, roughness: .08, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .02 });
    this.eyeballs = [1, -1].map(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(.0242, 28, 20), this.eyeMat); e.position.set(s * EX, EY - .001, .0895); e.rotation.y = s * .05; this.eyes.add(e); return e; });
  }
  buildQuills() {
    const m = new THREE.MeshStandardMaterial({ color: 0x15100f, roughness: .55 }), tip = new THREE.MeshStandardMaterial({ color: 0x5b4a3e, roughness: .9 }), r = rng(12);
    const add = (bone, x, y, z, dir, len) => {
      const q = new THREE.Mesh(new THREE.ConeGeometry(.0042, len, 5), r() < .8 ? m : tip); q.position.copy(V(x, y, z).sub(J[bone] || V(0, 0, 0)));
      q.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize()); q.position.addScaledVector(dir, len * .42); q.castShadow = false; this.bones[bone].add(q);
    };
    for (let i = 0; i < 46; i++) { const y = 1.1 + r() * .68, b = y > 1.5 ? 'chest' : y > 1.24 ? 'spine' : 'pelvis', x = (r() - .5) * .16; add(b, x, y, -.105 + Math.abs(x) * .22, V(x * 3 + (r() - .5) * .5, .55 - r(), -1), .05 + r() * .1); }
    for (const s of [1, -1]) for (let i = 0; i < 18; i++) add('chest', s * (.12 + r() * .1), 1.7 + r() * .035, -.05 + r() * .04, V(s * .5, .5, -1 + (r() - .5) * .8), .05 + r() * .09);
    for (let i = 0; i < 42; i++) { const a = r() * TAU, e = r() * 1.2, d = V(Math.cos(a) * Math.sin(e), Math.cos(e), Math.sin(a) * Math.sin(e) * .7 - .55).normalize(); add('head', d.x * .125, 2.275 + d.y * .14, .085 + d.z * .148, V(d.x + (r() - .5) * .5, d.y * .7, d.z - .5), .03 + r() * .06); }
  }
  buildHands() {
    this.fingers = [];
    const m = this.handMat = fleshMaterial(), nail = new THREE.MeshStandardMaterial({ color: 0x1c1210, roughness: .35 });
    const tint = g => { const n = g.attributes.position.count, c = new Float32Array(n * 3), p = g.attributes.position; for (let i = 0; i < n; i++) c.set(skin(p.getX(i) * 9, p.getY(i) * 5, p.getZ(i) * 5, .6 + .3 * Math.abs(Math.sin(p.getY(i) * 60))), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
    const palm = mesh((x, y, z) => { let d = egg(x, y, z, 0, -.055, 0, .038, .06, .017); d = smin(d, cap(x, y, z, 0, .03, 0, 0, -.02, 0, .02, .023), .03); for (const a of [-.03, -.01, .012, .032]) d = smin(d, cap(x, y, z, a * .5, -.03, .006, a, -.105, .003, .008, .0105), .012); return d; }, [-.06, -.14, -.04], [.06, .06, .04], .006, (x, y, z, a, b, c, ao) => skin(x * 3, y * 3, z, ao));
    const seg = (len, r1, r2) => { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(Math.max(.0001, lerp(r1, r2, t) * (.84 + .18 * Math.pow(Math.abs(t * 2 - 1), 2.2)) * (i === 12 ? .9 : 1)), -t * len)); } const g = new THREE.LatheGeometry(pts, 9); g.computeVertexNormals(); return tint(g); };
    this.makeHand = side => {
      const h = new THREE.Group(), s = side === 'L' ? 1 : -1;
      const pm = new THREE.Mesh(palm, m); pm.castShadow = true; h.add(pm);
      const set = [];
      [[-.031, -.103, .92, -.1], [-.01, -.112, 1.12, -.03], [.012, -.11, 1.06, .04], [.033, -.1, .84, .13], [s * -.036, -.035, .66, s * -.6]].forEach(([x, y, l, a], i) => {
        const thumb = i === 4, L = [.075, .06, .045].map(q => q * l); let par = h; const js = [];
        for (let k = 0; k < 3; k++) {
          const j = new THREE.Group(); j.position.set(k ? 0 : x, k ? -L[k - 1] : y, 0); if (!k) j.rotation.z = a; par.add(j); par = j; js.push(j);
          const f = new THREE.Mesh(seg(L[k], .0115 - k * .0016, .0102 - k * .0018), m); f.castShadow = true; j.add(f);
          const kn = new THREE.Mesh(tint(new THREE.SphereGeometry(.0113 - k * .0016, 10, 8)), m); j.add(kn);
          if (k === 2) { const n = new THREE.Mesh(new THREE.ConeGeometry(.0062, .034, 6), nail); n.rotation.x = Math.PI; n.position.y = -L[k] - .012; j.add(n); }
        }
        set.push({ js, thumb, ph: Math.random() * TAU });
      });
      return { h, set };
    };
    for (const side of ['L', 'R']) { const { h, set } = this.makeHand(side); this.bones['wrist' + side].add(h); this['hand' + side] = h; this.fingers.push(set); }
  }
  // A loose arm that can come out of places a body could not fit. Local +y runs from fingertips to elbow.
  makeArm(len = .85) {
    const g = new THREE.Group(), { h, set } = this.makeHand('L'), geo = mesh((x, y, z) => { let d = cap(x, y, z, 0, 0, 0, 0, len * .45, .01, .02, .031); d = smin(d, cap(x, y, z, 0, len * .45, .01, 0, len, 0, .031, .024), .03); return smin(d, ball(x, y, z, 0, len, 0, .035), .02); }, [-.06, -.05, -.06], [.06, len + .06, .07], .011, (x, y, z, a, b, c, ao) => skin(x * 3, y * 2, z, ao)), m = new THREE.Mesh(geo, this.mat2 ??= fleshMaterial()); m.castShadow = true; h.position.y = -.02; g.add(m, h); g.set = set;
    g.curl = (c, t = 0) => set.forEach((f, k) => f.js.forEach((j, q) => { j.rotation.x = -(c * (f.thumb ? .5 : 1) * (q ? 1.15 : .8) + Math.sin(t * 2.1 + f.ph) * .08); })); g.curl(.2); return g;
  }
  setEyes(open) { this.eyesOpen = open; this.eyes.visible = open; }
  // Named body language. Values are targets; the body eases into them.
  pose(name, instant) {
    const P = {
      stand:  { hipY: .97, hipZ: 0, lean: .2, curl: .26, neck: .42, headP: -.42, hx: .27, hy: .62, hz: .22, fx: .14, fz: 0, pole: -1, curlF: .35, knee: 1 },
      tall:   { hipY: 1.0, hipZ: 0, lean: .02, curl: .06, neck: .1, headP: .2, hx: .25, hy: .55, hz: .06, fx: .11, fz: 0, pole: -1, curlF: .2, knee: 1 },
      loom:   { hipY: .95, hipZ: -.05, lean: .5, curl: .42, neck: .45, headP: -.35, hx: .36, hy: .95, hz: .62, fx: .17, fz: .02, pole: -1, curlF: .25, knee: 1 },
      crawl:  { hipY: .6, hipZ: -.35, lean: 1.28, curl: .12, neck: -.5, headP: -.55, hx: .46, hy: .03, hz: .62, fx: .42, fz: -.42, pole: 1, curlF: -.12, knee: 1.6 },
      reach:  { hipY: .97, hipZ: 0, lean: .42, curl: .32, neck: .3, headP: -.42, hx: .2, hy: 1.5, hz: .95, fx: .16, fz: 0, pole: -1, curlF: .3, knee: 1 },
      crib:   { hipY: .34, hipZ: -.1, lean: .75, curl: .75, neck: .75, headP: .1, hx: .2, hy: .3, hz: .5, fx: .2, fz: .3, pole: 1, curlF: .8, knee: 1.8 },
    }[name];
    this.mode = name; Object.assign(this.t, P); if (instant) { Object.assign(this.p, this.t); this.acc = 1; }
  }
  update(dt) {
    this.time += dt; const T = this.t, P = this.p;
    for (const k in T) P[k] = damp(P[k], T[k], k === 'jaw' ? 16 : this.rate, dt);
    this.gait += this.speed * dt * (this.mode === 'crawl' ? 1.55 : 1.05);
    // It moves on twos, like bad stop-motion. The gaps are what make it wrong.
    this.acc += dt * this.stepRate; if (this.acc < 1 && this.stepRate) { this.applyJaw(); return; } this.acc = this.acc % 1;
    this.solve();
  }
  applyJaw() { this.jaw.value = this.p.jaw; this.lowerJaw.rotation.x = this.p.jaw * .42; this.lowerJaw.position.y = .07 - .115 * this.p.jaw; this.lowerJaw.scale.x = 1 - .16 * this.p.jaw; }
  solve() {
    const P = this.p, B = this.bones, t = this.time, mv = clamp(this.speed), crawl = this.mode === 'crawl', g = this.gait * TAU;
    const n = (f, o) => (noise3(t * f, o, 0) - .5) * 2 * P.sway, tw = this.twitch;
    const jerk = tw && Math.random() < tw * .35 ? (Math.random() - .5) * tw : 0;
    const lo = P.hipY < .8 ? 1 : 0, bob = Math.abs(Math.sin(g)) * .035 * mv;
    B.pelvis.position.set(n(.5, 1) * .02, P.hipY + bob + n(.7, 2) * .008, P.hipZ);
    B.pelvis.rotation.set(P.lean, Math.sin(g) * .1 * mv, n(.4, 3) * .04 + Math.sin(g) * .05 * mv);
    B.spine.rotation.set(P.curl, 0, n(.35, 4) * .06 + jerk * .4);
    B.chest.rotation.set(P.curl * .8 + Math.sin(t * 2.1) * .018, -Math.sin(g) * .14 * mv, n(.3, 5) * .05);
    B.neck.rotation.set(P.neck + n(.6, 6) * .07, n(.4, 7) * .12, n(.5, 8) * .1 + jerk);
    B.neck2.rotation.set(P.neck * .5, 0, n(.6, 9) * .08);
    B.head.rotation.set(P.headP - P.neck * .55 + n(.8, 10) * .07 + jerk, P.headY + n(.5, 11) * .16, P.headR + n(.45, 12) * .14 + jerk * 1.4);
    this.root.updateMatrixWorld(true);
    if (this.lookAt && this.lookAmt) this.aimHead();
    const w = V(0, 0, 0), rq = this.root.getWorldQuaternion(new THREE.Quaternion());
    [['L', 1], ['R', -1]].forEach(([sd, s], i) => {
      const ph = g + (i ? Math.PI : 0), st = Math.sin(ph), li = Math.max(0, Math.cos(ph));
      // Legs
      const fy = (i ? 0 : 0) + li * (crawl ? .14 : .1) * mv + .055, fz = P.fz + st * (crawl ? .34 : .3) * mv;
      w.set(s * P.fx, fy, fz); this.root.localToWorld(w);
      this.limb('hip' + sd, 'knee' + sd, 'ankle' + sd, w, V(s * (lo ? P.knee * .75 : .12), lo ? .9 : .1, lo ? .25 : 1), rq);
      const foot = B['ankle' + sd], pq = foot.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      foot.quaternion.copy(pq.multiply(rq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(li * .5 * mv, s * .2, 0))))); foot.updateMatrixWorld(true);
      // Arms
      const o = this.handOverride[i], a = ph + Math.PI, al = Math.max(0, Math.cos(a));
      if (o) w.copy(o.pos); else { w.set(s * P.hx + n(.5, 20 + i) * .03, P.hy + n(.6, 24 + i) * .02 + (crawl ? al * .17 * mv : 0), P.hz + Math.sin(a) * (crawl ? .4 : .16) * mv); this.root.localToWorld(w); }
      const pole = o?.pole ? o.pole : V(s * (P.pole > 0 ? 1 : .55), P.pole > 0 ? 1.1 : -.2, P.pole > 0 ? -.1 : -1).applyQuaternion(rq);
      const dir = this.limb('arm' + sd, 'elbow' + sd, 'wrist' + sd, w, pole, rq, true);
      const h = B['wrist' + sd], hq = h.parent.getWorldQuaternion(new THREE.Quaternion()).invert(), down = o?.dir || (crawl ? V(s * .25, -.12, 1).applyQuaternion(rq).normalize() : dir), palm = o?.palm || (crawl ? V(0, 1, 0) : V(s, 0, -.3).applyQuaternion(rq));
      const y = down.clone().negate().normalize(), x = y.clone().cross(palm).normalize(), z = x.clone().cross(y);
      h.quaternion.copy(hq.multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)))); h.updateMatrixWorld(true);
      this.fingers[i].forEach((f, k) => f.js.forEach((j, q) => { j.rotation.x = -((o?.curl ?? P.curlF) * (f.thumb ? .5 : 1) * (q ? 1.15 : .8) + Math.sin(t * 1.7 + f.ph) * .07 + (tw ? Math.sin(t * 19 + k * 2) * .1 * tw : 0)); }));
    });
    this.applyJaw();
  }
  aimHead() {
    const h = this.bones.head, wp = h.getWorldPosition(V(0, 0, 0)), z = this.lookAt.clone().sub(wp).normalize();
    const x = V(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const tilt = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), this.p.headR + (noise3(this.time * .5, 3, 0) - .5) * .5); q.multiply(tilt);
    q.premultiply(h.parent.getWorldQuaternion(new THREE.Quaternion()).invert()); h.quaternion.slerp(q, this.lookAmt); h.updateMatrixWorld(true);
  }
  limb(a, b, c, target, pole, rq, arm) { // analytic two-bone IK in world space
    const A = this.bones[a], Bn = this.bones[b], C = this.bones[c], sc = this.root.scale.x, p = A.getWorldPosition(V(0, 0, 0));
    const l1 = J[a].distanceTo(J[b]) * sc, l2 = J[b].distanceTo(J[c]) * sc, d = target.clone().sub(p), L = clamp(d.length(), Math.abs(l1 - l2) + .02, l1 + l2 - .004); d.normalize();
    const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), pl = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const e = p.clone().addScaledVector(d, l1 * ca).addScaledVector(pl, l1 * Math.sqrt(1 - ca * ca)), end = p.clone().addScaledVector(d, L);
    const aim = (bone, from, dir) => { const inv = rq.clone().invert(), q = rq.clone().multiply(new THREE.Quaternion().setFromUnitVectors(from, dir.clone().applyQuaternion(inv).normalize())); bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); bone.updateMatrixWorld(true); };
    aim(A, J[b].clone().sub(J[a]).normalize(), e.clone().sub(p)); aim(Bn, J[c].clone().sub(J[b]).normalize(), end.clone().sub(e));
    return end.sub(e).normalize();
  }
  headPos(out = V(0, 0, 0)) { return this.head.localToWorld(out.set(0, .1, .08)); }
}
