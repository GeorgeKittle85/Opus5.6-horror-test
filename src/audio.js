import { SOUNDS, SR } from './synth.js';
import { clamp, rand } from './util.js';

export class Sound {
  constructor() { this.b = {}; this.v = {}; this.live = new Set(); this.settings = { vol: .9, scare: 1 }; this.occl = null; this.loops = {}; }
  init() {
    if (this.ctx) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.ctx = new C({ latencyHint: 'interactive' });
    const g = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    // Nothing leaves here above full scale, however many things scream at once.
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -7; lim.knee.value = 4; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .16; this.out = g(.92, c.destination); lim.connect(this.out); this.master = g(this.settings.vol, lim);
    this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000; this.muffle.connect(this.master);
    this.bus = { amb: g(.6, this.muffle), sfx: g(.55, this.muffle), voice: g(.5, this.muffle), scare: g(1.35, this.master), ui: g(.9, this.master) };
    this.verb = c.createConvolver(); this.verb.buffer = this.ir(1.5, 3.4); this.wet = g(.22); this.wet.connect(this.verb); this.verb.connect(this.muffle);
    // The monitor's own cheap little speaker.
    const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), sh = c.createWaveShaper(), cv = new Float32Array(257); hp.type = 'highpass'; hp.frequency.value = 520; lp.type = 'lowpass'; lp.frequency.value = 3300; for (let i = 0; i < 257; i++) cv[i] = Math.tanh((i / 128 - 1) * 3.2) * .8; sh.curve = cv; this.bus.mon = g(1, hp); hp.connect(lp); lp.connect(sh); this.monOut = g(.3, this.muffle); sh.connect(this.monOut); this.monLevel = c.createAnalyser(); this.monLevel.fftSize = 512; sh.connect(this.monLevel); this.mbuf = new Float32Array(512);
  }
  ir(s, d) { const c = this.ctx, n = s * c.sampleRate | 0, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const a = b.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, x = (Math.random() * 2 - 1) * Math.exp(-t * d); lp += (x - lp) * (.5 - .32 * t / s); a[i] = lp * (i < 200 ? i / 200 : 1); } } return b; }
  room(size) { if (!this.ctx) return; const p = { small: [1.1, 4.6, .16], house: [1.5, 3.4, .22], cellar: [2.8, 1.8, .42], out: [.5, 9, .05] }[size]; this.verb.buffer = this.ir(p[0], p[1]); this.wet.gain.value = p[2]; }
  async load(voices, progress) {
    const names = Object.keys(SOUNDS), vn = Object.keys(voices), total = names.length + vn.length; let i = 0, t = performance.now();
    for (const n of names) { const a = SOUNDS[n](); if (this.ctx) { const b = this.ctx.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); this.b[n] = b; } progress(++i / total); if (performance.now() - t > 30) { await new Promise(r => setTimeout(r)); t = performance.now(); } }
    await Promise.all(vn.map(async n => { try { const s = atob(voices[n]), u = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) u[k] = s.charCodeAt(k); this.b['v_' + n] = await this.ctx.decodeAudioData(u.buffer); } catch (e) { console.warn('voice', n, e); } progress(++i / total); }));
  }
  resume() { return this.ctx?.state !== 'running' ? this.ctx?.resume().catch(() => {}) : null; }
  suspend() { return this.ctx?.state === 'running' ? this.ctx.suspend().catch(() => {}) : null; }
  setVol(v) { this.settings.vol = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, .03); }
  // at: a Vector3, or anything with a .pos vector, for sound placed in the world.
  play(name, { vol = 1, rate = 1, at = null, loop = false, bus = 'sfx', delay = 0, wet = 1, ref = 1.1, roll = 1.25, fadeIn = 0, through = false, offset = 0 } = {}) {
    const c = this.ctx, b = this.b[name], h = { name, dead: false, pos: at, vol, stop() { this.dead = true; }, set() {}, rate() {}, dur: b ? b.duration / rate : .1 }; if (!c || !b) { if (!b && this.ctx) console.warn('no sound', name); return h; }
    if (this.live.size > 70 && !loop && bus !== 'scare') return h; const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + delay; s.buffer = b; s.loop = loop; s.playbackRate.value = rate; g.gain.value = vol; if (fadeIn) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + fadeIn); }
    let node = s; if (at) { const f = h.f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 18000; const p = h.p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = 60; s.connect(f); f.connect(p); node = p; h.through = through; this.place(h, true); }
    node.connect(g); g.connect(this.bus[bus]); if (wet && at) { const w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.wet); }
    s.start(t, offset); this.live.add(h); s.onended = () => { h.dead = true; this.live.delete(h); g.disconnect(); };
    h.stop = (f = .05) => { if (h.dead) return; h.dead = true; const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, f / 3 + .001); try { s.stop(n + f + .05); } catch {} };
    h.set = (v, f = .1) => { h.vol = v; if (!h.dead) g.gain.setTargetAtTime(v, c.currentTime, f / 3 + .001); }; h.rate = (r, f = .1) => s.playbackRate.setTargetAtTime(r, c.currentTime, f / 3 + .001); return h;
  }
  place(h, now) {
    const q = h.pos.pos || h.pos.position || h.pos, p = h.p, t = this.ctx.currentTime; if (!Number.isFinite(q.x + q.y + q.z)) return; if (p.positionX) { if (now) { p.positionX.value = q.x; p.positionY.value = q.y; p.positionZ.value = q.z; } else { p.positionX.setTargetAtTime(q.x, t, .03); p.positionY.setTargetAtTime(q.y, t, .03); p.positionZ.setTargetAtTime(q.z, t, .03); } } else p.setPosition(q.x, q.y, q.z);
    if (this.occl && !h.through) { const o = this.occl(q); if (now) h.f.frequency.value = o ? 900 : 18000; else h.f.frequency.setTargetAtTime(o ? 900 : 18000, t, .12); }
  }
  say(id, o = {}) { return this.play('v_' + id, { bus: 'voice', ...o }); }
  // Ambient beds are named loops whose level can be steered from the story.
  bed(name, vol, f = 1.5, o = {}) { let l = this.loops[name]; if (!l || l.dead) { if (!vol) return; l = this.loops[name] = this.play(name, { vol: 0, loop: true, bus: o.bus || 'amb', ...o }); } if (l.want !== vol) { l.want = vol; l.set(vol, f); } return l; }
  // Take all the room tone away. Silence is the scariest sound we have.
  hush(v, f = 1.2) { if (this.ctx) this.bus.amb.gain.setTargetAtTime(v * .6, this.ctx.currentTime, f / 3 + .001); }
  deafen(s = 2.6) { if (!this.ctx) return; const t = this.ctx.currentTime, f = this.muffle.frequency; f.cancelScheduledValues(t); f.setValueAtTime(420, t); f.setValueAtTime(420, t + s * .3); f.exponentialRampToValueAtTime(20000, t + s); this.play('tinnitus', { vol: .16, bus: 'ui' }); }
  scare(name, vol = 1, o = {}) { return this.play(name, { bus: 'scare', vol: vol * this.settings.scare * (name === 'strings' ? 2.1 : 1), wet: 0, ...o }); }
  stopAll(f = .25) { for (const h of [...this.live]) h.stop(f); this.loops = {}; }
  update(cam, fwd, up) {
    const c = this.ctx; if (!c) return; const l = c.listener, t = c.currentTime; if (l.positionX) { l.positionX.setTargetAtTime(cam.x, t, .02); l.positionY.setTargetAtTime(cam.y, t, .02); l.positionZ.setTargetAtTime(cam.z, t, .02); l.forwardX.setTargetAtTime(fwd.x, t, .02); l.forwardY.setTargetAtTime(fwd.y, t, .02); l.forwardZ.setTargetAtTime(fwd.z, t, .02); l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z; } else { l.setPosition(cam.x, cam.y, cam.z); l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z); }
    for (const h of this.live) if (h.p && !h.dead) this.place(h);
  }
  monitorLevel() { if (!this.ctx) return 0; this.monLevel.getFloatTimeDomainData(this.mbuf); let e = 0; for (const x of this.mbuf) e += x * x; return clamp(Math.sqrt(e / 512) * 3.2); }
}

// Optional: the room you are really sitting in. Level only - nothing is kept or sent.
export class Ears {
  constructor() { this.level = 0; this.floor = .02; this.on = false; }
  async start() { const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } }); const C = window.AudioContext || window.webkitAudioContext, c = this.c = new C(), s = c.createMediaStreamSource(st); this.st = st; this.a = c.createAnalyser(); this.a.fftSize = 1024; s.connect(this.a); this.d = new Float32Array(1024); this.on = true; }
  stop() { this.on = false; this.level = 0; this.st?.getTracks().forEach(t => t.stop()); this.c?.close().catch(() => {}); }
  update(dt) { if (!this.on) return 0; this.a.getFloatTimeDomainData(this.d); let e = 0; for (const x of this.d) e += x * x; const r = Math.sqrt(e / 1024); this.floor += (r - this.floor) * Math.min(1, dt * (r < this.floor ? 2 : .06)); this.level = clamp((r - this.floor * 1.8 - .012) * 14); return this.level; }
}
