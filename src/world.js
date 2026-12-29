// Level geometry: static batches per material, 2D collision, doors, interactables.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp } from './util.js';

const WT = .06;                                            // half-thickness of a shared wall

// UVs in metres so textures keep one real-world scale everywhere.
export function boxGeo(w, h, d, s = 1) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / s, uv.getY(i) * dims[f][1] / s); }
  return g;
}

export class Zone {
  constructor(world, name) { this.world = world; this.name = name; this.group = new THREE.Group(); this.group.name = name; this.batches = new Map(); this.cols = []; this.on = true; world.scene.add(this.group); }
  add(geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    geo = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z));
    if (!this.batches.has(mat)) this.batches.set(mat, []); this.batches.get(mat).push(geo); return this;
  }
  // x, y, z is the centre of the base.
  box(mat, x, y, z, w, h, d, o = {}) {
    this.add(boxGeo(w, h, d, mat.userData.scale || 1), mat, x, y + h / 2, z, o.ry || 0, o.rx || 0, o.rz || 0);
    if (o.solid) { const q = Math.abs(Math.sin(o.ry || 0)), c = Math.abs(Math.cos(o.ry || 0)); this.block(x, z, w * c + d * q, w * q + d * c, o.solid); }
    return this;
  }
  cyl(mat, x, y, z, r1, r2, h, o = {}) { return this.add(new THREE.CylinderGeometry(r2, r1, h, o.seg || 14), mat, x, y + (o.mid ? 0 : h / 2), z, o.ry || 0, o.rx || 0, o.rz || 0); }
  block(x, z, w, d, tag = true) { const c = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, on: true, tag, zone: this }; this.cols.push(c); return c; }
  obj(o, x, y, z, ry = 0) { o.position.set(x, y, z); o.rotation.y = ry; this.group.add(o); return o; }
  mesh(geo, mat, x, y, z, ry = 0) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return this.obj(m, x, y, z, ry); }

  // A room draws its own inner faces, so neighbours can have different paper.
  // openings: { side: n|s|e|w, at, w, h, frame }
  room(x0, x1, z0, z1, y, h, m, openings = []) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
    if (m.floor) this.add(boxGeo(W + .12, .1, D + .12, m.floor.userData.scale), m.floor, cx, y - .05, cz);
    if (m.ceil) this.add(boxGeo(W + .12, .1, D + .12, m.ceil.userData.scale), m.ceil, cx, y + h + .05, cz);
    for (const side of 'nsew') {
      if (m.skip?.includes(side)) continue;
      const alongX = side === 'n' || side === 's', a0 = alongX ? x0 : z0, a1 = alongX ? x1 : z1, fixed = side === 'n' ? z0 - WT / 2 : side === 's' ? z1 + WT / 2 : side === 'e' ? x1 + WT / 2 : x0 - WT / 2;
      const ops = openings.filter(o => o.side === side).sort((p, q) => p.at - q.at);
      const piece = (p, q, yb, yt, solid = true) => {
        if (q - p < .005 || yt - yb < .005) return; const c = (p + q) / 2, L = q - p, ex = solid === 'end' ? 0 : 0;
        const g = boxGeo(alongX ? L + ex : WT, yt - yb, alongX ? WT : L + ex, 1), uv = g.attributes.uv, pos = g.attributes.position, s = m.wall.userData.scale;
        for (let i = 0; i < pos.count; i++) uv.setXY(i, ((alongX ? pos.getX(i) : pos.getZ(i)) + c) / s, (pos.getY(i) + (yb + yt) / 2 - y) / s);  // paper lines up across pieces
        this.add(g, m.wall, alongX ? c : fixed, (yb + yt) / 2, alongX ? fixed : c);
        const inn = side === 'n' || side === 'w' ? 1 : -1, out = o => alongX ? [c, fixed + inn * o] : [fixed + inn * o, c];
        if (m.base && yb <= y + .01) { const [bx, bz] = out(WT / 2 + .011); this.box(m.base, bx, y, bz, alongX ? L : .022, m.baseH || .14, alongX ? .022 : L); }
        if (m.wains && yb <= y + .01) {
          const H = m.wainsH || .95, [bx, bz] = out(WT / 2 + .009); this.box(m.wains, bx, y, bz, alongX ? L : .018, Math.min(H, yt - yb), alongX ? .018 : L);
          const [rx, rz] = out(WT / 2 + .02); this.box(m.base || m.wains, rx, y + H, rz, alongX ? L : .045, .045, alongX ? .045 : L);
          const n = Math.max(1, Math.round(L / .5)); for (let i = 0; i <= n; i++) { const t = p + L * i / n, [sx, sz] = out(WT / 2 + .02); this.box(m.base || m.wains, alongX ? t : sx, y + .12, alongX ? sz : t, alongX ? .05 : .02, H - .12, alongX ? .02 : .05); }
        }
        if (yb <= y + .01) this.block(alongX ? c : fixed, alongX ? fixed : c, alongX ? L + .02 : WT * 2, alongX ? WT * 2 : L + .02, 'wall');
      };
      let p = a0 - .06; const end = a1 + .06;
      for (const o of ops) { piece(p, o.at - o.w / 2, y, y + h); piece(o.at - o.w / 2, o.at + o.w / 2, y + o.h, y + h); p = o.at + o.w / 2; }
      piece(p, end, y, y + h);
    }
  }
  // Trim around an opening in a wall shared by two rooms.
  frame(mat, axis, x, z, y, w, h, t = .2) {
    const f = .085; if (axis === 'x') { this.box(mat, x - w / 2 - f / 2 + .012, y, z, f, h + f, t); this.box(mat, x + w / 2 + f / 2 - .012, y, z, f, h + f, t); this.box(mat, x, y + h - .012, z, w, f, t); }
    else { this.box(mat, x, y, z - w / 2 - f / 2 + .012, t, h + f, f); this.box(mat, x, y, z + w / 2 + f / 2 - .012, t, h + f, f); this.box(mat, x, y + h - .012, z, t, f, w); }
  }
  bake() {
    for (const [mat, list] of this.batches) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = !mat.userData.noCast; m.receiveShadow = true; this.group.add(m); }
    this.batches.clear();
  }
  show(v) { this.on = v; this.group.visible = v; }
}

