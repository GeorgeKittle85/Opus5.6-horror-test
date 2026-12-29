// The basement mind. Blind: it knows only what it hears - until it doesn't need to.
import * as THREE from 'three';
import { clamp, damp, angDiff, rand, pick } from './util.js';

export class Hunter {
  constructor(game) { this.g = game; this.it = game.it; this.on = false; this.pos = new THREE.Vector3(); this.yaw = 0; this.path = []; this.cell = .5; this.lines = ['it_june', 'it_car', 'it_nora', 'it_wren', 'it_shh', 'it_baby']; }
  // Walkability grid over the basement, rebuilt when walls change.
  build(x0, x1, z0, z1, y) {
    const w = this.g.world, c = this.cell; this.x0 = x0; this.z0 = z0; this.y = y; this.nx = Math.floor((x1 - x0) / c); this.nz = Math.floor((z1 - z0) / c); this.ok = new Uint8Array(this.nx * this.nz); const p = { x: 0, z: 0 };
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const X = x0 + (i + .5) * c, Z = z0 + (j + .5) * c; p.x = X; p.z = Z; w.resolve(p, .3); this.ok[i + j * this.nx] = Math.hypot(p.x - X, p.z - Z) < .02 ? 1 : 0; }
  }
  idx(x, z) { const i = clamp(Math.floor((x - this.x0) / this.cell), 0, this.nx - 1), j = clamp(Math.floor((z - this.z0) / this.cell), 0, this.nz - 1); let b = i + j * this.nx; if (this.ok[b]) return b; let bd = 1e9; for (let dj = -4; dj <= 4; dj++) for (let di = -4; di <= 4; di++) { const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= this.nx || c >= this.nz || !this.ok[a + c * this.nx]) continue; const d = di * di + dj * dj; if (d < bd) { bd = d; b = a + c * this.nx; } } return b; }
  at(i) { return { x: this.x0 + (i % this.nx + .5) * this.cell, z: this.z0 + ((i / this.nx | 0) + .5) * this.cell }; }
  field(x, z) { // breadth-first distances from a point (metres)
    const s = this.idx(x, z), d = new Float32Array(this.ok.length).fill(1e9), q = [s]; d[s] = 0; for (let h = 0; h < q.length; h++) { const a = q[h], i = a % this.nx, j = a / this.nx | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= this.nx || v >= this.nz) continue; const b = u + v * this.nx; if (!this.ok[b] || (di && dj && (!this.ok[i + di + j * this.nx] || !this.ok[i + (j + dj) * this.nx]))) continue; const n = d[a] + (di && dj ? 1.414 : 1) * this.cell; if (n < d[b] - 1e-4) { d[b] = n; q.push(b); } } } return d;
  }
  route(x, z) { const f = this.field(x, z), out = []; let a = this.idx(this.pos.x, this.pos.z); if (f[a] > 1e8) return this.path = []; for (let g = 0; g < 500 && f[a] > .01; g++) { const i = a % this.nx, j = a / this.nx | 0; let b = a, bd = f[a]; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= this.nx || v >= this.nz) continue; const c = u + v * this.nx; if (di && dj && (!this.ok[i + di + j * this.nx] || !this.ok[i + (j + dj) * this.nx])) continue; if (f[c] < bd) { bd = f[c]; b = c; } } if (b === a) break; a = b; out.push(this.at(a)); } this.path = out; this.len = f[this.idx(this.pos.x, this.pos.z)]; return out; }
  place(x, z, yaw = 0) { this.pos.set(x, this.y, z); this.yaw = yaw; this.path = []; this.sync(); }
  sync() { this.it.root.position.copy(this.pos); this.it.root.rotation.set(0, this.yaw, 0); }
  start(state = 'roam') { this.on = true; this.state = state; this.t = 0; this.grace = 0; this.talk = rand(5, 9); this.click = 1; this.heard = 0; this.it.setLayer(0); this.it.root.visible = true; this.it.pose(state === 'roam' ? 'stand' : 'crawl', true); this.br?.stop(.1); this.br = this.g.snd.play('breath', { at: this.pos, loop: true, vol: .5, ref: .7, roll: 1.7 }); }
  stop() { this.on = false; this.br?.stop(.2); this.br = null; }
  noise(x, z, r) { // something made a sound
    if (!this.on || this.eyes || this.grace > 0 && r < 20) return; const d = Math.hypot(x - this.pos.x, z - this.pos.z), los = this.g.world.clear(this.pos.x, this.pos.z, x, z); if (d > r * (los ? 1 : .62)) return;
    this.heard = 1; if (this.state === 'sniff') { this.g.caught(); return; } if (d < 4.2 || this.state === 'rush') { this.state = 'rush'; this.goal = { x, z }; this.t = 0; if (!this.shouted) { this.shouted = true; this.g.snd.play('screech', { at: this.pos.clone().setY(this.y + 1.2), vol: .85 }); this.g.shake(.25); } } else { if (this.state !== 'hear') { this.g.snd.play('clicks', { at: this.pos, vol: .9 }); this.wait = .55; } this.state = 'hear'; this.goal = { x, z }; }
    this.route(x, z);
  }
  walk(dt, sp, tr = 5) { // follow the current path; returns true on arrival
    if (!this.path.length) return true; const n = this.path[0], dx = n.x - this.pos.x, dz = n.z - this.pos.z, d = Math.hypot(dx, dz), want = Math.atan2(dx, dz); this.yaw += clamp(angDiff(this.yaw, want), -tr * dt, tr * dt); const f = clamp(1.25 - Math.abs(angDiff(this.yaw, want)) * .8, .12, 1), s = Math.min(sp * f * dt, d); if (d > 1e-4) { this.pos.x += dx / d * s; this.pos.z += dz / d * s; } if (d < .28) this.path.shift(); this.it.speed = sp * f; this.stepT = (this.stepT || 0) + sp * f * dt; const st = this.it.mode === 'crawl' ? .42 : .7; if (this.stepT > st) { this.stepT = 0; this.g.snd.play('step_stone' + (Math.random() * 4 | 0), { at: this.pos.clone(), vol: this.it.mode === 'crawl' ? .8 : .55, rate: rand(.75, .95) }); } return false;
  }
  update(dt) {
    if (!this.on) return; const g = this.g, p = g.player.pos, S = g.snd, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), los = g.world.clear(this.pos.x, this.pos.z, p.x, p.z); this.d = d; this.los = los; this.t += dt; this.grace -= dt; this.click -= dt; this.talk -= dt; let sp = 0; this.it.twitch = .25;
    if (this.click < 0) { this.click = rand(2.4, 5); S.play(Math.random() < .3 ? 'begging' : 'clicks', { at: this.pos.clone().setY(this.y + 1), vol: .55 }); }
    if (this.talk < 0 && this.state === 'roam') { this.talk = rand(9, 16); const l = pick(this.lines); if (Math.random() < .3) S.play('itcuckoo', { at: this.pos, vol: .8 }); else S.say(l, { at: this.pos.clone().setY(this.y + 1.6), vol: .8, ref: 1.5 }); }
    if (this.state === 'roam') { this.it.pose('stand'); if (this.walk(dt, .95, 3)) { this.it.speed = 0; this.wait = (this.wait ?? 1) - dt; if (this.wait < 0) { this.wait = rand(.6, 2.2); // drift, loosely, towards the player
          for (let k = 0; k < 30; k++) { const c = Math.random() * this.ok.length | 0, q = this.at(c); if (!this.ok[c]) continue; const e = Math.hypot(q.x - p.x, q.z - p.z); if (e < 8 && e > 2.2 || k > 20) { this.route(q.x, q.z); break; } } } } if (d < 1.35 && los && this.grace <= 0) this.sniff(); }
    else if (this.state === 'hear') { this.wait -= dt; if (this.wait < 0) { this.it.pose('crawl'); if (this.walk(dt, 2.7, 6)) { this.it.speed = 0; this.state = 'search'; this.t = 0; } } else this.it.speed = 0; if (d < 1.35 && los && this.grace <= 0) this.sniff(); }
    else if (this.state === 'rush') { this.it.pose('crawl'); this.it.t.jaw = .6; const arr = this.walk(dt, 4.5, 9); if (d < .95 && los) { if (g.player.loud > .35 || this.t > 2.5 && g.player.speed > .3) return g.caught(); if (arr || g.player.speed < .15) return this.sniff(); } if (arr) { this.it.t.jaw = 0; this.it.speed = 0; this.state = 'search'; this.t = 0; } }
    else if (this.state === 'search') { this.it.pose('stand'); this.it.speed = 0; this.yaw += Math.sin(this.t * 1.6) * dt * 1.3; this.it.t.headY = Math.sin(this.t * 2.2) * .7; if (d < 1.5 && los && this.grace <= 0) this.sniff(); if (this.t > 3.4) this.calm(); }
    else if (this.state === 'sniff') { // inches away; any sound is fatal
      const a = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); this.yaw += clamp(angDiff(this.yaw, a), -4 * dt, 4 * dt); this.it.pose('loom'); this.it.lookAt = g.cam.position; this.it.lookAmt = damp(this.it.lookAmt, .85, 3, dt); const hp = this.it.headPos(), hd = Math.hypot(hp.x - p.x, hp.z - p.z), away = (hp.x - this.pos.x) * (p.x - this.pos.x) + (hp.z - this.pos.z) * (p.z - this.pos.z) > d * d ? -1 : 1, k = clamp((hd * away - .56) * 3, -1.6, 1); this.pos.x += (p.x - this.pos.x) / d * k * dt * 1.2; this.pos.z += (p.z - this.pos.z) / d * k * dt * 1.2; this.it.t.headR = Math.sin(this.t * 1.1) * .5; this.it.t.jaw = this.t > 2 ? .22 : 0; this.it.speed = 0; g.tension = 1;
      if (this.t > this.sniffFor) { this.it.t.jaw = 0; this.calm(); this.grace = 9; S.play('clicks', { at: this.pos, vol: .7 }); const f = this.field(p.x, p.z); let b = 0, bd = 0; for (let i = 0; i < f.length; i++) if (this.ok[i] && f[i] < 1e8 && f[i] > bd) { bd = f[i]; b = i; } const q = this.at(b); this.route(q.x, q.z); this.onPass?.(); this.onPass = null; } }
    else if (this.state === 'chase') { this.it.pose('crawl'); this.it.t.jaw = .75; this.rt = (this.rt || 0) - dt; if (this.rt < 0) { this.rt = .22; this.route(p.x, p.z); if (los && d < 2.5) this.path = [{ x: p.x, z: p.z }]; } this.walk(dt, this.chaseSpeed || 3.25, 10); if (d < .95 && los) return g.caught(); }
    if (this.state !== 'sniff') this.it.lookAmt = damp(this.it.lookAmt, 0, 4, dt);
    this.br?.set(this.state === 'sniff' ? 1.5 : .55, .3); g.tension = Math.max(g.tension, clamp(1.15 - d / 8.5)); this.sync();
  }
  sniff() { this.state = 'sniff'; this.t = 0; this.sniffFor = this.first ? 4.6 : rand(3, 4.2); this.first = false; this.path = []; this.g.snd.hush(.1, .5); this.g.onSniff?.(); }
  calm() { this.state = 'roam'; this.t = 0; this.shouted = false; this.it.t.headY = 0; this.wait = .4; this.path = []; this.g.snd.hush(1, 2); }
}
