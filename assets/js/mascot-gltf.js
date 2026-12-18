/*
  Avatado mascot: GLB renderer (loaded only when config.mascot.model is set).

  - One WebGL renderer for the whole page; its canvas moves to whichever mascot stage is most in view.
    Other stages show the poster image meanwhile.
  - Expression channels from the controller drive the model's real morph targets (auto-matched to ARKit-style
    names, or mapped by config.mascot.morphMap) and head / eye bones when present.
  - Renders only while the controller ticks (it stops when the stage is off screen or the tab is hidden).
  - Device pixel ratio is capped and lowered automatically when frames get slow.
*/
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const LIBS = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/';

// Controller channel -> candidate morph names (normalised: lower case, letters and digits only).
const AUTO = {
  smile: ['mouthsmileleft', 'mouthsmileright', 'mouthsmilel', 'mouthsmiler', 'mouthsmile', 'smile'],
  blinkL: ['eyeblinkleft', 'eyeblinkl', 'blinkleft', 'blinkl'],
  blinkR: ['eyeblinkright', 'eyeblinkr', 'blinkright', 'blinkr'],
  eyeWide: ['eyewideleft', 'eyewideright', 'eyewidel', 'eyewider', 'eyewide'],
  browRaise: ['browinnerup', 'browouterupleft', 'browouterupright', 'browouterupl', 'browouterupr', 'browup', 'browsup'],
  browLower: ['browdownleft', 'browdownright', 'browdownl', 'browdownr', 'browdown', 'frown'],
  mouthOpen: ['jawopen', 'mouthopen'],
  cheek: ['cheeksquintleft', 'cheeksquintright', 'cheeksquintl', 'cheeksquintr', 'cheekraise']
};
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

