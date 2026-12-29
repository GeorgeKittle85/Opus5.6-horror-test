import * as THREE from 'three';
import { Creature } from '../../src/creature.js';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(1500, 900); document.body.append(r.domElement);
r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
const t0 = performance.now(), c = new Creature(); window.sculptMs = performance.now() - t0;
const s = new THREE.Scene(), L = new THREE.SpotLight(0xfff0dc, 60, 0, .6, .7); L.castShadow = true; s.add(L, L.target, new THREE.HemisphereLight(0x445566, 0x110a08, .5), c.root);
const fl = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x443a33 })); fl.receiveShadow = true; s.add(fl);
const cam = new THREE.PerspectiveCamera(38, 500 / 450, .05, 50); r.autoClear = false; r.setScissorTest(true);
const shots = [['stand', 0, .0, [0, 1.3, 3.6], [0, 1.1, 0]], ['stand', 0, .0, [2.6, 1.5, 2], [0, 1.1, 0]], ['stand', .0, 1, [.05, 1.75, 1.45], 'h'], ['stand', 1.0, 1, [.1, 1.7, 1.35], 'h'], ['crawl', .5, 1, [1.3, .8, 2.7], [0, .5, .2]], ['stand', 1.05, 0, [.5, 1.6, 1.25], 'h']];
shots.forEach(([pose, jaw, eyes, cp, look], i) => {
  c.setEyes(!!eyes); c.pose(pose, true); c.p.jaw = c.t.jaw = jaw; c.speed = pose === 'crawl' ? 1 : 0; c.gait = .15; c.stepRate = 0; c.update(.001); c.solve();
  cam.position.set(...cp); cam.lookAt(look === 'h' ? c.headPos() : new THREE.Vector3(...look)); L.intensity = look === 'h' ? 5 : 34; L.position.set(cp[0] + .5, cp[1] + .35, cp[2] + .6); L.target.position.copy(look === 'h' ? c.headPos() : new THREE.Vector3(...look));
  const x = i % 3 * 500, y = 450 - (i / 3 | 0) * 450; r.setViewport(x, y, 500, 450); r.setScissor(x, y, 500, 450); r.clear(); r.render(s, cam);
}); window.done = true;
