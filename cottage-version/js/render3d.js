'use strict';
/* 3D view of the game. Reads the state in sim.js and never changes it.
   Game pixels map to world units at 40:1; game y becomes world z. */

const U = 40, wx = x => (x - W / 2) / U, wz = y => (y - H / 2) / U;
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
const stressColor = s => s >= TUNE.bowAt ? '#ef4b4b' : s >= TUNE.wiggleAt ? '#f7b32b' : '#5cb85c';
const PITCH = 56 * Math.PI / 180; // camera tilt: 90 is straight down
const YAW = 0 * Math.PI / 180;   // camera turn: 0 is straight on, larger is more of a corner view

const stageEl = document.getElementById('stage');
const canvas = document.getElementById('c'), labels = document.getElementById('labels'), ctx = labels.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#93a96b');
const camera = new THREE.PerspectiveCamera(28, 1, 1, 200);

scene.add(new THREE.HemisphereLight('#fff3dc', '#a58c6c', 1.5));
const sun = new THREE.DirectionalLight('#ffe9c4', 2.1);
sun.position.set(-9, 20, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 14, bottom: -14, near: 1, far: 50 });
sun.shadow.normalBias = 0.04;
scene.add(sun);

/* ---------- Building blocks ---------- */
const matCache = {};
// Flat, three-step shading plus dark outlines gives the hand-inked storybook look.
const STEPS = new THREE.DataTexture(new Uint8Array([150, 212, 255]), 3, 1, THREE.RedFormat);
STEPS.needsUpdate = true;
const toon = o => new THREE.MeshToonMaterial({ gradientMap: STEPS, ...o });
const mat = c => matCache[c] ||= toon({ color: c });
const INK = new THREE.MeshBasicMaterial({ color: '#3d2717', side: THREE.BackSide });
INK.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec3 inkN = normal;
    #ifdef USE_INSTANCING
      inkN = mat3(instanceMatrix) * inkN;
    #endif
    mvPosition.xyz += normalize(normalMatrix * inkN) * 0.03;
    gl_Position = projectionMatrix * mvPosition;`);
};
let inked = true;
const GEO = {
  ball: new THREE.SphereGeometry(1, 18, 13),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 20),
  cone: new THREE.ConeGeometry(1, 1, 16),
  ring: new THREE.TorusGeometry(1, 0.16, 8, 24),
};
function part(parent, geo, color, pos, scale = 1, rot) {
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color) : color);
  m.position.set(...pos);
  if (Array.isArray(scale)) m.scale.set(...scale); else m.scale.setScalar(scale);
  if (rot) m.rotation.set(...rot);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  const small = Array.isArray(scale) ? Math.max(...scale) < 0.08 : scale < 0.08;
  if (inked && !small) m.add(new THREE.Mesh(geo, INK));
  return m;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g;
}
// A box with soft edges, centered on its origin.
function softBox(w, h, d, r = 0.05) {
  r = Math.min(r, w / 2.2, h / 2.2, d / 2.2);
  const a = w / 2 - r, b = h / 2 - r, s = new THREE.Shape();
  s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 3 });
  g.translate(0, 0, r - d / 2);
  return g;
}
const box = (parent, color, w, h, d, pos, r) => part(parent, softBox(w, h, d, r), color, pos);
function paint(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const HEART = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9); s.bezierCurveTo(-1.6, 0.2, -0.9, 1.3, 0, 0.5); s.bezierCurveTo(0.9, 1.3, 1.6, 0.2, 0, -0.9);
  return new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false });
})();

/* ---------- Characters: all face +z when yaw is 0 ---------- */
const DARK = '#2b2622';
function buildPerson(k) {
  const root = group(scene), body = group(root), w = k.wide || 1;
  const feet = [-1, 1].map(s => part(body, GEO.ball, '#6b4428', [s * 0.15 * w, 0.09, 0.04], [0.14, 0.1, 0.2]));
  part(body, GEO.ball, k.shirt, [0, 0.46, 0], [0.36 * w, 0.4, 0.31 * w]);
  part(body, GEO.ball, k.apron || '#f6f0e3', [0, 0.38, 0.05 * w], [0.29 * w, 0.33, 0.295 * w]);
  part(body, softBox(0.2, 0.12, 0.05, 0.02), k.apron ? '#8a5c36' : '#ddd3bf', [0, 0.36, 0.345 * w]);
  const head = group(body, 0, 1.08, 0);
  part(head, GEO.ball, k.skin, [0, 0, 0], [0.4, 0.37, 0.37]);
  part(head, GEO.ball, k.hair, [0, 0.09, -0.07], [0.425, 0.36, 0.38]);
  if (k.long) for (const s of [-1, 1]) part(head, GEO.ball, k.hair, [s * 0.31, -0.17, -0.06], [0.14, 0.32, 0.2]);
  for (const s of [-1, 1]) {
    part(head, GEO.ball, '#ffffff', [s * 0.14, 0.01, 0.325], [0.075, 0.09, 0.035]);
    part(head, GEO.ball, DARK, [s * 0.13, 0.005, 0.352], [0.046, 0.066, 0.025]);
    part(head, softBox(0.15, 0.035, 0.04, 0.012), k.beard || k.hair, [s * 0.15, 0.13, 0.345], 1, [0, 0, s * -0.12]);
    if (k.elf) part(head, GEO.cone, k.skin, [s * 0.5, 0.05, -0.02], [0.085, 0.34, 0.05], [0, 0, s * -1.15]);
    else part(head, GEO.ball, k.skin, [s * 0.4, -0.02, 0], 0.09);
    if (k.horns) part(head, GEO.cone, '#5a2430', [s * 0.21, 0.42, 0.06], [0.08, 0.3, 0.08], [0.1, 0, s * -0.35]);
    if (!k.beard) part(head, GEO.ball, k.horns ? '#a52b35' : '#f09a86', [s * 0.24, -0.1, 0.28], [0.055, 0.032, 0.03]);
  }
  part(head, GEO.ball, k.skin, [0, -0.05, 0.38], k.beard ? 0.085 : 0.055);
  if (k.beard) {
    part(head, GEO.ball, k.beard, [0, -0.26, 0.17], [0.33, 0.24, 0.2]);
    part(head, GEO.ball, k.beard, [0, -0.43, 0.23], [0.21, 0.2, 0.14]);
    for (const s of [-1, 1]) part(head, GEO.ball, k.beard, [s * 0.1, -0.135, 0.36], [0.12, 0.05, 0.06], [0, 0, s * -0.25]);
  } else part(head, GEO.ball, '#8c3b34', [0, -0.17, 0.335], [0.06, 0.025, 0.02]);
  if (k.cap) {
    part(head, GEO.ball, k.cap, [0, 0.23, -0.1], [0.44, 0.27, 0.4]);
    part(head, GEO.ring, k.cap, [0, 0.2, -0.07], [0.39, 0.36, 0.42], [Math.PI / 2 - 0.28, 0, 0]);
    part(head, GEO.ball, '#f2cf62', [0, 0.37, 0.22], [0.075, 0.075, 0.04]);
  }
  const hands = [-1, 1].map(s => part(body, GEO.ball, k.skin, [s * 0.44 * w, 0.5, 0.08], 0.12));
  const bowl = group(body, 0, 0.62, 0.5);
  part(bowl, GEO.cyl, '#3f6d9e', [0, 0, 0], [0.26, 0.16, 0.26]);
  part(bowl, GEO.ball, '#7f4a25', [0, 0.08, 0], [0.22, 0.1, 0.22]);
  const stars = group(root, 0, 1.75, 0);
  for (let i = 0; i < 3; i++) part(stars, GEO.ball, '#ffd84d', [Math.cos(i * 2.1) * 0.38, 0, Math.sin(i * 2.1) * 0.38], 0.08);
  bowl.visible = stars.visible = false;
  root.scale.setScalar(k.size || 1.18);
  return { root, body, head, feet, hands, bowl, stars, walk: 0, yaw: 0, throwT: 0, px: null };
}
const PLAYER_LOOKS = [
  { skin: '#eab68c', hair: '#a94a22', beard: '#c4592a', shirt: '#46688c', apron: '#7a4f2e', cap: '#3f6d9e', wide: 1.14 },
  { skin: '#f8d3ad', hair: '#edc45a', long: true, elf: true, shirt: '#5f9a4c', cap: '#3f6d9e' },
];
const PLAYER_COLORS = ['#3d8fe0', '#58b947'];
const OWNER_LOOKS = [
  { skin: '#efc7a2', hair: '#e8e2d6', beard: '#efeae0', shirt: '#5c8d4a', cap: '#3f6d9e', wide: 1.1 },
  { skin: '#c8404a', hair: '#3b2140', long: true, horns: true, shirt: '#5d4a86' },
  { skin: '#c08a5c', hair: '#4a2c1c', shirt: '#b0503c' },
];

const LOOKS = {
  husky:   { size: 1.42, coat: '#71839a', under: '#ffffff', leg: '#ffffff', long: 0.48, eye: '#3aa0e0', collar: '#d2553f' },
  beagle:  { size: 1.26, coat: '#c97b3d', under: '#fff6e6', leg: '#fff6e6', long: 0.52, eye: DARK, collar: '#2f8f8b' },
  terrier: { size: 1.14, coat: '#ecd9a6', under: '#fff4d6', leg: '#ecd9a6', long: 0.4, eye: DARK, collar: '#7a5cc2' },
};
function buildDog(id) {
  const k = LOOKS[id], root = group(scene), body = group(root), L = k.long;
  root.scale.setScalar(k.size);
  const torso = group(body, 0, 0.44, 0);
  part(torso, GEO.ball, k.coat, [0, 0, 0], [0.27, 0.26, L]);
  part(torso, GEO.ball, k.under, [0, -0.06, 0.1], [0.24, 0.23, L * 0.86]);
  if (id === 'beagle') part(torso, GEO.ball, '#3b2f2a', [0, 0.06, -0.06], [0.265, 0.23, L * 0.68]);
  part(torso, GEO.ring, k.collar, [0, 0.13, L * 0.7], [0.21, 0.21, 0.3], [-0.5, 0, 0]);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => {
    const g = group(body, s * 0.15, 0.34, f * L * 0.62);
    part(g, GEO.cyl, k.leg, [0, -0.15, 0], [0.075, 0.3, 0.075]);
    part(g, GEO.ball, k.leg, [0, -0.28, 0.03], [0.09, 0.065, 0.12]);
    return g;
  });
  const head = group(body, 0, 0.78, L * 0.86);
  part(head, GEO.ball, k.coat, [0, 0, 0], [0.31, 0.28, 0.28]);
  part(head, GEO.ball, k.under, [0, -0.07, 0.1], [0.26, 0.19, 0.22]);
  part(head, GEO.ball, k.under, [0, -0.09, 0.27], [0.15, 0.12, 0.18]);
  part(head, GEO.ball, DARK, [0, -0.03, 0.44], [0.065, 0.05, 0.045]);
  for (const s of [-1, 1]) {
    part(head, GEO.ball, '#ffffff', [s * 0.125, 0.06, 0.235], [0.065, 0.075, 0.04]);
    part(head, GEO.ball, k.eye, [s * 0.12, 0.06, 0.265], [0.042, 0.052, 0.025]);
  }
  const jaw = group(head, 0, -0.17, 0.2);
  part(jaw, GEO.ball, k.under, [0, 0, 0.06], [0.1, 0.045, 0.14]);
  const tongue = part(jaw, GEO.ball, '#f2788f', [0.03, -0.02, 0.2], [0.055, 0.02, 0.13], [0.4, 0, 0]);
  const ears = [-1, 1].map(s => {
    const g = group(head, s * 0.2, 0.18, -0.02);
    if (id === 'husky') {
      part(g, GEO.cone, k.coat, [0, 0.13, 0], [0.11, 0.3, 0.08]);
      part(g, GEO.cone, '#f6c9c0', [0, 0.11, 0.045], [0.06, 0.2, 0.045]);
    } else if (id === 'beagle') part(g, GEO.ball, '#9a5527', [s * 0.11, -0.18, 0], [0.06, 0.24, 0.13], [0, 0, s * 0.2]);
    else { part(g, GEO.cone, '#c9a964', [0, 0.07, 0], [0.09, 0.18, 0.06]); part(g, GEO.ball, '#c9a964', [0, 0.13, 0.05], [0.07, 0.05, 0.07]); }
    return g;
  });
  if (id === 'husky') part(head, GEO.ball, '#ffffff', [0, 0.12, 0.215], [0.045, 0.13, 0.06]);
  if (id === 'terrier') for (const [x, y, z] of [[-0.1, -0.2, 0.3], [0, -0.23, 0.33], [0.1, -0.2, 0.3], [-0.13, 0.16, 0.2], [0.13, 0.16, 0.2], [0, 0.25, 0.08]])
    part(head, GEO.ball, '#fff4d6', [x, y, z], [0.08, 0.075, 0.07]);
  const tail = group(body, 0, 0.56, -L * 0.88);
  if (id === 'husky') {
    part(tail, GEO.ball, k.coat, [0, 0.14, -0.05], [0.11, 0.2, 0.12]);
    part(tail, GEO.ball, '#ffffff', [0, 0.29, 0.03], [0.1, 0.11, 0.13]);
  } else {
    part(tail, GEO.cyl, k.coat, [0, 0.14, -0.05], [0.045, 0.3, 0.045], [-0.3, 0, 0]);
    part(tail, GEO.ball, k.under, [0, 0.29, -0.1], [0.06, 0.09, 0.06]);
  }
  return { root, body, torso, legs, head, jaw, tongue, ears, tail, walk: 0, yaw: Math.PI / 2, bark: 0, lastBark: 0, px: null, leave: 0, grow: 0, dust: 0, bow: 0, sit: 0 };
}

/* ---------- The clinic: a timber-framed cottage ---------- */
const WOOD = '#a8713f', WOOD_DARK = '#7d5230', WOOD_LIGHT = '#c99359', WHITE = '#f6f0e3', PLASTER = '#efe6d4';
const doorViews = [];
let binMat, ball;
const noise = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

function bone(parent, x, y, z, s = 1, turn = 0, color = '#f7ecd2') {
  const g = group(parent, x, y, z); g.scale.setScalar(s); g.rotation.y = turn;
  part(g, GEO.cyl, color, [0, 0, 0], [0.06, 0.3, 0.06], [0, 0, Math.PI / 2]);
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) part(g, GEO.ball, color, [a * 0.17, 0, b * 0.06], 0.08);
  return g;
}
function sack(x, y, s = 1, turn = 0) {
  const g = group(scene, wx(x), 0, wz(y)); g.scale.setScalar(s); g.rotation.y = turn;
  part(g, softBox(0.72, 0.85, 0.42, 0.14), '#cda36a', [0, 0.42, 0]);
  part(g, softBox(0.6, 0.14, 0.3, 0.05), '#b98c55', [0, 0.88, 0]);
  part(g, GEO.ball, WOOD_DARK, [0, 0.38, 0.215], [0.11, 0.09, 0.02]);
  for (const a of [-0.13, -0.045, 0.045, 0.13]) part(g, GEO.ball, WOOD_DARK, [a, 0.53 - Math.abs(a) * 0.4, 0.215], [0.036, 0.045, 0.02]);
}
function crate(x, y, fill, turn = 0) {
  const g = group(scene, wx(x), 0, wz(y)); g.rotation.y = turn;
  box(g, '#6b4527', 1.15, 0.5, 0.85, [0, 0.27, 0]);
  for (const s of [-1, 1]) for (const h of [0.15, 0.42]) {
    box(g, WOOD_LIGHT, 1.3, 0.22, 0.08, [0, h, s * 0.45], 0.02); box(g, WOOD_LIGHT, 0.08, 0.22, 0.9, [s * 0.62, h, 0], 0.02);
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, WOOD, 0.13, 0.62, 0.13, [a * 0.61, 0.31, b * 0.45], 0.02);
  for (let i = 0; i < 6; i++) {
    const px = -0.36 + (i % 3) * 0.36, pz = i < 3 ? -0.18 : 0.18;
    if (fill === 'bones') bone(g, px, 0.62 + noise(i) * 0.08, pz, 1, noise(i + 5) * 3);
    else part(g, GEO.ball, ['#4b8fd0', '#e0637c', '#ee9b3b', '#5cb074', '#b565b8', '#4b8fd0'][i], [px, 0.6, pz], 0.19);
  }
}
function barrel(x, y, s = 1) {
  const g = group(scene, wx(x), 0, wz(y)); g.scale.setScalar(s);
  part(g, GEO.ball, WOOD, [0, 0.5, 0], [0.5, 0.78, 0.5]);
  part(g, GEO.cyl, WOOD_LIGHT, [0, 1.02, 0], [0.4, 0.1, 0.4]);
  part(g, GEO.cyl, WOOD_DARK, [0, 1.06, 0], [0.33, 0.06, 0.33]);
  for (const h of [0.25, 0.78]) part(g, GEO.ring, '#5d6670', [0, h, 0], [0.46, 0.46, 0.5], [Math.PI / 2, 0, 0]);
}
function hangingPlant(x, y, up) {
  const g = group(scene, wx(x), up, wz(y));
  part(g, GEO.cyl, WOOD_DARK, [0, 0.42, 0], [0.018, 0.7, 0.018]);
  part(g, GEO.ball, '#b5673c', [0, 0, 0], [0.2, 0.17, 0.2]);
  for (let i = 0; i < 9; i++) part(g, GEO.ball, i % 2 ? '#5f9a4c' : '#79b05a',
    [Math.cos(i * 0.7) * 0.24, 0.13 - (i % 3) * 0.12, Math.sin(i * 0.7) * 0.2], [0.13, 0.11, 0.12]);
}
function lantern(x, y, up) {
  const g = group(scene, wx(x), up, wz(y));
  box(g, '#4a4038', 0.3, 0.06, 0.3, [0, 0.24, 0], 0.02); box(g, '#4a4038', 0.3, 0.06, 0.3, [0, -0.2, 0], 0.02);
  part(g, GEO.cone, '#4a4038', [0, 0.36, 0], [0.15, 0.2, 0.15]);
  part(g, softBox(0.21, 0.38, 0.21), new THREE.MeshBasicMaterial({ color: '#ffd673' }), [0, 0.02, 0]);
  const l = new THREE.PointLight('#ffb35a', 2.2, 5, 1.6); l.position.set(0, 0, 0.5); g.add(l);
}
function dogHouse(r) {
  const g = group(scene, wx(r.x + r.w / 2), 0, wz(r.y + r.h / 2)), w = r.w / U, d = r.h / U;
  box(g, WHITE, w * 0.86, 0.62, d * 0.86, [0, 0.31, 0], 0.03);
  part(g, softBox(w * 0.6, w * 0.6, d * 0.84, 0.02), WHITE, [0, 0.6, 0], 1, [0, 0, Math.PI / 4]);
  part(g, GEO.cyl, '#4b3524', [0, 0.32, d * 0.43], [0.24, 0.04, 0.24], [Math.PI / 2, 0, 0]);
  box(g, '#4b3524', 0.48, 0.32, 0.05, [0, 0.17, d * 0.43], 0.01);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) // shingle boards
    part(g, softBox(0.36, 0.07, d * 1.04, 0.025), i % 2 ? WOOD : WOOD_LIGHT, [s * (0.12 + i * 0.235), 1.08 - i * 0.215, 0], 1, [0, 0, -s * 0.72]);
}

// Joins everything that never moves into one mesh per material, so the GPU has far less to juggle.
function mergeScenery(moving) {
  scene.updateMatrixWorld(true);
  const sets = new Map(), old = [];
  const visit = n => {
    if (moving.has(n)) return;
    if (n.isMesh) {
      const key = `${n.material.uuid}|${n.castShadow}|${n.receiveShadow}`;
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key).push(n); old.push(n);
    }
    n.children.forEach(visit);
  };
  scene.children.forEach(visit);
  const merged = [...sets.values()].map(list => {
    const geos = list.map(n => (n.geometry.index ? n.geometry.toNonIndexed() : n.geometry.clone()).applyMatrix4(n.matrixWorld)), out = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const all = new Float32Array(geos.reduce((t, g) => t + g.attributes[name].array.length, 0));
      let at = 0;
      for (const g of geos) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
      out.setAttribute(name, new THREE.BufferAttribute(all, size));
    }
    const m = new THREE.Mesh(out, list[0].material);
    m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow;
    return m;
  });
  old.forEach(n => n.removeFromParent());
  scene.add(...merged);
}

(function buildWorld() {
  const flat = (w, d, x, y, z, material) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m);
  };
  flat(140, 140, 0, -0.06, 0, mat('#93a96b'));
  flat(12, 3.8, wx(0) - 6, -0.04, 0, mat('#c4a06c'));

  // Draws a patch of floorboards, in game coordinates.
  const planks = (c, X, Y, w, h, tones, wide, along, seed) => {
    c.save(); c.beginPath(); c.rect(X, Y, w, h); c.clip();
    const across = along ? h : w, run = along ? w : h;
    for (let r = 0, a = 0; a < across; r++, a += wide) {
      let p = -noise(seed + r) * 90;
      for (let k = 0; p < run; k++) {
        const len = 75 + noise(seed + r * 7 + k) * 70, id = seed + r * 13 + k * 3;
        const [x, y, pw, ph] = along ? [X + p, Y + a, len, wide] : [X + a, Y + p, wide, len];
        c.fillStyle = tones[Math.floor(noise(id) * tones.length)]; c.fillRect(x, y, pw, ph);
        c.strokeStyle = 'rgba(110,70,32,.22)'; c.lineWidth = 0.8;
        for (let q = 1; q < 4; q++) { // grain
          const o = wide * (q / 4 + (noise(id + q) - 0.5) * 0.14), s = len * noise(id + q * 5) * 0.4, e = s + len * 0.45;
          c.beginPath(); if (along) { c.moveTo(x + s, y + o); c.lineTo(x + e, y + o); } else { c.moveTo(x + o, y + s); c.lineTo(x + o, y + e); } c.stroke();
        }
        c.strokeStyle = 'rgba(92,56,26,.75)'; c.lineWidth = 1.3; c.strokeRect(x, y, pw, ph);
        c.fillStyle = 'rgba(80,48,22,.7)';
        for (const f of [0.25, 0.75]) { c.beginPath(); c.arc(along ? x + 4 : x + wide * f, along ? y + wide * f : y + 4, 0.9, 0, 7); c.fill(); }
        p += len;
      }
    }
    c.restore();
  };
  const tiles = (c, X, Y, w, h) => {
    c.save(); c.beginPath(); c.rect(X, Y, w, h); c.clip();
    const s = 25.6;
    for (let i = 0; i * s < w; i++) for (let j = 0; j * s < h; j++) {
      const x = X + i * s, y = Y + j * s;
      c.fillStyle = (i + j) % 2 ? '#dedacf' : '#d3cfc3'; c.fillRect(x, y, s, s);
      c.strokeStyle = 'rgba(140,142,140,.55)'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(x + s / 2, y + 4); c.lineTo(x + s - 4, y + s / 2); c.lineTo(x + s / 2, y + s - 4); c.lineTo(x + 4, y + s / 2); c.closePath(); c.stroke();
      c.beginPath(); c.arc(x + s / 2, y + s / 2, 3, 0, 7); c.stroke();
      c.strokeStyle = 'rgba(118,114,104,.8)'; c.strokeRect(x, y, s, s);
    }
    c.restore();
  };
  const floor = paint(1920, 1200, c => {
    c.scale(2, 2);
    planks(c, 0, 185, 620, 230, ['#c08a52', '#c99459', '#b98149', '#cd9b62'], 23, true, 1);
    for (let i = 0; i < 6; i++) {
      const x = (i % 3) * 205, y = i < 3 ? 0 : 415;
      if (i < 3) planks(c, x, y, 205, 185, ['#d6ab74', '#dcb480', '#cfa169', '#e0ba88'], 20.5, false, 40 + i * 31);
      else tiles(c, x, y, 205, 185);
      c.fillStyle = i < 3 ? 'rgba(255,246,226,.72)' : 'rgba(92,110,128,.5)'; c.font = '900 50px ui-rounded, system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i + 1, x + 102, y + 95);
      // Straw spilling out of the dog house
      const s = HOUSES[i], sx = s.x + s.w / 2, sy = s.y + s.h + 8;
      for (let k = 0; k < 70; k++) {
        const a = noise(k + i * 90) * 6.28, r = Math.sqrt(noise(k * 3 + i)) * 30;
        c.strokeStyle = ['#e8c35c', '#d8ae45', '#f1d47c'][k % 3]; c.lineWidth = 1.7;
        const px = sx + Math.cos(a) * r, py = sy + Math.sin(a) * r * 0.55, t = noise(k * 7) * 3.1;
        c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(t) * 9, py + Math.sin(t) * 9); c.stroke();
      }
    }
    // Yard: brushed grass, a dirt patch and wildflowers
    c.fillStyle = '#9fb869'; c.fillRect(620, 0, 340, 600);
    for (let i = 0; i < 900; i++) {
      const x = 622 + noise(i) * 336, y = noise(i + 2000) * 600;
      c.strokeStyle = ['#8ba657', '#b3c97c', '#94ae5f'][i % 3]; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + (noise(i * 3) - 0.5) * 5, y - 7); c.stroke();
    }
    for (const [x, y, rx, ry, col] of [[860, 495, 66, 44, '#c4a06c'], [866, 498, 40, 24, '#ae8853'], [655, 300, 42, 34, '#c4a06c']]) {
      c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0.15, 0, 7); c.fill();
    }
    for (let i = 0; i < 46; i++) {
      c.fillStyle = ['#fff8e8', '#f2d16b', '#e9a2ac'][i % 3];
      c.beginPath(); c.arc(638 + noise(i + 50) * 306, 20 + noise(i + 400) * 560, 2.4, 0, 7); c.fill();
    }
    // Woven rug at the front door
    c.fillStyle = '#3f6d9e'; c.fillRect(MAT.x, MAT.y, MAT.w, MAT.h);
    c.strokeStyle = '#f0dfb8'; c.lineWidth = 3.5; c.strokeRect(MAT.x + 7, MAT.y + 7, MAT.w - 14, MAT.h - 14);
    c.fillStyle = '#f0dfb8'; c.beginPath(); c.ellipse(49, 308, 14, 11, 0, 0, 7); c.fill();
    for (const [x, y] of [[33, 294], [43, 285], [55, 285], [65, 294]]) { c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.fill(); }
  });
  flat(W / U, H / U, 0, 0, 0, toon({ map: floor }));

  /* Walls */
  const block = (x, y, w, h, lo, hi, color, over = 0) => box(scene, color, w / U + over, hi - lo, h / U + over, [wx(x + w / 2), (lo + hi) / 2, wz(y + h / 2)], 0.025);
  const post = (x, y, tall, wide = 0.4) => {
    box(scene, WOOD, wide, tall, wide, [wx(x), tall / 2, wz(y)], 0.04);
    box(scene, WOOD_LIGHT, wide + 0.1, 0.12, wide + 0.1, [wx(x), tall, wz(y)], 0.04);
  };
  const low = (x, y, w, h, tall) => { block(x, y, w, h, 0, tall, PLASTER); block(x, y, w, h, tall, tall + 0.16, WOOD, 0.1); };

  // Back wall
  const boards = paint(1024, 128, c => {
    c.fillStyle = PLASTER; c.fillRect(0, 0, 1024, 128); c.strokeStyle = 'rgba(150,130,100,.6)'; c.lineWidth = 2.5;
    for (let x = 0; x < 1024; x += 21) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 128); c.stroke(); }
  });
  const TOP = 1.95;
  block(-4, -4, 629, 14, 0, TOP, PLASTER); block(-6, -6, 633, 18, TOP, TOP + 0.24, WOOD);
  const siding = (x0, x1, lo, hi) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) / U, hi - lo), toon({ map: boards }));
    m.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = (x0 + v * (x1 - x0)) / 620; });
    m.position.set(wx((x0 + x1) / 2), (lo + hi) / 2, wz(10.6)); m.receiveShadow = true; scene.add(m);
  };
  siding(10, 610, 0, TOP);
  for (const x of [3, 205, 410, 618]) post(x, 4, 2.5, 0.44);
  for (const x of [205, 410]) for (const s of [-1, 1]) // diagonal braces
    part(scene, softBox(0.7, 0.15, 0.16, 0.03), WOOD, [wx(x) + s * 0.4, 1.68, wz(13)], 1, [0, 0, s * -0.8]);

  // Sign
  const sign = paint(1024, 220, c => {
    c.fillStyle = '#b57d47'; c.fillRect(0, 0, 1024, 220);
    c.strokeStyle = 'rgba(92,56,26,.6)'; c.lineWidth = 4;
    for (const y of [73, 147]) { c.beginPath(); c.moveTo(0, y); c.lineTo(1024, y); c.stroke(); }
    c.font = '900 138px ui-rounded, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 22; c.lineJoin = 'round'; c.strokeStyle = '#4b3018'; c.strokeText('ZOOMIES ER', 512, 118);
    c.fillStyle = '#fff3d6'; c.fillText('ZOOMIES ER', 512, 118);
  });
  box(scene, WOOD_DARK, 4.3, 1.08, 0.14, [wx(307), 1.36, wz(13)], 0.06);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 0.9), toon({ map: sign }));
  face.position.set(wx(307), 1.36, wz(16.5)); scene.add(face);
  lantern(205, 22, 1.55); lantern(410, 22, 1.55); lantern(600, 22, 1.5);
  hangingPlant(32, 20, 1.35); hangingPlant(182, 20, 1.3); hangingPlant(434, 20, 1.3); hangingPlant(580, 20, 1.3);

  low(-4, H - 10, 629, 12, 0.32);
  low(-4, 0, 14, 240, 0.72); low(-4, 360, 14, 240, 0.72);
  low(615, 0, 10, 300 - HALF, 0.72); low(615, 300 + HALF, 10, 300 - HALF, 0.72);
  for (const [x, y, t] of [[3, 236, 1.75], [3, 364, 1.75], [3, 594, 0.85], [619, 594, 0.85], [619, 258, 1.15], [619, 342, 1.15], [3, 185, 1.1], [3, 415, 1.1], [619, 185, 1.1], [619, 415, 1.1]]) post(x, y, t, 0.36);
  box(scene, WOOD, 0.3, 0.26, 3.7, [wx(3), 1.86, wz(300)], 0.04); // lintel over the front door

  // White railings between the kennels and around the yard
  const spindles = [];
  const railing = (x0, y0, x1, y1, tall = 0.82) => {
    const len = Math.hypot(x1 - x0, y1 - y0) / U, across = Math.abs(x1 - x0) > Math.abs(y1 - y0), mx = wx((x0 + x1) / 2), mz = wz((y0 + y1) / 2);
    for (const [h, t] of [[tall, 0.12], [0.16, 0.1]]) box(scene, WHITE, across ? len : 0.16, t, across ? 0.16 : len, [mx, h, mz], 0.03);
    const n = Math.max(1, Math.round(len / 0.34));
    for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; spindles.push([wx(x0 + (x1 - x0) * f), wz(y0 + (y1 - y0) * f), tall]); }
    for (const [x, y] of [[x0, y0], [x1, y1]]) {
      box(scene, WHITE, 0.24, tall + 0.18, 0.24, [wx(x), (tall + 0.18) / 2, wz(y)], 0.03);
      box(scene, '#e2d8c4', 0.31, 0.09, 0.31, [wx(x), tall + 0.2, wz(y)], 0.03);
    }
  };
  for (const w of WALLS.slice(6, -1 - HOUSES.length))
    if (w.w > w.h) railing(w.x + 4, w.y + 5, w.x + w.w - 4, w.y + 5); else railing(w.x + 5, w.y + (w.y ? 6 : 14), w.x + 5, w.y + w.h - (w.y ? 14 : 6));
  for (let x = 628; x < 950; x += 81.5) { railing(x, 4, x + 81.5, 4, 0.9); railing(x, 596, x + 81.5, 596, 0.5); }
  for (let y = 4; y < 590; y += 84.5) railing(955, y, 955, y + 84.5, 0.8);
  const bar = softBox(0.09, 1, 0.09, 0.02), white = new THREE.InstancedMesh(bar, mat(WHITE), spindles.length), line = new THREE.InstancedMesh(bar, INK, spindles.length), o = new THREE.Object3D();
  spindles.forEach(([x, z, t], i) => { o.position.set(x, t / 2, z); o.scale.set(1, t, 1); o.updateMatrix(); white.setMatrixAt(i, o.matrix); line.setMatrixAt(i, o.matrix); });
  white.castShadow = true; scene.add(white, line);

  /* Kennel furniture: the dog houses are solid, everything else is flat */
  HOUSES.forEach((h, i) => {
    dogHouse(h);
    const x0 = (i % 3) * 205, y = i < 3 ? 45 : 558, c = ['#3f6d9e', '#8c5a86', '#4f8a6c'][i % 3];
    part(scene, GEO.cyl, c, [wx(x0 + 160), 0.07, wz(y)], [0.72, 0.14, 0.54]);
    part(scene, GEO.ring, c, [wx(x0 + 160), 0.15, wz(y)], [0.66, 0.48, 0.8], [Math.PI / 2, 0, 0]);
    part(scene, GEO.cyl, '#f3e8d0', [wx(x0 + 160), 0.13, wz(y)], [0.54, 0.07, 0.37]);
    const by = i < 3 ? 158 : 500;
    part(scene, GEO.cyl, '#4b7fb5', [wx(x0 + 184), 0.07, wz(by)], [0.23, 0.14, 0.23]);
    part(scene, GEO.cyl, '#8fd0ea', [wx(x0 + 184), 0.135, wz(by)], [0.17, 0.03, 0.17]);
    bone(scene, wx(x0 + (i % 2 ? 60 : 125)), 0.06, wz(i < 3 ? 128 : 530), 0.9, i * 1.3);
  });

  /* Food counter */
  binMat = toon({ color: '#c08a52' });
  const bin = group(scene, wx(BIN.x), 0, wz(202));
  part(bin, softBox(1.1, 0.68, 0.62), binMat, [0, 0.34, 0]);
  box(bin, '#e9e4da', 1.24, 0.12, 0.74, [0, 0.74, 0]);
  part(bin, GEO.cyl, '#3f6d9e', [-0.26, 0.89, 0.04], [0.27, 0.2, 0.27]);
  part(bin, GEO.ball, '#7f4a25', [-0.26, 0.98, 0.04], [0.23, 0.11, 0.23]);
  part(bin, softBox(0.42, 0.62, 0.28, 0.08), '#cda36a', [0.3, 1.1, -0.04]);
  part(bin, GEO.ball, WOOD_DARK, [0.3, 1.06, 0.105], [0.08, 0.065, 0.02]);
  for (const a of [-0.08, 0, 0.08]) part(bin, GEO.ball, WOOD_DARK, [0.3 + a, 1.17 - Math.abs(a) * 0.4, 0.105], [0.03, 0.035, 0.02]);

  /* Gates: wooden planks in a colored frame that shows whether they are latched */
  const glowMap = paint(128, 128, c => {
    const g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,196,0,1)'); g.addColorStop(0.55, 'rgba(255,196,0,.75)'); g.addColorStop(1, 'rgba(255,196,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  for (const d of DOORS) {
    const pivot = d.vertical ? group(scene, wx(d.x), 0, wz(d.y - HALF)) : group(scene, wx(d.x - HALF), 0, wz(d.y));
    const m = toon({ color: '#f29f38' }), L = HALF * 2 / U, n = 6, pw = (L - 0.2) / n;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, tall = 0.6 + Math.sin(f * Math.PI) * 0.24;
      part(pivot, softBox(pw - 0.015, tall, 0.09, 0.02), i % 2 ? WOOD_LIGHT : '#bb8449', [0.1 + pw * (i + 0.5), 0.1 + tall / 2, 0]);
      part(pivot, softBox(pw + 0.05, 0.12, 0.17, 0.04), m, [0.1 + pw * (i + 0.5), 0.14 + tall, 0], 1, [0, 0, Math.cos(f * Math.PI) * 0.42]);
    }
    for (const x of [0.06, L - 0.06]) part(pivot, softBox(0.13, 0.78, 0.17, 0.04), m, [x, 0.42, 0]);
    part(pivot, softBox(L - 0.2, 0.11, 0.15, 0.03), m, [L / 2, 0.24, 0]);
    const bolt = box(pivot, '#f4f7f8', 0.5, 0.16, 0.26, [L - 0.38, 0.5, 0]);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.8, d.id < 3 ? 1.3 : 2.2), new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.set(wx(d.x), 0.03, wz(d.y + (d.id < 3 ? 31 : -49)));
    glow.visible = false; scene.add(glow);
    doorViews.push({ d, glow, pivot, m, bolt, shut: d.vertical ? -Math.PI / 2 : 0, swing: d.vertical ? 1.5 : d.id < 3 ? 1.5 : -1.5, open: 1 });
  }

  /* Outside: supplies along the front, trees behind and beside */
  crate(70, 640, 'bones', 0.1); crate(128, 648, 'balls', -0.12); sack(190, 640, 1, 0.2); sack(222, 648, 0.92, -0.2);
  barrel(520, 640, 0.85); barrel(562, 652, 0.95); sack(470, 648, 0.95, 0.15); crate(700, 650, 'balls', 0.08);
  barrel(-60, 168, 0.9); barrel(-92, 190, 0.8); sack(-58, 415, 1, 0.3); crate(-95, 455, 'bones', 0.4);
  const tree = (x, y, s) => {
    const g = group(scene, wx(x), 0, wz(y)); g.scale.setScalar(s);
    part(g, GEO.cyl, WOOD_DARK, [0, 0.6, 0], [0.22, 1.2, 0.22]);
    part(g, GEO.ball, '#6d9148', [0, 1.8, 0], [1.05, 0.95, 1.05]);
    part(g, GEO.ball, '#86a857', [0.4, 2.3, 0.15], 0.7);
    part(g, GEO.ball, '#7b9e50', [-0.5, 2.1, 0.2], 0.6);
  };
  tree(690, -62, 1); tree(805, -76, 1.25); tree(925, -56, 0.95); tree(1040, 90, 1.2); tree(1046, 330, 1); tree(1036, 540, 1.15);
  tree(-125, 40, 1.05); tree(-140, 560, 1.15); tree(260, -90, 1); tree(390, -84, 0.9);
  for (const [x, y] of [[300, 640], [352, 648], [402, 640], [780, 642], [835, 650], [890, 640], [940, 648]])
    for (let i = 0; i < 3; i++) part(scene, GEO.ball, i % 2 ? '#7b9e50' : '#6d9148', [wx(x) + (i - 1) * 0.36, 0.16 + (i === 1 ? 0.1 : 0), wz(y)], [0.36, 0.32, 0.32]);

  const m = part(scene, GEO.ball, '#d9566b', [wx(740), 0.24, wz(200)], 0.24);
  inked = false; part(m, GEO.ring, '#fff3dc', [0, 0, 0], [0.93, 0.93, 0.7]); inked = true;
  ball = { m, x: 740, y: 200, vx: 0, vy: 0 };
  mergeScenery(new Set([m, white, line, ...doorViews.flatMap(v => [v.pivot, v.glow])]));
})();

/* ---------- Particles ---------- */
const puffs = [];
function burst(x, y, colors, count, geo = GEO.ball, height = 0.4, size = 0.14) {
  if (calmMotion.matches) count = Math.ceil(count / 4);
  for (let i = 0; i < count && puffs.length < 140; i++) {
    inked = false; const m = part(scene, geo, colors[i % colors.length], [wx(x), height, wz(y)], 0.01); inked = true;
    const a = rand(0, 6.28), s = rand(0.8, 2.6);
    m.castShadow = false;
    puffs.push({ m, vx: Math.cos(a) * s, vy: rand(1, 3.2), vz: Math.sin(a) * s, t: 0, life: rand(0.5, 0.9), size: size * rand(0.7, 1.3), spin: geo === GEO.ball ? 0 : rand(-3, 3) });
  }
}
function updatePuffs(dt) {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i]; p.t += dt;
    if (p.t >= p.life) { scene.remove(p.m); puffs.splice(i, 1); continue; }
    p.vy -= 5 * dt;
    p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt; p.m.position.y = Math.max(0.08, p.m.position.y + p.vy * dt);
    p.m.rotation.y += p.spin * dt;
    p.m.scale.setScalar(p.size * Math.sin(Math.PI * Math.min(1, 0.15 + 0.85 * p.t / p.life)) + 0.001);
  }
}

/* ---------- Animation ---------- */
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
function turn(v, target, rate, dt) {
  const diff = Math.atan2(Math.sin(target - v.yaw), Math.cos(target - v.yaw));
  v.yaw += diff * (1 - Math.exp(-rate * dt));
  v.root.rotation.y = v.yaw;
}
// Moves a view to its game position and returns speed in pixels per second.
function track(v, e, dt) {
  if (v.px === null) { v.px = e.x; v.py = e.y; v.speed = 0; }
  const dx = e.x - v.px, dy = e.y - v.py, moved = Math.hypot(dx, dy);
  v.speed = dt ? damp(v.speed, Math.min(400, moved / dt), 14, dt) : v.speed;
  if (moved > 0.3) v.heading = Math.atan2(dx, dy);
  v.px = e.x; v.py = e.y;
  v.root.position.set(wx(e.x), 0, wz(e.y));
  return v.speed;
}
function animatePerson(v, speed, dt, o) {
  v.walk += speed * dt * 0.085;
  const go = Math.min(1, speed / 120), s = Math.sin(v.walk), idle = Math.sin(clock * 2.4 + (o.phase || 0));
  v.body.position.y = Math.abs(s) * 0.09 * go;
  v.body.rotation.set(0.14 * go, 0, s * 0.07 * go);
  v.body.scale.set(1 - idle * 0.012, 1 + idle * 0.018, 1 - idle * 0.012);
  v.head.rotation.set(-0.3 - 0.08 * go, 0, -s * 0.05 * go);
  v.feet.forEach((f, i) => {
    const q = i ? s : -s;
    f.position.z = 0.04 + q * 0.2 * go; f.position.y = 0.09 + Math.max(0, i ? Math.cos(v.walk) : -Math.cos(v.walk)) * 0.12 * go;
  });
  v.throwT = Math.max(0, v.throwT - dt);
  v.hands.forEach((h, i) => {
    const side = i ? 1 : -1, q = i ? -s : s;
    let to = [side * 0.42, 0.48 + idle * 0.015, 0.06 + q * 0.2 * go];
    if (o.bowl) to = [side * 0.27, 0.6, 0.46];
    else if (o.reach) to = [side * 0.16, 0.55 + Math.sin(clock * 22) * 0.03, 0.58];
    else if (o.leash && i) to = [0.32, 0.62, 0.32];
    else if (o.wave && i) to = [0.46 + Math.sin(clock * 9) * 0.1, 1.2, 0.12];
    if (i && v.throwT > 0) to = [0.32, 0.65 + v.throwT * 2, 0.62 - v.throwT * 2.6];
    if (o.stun) to = [side * 0.55, 0.85, 0];
    h.position.set(damp(h.position.x, to[0], 22, dt), damp(h.position.y, to[1], 22, dt), damp(h.position.z, to[2], 22, dt));
  });
  if (o.stun) { v.body.rotation.x = -0.35; v.body.rotation.z = Math.sin(clock * 16) * 0.16; }
  v.stars.visible = !!o.stun; v.stars.rotation.y = clock * 6;
  v.bowl.visible = !!o.bowl;
}
function animateDog(v, d, speed, dt) {
  const zoom = d.state === 'zoom' && d.eat <= 0, eat = d.eat > 0;
  const stage = d.state === 'home' || zoom || eat ? 0 : d.stress >= TUNE.bowAt ? 2 : d.stress >= TUNE.wiggleAt ? 1 : 0;
  const go = Math.min(1, speed / 70), still = 1 - go, big = calmMotion.matches ? 0.4 : 1;
  if (d.id === 'beagle') { if (d.barkIn > v.lastBark + 1) v.bark = 0.45; v.lastBark = d.barkIn; }
  v.bark = Math.max(0, v.bark - dt);
  v.walk += dt * (zoom ? 21 : 3 + speed * 0.13);
  v.bow = damp(v.bow, stage === 2 && go < 0.4 ? 1 : 0, 10, dt);
  v.sit = damp(v.sit, d.state === 'waiting' || (d.calm && still > 0.8 && !eat && !d.need && !d.wanted) ? 1 : 0, 8, dt);
  const s = Math.sin(v.walk), c = Math.cos(v.walk), wag = Math.sin(clock * (stage || zoom ? 26 : 9) + d.phase);

  v.body.position.set(0, zoom ? Math.max(0, s) * 0.24 * big : Math.abs(s) * 0.05 * go, 0);
  v.body.rotation.set(
    (zoom ? c * 0.2 * big : 0) + v.bow * 0.42 - v.sit * 0.42,
    stage && still > 0.5 ? wag * 0.11 * stage * big : 0,
    zoom ? wag * 0.05 : s * 0.04 * go);
  v.body.position.y -= v.sit * 0.07 + v.bow * 0.02;
  const breathe = Math.sin(clock * 3 + d.phase) * 0.02;
  v.torso.scale.set(1 + breathe, 1 + breathe, zoom ? 1 + s * 0.14 * big : 1);

  v.legs.forEach((leg, i) => {
    const front = i < 2;
    let a = zoom ? (front ? s : -s) * 1.15 : (i === 0 || i === 3 ? s : -s) * 0.6 * go;
    if (front) a += v.sit * 0.42 - v.bow * 1.35; else a -= v.bow * 0.42 + v.sit * 0.9;
    leg.rotation.x = a;
  });
  v.head.rotation.set(
    eat ? 0.75 + Math.sin(clock * 20) * 0.16 : v.bow * -0.55 + v.sit * 0.35 - v.bark * 1.1 + breathe,
    still > 0.8 && !stage && !eat ? Math.sin(clock * 0.9 + d.phase) * 0.35 : 0,
    d.need && still > 0.8 ? Math.sin(clock * 1.5 + d.phase) * 0.22 : 0);
  v.head.position.y = eat ? 0.52 : 0.78;
  v.jaw.rotation.x = zoom || stage ? 0.38 : v.bark > 0 ? 0.6 : eat ? 0.2 + Math.sin(clock * 20) * 0.2 : 0.05;
  v.tongue.visible = zoom || stage > 0;
  v.ears.forEach((e, i) => { e.rotation.x = zoom ? -0.75 + s * 0.35 : -go * 0.2 * Math.abs(s); e.rotation.z = (i ? -1 : 1) * (v.bark ? 0.25 : 0); });
  v.tail.rotation.set(zoom ? -0.7 : -0.15, 0, wag * (stage || zoom ? 0.75 : d.need ? 0.15 : 0.4));

  if (zoom && dt && (v.dust -= dt) <= 0) { v.dust = 0.05; burst(d.x, d.y, ['#fff8ea', '#eadfc8'], 1, GEO.ball, 0.12, 0.17); }
}

/* ---------- Leashes: a short chain of links along a sagging curve ---------- */
const leashes = PLAYER_COLORS.map(c => Array.from({ length: 10 }, () => part(scene, GEO.cyl, c, [0, 0, 0], 0.03)));
const UP = new THREE.Vector3(0, 1, 0), va = new THREE.Vector3(), vb = new THREE.Vector3(), vd = new THREE.Vector3();
function drawLeash(links, p, pv, dv) {
  links.forEach(l => { l.visible = !!p; });
  if (!p) return;
  const A = pv.hands[1].getWorldPosition(new THREE.Vector3()), B = dv.root.localToWorld(new THREE.Vector3(0, 0.62, 0.3));
  const sag = clamp(1.1 - A.distanceTo(B) * 0.4, 0.08, 0.45);
  const at = (t, out) => out.lerpVectors(A, B, t).setY(A.y + (B.y - A.y) * t - Math.sin(Math.PI * t) * sag);
  links.forEach((l, i) => {
    at(i / links.length, va); at((i + 1) / links.length, vb); vd.subVectors(vb, va);
    const len = vd.length() || 0.001;
    l.position.addVectors(va, vb).multiplyScalar(0.5); l.scale.set(0.028, len * 1.08, 0.028);
    l.quaternion.setFromUnitVectors(UP, vd.divideScalar(len));
  });
}

/* ---------- Camera framing ---------- */
let viewW = 0, viewH = 0;
function frameCamera() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (!w || !h) return;
  if (w !== viewW || h !== viewH || renderer.getPixelRatio() !== dpr) {
    viewW = w; viewH = h;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    labels.width = w * dpr; labels.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    // Find the closest distance where the whole clinic fits between the HUD strips.
    const pts = [[-84, -4, 2.1], [965, -4, 1], [-84, 612, 0], [965, 612, 0]], top = 112, bottom = 58, v = new THREE.Vector3();
    const measure = D => {
      camera.position.set(Math.sin(YAW) * Math.cos(PITCH) * D, Math.sin(PITCH) * D, Math.cos(YAW) * Math.cos(PITCH) * D); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
      const q = pts.map(([x, y, up]) => v.set(wx(x), up, wz(y)).project(camera).clone()), X = q.map(k => k.x), Y = q.map(k => k.y);
      return { l: Math.min(...X), r: Math.max(...X), b: Math.min(...Y), t: Math.max(...Y) };
    };
    const roomX = 2 - 16 / w, roomY = 2 * (1 - (top + bottom) / h);
    let lo = 12, hi = 150;
    for (let i = 0; i < 24; i++) { const D = (lo + hi) / 2, m = measure(D); if (m.r - m.l > roomX || m.t - m.b > roomY) lo = D; else hi = D; }
    const m = measure(hi), e = camera.projectionMatrix.elements;
    e[8] += (m.l + m.r) / 2;
    e[9] += (m.b + m.t) / 2 - (bottom - top) / h;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.userData.home = camera.position.clone();
  }
  const s = G.shake > 0 && !calmMotion.matches && mode === 'play' ? 0.09 : 0, p = camera.userData.home;
  camera.position.set(p.x + rand(-s, s), p.y + rand(-s, s), p.z);
  camera.updateMatrixWorld();
}

/* ---------- Labels drawn over the 3D view ---------- */
const pv = new THREE.Vector3();
function screen(x, y, up) { pv.set(wx(x), up, wz(y)).project(camera); return [(pv.x + 1) / 2 * viewW, (1 - pv.y) / 2 * viewH]; }
function pill(x, y, w, h, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill(); }
function meter(x, y, w, v, color) {
  pill(x, y, w + 4, 11, '#33291f');
  if (v > 0.03) { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 3.5, Math.max(7, w * Math.min(1, v)), 7, 3.5); ctx.fill(); }
}
// Round green countdown, like a kitchen timer
function dial(x, y, v) {
  ctx.fillStyle = '#33291f'; ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.fill();
  ctx.fillStyle = '#4fd14b'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, v)); ctx.fill();
}
const font = s => `800 ${s}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
function bubbleIcon(kind, x, y) {
  ctx.save(); ctx.translate(x, y); ctx.lineWidth = 2; ctx.lineJoin = 'round';
  if (kind === 'FOOD') {
    ctx.fillStyle = '#8a4b25'; ctx.beginPath(); ctx.ellipse(0, -2, 8, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#d2553f'; ctx.beginPath(); ctx.moveTo(-10, -1); ctx.lineTo(10, -1); ctx.lineTo(7, 7); ctx.lineTo(-7, 7); ctx.fill();
  } else if (kind === 'PLAY') {
    ctx.fillStyle = '#e94f64'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(-6, -6, 8, 0, 1.6); ctx.stroke();
  } else {
    ctx.fillStyle = '#2f8f8b'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(10, 0); ctx.lineTo(6.5, 0); ctx.lineTo(6.5, 8); ctx.lineTo(-6.5, 8); ctx.lineTo(-6.5, 0); ctx.lineTo(-10, 0); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(-2, 2, 4, 6);
  }
  ctx.restore();
}
function drawLabels() {
  ctx.clearRect(0, 0, viewW, viewH);
  if (mode === 'menu') return;
  for (const { d } of doorViews) if (d.push > 0) { const [x, y] = screen(d.x, d.y, 1.25); meter(x, y, 50, d.push, '#ef4b4b'); }
  for (const d of G.dogs) {
    if (d.state === 'away' || d.state === 'home') continue;
    const [x, y] = screen(d.x, d.y, 1.4 * LOOKS[d.id].size), zoom = d.state === 'zoom';
    meter(x, y, 36, d.stress / 100, stressColor(d.stress));
    const kind = zoom || d.eat > 0 ? null : d.wanted ? 'HOME' : d.need === 'food' ? 'FOOD' : d.need === 'play' ? 'PLAY' : null;
    if (kind) {
      const by = y - 25 + (calmMotion.matches ? 0 : Math.sin(clock * 5 + d.phase) * 2);
      ctx.font = font(13); const w = ctx.measureText(kind).width + 38;
      pill(x, by, w + 4, 30, '#33291f'); pill(x, by, w, 26, '#fffaf0');
      bubbleIcon(kind, x - w / 2 + 16, by);
      ctx.fillStyle = '#33291f'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(kind, x - w / 2 + 30, by + 1);
    }
  }
  for (const p of G.players) if (p.hold && p.hold.door.state === 'closed') {
    const [x, y] = screen(p.x, p.y, 2.1); dial(x, y - 8, p.hold.t / TUNE.latchHold);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.font = font(19);
  for (const f of G.floats) {
    const half = ctx.measureText(f.text).width / 2 + 6; let [x, y] = screen(f.x, f.y, 1.6);
    x = clamp(x, half, viewW - half); y = Math.max(16, y);
    ctx.globalAlpha = clamp(f.t * 2.5, 0, 1);
    ctx.lineWidth = 6; ctx.strokeStyle = '#33291f'; ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
    ctx.globalAlpha = 1;
  }
}

/* ---------- Per-frame sync ---------- */
let shown = null, views = null, clock = 0;
const treatViews = new Map(), seenFloats = new WeakSet();
function buildViews() {
  if (views) for (const v of [...views.players, ...views.dogs, ...views.owners]) scene.remove(v.root);
  for (const m of treatViews.values()) scene.remove(m);
  treatViews.clear();
  shown = G;
  views = {
    players: G.players.map((p, i) => buildPerson(PLAYER_LOOKS[i])),
    dogs: G.dogs.map(d => buildDog(d.id)),
    owners: OWNER_LOOKS.map(buildPerson),
  };
  views.players.forEach((v, i) => { v.lastCd = 0; v.mark = part(v.root, new THREE.TorusGeometry(0.5, 0.045, 6, 32), PLAYER_COLORS[i], [0, 0.03, 0], 1, [Math.PI / 2, 0, 0]); v.mark.castShadow = false; });
}
function treatView() {
  const g = group(scene);
  part(g, GEO.cyl, '#c98242', [0, 0, 0], [0.065, 0.24, 0.065], [0, 0, Math.PI / 2]);
  for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) part(g, GEO.ball, '#c98242', [x * 0.14, 0, z * 0.06], 0.085);
  return g;
}
function updateBall(dt) {
  const near = [...G.dogs.filter(d => d.state !== 'away' && d.state !== 'home'), ...G.players];
  for (const e of near) {
    const k = dist(ball, e);
    if (k < 25 && k > 0) { const s = e.state === 'zoom' ? 330 : 150; ball.vx = (ball.x - e.x) / k * s; ball.vy = (ball.y - e.y) / k * s; }
  }
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  if (ball.x < 640 || ball.x > 938) { ball.vx *= -0.8; ball.x = clamp(ball.x, 640, 938); }
  if (ball.y < 22 || ball.y > 578) { ball.vy *= -0.8; ball.y = clamp(ball.y, 22, 578); }
  ball.vx = damp(ball.vx, 0, 1.3, dt); ball.vy = damp(ball.vy, 0, 1.3, dt);
  ball.m.position.set(wx(ball.x), 0.24, wz(ball.y));
  ball.m.rotation.z -= ball.vx * dt / 10; ball.m.rotation.x += ball.vy * dt / 10;
}

function draw(realDt = 1 / 60) {
  const dt = mode === 'paused' ? 0 : Math.min(realDt, 0.1);
  clock += dt;
  if (shown !== G) buildViews();

  // Highlight what each player would use right now.
  const hot = new Set();
  let binHot = false;
  if (mode === 'play') for (const p of G.players) if (dist(p, BIN) < 48) binHot = true; else hot.add(nearestDoor(p));
  binMat.emissive.set(binHot ? '#7a4a10' : '#000000');
  const feedable = mode !== 'menu' && G.players.some(p => p.bowl) ? hungryKennels() : new Set();
  const pulse = calmMotion.matches ? 0.85 : 0.7 + Math.sin(clock * 6) * 0.3;
  for (const v of doorViews) {
    const { d } = v;
    v.open = damp(v.open, d.state === 'open' ? 1 : 0, 13, dt);
    v.pivot.rotation.y = v.shut + v.swing * v.open + (d.push > 0 ? Math.sin(clock * 45) * 0.045 : 0);
    v.m.color.set(d.state === 'latched' ? '#3fa35b' : '#f29f38');
    v.m.emissive.set(hot.has(d) ? (d.state === 'latched' ? '#1d5c2d' : '#7a4300') : '#000000');
    v.glow.visible = feedable.has(d.id);
    if (v.glow.visible) { v.m.color.set('#ffd23d'); v.m.emissive.set('#ffb400').multiplyScalar(pulse); v.glow.material.opacity = pulse; }
    v.bolt.visible = d.state === 'latched';
  }

  G.players.forEach((p, i) => {
    const v = views.players[i], speed = track(v, p, dt);
    turn(v, Math.atan2(p.face.x, p.face.y), 16, dt);
    if (p.treatCd > v.lastCd) v.throwT = 0.28;
    v.lastCd = p.treatCd;
    v.root.visible = mode !== 'menu';
    animatePerson(v, p.stun > 0 ? 0 : speed, dt, { bowl: p.bowl, stun: p.stun > 0, leash: p.dog, reach: p.hold && p.hold.door.state === 'closed', phase: i });
  });

  G.dogs.forEach((d, i) => {
    const v = views.dogs[i], o = views.owners[i];
    let at = d;
    if (d.state === 'home') { v.leave += dt; at = { x: 40 - v.leave * 70, y: 300 }; }
    v.root.visible = d.state !== 'away' && v.leave < 2.6;
    const speed = track(v, at, dt);
    if (v.root.visible) {
      v.grow = Math.min(1, v.grow + dt * 3.5);
      v.root.scale.setScalar(LOOKS[d.id].size * (v.grow < 1 ? 0.2 + Math.sin(v.grow * 2.1) * 0.93 : 1));
      if (speed > 12 && v.heading !== undefined) turn(v, v.heading, d.state === 'zoom' ? 24 : 11, dt); else turn(v, v.yaw, 1, dt);
      animateDog(v, d, speed, dt);
    }
    o.root.visible = d.wanted && v.leave < 2.6;
    if (o.root.visible) {
      const os = track(o, { x: -62 - v.leave * 70, y: d.state === 'home' ? 300 : 262 + i * 36 }, dt);
      turn(o, d.state === 'home' ? -Math.PI / 2 : Math.PI / 2, 9, dt);
      animatePerson(o, os, dt, { wave: d.state !== 'home', phase: i * 2 });
    }
  });
  G.players.forEach((p, i) => p.dog
    ? drawLeash(leashes[i], p, views.players[i], views.dogs[p.dog.i]) : drawLeash(leashes[i], null));
  if (G.players.length < 2) drawLeash(leashes[1], null);

  for (const t of G.treats) {
    if (!treatViews.has(t)) treatViews.set(t, treatView());
    const g = treatViews.get(t), up = t.fly > 0 ? Math.sin(Math.PI * clamp(1 - t.fly / 0.38, 0, 1)) * 1.1 + 0.3 : 0.1;
    g.position.set(wx(t.x), up, wz(t.y));
    if (t.fly > 0) g.rotation.set(clock * 14, clock * 9, 0); else g.rotation.set(0, g.rotation.y, 0);
  }
  for (const [t, g] of treatViews) if (!G.treats.includes(t)) { scene.remove(g); treatViews.delete(t); }

  for (const f of G.floats) {
    if (seenFloats.has(f)) continue;
    seenFloats.add(f);
    if (/POP|Bonk/.test(f.text)) burst(f.x, f.y, ['#ffd84d', '#ffffff'], 12);
    else if (/ZOOMIES/.test(f.text)) burst(f.x, f.y, ['#ffd84d', '#ff7a4d', '#ffffff'], 18, GEO.ball, 0.4, 0.18);
    else if (/Fed|Played|zoomed out|went home/.test(f.text)) burst(f.x, f.y + 26, ['#ff6f8b', '#ff9db0'], 9, HEART, 0.9, 0.17);
    else if (/is here$/.test(f.text)) burst(45, f.y, ['#ffffff'], 8);
  }
  updateBall(dt); updatePuffs(dt);
  frameCamera();
  renderer.render(scene, camera);
  drawLabels();
}

/* ---------- Portraits for the HUD, photographed from the 3D models ---------- */
function portrait(v, height, front, bg) {
  const studio = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20), key = new THREE.DirectionalLight('#fff3dc', 2.2);
  studio.background = new THREE.Color(bg);
  key.position.set(-2, 4, 5); studio.add(key, new THREE.HemisphereLight('#ffffff', '#b59a78', 1.6), v.root);
  cam.position.set(0.7, height + 0.45, front + 3.1); cam.lookAt(0, height, front * 0.6);
  renderer.setPixelRatio(1); renderer.setSize(176, 176, false);
  renderer.render(studio, cam);
  viewW = 0; // the next frame restores the game's own size
  return canvas.toDataURL();
}
const DOG_FACES = BREEDS.map(b => { const v = buildDog(b.id), s = LOOKS[b.id].size; return portrait(v, 0.8 * s, LOOKS[b.id].long * s, '#fffaf0'); });
const PLAYER_FACES = PLAYER_LOOKS.map((k, i) => portrait(buildPerson(k), 1.24, 0, ['#a9cdf0', '#bfe3ae'][i]));