export async function upgrade(performers, cfg) {
  const targets = performers.filter((p) => p.fullStage);
  if (!targets.length) return;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);
  let dprCap = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dprCap);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xfff4e0, 1.6); key.position.set(1.5, 2.5, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xe8f0c8, 0.8); rim.position.set(-2, 1.5, -1.5); scene.add(rim);

  const cam = cfg.camera || {};
  const camera = new THREE.PerspectiveCamera(cam.fov || 28, 1, 0.01, 100);
  camera.position.fromArray(cam.position || [0, 0.15, 3.2]);
  const lookTarget = new THREE.Vector3().fromArray(cam.target || [0, 0.05, 0]);
  camera.lookAt(lookTarget);

  // ---- load
  const loader = new GLTFLoader();
  const draco = new DRACOLoader(); draco.setDecoderPath(LIBS + 'draco/gltf/'); loader.setDRACOLoader(draco);
  const ktx2 = new KTX2Loader(); ktx2.setTranscoderPath(LIBS + 'basis/'); ktx2.detectSupport(renderer); loader.setKTX2Loader(ktx2);
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(cfg.model);
  const root = new THREE.Group();
  const model = gltf.scene;
  root.add(model);
  scene.add(root);

  // Frame: feet on y = 0, height ~1.6 units, centred.
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const s = 1.6 / (size.y || 1);
  model.scale.setScalar(s);
  const box2 = new THREE.Box3().setFromObject(model);
  const c2 = box2.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(c2.x, box2.min.y, c2.z));
  root.position.y = -0.8;

  // ---- morphs
  const map = cfg.morphMap || {};
  const morphs = []; // { mesh, idx: { channel: [i, ...] } }
  let faceMesh = null;
  model.traverse((o) => {
    if (!o.isMesh || !o.morphTargetDictionary) return;
    const dict = o.morphTargetDictionary, byNorm = {};
    Object.keys(dict).forEach((k) => { byNorm[norm(k)] = dict[k]; });
    const idx = {};
    Object.keys(AUTO).forEach((ch) => {
      const names = map[ch] ? [].concat(map[ch]).map(norm) : AUTO[ch];
      const found = names.map((n) => byNorm[n]).filter((v) => v !== undefined);
      if (found.length) idx[ch] = found;
    });
    if (Object.keys(idx).length) { morphs.push({ mesh: o, idx }); if (!faceMesh) faceMesh = o; }
  });
  if (window.console) console.info('[avatado] 3D mascot: morph channels', morphs.map((m) => Object.keys(m.idx)));

  // ---- bones
  let head = null, eyeL = null, eyeR = null;
  model.traverse((o) => {
    if (!o.isBone && o.type !== 'Bone' && !o.isObject3D) return;
    const n = norm(o.name);
    if (!head && /^(head|headjnt|headbone|mixamorighead|cc_base_head|bip01head)$/.test(n)) head = o;
    if (!eyeL && /(lefteye|eyeleft|eyel$|leye|eye_l)/.test(n)) eyeL = o;
    if (!eyeR && /(righteye|eyeright|eyer$|reye|eye_r)/.test(n)) eyeR = o;
  });
  const rest = new Map();
  [head, eyeL, eyeR].forEach((b) => { if (b) rest.set(b, b.quaternion.clone()); });
  const q = new THREE.Quaternion(), e = new THREE.Euler();

  // ---- landmarks (vertex indices on the face mesh -> screen points)
  const lmCfg = cfg.landmarks || [];
  const v3 = new THREE.Vector3();

  // ---- one canvas, many stages
  const views = [];
  let active = null;
  function activate(view) {
    if (active === view) return;
    if (active) active.stage.classList.remove('is-3d-active');
    active = view;
    view.host.appendChild(canvas);
    view.host.appendChild(view.lmSvg);
    view.stage.classList.add('is-3d-active');
    resize();
  }
  function resize() {
    if (!active) return;
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  let slow = 0, lastT = performance.now();
  function apply(ch, idle, view) {
    if (view !== active) return;
    morphs.forEach(({ mesh, idx }) => {
      const inf = mesh.morphTargetInfluences;
      const set = (c, v) => { (idx[c] || []).forEach((i) => { inf[i] = THREE.MathUtils.clamp(v, 0, 1); }); };
      set('smile', ch.smile); set('eyeWide', ch.eyeWide); set('browRaise', ch.browRaise);
      set('browLower', ch.browLower); set('mouthOpen', ch.mouthOpen); set('cheek', Math.max(ch.cheek, ch.smile * 0.5));
      if (idx.blinkL) set('blinkL', Math.max(ch.blink, ch.blinkL)); if (idx.blinkR) set('blinkR', Math.max(ch.blink, ch.blinkR));
    });
    const tilt = THREE.MathUtils.degToRad(ch.tilt);
    if (head) {
      e.set(-ch.lookY * 0.18, ch.lookX * 0.32, -tilt);
      head.quaternion.copy(rest.get(head)).multiply(q.setFromEuler(e));
    } else {
      root.rotation.set(-ch.lookY * 0.08, ch.lookX * 0.25, -tilt * 0.8);
    }
    [eyeL, eyeR].forEach((b) => {
      if (!b) return;
      e.set(ch.lookY * 0.3, ch.lookX * 0.45, 0);
      b.quaternion.copy(rest.get(b)).multiply(q.setFromEuler(e));
    });
    root.scale.set(1 - 0.02 * ch.squash, 1 + 0.04 * ch.squash + idle.breath * 0.006, 1 - 0.02 * ch.squash);
    renderer.render(scene, camera);

    // landmarks follow the deformed face
    if (faceMesh && lmCfg.length && idle.track > 0.01) {
      const r = canvas.getBoundingClientRect(), hr = view.host.getBoundingClientRect();
      let html = '';
      lmCfg.forEach((lm) => {
        faceMesh.getVertexPosition(lm.vertex, v3);
        if (faceMesh.isSkinnedMesh) faceMesh.applyBoneTransform(lm.vertex, v3);
        v3.applyMatrix4(faceMesh.matrixWorld).project(camera);
        const x = (v3.x * 0.5 + 0.5) * r.width + r.left - hr.left, y = (-v3.y * 0.5 + 0.5) * r.height + r.top - hr.top;
        html += `<circle class="pf-track-pt" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`;
      });
      view.lmSvg.innerHTML = html;
    }
    view.lmSvg.style.setProperty('--track', idle.track.toFixed(3));

    // adaptive quality: drop the pixel ratio if frames stay slow
    const t = performance.now(), dt = t - lastT; lastT = t;
    if (dt > 26 && dt < 200) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 40 && dprCap > 1) { dprCap = Math.max(1, dprCap - 0.25); renderer.setPixelRatio(dprCap); resize(); slow = 0; }
  }

  targets.forEach((p) => {
    const host = p.stage.querySelector('.pf-host') || p.stage;
    const lmSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    lmSvg.setAttribute('class', 'pf-landmarks');
    lmSvg.setAttribute('aria-hidden', 'true');
    const view = {
      stage: p.stage, host, lmSvg, kind: 'gltf',
      apply: (ch, idle) => apply(ch, idle, view),
      eyeScreen: () => {
        const r = host.getBoundingClientRect();
        if (!r.width) return null;
        if (head && view === active) {
          head.getWorldPosition(v3).project(camera);
          const cr = canvas.getBoundingClientRect();
          return { x: cr.left + (v3.x * 0.5 + 0.5) * cr.width, y: cr.top + (-v3.y * 0.5 + 0.5) * cr.height, w: r.width };
        }
        return { x: r.left + r.width / 2, y: r.top + r.height * 0.3, w: r.width };
      },
      destroy: () => {}
    };
    views.push(view);
    p.useRenderer(view);
  });

  // The most visible stage owns the canvas.
  const ratios = new Map();
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => ratios.set(en.target, en.intersectionRatio));
    let best = null, bestR = 0;
    views.forEach((v) => { const r = ratios.get(v.stage) || 0; if (r > bestR) { bestR = r; best = v; } });
    if (best) activate(best);
  }, { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });
  views.forEach((v) => io.observe(v.stage));
  activate(views[0]);

  document.addEventListener('visibilitychange', () => { if (document.hidden) renderer.setAnimationLoop(null); });
}
