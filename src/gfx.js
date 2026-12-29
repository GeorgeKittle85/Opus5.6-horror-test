import * as THREE from 'three';
import { clamp, damp, lerp } from './util.js';
import { avatar } from './avatar.js';

const QUAD = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const HASH = 'float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}';

export class Gfx {
  constructor(canvas, opts = {}) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0); this.scene.fog = new THREE.FogExp2(0x020203, .055);
    this.cam = new THREE.PerspectiveCamera(72, 1, .04, 60); this.cam.rotation.order = 'YXZ'; this.scene.add(this.cam);
    this.low = !!opts.low; this.scale = this.low ? .75 : 1; this.auto = true; this.ft = 16; this.t = 0; this.fixed = opts.scale;
    this.hemi = new THREE.HemisphereLight(0x5a6a80, 0x1a120c, 1); this.scene.add(this.hemi); this.ambient = .05; this.flash = 0;
    // The torch: the only light the player owns.
    const s = this.torch = new THREE.SpotLight(0xfff0d8, 0, 28, .66, .7, 1.2); s.castShadow = true; s.shadow.mapSize.set(this.low ? 512 : 1024, this.low ? 512 : 1024); s.shadow.camera.near = .12; s.shadow.camera.far = 24; s.shadow.bias = -.0006; s.shadow.normalBias = .012; s.shadow.radius = 3; this.scene.add(s, s.target); s.map = this.cookie();
    // A constant pool of room lights with cached shadow maps, so shaders never recompile mid-scare.
    this.pool = Array.from({ length: this.low ? 2 : 3 }, () => { const p = new THREE.PointLight(0xffffff, 0, 8, 1.5); p.castShadow = true; p.shadow.mapSize.set(512, 512); p.shadow.bias = -.004; p.shadow.normalBias = .02; p.shadow.camera.near = .06; p.shadow.radius = 2; p.shadow.autoUpdate = false; this.scene.add(p); return p; });
    this.fill = new THREE.PointLight(0x9fffc0, 0, 2.2, 1.6); this.scene.add(this.fill);                          // monitor glow
    this.ir = new THREE.PointLight(0xffffff, 0, 14, 1.0); this.scene.add(this.ir);                               // feed infrared, scare light
    const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = rt(4, 4, { depthBuffer: true, samples: this.low ? 0 : 4 }); this.b1 = rt(4, 4); this.b2 = rt(4, 4);
    this.qs = new THREE.Scene(); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs.add(this.quad);
    const sm = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: QUAD, fragmentShader: f, depthTest: false, depthWrite: false });
    this.bright = sm({ s: { value: null }, d: { value: new THREE.Vector2() } }, 'varying vec2 v;uniform sampler2D s;uniform vec2 d;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i%2)-.5,float(i/2)-.5)*2.;c+=min(texture2D(s,v+o*d).rgb,vec3(12.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.55,1.6,l),1.);}');
    this.blur = sm({ s: { value: null }, d: { value: new THREE.Vector2() } }, 'varying vec2 v;uniform sampler2D s;uniform vec2 d;void main(){vec3 c=texture2D(s,v).rgb*.1784;c+=(texture2D(s,v+d*1.45).rgb+texture2D(s,v-d*1.45).rgb)*.2659;c+=(texture2D(s,v+d*3.38).rgb+texture2D(s,v-d*3.38).rgb)*.1218;c+=(texture2D(s,v+d*5.3).rgb+texture2D(s,v-d*5.3).rgb)*.0231;gl_FragColor=vec4(c,1.);}');
    this.u = { s: { value: null }, b: { value: null }, t: { value: 0 }, asp: { value: 1 }, grain: { value: .075 }, ab: { value: .0016 }, fade: { value: 1 }, red: { value: 0 }, glitch: { value: 0 }, sat: { value: .82 }, expo: { value: 1.15 }, vig: { value: 1 }, lid: { value: 0 }, pulse: { value: 0 }, white: { value: 0 }, nv: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } };
    this.post = sm(this.u, `varying vec2 v;uniform sampler2D s,b;uniform float t,asp,grain,ab,fade,red,glitch,sat,expo,vig,lid,pulse,white,nv;uniform vec2 res;${HASH}
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec2 p=v-.5;float r2=dot(p,p);vec2 q=.5+p*(1.-.055+.11*r2-pulse*.03*(1.-r2*2.));
        float ln=floor(v.y*90.);float g=step(1.-glitch*.55,h(vec2(ln,floor(t*24.))))*glitch;q.x+=(h(vec2(ln,floor(t*24.)+7.))-.5)*.16*g;
        vec2 o=p*(ab+pulse*.012+glitch*.012)*(1.+r2*6.);
        vec3 c=vec3(texture2D(s,q+o).r,texture2D(s,q).g,texture2D(s,q-o).b);c+=texture2D(b,q).rgb*.75;
        c*=expo;c=aces(c);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,sat);c=mix(c,c*vec3(1.05,.99,.9)+vec3(.0,.0006,.0014)*(1.-l),.8);
        c*=mix(1.,smoothstep(1.05,.18,length(p*vec2(mix(1.,asp,.35),1.))*1.25),vig);
        c=pow(max(c,0.),vec3(1./2.2));vec2 px=floor(v*res);float n=h(px+fract(t*7.13)*513.)-.5;c+=n*grain*(1.25-l)*1.1;
        if(nv>.5){float L=dot(c,vec3(.35,.45,.2))*1.25;vec2 bx=floor(v*vec2(420.*asp*.62,420.*.62));L+=(h(bx+floor(t*24.)*1.7)-.5)*.16;L*=.86+.14*sin(v.y*420.*3.14159);L*=1.-smoothstep(.985,1.,sin(v.y*3.-t*.9))*.25;c=vec3(.40,1.,.60)*L+vec3(.0,.018,.01);}
        c=mix(c,vec3(h(px*.5+t)*.55),glitch*.32);c=mix(c,vec3(l*1.6+.12,0.,0.),red*.75);c+=white;
        float e=abs(p.y)*2.;c*=1.-smoothstep(1.-lid-.12,1.-lid+.02,e+lid*.02*abs(p.x));gl_FragColor=vec4(c*fade,1.);}`);
    this.dust(); this.resize();
  }
  cookie() { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); const q = g.createRadialGradient(128, 128, 4, 128, 128, 126); q.addColorStop(0, '#fff'); q.addColorStop(.18, '#f8f0e2'); q.addColorStop(.36, '#a89f90'); q.addColorStop(.42, '#b5ab9b'); q.addColorStop(.62, '#7d756a'); q.addColorStop(.85, '#4a443c'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(0,0,0,.13)'; g.lineWidth = 5; for (const r of [36, 78, 101]) { g.beginPath(); g.ellipse(130, 126, r, r * .96, .4, 0, 7); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  dust() {
    const n = this.low ? 160 : 420, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([Math.random() * 6, Math.random() * 3, Math.random() * 6], i * 3); s[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('sd', new THREE.BufferAttribute(s, 1));
    this.du = { t: { value: 0 }, c: { value: new THREE.Vector3() }, lp: { value: new THREE.Vector3() }, ld: { value: new THREE.Vector3(0, 0, -1) }, k: { value: 0 }, h: { value: 900 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.du, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float sd;uniform float t,h;uniform vec3 c,lp,ld;varying float a;void main(){vec3 p=position+vec3(sin(t*.11+sd*40.)*.4,-t*.02*(.4+sd)+sin(t*.23+sd*9.)*.1,cos(t*.09+sd*30.)*.4);vec3 b=vec3(6.,3.,6.);p=mod(p-c+b*.5,b)-b*.5+c;vec3 d=p-lp;float l=length(d);a=smoothstep(.86,.985,dot(d/l,ld))*smoothstep(.25,.9,l)/(1.+l*l*.35)*(.35+sd*.65);vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=clamp((.0016+sd*.0026)*h/max(-q.z,.1),1.,7.);}', fragmentShader: 'varying float a;uniform float k;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.93,.8)*a*k*smoothstep(.5,.1,d),1.);}' });
    this.motes = new THREE.Points(g, m); this.motes.frustumCulled = false; this.motes.layers.set(2); this.cam.layers.enable(2); this.scene.add(this.motes);
  }
  resize() {
    const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight), dpr = Math.min(devicePixelRatio || 1, 1.5), cap = this.low ? 900 : 1600; let s = dpr * this.scale; s = Math.min(s, cap / Math.max(w, 1) * (this.scale + .0001)); if (this.fixed) s = this.fixed;
    this.r.setPixelRatio(1); this.r.setSize(Math.max(2, w * Math.min(dpr, 1.25) | 0), Math.max(2, h * Math.min(dpr, 1.25) | 0), false); const W = Math.max(2, w * s | 0), H = Math.max(2, h * s | 0);
    this.main.setSize(W, H); this.b1.setSize(W >> 2 || 1, H >> 2 || 1); this.b2.setSize(W >> 2 || 1, H >> 2 || 1); this.cam.aspect = w / h; this.asp = w / h; this.u.asp.value = w / h; this.u.res.value.set(W, H); this.du.h.value = H; this.cam.updateProjectionMatrix();
  }
  // Drop internal resolution when frames run long; raise it again when there is room.
  adapt(ms) {
    if (!this.auto || this.fixed) return; this.ft = lerp(this.ft, Math.min(ms, 100), .04); this.cool = (this.cool || 0) - ms; if (this.cool > 0) return;
    if (this.ft > 23 && this.scale > .45) { this.scale = Math.max(.45, this.scale * .85); this.cool = 1800; this.ft = 17; this.resize(); } else if (this.ft < 12.5 && this.scale < (this.low ? .8 : 1)) { this.scale = Math.min(this.low ? .8 : 1, this.scale * 1.08); this.cool = 5000; this.resize(); }
  }
  // Give the nearest lit lamps the pooled lights. Shadow maps refresh only when something moved.
  lights(lamps, eye, dt, dirty, mover) {
    const on = []; for (const l of lamps) {
      l.level = damp(l.level, l.on ? 1 : 0, l.on ? 18 : 26, dt); let k = l.level; if (l.flick && this.calm) k *= 1 - l.flick * .3; else if (l.flick) { const n = Math.sin(this.t * 37 + l.pos.x) * Math.sin(this.t * 23.7 + l.pos.z) + Math.sin(this.t * 61); k *= n > 1.1 - l.flick * 2.1 ? .12 + .3 * Math.random() : 1 - l.flick * .15 * Math.random(); }
      l.out = k; for (const m of l.mats) m.emissiveIntensity = k * 1.9; if (k > .004 && l.zone.on) on.push([l, l.pos.distanceTo(eye) / (l.power > 10 ? 4 : 1)]);
    }
    on.sort((a, b) => a[1] - b[1]); const want = on.slice(0, this.pool.length).map(o => o[0]);
    for (const p of this.pool) if (p.lamp && !want.includes(p.lamp)) { p.lamp = null; p.intensity = 0; }
    for (const l of want) { let p = this.pool.find(q => q.lamp === l); if (!p) { p = this.pool.find(q => !q.lamp); p.lamp = l; p.position.copy(l.pos); p.color.copy(l.color); p.distance = l.dist; p.shadow.camera.far = l.dist; p.shadow.camera.updateProjectionMatrix(); p.shadow.needsUpdate = true; } p.intensity = l.power * l.out; if (dirty || mover && Math.hypot(mover.x - l.pos.x, mover.z - l.pos.z) < l.dist * .75 && Math.abs(mover.y + 1.5 - l.pos.y) < 2.4) p.shadow.needsUpdate = true; }
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  render(dt) {
    this.t += dt; const u = this.u, r = this.r; u.t.value = this.t % 97; this.du.t.value = this.t; this.du.c.value.copy(this.cam.position); this.cam.getWorldPosition(this.du.lp.value); this.torch.target.getWorldPosition(this.du.ld.value).sub(this.torch.position).normalize(); this.du.lp.value.copy(this.torch.position); this.du.k.value = Math.min(1, this.torch.intensity / 16) * .5;
    this.hemi.intensity = this.ambient + this.flash; r.info.reset(); r.setRenderTarget(this.main); r.render(this.scene, this.cam);
    const d = [1 / this.main.width, 1 / this.main.height]; this.bright.uniforms.s.value = this.main.texture; this.bright.uniforms.d.value.set(...d); this.pass(this.bright, this.b1);
    for (const k of [1, 1.6]) { this.blur.uniforms.s.value = this.b1.texture; this.blur.uniforms.d.value.set(k / this.b1.width, 0); this.pass(this.blur, this.b2); this.blur.uniforms.s.value = this.b2.texture; this.blur.uniforms.d.value.set(0, k / this.b1.height); this.pass(this.blur, this.b1); }
    u.s.value = this.main.texture; u.b.value = this.b1.texture; this.pass(this.post, null);
  }
  // Family photographs, shot in-engine: [as you remember them, as they are].
  portraits(it, wrapGeo, wrapMat) {
    const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(26, .72, .1, 20), k = new THREE.SpotLight(0xffe8c8, 26, 0, .6, .8), a = avatar('nora'); k.position.set(1.1, 2.3, 2.3); k.target.position.set(0, 1.4, 0); s.add(k, k.target, new THREE.HemisphereLight(0x8a8070, 0x20160e, 1.0), a);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ color: 0x4a4034 })); wall.position.set(0, 1.5, -1.1); s.add(wall); const w = new THREE.Mesh(wrapGeo, wrapMat); w.scale.setScalar(.92); w.rotation.set(-.5, Math.PI / 2 - .2, 0, 'YXZ'); w.position.set(.02, 1.05, .32); s.add(w); const par = it.root.parent; s.add(it.root); const vis = it.root.visible; it.root.visible = true;
    const mat = new THREE.ShaderMaterial({ uniforms: { s: { value: null }, sd: { value: 0 }, bad: { value: 0 }, fc: { value: new THREE.Vector2() } }, vertexShader: QUAD, depthTest: false, fragmentShader: `varying vec2 v;uniform sampler2D s;uniform float sd,bad;uniform vec2 fc;${HASH} void main(){vec2 q=v;float f=distance((v-fc)*vec2(.72,1.),vec2(0.));q.x+=bad*smoothstep(.1,.02,f)*(sin(v.y*160.)*.03);vec3 c=texture2D(s,q).rgb;c=c/(c+.55)*1.35;float l=dot(c,vec3(.35,.5,.15));l=smoothstep(-.04,.95,l);l*=smoothstep(.85,.3,length((v-.5)*vec2(.9,1.)));l+=(h(floor(v*vec2(190.,264.))+sd)-.5)*.09;l+=smoothstep(.985,1.,h(floor(v*vec2(6.,90.))+sd))*.12;vec3 k=mix(vec3(.05,.03,.02),vec3(.78,.66,.47),l);k=mix(k,vec3(.02,.01,.01),bad*step(.55,h(floor(v*vec2(34.,120.)*vec2(1.,.12)+sd)))*smoothstep(.09,.05,f)*.9);gl_FragColor=vec4(k,1.);}` });
    const tmp = new THREE.WebGLRenderTarget(256, 356, { type: THREE.HalfFloatType, samples: 4 }), out = [];
    const shots = [[0, 1.42, 2.6, 0, 1.33], [.5, 1.5, 2.3, .05, 1.38], [-.6, 1.4, 3.3, 0, 1.2], [.1, 1.35, 4.3, 0, 1.05]];
    shots.forEach(([x, y, z, lx, ly], i) => out.push([0, 1].map(bad => {
      c.position.set(x, y, z); c.lookAt(lx, ly, 0); a.rotation.y = [.12, -.25, .3, 0][i]; w.visible = !bad || i === 1; it.root.visible = !!bad;
      if (bad) { it.setEyes(false); it.pose(i === 2 ? 'loom' : 'tall', true); it.root.position.set([.3, -.34, .05, .62][i], [-.1, -.02, -.25, -.05][i], [-.5, -.42, -.75, -.3][i]); it.root.rotation.y = [-.1, .25, 0, -.25][i]; it.t.jaw = it.p.jaw = i === 3 ? .5 : 0; it.stepRate = 0; it.update(.01); it.stepRate = 13; }
      s.updateMatrixWorld(true); this.r.setRenderTarget(tmp); this.r.setClearColor(0, 1); this.r.render(s, c); const fin = new THREE.WebGLRenderTarget(256, 356, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const hp = new THREE.Vector3(0, 1.55, .08).applyMatrix4(a.matrixWorld).project(c); mat.uniforms.fc.value.set(hp.x * .5 + .5, hp.y * .5 + .5); mat.uniforms.s.value = tmp.texture; mat.uniforms.sd.value = i * 7 + bad; mat.uniforms.bad.value = bad && i !== 1 ? 1 : 0; this.pass(mat, fin); return fin.texture;
    }))); tmp.dispose(); this.r.setRenderTarget(null); (par || this.scene).add(it.root); it.root.visible = vis; it.root.position.set(0, -50, 0); it.pose('stand', true); it.t.jaw = it.p.jaw = 0; return out;
  }
}