export class Door {
  // axis: the wall's direction ('x' or 'z'). hinge: -1 or 1 along it. swing: sign of the opening angle.
  constructor(zone, mats, { axis, x, z, y, w = .9, h = 2.05, hinge = -1, swing = 1, label = 'Open', max = 1.75, style = 'panel' }) {
    this.zone = zone; this.a = 0; this.target = 0; this.speed = 2.6; this.max = max * swing; this.locked = null; this.label = label; this.w = w; this.axis = axis;
    this.g = new THREE.Group(); this.g.position.set(axis === 'x' ? x + hinge * w / 2 : x, y, axis === 'z' ? z + hinge * w / 2 : z); this.base = axis === 'x' ? 0 : -Math.PI / 2;
    const leaf = new THREE.Group(), dir = -hinge, put = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; leaf.add(m); return m; };
    put(boxGeo(w - .02, h - .015, .042, 1.2), mats.door, dir * w / 2, h / 2, 0);
    const panels = style === 'plank' ? [] : style === 'front' ? [[.28, .3, .34, .75], [.72, .3, .34, .75]] : [[.28, .28, .32, .62], [.72, .28, .32, .62], [.28, 1.42, .32, .95], [.72, 1.42, .32, .95]];
    for (const [px, py, pw, ph] of panels) for (const s of [1, -1]) { const cy = py > 1 ? py : py + .15; for (const [ox, oy, sx, sy] of [[0, ph / 2, pw, .025], [0, -ph / 2, pw, .025], [pw / 2, 0, .025, ph], [-pw / 2, 0, .025, ph]]) put(new THREE.BoxGeometry(sx * w, sy, .014), mats.door, dir * w * (px + ox), cy + oy, s * .027); }
    if (style === 'plank') for (const py of [.35, 1.65]) put(new THREE.BoxGeometry(w * .94, .13, .07), mats.door, dir * w / 2, py, 0);
    if (style === 'front') { const gl = put(new THREE.PlaneGeometry(.34, .42), mats.glass, dir * w / 2, 1.62, .024); gl.castShadow = false; const g2 = put(new THREE.PlaneGeometry(.34, .42), mats.glass, dir * w / 2, 1.62, -.024); g2.rotation.y = Math.PI; g2.castShadow = false; }
    for (const s of [1, -1]) { const k = put(new THREE.SphereGeometry(.032, 14, 10), mats.brass, dir * (w - .075), .98, s * .06); k.scale.z = .8; put(new THREE.CylinderGeometry(.012, .018, .05, 8).rotateX(Math.PI / 2), mats.brass, dir * (w - .075), .98, s * .035); }
    this.knob = new THREE.Vector3(axis === 'x' ? x + dir * w * .42 : x, y + 1.0, axis === 'z' ? z + dir * w * .42 : z); this.center = new THREE.Vector3(x, y + 1.1, z);
    this.g.add(leaf); this.leaf = leaf; zone.group.add(this.g); this.g.rotation.y = this.base;
    this.col = zone.block(x, z, axis === 'x' ? w : .14, axis === 'x' ? .14 : w, 'door'); zone.world.doors.push(this);
  }
  get open() { return this.target > .5; }
  set(t, speed = 2.6, instant) { this.target = t; this.speed = speed; if (instant) { this.a = t; this.pose(); } }
  update(dt) {
    if (this.a === this.target) return false;
    const d = this.target - this.a, s = this.speed * dt * (.35 + Math.min(1, Math.abs(d) * 3)); const was = this.a; this.a = Math.abs(d) <= s ? this.target : this.a + Math.sign(d) * s;
    if (this.a === 0 && was > 0) this.onShut?.(this.speed);
    this.pose(); return true;
  }
  pose() { this.g.rotation.y = this.base + this.a * this.max; this.col.on = this.a < .45; }
}

