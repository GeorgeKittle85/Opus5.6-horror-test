// The handheld baby monitor. Its screen is a live render from cameras in the house.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mesh, smin, cap, egg } from './sdf.js';
import { damp, clamp, lerp } from './util.js';
import { label } from './textures.js';

const HASH = 'float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}';
export class Monitor {
  constructor(gfx) {
    this.gfx = gfx; this.g = new THREE.Group(); this.g.visible = false; gfx.cam.add(this.g); this.raised = 0; this.up = false; this.has = false; this.level = 0; this.noise = .07; this.osd = ''; this.ch = 0; this.tick = 0; this.sway = new THREE.Vector2(); this.dead = false; this.fps = 14;
    this.rt = new THREE.WebGLRenderTarget(gfx.low ? 256 : 352, gfx.low ? 192 : 264, { type: THREE.HalfFloatType }); this.cam = new THREE.PerspectiveCamera(78, 4 / 3, .05, 40); this.cam.layers.enable(1);
    const plastic = new THREE.MeshStandardMaterial({ color: 0x9a958a, roughness: .5 }), dark = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: .3 }), add = (geo, m, x, y, z, p = this.g) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.receiveShadow = false; p.add(q); return q; };
    add(new RoundedBoxGeometry(.168, .235, .034, 4, .014), plastic, 0, -.02, -.018); add(new RoundedBoxGeometry(.15, .117, .008, 3, .004), dark, 0, .028, .0005); add(new THREE.CylinderGeometry(.005, .007, .15, 8), dark, .062, .16, -.02); add(new THREE.SphereGeometry(.008, 8, 8), dark, .062, .236, -.02);
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(.05, .003, .002), dark, -.035, -.062 - i * .009, .0005); for (const [x, y] of [[.03, -.07], [.055, -.07], [.0425, -.092]]) add(new THREE.CylinderGeometry(.008, .008, .006, 14).rotateX(Math.PI / 2), dark, x, y, .001);
    this.leds = Array.from({ length: 6 }, (_, i) => { const m = new THREE.MeshBasicMaterial({ color: 0x0a120a }); add(new THREE.BoxGeometry(.013, .005, .002), m, -.0475 + i * .019, -.045, .001); return m; });
    this.text = label(352, 264, () => {}); this.u = { f: { value: this.rt.texture }, o: { value: this.text }, t: { value: 0 }, n: { value: .1 }, on: { value: 1 }, roll: { value: 0 }, tear: { value: 0 }, mix: { value: 1 }, web: { value: null }, wm: { value: 0 }, gain: { value: 1 }, gh: { value: 0 } };
    const sm = this.screenMat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: Monitor.FRAG }); this.screen = add(new THREE.PlaneGeometry(.136, .102), sm, 0, .029, .0052);
    // Her hand. Yours.
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }), hand = mesh((x, y, z) => { let d = egg(x, y, z, -.025, -.05, -.062, .05, .05, .02); d = smin(d, cap(x, y, z, -.03, -.09, -.06, -.075, -.3, -.05, .028, .034), .04); d = smin(d, cap(x, y, z, -.06, -.06, -.05, -.088, -.03, -.018, .0145, .0125), .02); d = smin(d, cap(x, y, z, -.088, -.03, -.018, -.074, -.004, .01, .0125, .0105), .008); for (let i = 0; i < 4; i++) { const Y = -.028 - i * .0215; d = smin(d, cap(x, y, z, .015, Y, -.056, .074, Y + .006, -.05, .0125, .0115), .012); d = smin(d, cap(x, y, z, .074, Y + .006, -.05, .092, Y + .008, -.016, .0112, .009), .006); } return d; }, [-.14, -.32, -.1], [.12, .03, .035], .0055, (x, y, z, a, b, c, ao) => [.5 * ao, .36 * ao * ao + .02, .3 * ao * ao + .015]); add(hand, skin, 0, 0, 0);
    this.g.traverse(o => { o.castShadow = false; o.layers.set(2); }); this.setOsd('CAM 1', 'NURSERY');
  }
  static FRAG = `varying vec2 v;uniform sampler2D f,o,web;uniform float t,n,on,roll,tear,mix,wm,gain,gh;${HASH}
    void main(){vec2 q=v;q.y=fract(q.y+roll);float ln=floor(q.y*132.);q.x+=(h(vec2(ln,floor(t*18.)))-.5)*(.006+tear*.25*step(.6,h(vec2(floor(q.y*9.),floor(t*9.)))));
    float l;if(wm>.5){vec3 c=texture2D(web,vec2(1.-q.x,q.y)).rgb;l=dot(c,vec3(.4,.45,.15));l=pow(l,.75)*1.1*(1.-gh*.35);vec2 gq=(q-vec2(-.17,.02))*vec2(1.16,1.1);if(gq.x>0.&&gq.x<1.&&gq.y>0.&&gq.y<1.){vec3 e=texture2D(f,gq).rgb;float gl=dot(e,vec3(.35,.45,.2));float m=smoothstep(.0,.18,gq.x)*smoothstep(1.,.82,gq.x)*smoothstep(0.,.25,gq.y);l=mix_(l,gl/(gl+.34)*1.02,clamp(gl*7.,0.,1.)*gh*m);}}else{vec3 c=texture2D(f,q).rgb*1.35;l=dot(c,vec3(.35,.45,.2));l=l/(l+.42)*1.38;}
    l*=gain;vec2 px=floor(q*vec2(176.,132.));float s=h(px+floor(t*24.)*1.7);l=mix_(l,s,clamp(n,0.,1.));l+=(s-.5)*.075;l*=.84+.16*sin(q.y*132.*6.2832);l*=1.-.55*dot(v-.5,v-.5)*2.2;l+=.02;
    vec3 k=vec3(.42,1.,.6)*l*1.05+vec3(.0,.02,.01);vec4 tx=texture2D(o,v);k=k*(1.-tx.a*.75)+tx.rgb*tx.a*.95;float bz=smoothstep(.0,.02,min(min(v.x,1.-v.x),min(v.y,1.-v.y)));gl_FragColor=vec4(k*bz*on*.62,1.);}`.replace('void main', 'float mix_(float a,float b,float k){return a+(b-a)*k;}\n    void main');
  setOsd(a, b = '', c = '') { const k = a + b + c; if (k === this.osd) return; this.osd = k; this.lines = [a, b, c]; this.drawOsd(); }
  drawOsd() { const [a, b, c] = this.lines; this.text.redraw((g, w, h) => { g.clearRect(0, 0, w, h); g.font = '30px VT323,"Courier New",monospace'; g.textBaseline = 'top'; g.fillStyle = '#d8ffe4'; g.fillText(a, 16, 10); g.fillText(b, 16, 36); g.textAlign = 'right'; g.fillText(this.time || '3:07 AM', w - 16, h - 40); g.textAlign = 'left'; g.fillStyle = this.blink ? '#ff5a48' : '#d8ffe4'; if (this.blink) { g.beginPath(); g.arc(w - 26, 25, 7, 0, 7); g.fill(); } if (c) { g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = '38px VT323,"Courier New",monospace'; c.split('\n').forEach((s, i) => g.fillText(s, w / 2, h / 2 - 20 + i * 34)); g.textAlign = 'left'; } }); }
  // Final scene only, and only with permission given on the title screen: the picture never leaves the page.
  useCam(video) { this.webTex = new THREE.VideoTexture(video); this.webTex.colorSpace = THREE.SRGBColorSpace; this.u.web.value = this.webTex; this.u.wm.value = 1; }
  endCam() { this.u.wm.value = 0; this.u.gh.value = 0; this.webTex?.dispose(); this.webTex = null; this.u.web.value = null; }
  give(v) { this.has = v; this.g.visible = v; }
  update(dt, look, bob) {
    if (!this.has) return; this.raised = damp(this.raised, this.up ? 1 : 0, 9, dt); const k = this.raised, asp = this.gfx.asp, nar = clamp((1.5 - asp) / .9); // portrait phones need it further away
    this.sway.x = damp(this.sway.x, clamp(look.x * .6, -.05, .05), 8, dt); this.sway.y = damp(this.sway.y, clamp(look.y * .6, -.05, .05), 8, dt);
    this.g.position.set(lerp(-.225 + nar * .115, 0, k) + this.sway.x + bob.x * .5, lerp(-.215, -.026 + nar * .02, k) + this.sway.y + bob.y * .35, lerp(-.42, -.158 - nar * .2, k)); this.g.rotation.set(lerp(-.38, 0, k), lerp(.5 - nar * .2, 0, k), lerp(.1, 0, k));
    this.u.t.value = (this.u.t.value + dt) % 61; this.blinkT = (this.blinkT || 0) + dt; if (this.blinkT > .6) { this.blinkT = 0; this.blink = !this.blink; this.drawOsd(); }
    this.leds.forEach((m, i) => { const on = !this.dead && this.level * 6 > i + .3 * Math.random(); m.color.setHex(on ? (i > 3 ? 0xff3018 : i > 2 ? 0xffb020 : 0x30ff70) : 0x0a120a); }); this.u.on.value = this.dead ? 0 : 1; this.u.n.value = damp(this.u.n.value, this.noise, 14, dt);
  }
  // Renders the feed at a handful of frames per second; cheap, and it looks right.
  feed(dt, setup, done) {
    if (!this.has || this.dead) return; this.tick += dt; const f = this.up ? this.fps : 5; if (this.tick < 1 / f) return; this.tick = 0; const G = this.gfx, r = G.r;
    const on = setup(this.cam); if (on === false) { return; } const s = [G.hemi.intensity, G.ir.intensity, G.torch.intensity, G.fill.intensity, G.scene.fog.density], ip = G.ir.position.clone();
    G.hemi.intensity = .12; this.cam.updateMatrixWorld(true); G.ir.position.setFromMatrixPosition(this.cam.matrixWorld); G.ir.intensity = 7.5; G.torch.intensity *= .12; G.fill.intensity = 0; G.scene.fog.density = .1;
    const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.render(G.scene, this.cam); r.setRenderTarget(null); r.shadowMap.autoUpdate = au;
    [G.hemi.intensity, G.ir.intensity, G.torch.intensity, G.fill.intensity, G.scene.fog.density] = s; G.ir.position.copy(ip); done?.();
  }
}
