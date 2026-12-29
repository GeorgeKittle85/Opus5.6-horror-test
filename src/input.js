// Mouse + keyboard, with a fallback for frames that refuse pointer lock, and touch.
import { clamp } from './util.js';
const $ = id => document.getElementById(id);
export class Input {
  constructor(canvas) {
    this.c = canvas; this.k = {}; this.dx = this.dy = 0; this.hit = new Set(); this.move = { x: 0, y: 0 }; this.sens = 1; this.locked = false; this.free = false; this.active = false; this.touch = false; this.useHeld = false; this.edge = 0; this.onPause = () => {}; this.invert = false;
    const map = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
    const press = { KeyE: 'use', Enter: 'use', Space: 'mon', KeyF: 'torch', KeyQ: 'ch', KeyC: 'crouch', KeyM: 'mute' };
    addEventListener('keydown', e => { if (!this.active) { if (e.code === 'Escape') this.hit.add('esc'); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; if (map[e.code]) { this.k[map[e.code]] = true; e.preventDefault(); } if (press[e.code]) { if (!e.repeat) this.hit.add(press[e.code]); if (press[e.code] === 'use') this.useHeld = true; e.preventDefault(); } if ((e.code === 'Escape' || e.code === 'KeyP') && !this.locked) this.onPause(); else if (e.code === 'KeyP') this.onPause(); if (e.code === 'Tab') e.preventDefault(); });
    addEventListener('keyup', e => { if (map[e.code]) this.k[map[e.code]] = false; if (press[e.code] === 'use') this.useHeld = false; });
    addEventListener('blur', () => { this.k = {}; this.useHeld = false; if (this.active && !this.debug) this.onPause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && this.active && !this.debug) this.onPause(); });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('mousedown', e => { if (!this.active || this.touch) return; if (!this.locked && !this.free) this.lock(); if (e.button === 0) { this.hit.add('use'); this.useHeld = true; } if (e.button === 2) this.hit.add('mon'); });
    addEventListener('mouseup', e => { if (e.button === 0) this.useHeld = false; });
    addEventListener('mousemove', e => { if (!this.active || this.touch) return; if (this.locked || this.free) { const m = v => clamp(v, -260, 260); this.dx += m(e.movementX || 0); this.dy += m(e.movementY || 0); } if (this.free) { const u = e.clientX / innerWidth; this.edge = u < .07 ? -(1 - u / .07) : u > .93 ? (u - .93) / .07 : 0; } });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (this.locked) { this.free = false; this.lockedOnce = true; } else if (was && this.active && !this.releasing) this.onPause(); this.releasing = false; });
    document.addEventListener('pointerlockerror', () => this.fallback()); this.initTouch();
  }
  fallback() { if (this.touch || this.locked) return; this.free = true; document.body.classList.add('freelook'); }
  lock() { if (this.touch || this.debug) return; try { const p = this.c.requestPointerLock?.(); if (!this.c.requestPointerLock) return this.fallback(); p?.catch?.(() => { if (!this.lockedOnce) this.fallback(); else setTimeout(() => { if (this.active && !this.locked) this.c.requestPointerLock()?.catch?.(() => this.fallback()); }, 1300); }); } catch { this.fallback(); } }
  release() { this.k = {}; this.useHeld = false; this.edge = 0; this.move.x = this.move.y = 0; if (this.locked) { this.releasing = true; document.exitPointerLock(); } }
  initTouch() {
    const on = () => { if (this.touch) return; this.touch = true; document.body.classList.add('touch'); }; addEventListener('touchstart', on, { passive: true, once: true }); if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) on();
    let st = null, lk = null; const pad = $('tpad'), nub = $('nub'), root = $('tlook');
    const start = e => { if (!this.active) return; for (const t of e.changedTouches) { if (t.clientX < innerWidth * .42 && !st) { st = { id: t.identifier, x: t.clientX, y: t.clientY }; pad.style.left = t.clientX + 'px'; pad.style.top = t.clientY + 'px'; pad.classList.add('on'); } else if (!lk) lk = { id: t.identifier, x: t.clientX, y: t.clientY, t: performance.now(), d: 0 }; } e.preventDefault(); };
    const mv = e => { for (const t of e.changedTouches) { if (st?.id === t.identifier) { const x = clamp((t.clientX - st.x) / 52, -1.3, 1.3), y = clamp((t.clientY - st.y) / 52, -1.3, 1.3), l = Math.hypot(x, y); this.move.x = l > .18 ? x : 0; this.move.y = l > .18 ? -y : 0; this.k.run = l > 1.12; nub.style.transform = `translate(${x * 40}px,${y * 40}px)`; } else if (lk?.id === t.identifier) { const dx = t.clientX - lk.x, dy = t.clientY - lk.y; this.dx += dx * 2.5; this.dy += dy * 2.2; lk.d += Math.abs(dx) + Math.abs(dy); lk.x = t.clientX; lk.y = t.clientY; } } e.preventDefault(); };
    const end = e => { for (const t of e.changedTouches) { if (st?.id === t.identifier) { st = null; this.move.x = this.move.y = 0; this.k.run = false; pad.classList.remove('on'); nub.style.transform = ''; } if (lk?.id === t.identifier) { lk = null; } } };
    root.addEventListener('touchstart', start, { passive: false }); root.addEventListener('touchmove', mv, { passive: false }); root.addEventListener('touchend', end); root.addEventListener('touchcancel', end);
    for (const [id, a] of [['tuse', 'use'], ['tmon', 'mon'], ['tch', 'ch'], ['tcr', 'crouch'], ['ttorch', 'torch']]) { const b = $(id); b.addEventListener('touchstart', e => { e.preventDefault(); if (!this.active) return; this.hit.add(a); if (a === 'use') this.useHeld = true; }, { passive: false }); b.addEventListener('touchend', e => { e.preventDefault(); if (a === 'use') this.useHeld = false; }); } $('tpause').addEventListener('click', () => this.onPause());
  }
  take(a) { const h = this.hit.has(a); this.hit.delete(a); return h; }
  axis() { if (this.touch && (this.move.x || this.move.y)) return [this.move.x, this.move.y]; return [(this.k.r ? 1 : 0) - (this.k.l ? 1 : 0), (this.k.f ? 1 : 0) - (this.k.b ? 1 : 0)]; }
  look(dt) { const s = .0021 * this.sens, x = this.dx * s + this.edge * 2.4 * dt * this.sens, y = this.dy * s; this.dx = this.dy = 0; return [x, y * (this.invert ? -1 : 1)]; }
}