export class World {
  constructor(scene) { this.scene = scene; this.zones = {}; this.doors = []; this.items = []; this.ramps = []; }
  zone(n) { return this.zones[n] ??= new Zone(this, n); }
  floorY(x, z, cur = 0) {
    for (const r of this.ramps) if (r.zone.on && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r.f ? r.f(x, z) : r.y;
    return cur;
  }
  *active() { for (const n in this.zones) { const z = this.zones[n]; if (z.on) for (const c of z.cols) if (c.on) yield c; } }
  // Push a circle out of every active box; two passes settle corners.
  resolve(p, r) {
    for (let pass = 0; pass < 3; pass++) for (const c of this.active()) {
      const nx = clamp(p.x, c.x0, c.x1), nz = clamp(p.z, c.z0, c.z1), dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else { const l = p.x - c.x0, R = c.x1 - p.x, t = p.z - c.z0, b = c.z1 - p.z, m = Math.min(l, R, t, b); if (m === l) p.x = c.x0 - r; else if (m === R) p.x = c.x1 + r; else if (m === t) p.z = c.z0 - r; else p.z = c.z1 + r; }
    }
    return p;
  }
  // Line of sight in plan view. Low furniture does not block sight.
  clear(ax, az, bx, bz, pad = 0, any = false) {
    const dx = bx - ax, dz = bz - az;
    for (const c of this.active()) {
      if (!any && c.tag !== 'wall' && c.tag !== 'door' && c.tag !== 'tall') continue;
      let t0 = 0, t1 = 1, hit = true;
      for (const [o, d, lo, hi] of [[ax, dx, c.x0 - pad, c.x1 + pad], [az, dz, c.z0 - pad, c.z1 + pad]]) {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { hit = false; break; } continue; }
        let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { hit = false; break; }
      }
      if (hit) return false;
    }
    return true;
  }
  // Something the player can use. `at` may be a vector or a function returning one.
  item(o) { this.items.push({ r: .28, range: 1.9, hold: 0, on: () => true, ...o }); return this.items[this.items.length - 1]; }
}
