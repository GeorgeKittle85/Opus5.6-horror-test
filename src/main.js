import { Game } from './game.js';
import { story } from './story.js';
import VOICES from 'voices';

const $ = id => document.getElementById(id), hash = location.hash;
const debug = /debug/.test(hash);
function fatal(t) { $('load').classList.remove('on'); $('fatal').textContent = t; $('fatal').classList.add('on'); }

async function boot() {
  const canvas = $('c'); const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; let G;
  try { G = new Game(canvas, { low: touch || /low/.test(hash), debug, scale: debug ? .5 : 0 }); } catch (e) { console.error(e); return fatal('This game needs WebGL 2. Turn on hardware acceleration in your browser settings, or try a different browser.'); }
  G.story = story; window.NF = debug ? G : undefined; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); G.state = 'load'; fatal('The graphics driver reset. Reload the page to continue. Your night is saved.'); });
  try { await document.fonts?.load('20px VT323'); } catch {} try { await G.load(VOICES, p => { $('bar').style.width = Math.round(p * 100) + '%'; }); } catch (e) { console.error(e); return fatal('Something went wrong while loading. Reload the page to try again.'); }
  addEventListener('resize', () => G.gfx.resize()); new ResizeObserver(() => G.gfx.resize()).observe(document.documentElement);

  const screens = ['menu', 'settings', 'calib', 'pause']; let back = 'menu', started = false, breath = null;
  const open = id => { for (const s of screens) $(s).classList.toggle('on', s === id); document.body.classList.toggle('ui', !!id); if (id) { const b = $(id).querySelector('button:not([hidden])'); if (!G.input.touch) b?.focus({ preventScroll: true }); } };
  const wake = () => { G.snd.init(); G.snd.resume(); };
  const nights = { 1: ['n2', 'Night two'], 2: ['n3', 'Night three'], 3: ['n3b', 'The basement'], 4: ['n3x', 'The last one stops crying'] };
  G.toMenu = after => { G.input.active = false; G.input.release(); G.state = 'menu'; G.dying = false; G.chasing = false; G.off = null; G.reset(); G.ui.show('hud', false); G.zones('up'); const N = G.R.nur; G.cine = { pos: N.cam.clone(), yaw: 0, pitch: 0, roll: 0, lx: 0, ly: 0 }; const d = N.look.clone().sub(N.cam); G.cine.yaw = Math.atan2(-d.x, -d.z); G.cine.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); G.nv = 1; G.baseFov = 62; G.nora.visible = false; N.wriggle = .35; N.mobile.userData.sp = .35; if (G.save.done) { N.bundle.visible = false; N.lump.visible = true; } $('tag').textContent = G.save.done ? "She's getting so big." : 'She only cries when you leave.'; const c = nights[G.save.best]; $('cont').hidden = !c; if (c) $('cont').textContent = 'Continue: ' + c[1]; G.fade(1, 1.6); open('menu'); if (started) { G.snd.bed('drone', .16, 3); G.snd.play('static', { loop: true, vol: .05, bus: 'amb' }); G.snd.play('musicbox', { loop: true, vol: .1, rate: .8, bus: 'amb', fadeIn: 5 }); }
    G.run(function* () { while (true) { yield 22 + Math.random() * 14; G.showIt(N.crib.x - .1, 1.05, N.crib.z - .85, 0, 'tall'); G.it.lookAt = N.cam; G.it.lookAmt = 1; let q = 0; while (q < 1) { q += (yield) / 9; G.it.root.position.y = 1.05 + Math.min(1, q * 1.4) * 1.05; } yield 1.2; G.glitch(.6, .3); G.hideIt(); } }()); };
  const begin = id => { wake(); breath?.stop(.2); breath = null; started = true; open(null); G.input.active = true; G.input.hit.clear(); G.input.lock(); G.off = null; G.go(id); };
  const pause = () => { if (G.state !== 'play' || G.noPause) return; G.state = 'pause'; G.input.active = false; G.input.release(); G.snd.suspend(); back = 'pause'; open('pause'); };
  const resume = () => { if (G.state !== 'pause') return; open(null); G.input.hit.clear(); G.input.dx = G.input.dy = 0; G.state = 'play'; G.input.active = true; G.input.lock(); G.snd.resume(); G.last = 0; };
  G.input.onPause = pause; G.go2 = begin;
  $('new').onclick = () => { wake(); started = true; breath ??= G.snd.play('breath', { loop: true, vol: .075, bus: 'ui' }); open('calib'); };
  $('ready').onclick = () => begin('n1'); $('cont').onclick = () => begin(nights[G.save.best][0]); $('resume').onclick = resume; $('quit').onclick = () => { G.snd.resume(); G.toMenu(); };
  $('restart').onclick = () => { const cp = G.checkpoint || 'n1'; resume(); G.go(cp); }; $('toset').onclick = () => { back = 'menu'; open('settings'); }; $('toset2').onclick = () => { back = 'pause'; open('settings'); }; $('setback').onclick = () => open(back); $('note').addEventListener('click', () => { if (G.ui.noteOpen) G.input.hit.add('use'); });
  addEventListener('keydown', e => { if (e.code !== 'Escape' || e.repeat) return; if ($('settings').classList.contains('on')) open(back); else if ($('calib').classList.contains('on')) { breath?.stop(.1); breath = null; open('menu'); } });
  for (const [id, k, f] of [['vol', 'vol', v => v / 100], ['vol2', 'vol', v => v / 100], ['sc', 'scare', v => v / 100], ['sens', 'sens', v => v / 100], ['br', 'bright', v => v / 100]]) { const e = $(id); const sync = () => { e.value = Math.round(G.set[k] * 100); }; sync(); e.oninput = () => { G.set[k] = f(+e.value); G.applySettings(); for (const o of ['vol', 'vol2']) $(o).value = Math.round(G.set.vol * 100); }; }
  for (const [id, k] of [['calm', 'calm'], ['inv', 'invert']]) { $(id).checked = G.set[k]; $(id).onchange = () => { G.set[k] = $(id).checked; G.applySettings(); }; }
  // Microphone and camera are off unless switched on here, and stay inside this page.
  const pol = document.permissionsPolicy || document.featurePolicy, can = f => !!navigator.mediaDevices?.getUserMedia && (!pol?.allowsFeature || pol.allowsFeature(f)); $('immerse').hidden = !can('microphone') && !can('camera'); $('noimm').hidden = !$('immerse').hidden; $('microw').hidden = !can('microphone'); $('camrow').hidden = !can('camera');
  $('mic').onchange = async () => { if ($('mic').checked) { try { await G.ears.start(); $('mics').textContent = 'It is listening.'; } catch { $('mic').checked = false; $('mics').textContent = 'Your browser said no. She will have to rely on your footsteps.'; } } else { G.ears.stop(); $('mics').textContent = 'In the basement, sounds in your real room will draw it to you.'; } };
  $('cam').onchange = async () => { if ($('cam').checked) { try { const st = await navigator.mediaDevices.getUserMedia({ video: { width: 640, facingMode: 'user' } }), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = st; await v.play(); G.webcam = v; $('cams').textContent = 'Camera on.'; } catch { $('cam').checked = false; $('cams').textContent = 'Your browser said no. Probably wise.'; } } else { G.webcam?.srcObject.getTracks().forEach(t => t.stop()); G.webcam = null; $('cams').textContent = 'Used once. You will know when.'; } };
  setInterval(() => { const d = new Date(); $('clk').textContent = `3:07:${String(d.getSeconds()).padStart(2, '0')} AM`; }, 1000);
  $('load').classList.remove('on'); G.toMenu(); requestAnimationFrame(t => G.frame(t)); window.READY = true;
}
boot();
