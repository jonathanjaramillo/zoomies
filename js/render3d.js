'use strict';
/* 3D view of the game. Reads the state in sim.js and never changes it.
   Game pixels map to world units at 40:1; game y becomes world z. */

const U = 40, wx = x => (x - W / 2) / U, wz = y => (y - H / 2) / U;
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
const stressColor = s => s >= TUNE.bowAt ? '#ef4b4b' : s >= TUNE.wiggleAt ? '#f7b32b' : '#5cb85c';
const PITCH = 56 * Math.PI / 180; // camera tilt: 90 is straight down

const stageEl = document.getElementById('stage');
const canvas = document.getElementById('c'), labels = document.getElementById('labels'), ctx = labels.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#86bd68');
const portrait = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
const camera = new THREE.PerspectiveCamera(28, 1, 1, 200);

const hemi = new THREE.HemisphereLight('#fff9f1', '#a09abb', 1.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1db', 2.3);
sun.position.set(-9, 20, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 14, bottom: -14, near: 1, far: 50 });
sun.shadow.normalBias = 0.04;
scene.add(sun);
const nightLamps = [[-5.5, 4.2, -1], [0.5, 4.2, 0.5]].map(([x, y, z]) => {
  const l = new THREE.PointLight('#ffcf7a', 0, 18, 1.4); l.position.set(x, y, z); scene.add(l); return l;
});
let winGlass = null;

/* ---------- Building blocks ---------- */
const matCache = {};
const mat = c => matCache[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
const GEO = {
  ball: new THREE.SphereGeometry(1, 22, 16),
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

/* ---------- The clinic ---------- */
const doorViews = [];
let binMat, mopMat = null, passView = null, ball, clinic = null, builtLayout = null, stationViews = [], glowPads = [];
const flat = (w, d, x, y, z, material, parent = scene) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; parent.add(m);
  return m;
};
const yardArt = document.createElement('canvas'); // painted once, then reused on every building's floor
(function buildScenery() {
  // Tile a small meadow beyond the clinic. Keep scenery independent of game randomness.
  let seed = 73;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function meadow(c, x, y, count, w, h) {
    for (let i = 0; i < count; i++) {
      c.save(); c.translate(x + random()*w, y + random()*h);
      c.rotate(random() - .5);
      if (i % 7 === 0) {
        c.fillStyle = i % 2 ? '#fffbe1' : '#ffcf88';
        for (let j=0; j<5; j++) {
          c.rotate(Math.PI*.4); c.beginPath(); c.arc(0,3,2.1,0,7); c.fill();
        }
        c.fillStyle='#f7ac39'; c.beginPath(); c.arc(0,0,2,0,7); c.fill();
      } else {
        c.fillStyle = i%2 ? '#316c5940' : '#fcffad66';
        c.beginPath(); c.moveTo(0,0); c.lineTo(-5,-5); c.lineTo(-1,-3);
        c.lineTo(1,-8); c.lineTo(2,-3); c.lineTo(6,-5); c.lineTo(3,0); c.fill();
      }
      c.restore();
    }
  }
  const grass = paint(1024,1024,c => {
    c.scale(2,2); c.fillStyle='#78b989'; c.fillRect(0,0,512,512);
    meadow(c,6,6,450,500,500);
  });
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(11,11);
  flat(140,140,0,-.06,0,new THREE.MeshStandardMaterial({map:grass}));
  flat(9, 3.6, wx(0) - 4.5, -0.04, 0, mat('#d9cfba'));
  flat(4, 140, wx(0) - 10, -0.03, 0, mat('#6d7479'));

  yardArt.width = W; yardArt.height = H;
  {
    const c = yardArt.getContext('2d');
    for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#98cf79' : '#8bc671'; c.fillRect(620 + i * 38, 0, 39, 600); }
    meadow(c,632,14,235,310,570);
    c.fillStyle = '#d8b877'; c.beginPath(); c.ellipse(860, 495, 62, 44, 0.2, 0, 7); c.fill();
    c.fillStyle = '#c9a561'; c.beginPath(); c.ellipse(868, 498, 36, 22, 0.2, 0, 7); c.fill();
  }

  // A string of fabric pennants between the yard posts.
  const flag = new THREE.BufferGeometry();
  flag.setAttribute('position',new THREE.Float32BufferAttribute([-.23,0,0, 0,-.45,.045, .23,0,0],3));
  flag.computeVertexNormals();
  for (const x of [633,948]) {
    box(scene,'#e8bc83',.14,1.94,.14,[wx(x),.97,wz(5)]);
    part(scene,GEO.ball,'#ffb646',[wx(x),2,wz(5)],.14);
  }
  const cord = [];
  for (let i=0;i<=14;i++) {
    const x=wx(633+315*i/14), y=1.87-.41*Math.sin(i*Math.PI/14);
    cord.push(new THREE.Vector3(x,y,wz(5)));
    if(i && i<14) part(scene,flag,['#ff7865','#ffcc50','#fff7dd','#49b8ac'][i%4],[x,y,wz(5)]);
  }
  part(scene,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord),28,.023,5),'#986344',[0,0,0]);

  // Yard fence: pickets on the outer edges
  const picket = new THREE.InstancedMesh(softBox(0.24, 0.85, 0.09), mat('#fffaf0'), 110), o = new THREE.Object3D();
  picket.castShadow = picket.receiveShadow = true;
  let n = 0;
  const put = (x, y, turn, tall) => {
    o.position.set(wx(x), 0.42 * tall, wz(y)); o.rotation.y = turn; o.scale.set(1, tall, 1); o.updateMatrix(); picket.setMatrixAt(n++, o.matrix);
  };
  for (let x = 636; x < 956; x += 14) { put(x, 5, 0, 1.15); put(x, 595, 0, 0.6); }
  for (let y = 8; y < 596; y += 14) put(955, y, Math.PI / 2, 1);
  picket.count = n; scene.add(picket);
  box(scene, '#f3e6cf', 8.2, 0.12, 0.06, [wx(790), 0.62, wz(3)]);
  box(scene, '#f3e6cf', 0.06, 0.12, 14.8, [wx(958), 0.5, 0]);

  // Greenery outside, kept behind and beside the play area
  const tree = (x, y, s) => {
    const g = group(scene, wx(x), 0, wz(y)); g.scale.setScalar(s);
    part(g, GEO.cyl, '#8a5a34', [0, 0.6, 0], [0.2, 1.2, 0.2]);
    part(g, GEO.ball, '#307f66', [0, 1.8, 0], [1.05, 0.95, 1.05]);
    part(g, GEO.ball, '#77bf66', [0.4, 2.3, 0.15], 0.7);
    part(g, GEO.ball, '#4ea668', [-0.5, 2.1, 0.2], 0.6);
  };
  tree(670, -55, 1); tree(800, -70, 1.25); tree(925, -50, 0.95); tree(1035, 90, 1.2); tree(1040, 330, 1); tree(1030, 540, 1.15);
  tree(-110, 60, 1.05); tree(-105, 520, 1.15); tree(80, -75, 1); tree(520, -80, 1.1);
  for (let i = 0; i < 11; i++) part(scene, GEO.ball, i % 2 ? '#5ba650' : '#307f66', [wx(20 + i * 92), 0.12, wz(628 + (i % 3) * 5)], [0.6, 0.38, 0.4]);
  part(scene, GEO.cyl, '#e23c3c', [wx(-60), 0.35, wz(395)], [0.2, 0.7, 0.2]);
  part(scene, GEO.ball, '#e23c3c', [wx(-60), 0.72, wz(395)], 0.22);

  // Flowering shrubs, batched into one draw call.
  const shrubs = new THREE.InstancedMesh(new THREE.SphereGeometry(1,10,7),mat('#ffffff'),600);
  let shrubCount=0;
  function tuft(x,y,h,r,tint) {
    o.position.set(wx(x),h,wz(y)); o.rotation.set(0,0,0); o.scale.set(r,r*.85,r);
    o.updateMatrix(); shrubs.setMatrixAt(shrubCount,o.matrix);
    shrubs.setColorAt(shrubCount++,new THREE.Color(tint));
  }
  for(let i=0;i<100;i++) {
    const x=i<40?i*26-32:i<68?(i-40)*37:i<84?-38:1000;
    const y=(i<40?648:i<68?-36:i<84?(i<76?i-68:i-61)*28:(i-84)*39)+random()*14;
    const r=.28+random()*.32;
    tuft(x,y,.08,r,['#348664','#549e64','#87b958'][i%3]);
    for(let k=0;k<3;k++) tuft(x+random()*13-6,y+random()*10-5,.07+r*.79,.075,['#fff3c2','#ff9574','#ffca57'][i%3]);
  }
  shrubs.count=shrubCount; shrubs.receiveShadow=true; scene.add(shrubs);
  const m = part(scene, GEO.ball, '#e94f64', [wx(740), 0.24, wz(200)], 0.24);
  part(m, GEO.ring, '#ffffff', [0, 0, 0], [0.93, 0.93, 0.7]);
  ball = { m, x: 740, y: 200, vx: 0, vy: 0 };
})();

// Takes something out of the scene and frees the shapes only it used.
function discard(root) {
  const shared = new Set([...Object.values(GEO), HEART, CONE]);
  scene.remove(root);
  root.traverse(m => { if (m.isMesh && !shared.has(m.geometry)) m.geometry.dispose(); });
}
// Builds the current floor plan. Runs again whenever a level uses a different one.
let expressViews = [], laneView;
function buildClinic() {
  if (clinic) {
    discard(clinic);
    clinic.traverse(m => { if (!m.isMesh) return; if (m.material.map) { m.material.map.dispose(); m.material.dispose(); } });
  }
  clinic = group(scene); builtLayout = LAYOUT; doorViews.length = 0; glowPads = [];
  // Every floor is painted on one texture, in game coordinates.
  const floor = paint(1920, 1200, c => {
    c.scale(2, 2);
    for (let x = 0; x < 620; x += 41) for (let y = 185, r = 0; y < 415; y += 38.4, r++) {
      c.fillStyle = (x / 41 + r) % 2 ? '#f3e4c3' : '#e8d2a6'; c.fillRect(x, y, 41, 39);
    }
    let number = 0;
    for (const q of ROOMS) {
      const { x, y, w, kind } = q, cols = Math.round(w / 41), step = w / cols;
      const tone = kind === 'kennel' ? (Math.round(x / 205) + !q.top) % 3 : { wash: 0, salon: 1, exam: 2, xray: 0, pharmacy: 1 }[kind];
      c.fillStyle = ['#8fcfc4', '#f2b6a0', '#a9c6ea'][tone]; c.fillRect(x, y, w, 185);
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5; c.beginPath();
      for (let k = 1; k < cols; k++) { c.moveTo(x + k * step, y); c.lineTo(x + k * step, y + 185); }
      for (let k = 1; k < 5; k++) { c.moveTo(x, y + k * 37); c.lineTo(x + w, y + k * 37); }
      c.stroke();
      // Inlaid border, stitched medallion and soft contact shadows.
      c.save(); c.translate(x,y);
      c.strokeStyle='#34566833'; c.lineWidth=12; c.strokeRect(6,6,w-12,173);
      c.strokeStyle='#fff8e6ba'; c.lineWidth=2; c.strokeRect(14,14,w-28,157);
      const shade = (cx,cy,r,wide=1) => {
        c.save(); c.translate(cx,cy); c.scale(wide,1);
        const g=c.createRadialGradient(0,0,r*.35,0,0,r);
        g.addColorStop(0,'#45334860'); g.addColorStop(1,'#45334800');
        c.fillStyle=g; c.fillRect(-r,-r,r*2,r*2); c.restore();
      };
      if (kind === 'kennel') { shade(48,q.top?48:137,44); shade(166,q.top?48:137,21); }
      for (const t of STATIONS) if (t.room === q.id) shade(t.x-x,56,38,1.55);
      if (kind === 'pharmacy') shade(102,148,42,2.3);
      c.translate(kind === 'kennel' ? 102 : w/2, kind === 'kennel' ? 94 : q.top ? 122 : 78);
      c.fillStyle=['#398e89','#ca6956','#597daf'][tone];
      c.beginPath(); c.arc(0,0,34,0,7); c.fill();
      c.setLineDash([4,4]); c.beginPath(); c.arc(0,0,29,0,7); c.stroke(); c.setLineDash([]);
      c.fillStyle=c.strokeStyle='#fff9e8'; c.font='900 42px ui-rounded, system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (kind === 'kennel') c.fillText(++number, 0, 1); else ROOM_ICONS[kind](c);
      c.restore();
    }
    c.drawImage(yardArt, 620, 0, 340, 600, 620, 0, 340, 600);

    // A trail from check-in to the exercise yard.
    for (let i=0; i<12; i++) {
      c.save(); c.translate(125+i*42,300+(i%2?8:-8)); c.rotate(Math.PI/2+.16*Math.sin(i));
      c.fillStyle='#a86e383b';
      for(const [x,y,r] of [[0,3,6],[-7,-2,2.3],[-3,-6,2.4],[3,-6,2.4],[7,-2,2.3]]) {
        c.beginPath(); c.arc(x,y,r,0,7); c.fill();
      }
      c.restore();
    }
    c.fillStyle = '#d2553f'; c.fillRect(MAT.x, MAT.y, MAT.w, MAT.h);
    c.strokeStyle = '#f6d7a7'; c.lineWidth = 4; c.strokeRect(MAT.x + 7, MAT.y + 7, MAT.w - 14, MAT.h - 14);
    c.fillStyle = '#f6d7a7'; c.beginPath(); c.ellipse(49, 308, 14, 11, 0, 0, 7); c.fill();
    for (const [x, y] of [[33, 294], [43, 285], [55, 285], [65, 294]]) { c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.fill(); }
  });
  flat(W / U, H / U, 0, 0, 0, new THREE.MeshStandardMaterial({ map: floor, roughness: 0.85 }), clinic);

  const wall = (x, y, w, h, tall, body = '#fff3dc', cap = '#237979') => {
    const X = wx(x + w / 2), Z = wz(y + h / 2);
    box(clinic, body, w / U, tall, h / U, [X, tall / 2, Z], 0.02);
    box(clinic, '#d8aa75', w/U+.045, .14, h/U+.045, [X,.08,Z], .025);
    box(clinic, cap, w / U + 0.08, 0.14, h / U + 0.08, [X, tall + 0.05, Z], 0.05);
  };
  // Outer walls: tall at the back, low at the front so they never hide the action.
  wall(-4, -4, 629, 14, 1.9);
  wall(-4, H - 10, 629, 12, 0.4);
  wall(-4, 0, 14, 240, 0.8); wall(-4, 360, 14, 240, 0.8);
  // Inner walls, skipping the outer ones and the furniture, which are drawn separately.
  for (const w of WALLS) if (!w.own) wall(w.x, w.y, w.w, w.h, 0.8);

  // Entrance: posts and a striped awning
  for (const y of [236, 364]) box(clinic, '#237979', 0.3, 1.5, 0.3, [wx(3), 0.75, wz(y)]);
  for (let i = 0; i < 8; i++) part(clinic, softBox(0.6, 0.09, 0.42), i % 2 ? '#fff3dc' : LAYOUT.awning, [wx(-4), 1.55, wz(244 + i * 16)], 1, [0, 0, 0.35]);

  // Back wall: windows and sign
  const glass = new THREE.MeshStandardMaterial({ color: '#9fdcf0', roughness: 0.2, emissive: '#4a9ab5', emissiveIntensity: 0.35 });
  winGlass = glass;
  for (const x of [55, 560]) {
    box(clinic, '#ffffff', 1.7, 0.95, 0.1, [wx(x), 1.15, wz(10)]);
    part(clinic, softBox(1.45, 0.7, 0.1), glass, [wx(x), 1.15, wz(12)]);
    box(clinic, '#ffffff', 0.08, 0.75, 0.12, [wx(x), 1.15, wz(13)], 0.02);
  }
  const sign = paint(1024, 200, c => {
    c.fillStyle = '#d2553f'; c.fillRect(0, 0, 1024, 200);
    c.fillStyle = '#fff3dc'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const plain = LAYOUT === LAYOUTS.boarding;
    c.font = `800 ${plain ? 128 : 96}px ui-rounded, system-ui, sans-serif`; c.fillText('ZOOMIES ER', 512, plain ? 108 : 60);
    if (!plain) { c.fillStyle = '#ffcf53'; c.font = '900 64px ui-rounded, system-ui, sans-serif'; c.letterSpacing = '10px'; c.fillText(LAYOUT.sign, 517, 145); }
  });
  box(clinic, '#fff3dc', 6.1, 1.3, 0.16, [wx(307), 1.35, wz(11)], 0.08);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.08), new THREE.MeshStandardMaterial({ map: sign }));
  face.position.set(wx(307), 1.35, wz(15)); clinic.add(face);

  // Kennel beds and water bowls
  for (const q of ROOMS) if (q.kind === 'kennel') {
    const i = Math.round(q.x / 205) + (q.top ? 0 : 3), x = q.x + 48, y = q.top ? 48 : 552, c = ['#e4694f', '#3f8fb5', '#f2b441'][i % 3];
    const pillow = group(clinic,wx(x),.2,wz(y));
    pillow.rotation.y = i%2 ? .33 : -.33;
    box(pillow,'#fff9df',.66,.13,.19,[0,0,0]);
    for(const a of [-1,1]) for(const b of [-1,1])
      part(pillow,GEO.ball,'#fff9df',[a*.29,0,b*.09],[.13,.09,.12]);
    part(clinic, GEO.cyl, c, [wx(x), 0.07, wz(y)], [0.72, 0.14, 0.6]);
    part(clinic, GEO.ring, c, [wx(x), 0.14, wz(y)], [0.66, 0.54, 0.7], [Math.PI / 2, 0, 0]);
    part(clinic, GEO.cyl, '#fff3dc', [wx(x), 0.13, wz(y)], [0.55, 0.06, 0.43]);
    part(clinic, GEO.cyl, '#cdd6da', [wx(x + 118), 0.07, wz(y)], [0.22, 0.14, 0.22]);
    part(clinic, GEO.cyl, '#58b7dd', [wx(x + 118), 0.13, wz(y)], [0.17, 0.04, 0.17]);
  }

  // Food counter
  binMat = new THREE.MeshStandardMaterial({ color: '#b9713f', roughness: 0.7 });
  const bin = group(clinic, wx(BIN.x), 0, wz(202));
  part(bin, softBox(1.1, 0.7, 0.62), binMat, [0, 0.35, 0]);
  box(bin, '#fff3dc', 1.2, 0.1, 0.7, [0, 0.74, 0]);
  part(bin, GEO.cyl, '#d2553f', [-0.25, 0.9, 0], [0.25, 0.22, 0.25]);
  part(bin, GEO.ball, '#8a4b25', [-0.25, 1, 0], [0.22, 0.1, 0.22]);
  box(bin, '#f2b441', 0.38, 0.62, 0.28, [0.28, 1.08, -0.05], 0.04);
  part(bin, HEART, '#ffffff', [0.28, 1.1, 0.09], [0.1, 0.1, 0.08]);

  // Doors, each hinged on its own pivot
  const glowMap = paint(128, 128, c => {
    const g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,196,0,1)'); g.addColorStop(0.55, 'rgba(255,196,0,.75)'); g.addColorStop(1, 'rgba(255,196,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  for (const d of DOORS) {
    const up = !d.vertical && d.y < 300;
    const pivot = d.vertical ? group(clinic, wx(d.x), 0, wz(d.y - HALF)) : group(clinic, wx(d.x - HALF), 0, wz(d.y));
    const m = new THREE.MeshStandardMaterial({ color: '#f29f38', roughness: 0.6 }), L = HALF * 2 / U;
    for (const y of [0.16, 0.7]) part(pivot, softBox(L - 0.08, 0.13, 0.13), m, [L / 2, y, 0]);
    for (let i = 0; i < 6; i++) part(pivot, GEO.cyl, m, [0.1 + i * (L - 0.2) / 5, 0.42, 0], [0.045, 0.66, 0.045]);
    const bolt = box(pivot, '#f4f7f8', 0.5, 0.17, 0.24, [L - 0.4, 0.46, 0]);
    // Light on the hallway floor, shown when this kennel's dog can be fed
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.8, up ? 1.3 : 2.2), new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.set(wx(d.x), 0.03, wz(d.y + (up ? 31 : -49)));
    glow.visible = false; clinic.add(glow);
    doorViews.push({ d, glow, pivot, m, bolt, shut: d.vertical ? -Math.PI / 2 : 0, swing: d.vertical ? 1.6 : up ? 1.75 : -1.75, open: 1 });
  }

  laneView = null;
  if (G.counters.length) {
    const map = paint(1485,126,c => {
      c.scale(3,3);
      c.fillStyle='#219b81';
      c.beginPath(); c.roundRect(0,0,495,42,18); c.fill();
      c.strokeStyle='#93f2b6'; c.lineWidth=2;
      c.beginPath(); c.roundRect(4,4,487,34,14); c.stroke();
      c.fillStyle='#fff9da'; c.font='900 16px system-ui'; c.textAlign='center';
      c.fillText('×1.4',247,27);
      c.strokeStyle='#fff9da'; c.lineWidth=4; c.lineCap='round';
      for (const side of [-1,1]) for(let i=0;i<5;i++) for(const gap of [0,10]) {
        const x=247+side*(38+40*i+gap);
        c.beginPath(); c.moveTo(x,14); c.lineTo(x+side*7,21); c.lineTo(x,28); c.stroke();
      }
    });
    laneView = flat(495/U,42/U,wx(342.5),.012,wz(fastLane()),new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false}),clinic);
  }
  expressViews = G.counters.map(q => {
    const g = group(clinic,wx(q.x),0,wz(q.y));
    box(g,'#246267',1.49,.55,.91,[0,.29,0],.09);
    box(g,'#ffce54',1.57,.12,.96,[0,.59,0]);
    box(g,'#fff8e6',1.47,.08,.86,[0,.67,0]);
    const items = {};
    for (const kind of stock) {
      const item = group(g,0,.95,0);
      ITEM_LOOKS[kind](item);
      item.scale.setScalar(1.45);
      items[kind] = item;
    }
    return items;
  });
  // Grooming and vet stations
  stationViews = STATIONS.map(q => {
    const g = group(clinic, wx(q.x), 0, wz(q.y)), v = STATION_LOOKS[q.kind](g);
    v.since = 0; v.every = gap => v.since >= gap && !(v.since = 0);
    glowPads.push({ q, at: [q.x, 88] });
    return Object.assign(v, { q });
  });
  if (LAYOUT.supplies.length) buildPharmacy(clinic, glowPads);
  mopMat = LAYOUT.mop ? buildMopStation(clinic) : null;
  passView = LAYOUT.passThrough ? buildPassThrough(clinic) : null;
  for (const p of glowPads) {
    p.m = flat(2.4, 1.5, wx(p.at[0]), 0.035, wz(p.at[1]), new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, depthWrite: false }), clinic);
    p.m.receiveShadow = false; p.m.visible = false;
  }
}

/* Puddles left by wet dogs */
const PUDDLE = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, k = 1 + Math.sin(a * 3) * 0.1 + Math.sin(a * 5 + 1) * 0.06; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k * 0.8); }
  return new THREE.ShapeGeometry(s);
})();
const puddleViews = Array.from({ length: 24 }, () => {
  const m = flat(2, 2, 0, 0.02, 0, new THREE.MeshStandardMaterial({ color: '#6cc3e0', transparent: true, opacity: 0.7, roughness: 0.08, depthWrite: false }));
  m.geometry.dispose(); m.geometry = PUDDLE; m.visible = false; return m;
});

/* ---------- Characters: all face +z when yaw is 0 ---------- */
const DARK = '#2b2622';
function buildPerson(shirt, skin, hair, style) {
  const root = group(scene), body = group(root);
  const feet = [-1, 1].map(s => part(body, GEO.ball, DARK, [s * 0.15, 0.09, 0.04], [0.13, 0.09, 0.19]));
  part(body, GEO.ball, shirt, [0, 0.46, 0], [0.36, 0.4, 0.31]);
  part(body, GEO.cyl, '#ffffff', [0, 0.44, 0.27], [0.15, 0.05, 0.15], [Math.PI / 2 - 0.1, 0, 0]);
  part(body, HEART, '#e94f64', [0, 0.44, 0.29], [0.075, 0.075, 0.06]);
  const head = group(body, 0, 1.08, 0);
  part(head, GEO.ball, skin, [0, 0, 0], [0.4, 0.37, 0.37]);
  for (const s of [-1, 1]) {
    part(head, GEO.ball, DARK, [s * 0.14, 0, 0.345], [0.045, 0.065, 0.03]);
    part(head, GEO.ball, skin, [s * 0.4, -0.02, 0], 0.08);
    part(head, GEO.ball, '#f08f86', [s * 0.23, -0.1, 0.29], [0.06, 0.035, 0.03]);
  }
  part(head, GEO.ball, skin, [0, -0.05, 0.38], 0.05);
  part(head, GEO.ball, hair, [0, 0.09, -0.06], [0.425, 0.36, 0.385]);
  if (style === 'bun') part(head, GEO.ball, hair, [0, 0.45, -0.1], 0.18);
  if (style === 'cap') {
    part(head, GEO.ball, shirt, [0, 0.17, -0.02], [0.43, 0.29, 0.41]);
    part(head, GEO.cyl, shirt, [0, 0.19, 0.36], [0.24, 0.04, 0.2]);
  }
  const hands = [-1, 1].map(s => part(body, GEO.ball, skin, [s * 0.44, 0.5, 0.08], 0.115));
  const items = {};
  for (const kind in ITEM_LOOKS) ITEM_LOOKS[kind](items[kind] = group(body, 0, 0.62, 0.5));
  const stars = group(root, 0, 1.75, 0);
  for (let i = 0; i < 3; i++) part(stars, GEO.ball, '#ffd84d', [Math.cos(i * 2.1) * 0.38, 0, Math.sin(i * 2.1) * 0.38], 0.08);
  root.scale.setScalar(1.18);
  return { root, body, head, feet, hands, items, stars, walk: 0, yaw: 0, throwT: 0, px: null };
}

const LOOKS = {
  husky:    { breed: 'husky', size: 1.42, coat: '#71839a', under: '#ffffff', leg: '#ffffff', long: 0.48, eye: '#3aa0e0', collar: '#d2553f' },
  husky1:   { breed: 'husky', size: 1.36, coat: '#b9693f', under: '#fff8ee', leg: '#fff8ee', long: 0.48, eye: '#3aa0e0', collar: '#237979' },
  beagle:   { breed: 'beagle', size: 1.26, coat: '#c97b3d', under: '#fff6e6', leg: '#fff6e6', long: 0.52, eye: DARK, collar: '#237979', saddle: '#3b2f2a', ear: '#9a5527' },
  beagle1:  { breed: 'beagle', size: 1.2, coat: '#e8b765', under: '#fffaf0', leg: '#fffaf0', long: 0.52, eye: DARK, collar: '#d2553f', saddle: '#d99a45', ear: '#c98838' },
  terrier:  { breed: 'terrier', size: 1.14, coat: '#ecd9a6', under: '#fff4d6', leg: '#ecd9a6', long: 0.4, eye: DARK, collar: '#7a5cc2', ear: '#c9a964', tuft: '#fff4d6' },
  terrier1: { breed: 'terrier', size: 1.14, coat: '#4a4752', under: '#6d6976', leg: '#4a4752', long: 0.4, eye: DARK, collar: '#e94f64', ear: '#35323c', tuft: '#7f7b88' },
  poodle:   { breed: 'poodle', size: 1.24, coat: '#fbeee6', under: '#fffaf5', leg: '#f6dcd0', long: 0.42, eye: DARK, collar: '#e94f64' },
  poodle1:  { breed: 'poodle', size: 1.24, coat: '#8a5b41', under: '#a87a5c', leg: '#b98d70', long: 0.42, eye: DARK, collar: '#3f8fb5' },
  corgi:      { breed: 'corgi',     size: 1.2,  coat: '#e8994a', under: '#fff8ea', leg: '#fff8ea', long: 0.56, eye: DARK, collar: '#3f8fb5', short: 0.58 },
  corgi1:     { breed: 'corgi',     size: 1.2,  coat: '#54433c', under: '#fff8ea', leg: '#e8994a', long: 0.56, eye: DARK, collar: '#f2b441', short: 0.58 },
  golden:     { breed: 'golden',    size: 1.42, coat: '#ebb35c', under: '#fff1cc', leg: '#f0c070', long: 0.54, eye: DARK, collar: '#237979', ear: '#d9993e' },
  golden1:    { breed: 'golden',    size: 1.38, coat: '#f7e2b5', under: '#fffaf0', leg: '#f7e2b5', long: 0.54, eye: DARK, collar: '#e94f64', ear: '#e5cb94' },
  chihuahua:  { breed: 'chihuahua', size: 0.84, coat: '#e6b88a', under: '#fff5e4', leg: '#e6b88a', long: 0.4,  eye: DARK, collar: '#e94f64', ear: '#d49a6a' },
  chihuahua1: { breed: 'chihuahua', size: 0.84, coat: '#3b3330', under: '#d9a473', leg: '#d9a473', long: 0.4,  eye: DARK, collar: '#ffcf53', ear: '#3b3330' },
  dane:       { breed: 'dane',      size: 1.58, coat: '#8a929e', under: '#b0b7c2', leg: '#8a929e', long: 0.56, eye: DARK, collar: '#c93434', saddle: '#555c66', ear: '#555c66' },
  dane1:      { breed: 'dane',      size: 1.56, coat: '#f4f0e8', under: '#fffaf2', leg: '#f4f0e8', long: 0.56, eye: DARK, collar: '#3f8fb5', saddle: '#2f2b28', ear: '#2f2b28' },
};
// The cone of shame
const CONE = new THREE.CylinderGeometry(0.52, 0.27, 0.4, 28, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.12);
const CONE_MAT = new THREE.MeshStandardMaterial({ color: '#dff4f7', transparent: true, opacity: 0.6, side: THREE.DoubleSide, roughness: 0.3, depthWrite: false });
function dressDog(v, d) {
  const x = v.extras, did = key => d.plan.indexOf(key) >= 0 && d.plan.indexOf(key) < d.step, key = nextStep(d);
  const dirty = d.plan.includes('bath') && !did('bath'), scrub = key === 'bath' ? d.prog : 0;
  x.mud.visible = x.face.visible = dirty; x.legs.forEach(m => { m.visible = dirty; });
  x.mud.scale.setScalar(1 - scrub * 0.3);
  x.suds.visible = d.state === 'station' && scrub > 0.02; x.suds.scale.setScalar(0.5 + scrub * 0.5);
  x.drops.visible = d.wet; x.drops.position.y = -((clock * 0.5) % 1) * 0.12;
  x.scarf.visible = x.bow.visible = did('trim');
  x.plaster.visible = did('med') && d.med !== 'wrap'; x.cone.visible = d.coned || (did('med') && d.med === 'wrap');
}
function buildDog(look) {
  const k = LOOKS[look], id = k.breed, root = group(scene), body = group(root), L = k.long;
  root.scale.setScalar(k.size);
  const torso = group(body, 0, 0.44, 0);
  part(torso, GEO.ball, k.coat, [0, 0, 0], [0.27, 0.26, L]);
  part(torso, GEO.ball, k.under, [0, -0.06, 0.1], [0.24, 0.23, L * 0.86]);
  if (id === 'beagle' || id === 'dane') part(torso, GEO.ball, k.saddle, [0, 0.06, -0.06], [0.265, 0.23, L * 0.68]);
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
    part(head, GEO.ball, '#ffffff', [s * .12 - .012, .079, .288], .012);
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
    } else if (id === 'beagle' || id === 'golden' || id === 'dane') part(g, GEO.ball, k.ear, [s * 0.11, -0.18, 0], [0.06, id === 'golden' ? 0.26 : 0.24, 0.13], [0, 0, s * 0.2]);
    else if (id === 'chihuahua') {
      part(g, GEO.cone, k.ear, [s * 0.12, 0.18, 0], [0.16, 0.36, 0.06], [0, 0, -s * 0.45]);
      part(g, GEO.cone, '#f6c9c0', [s * 0.12, 0.16, 0.035], [0.1, 0.24, 0.04], [0, 0, -s * 0.45]);
    } else if (id === 'corgi') {
      part(g, GEO.ball, k.coat, [s * 0.03, 0.14, 0], [0.12, 0.2, 0.06], [0, 0, -s * 0.25]);
      part(g, GEO.ball, '#f6c9c0', [s * 0.03, 0.13, 0.035], [0.075, 0.145, 0.045], [0, 0, -s * 0.25]);
    } else if (id === 'poodle') for (const [x, y, z] of [[0.1, -0.1, 0], [0.15, -0.24, 0.02], [0.12, -0.33, -0.03]]) part(g, GEO.ball, k.coat, [s * x, y, z], 0.115);
    else { part(g, GEO.cone, k.ear, [0, 0.07, 0], [0.09, 0.18, 0.06]); part(g, GEO.ball, k.ear, [0, 0.13, 0.05], [0.07, 0.05, 0.07]); }
    return g;
  });
  if (id === 'husky') part(head, GEO.ball, '#ffffff', [0, 0.12, 0.215], [0.045, 0.13, 0.06]);
  if (id === 'terrier') for (const [x, y, z] of [[-0.1, -0.2, 0.3], [0, -0.23, 0.33], [0.1, -0.2, 0.3], [-0.13, 0.16, 0.2], [0.13, 0.16, 0.2], [0, 0.25, 0.08]])
    part(head, GEO.ball, k.tuft, [x, y, z], [0.08, 0.075, 0.07]);
  if (id === 'corgi') part(head, GEO.ball, k.under, [0, 0.12, 0.2], [0.04, 0.14, 0.07]);
  if (id === 'poodle') {
    for (const [x, y, z, q] of [[0, 0.3, -0.02, 0.2], [-0.13, 0.24, 0.02, 0.14], [0.13, 0.24, 0.02, 0.14], [0, 0.24, 0.13, 0.13], [0, 0.24, -0.15, 0.14]]) part(head, GEO.ball, k.coat, [x, y, z], q);
    for (let i = 0; i < 9; i++) part(torso, GEO.ball, k.coat, [Math.cos(i * 2.4) * 0.2, 0.05 + Math.sin(i * 1.7) * 0.12, L * (0.2 + (i % 3) * 0.22)], 0.14); // curly chest
    for (const g of legs) for (let i = 0; i < 4; i++) part(g, GEO.ball, k.coat, [Math.cos(i * 1.57) * 0.05, -0.2, Math.sin(i * 1.57) * 0.05], 0.08);
  }
  const tail = group(body, 0, 0.56, -L * 0.88);
  if (id === 'husky') {
    part(tail, GEO.ball, k.coat, [0, 0.14, -0.05], [0.11, 0.2, 0.12]);
    part(tail, GEO.ball, '#ffffff', [0, 0.29, 0.03], [0.1, 0.11, 0.13]);
  } else if (id === 'poodle') {
    part(tail, GEO.cyl, k.coat, [0, 0.1, -0.03], [0.035, 0.24, 0.035], [-0.2, 0, 0]);
    part(tail, GEO.ball, k.coat, [0, 0.27, -0.06], 0.13);
  } else if (id === 'corgi') part(tail, GEO.ball, k.under, [0, -0.02, 0.02], [0.12, 0.11, 0.1]);
  else {
    part(tail, GEO.cyl, k.coat, [0, 0.14, -0.05], [0.045, 0.3, 0.045], [-0.3, 0, 0]);
    part(tail, GEO.ball, k.under, [0, 0.29, -0.1], [0.06, 0.09, 0.06]);
  }
  // Things that come and go during grooming and vet care
  const mud = group(torso), suds = group(torso), drops = group(torso), scarf = group(torso, 0, 0.1, L * 0.78), plaster = group(torso);
  for (const [x, y, z, q] of [[0.2, 0.08, 0.2, 0.1], [0.22, -0.06, -0.12, 0.13], [-0.2, 0.05, -0.2, 0.12], [-0.21, -0.05, 0.16, 0.11], [0.06, 0.22, -0.2, 0.1], [-0.08, 0.22, 0.12, 0.08]])
    part(mud, GEO.ball, '#6b4a30', [x, y, z * L * 2], [q * 0.75, q * 0.6, q]);
  const face = group(head);
  part(face, GEO.ball, '#6b4a30', [0.2, -0.02, 0.17], [0.07, 0.06, 0.05]); part(face, GEO.ball, '#6b4a30', [-0.14, 0.2, 0.12], [0.08, 0.05, 0.07]);
  legs.forEach(g => { const m = group(g); m.name = 'mud'; part(m, GEO.ball, '#6b4a30', [0, -0.25, 0.02], [0.095, 0.08, 0.125]); });
  for (let i = 0; i < 16; i++) part(suds, GEO.ball, '#ffffff', [Math.sin(i * 2.4) * 0.2, 0.17 + (i % 3) * 0.05, (i / 15 - 0.5) * L * 1.7], 0.08 + (i % 4) * 0.022);
  for (let i = 0; i < 9; i++) part(drops, GEO.ball, '#7ed3ec', [Math.sin(i * 2.2) * 0.24, 0.06 + Math.cos(i * 2.2) * 0.14, (i / 8 - 0.5) * L * 1.7], [0.03, 0.045, 0.03]);
  const scarfColor = k.collar === '#e94f64' ? '#ffcf53' : '#e94f64';
  part(scarf, GEO.ring, scarfColor, [0, 0.04, -0.02], [0.225, 0.225, 0.42], [-0.5, 0, 0]);
  const bow = group(head, 0.17, id === 'poodle' ? 0.4 : 0.29, 0.06); bow.rotation.z = -0.35;
  for (const s of [-1, 1]) part(bow, GEO.ball, scarfColor, [s * 0.1, 0, 0], [0.1, 0.075, 0.05], [0, 0, s * 0.35]);
  part(bow, GEO.ball, '#fffaf0', [0, 0, 0.02], 0.045);
  for (const a of [0.7, -0.7]) { const m = box(plaster, '#f3cfa4', 0.24, 0.035, 0.09, [0, 0.25, -L * 0.5], 0.015); m.rotation.y = a; }
  const cone = new THREE.Mesh(CONE, CONE_MAT); cone.position.set(0, -0.02, 0.04); cone.castShadow = true; head.add(cone);
  const extras = { mud, face, suds, drops, scarf, bow, plaster, cone, legs: legs.map(g => g.getObjectByName('mud')) };
  if (k.short) legs.forEach(g => { g.scale.y = k.short; });
  return { extras, low: k.short ? -0.33 * (1 - k.short) : 0, lift: 0, root, body, torso, legs, head, jaw, tongue, ears, tail, walk: 0, yaw: Math.PI / 2, bark: 0, lastBark: 0, px: null, leave: 0, grow: 0, dust: 0, bow: 0, sit: 0 };
}

/* ---------- Particles ---------- */
const puffs = [];
function burst(x, y, colors, count, geo = GEO.ball, height = 0.4, size = 0.14) {
  if (calmMotion.matches) count = Math.ceil(count / 4);
  for (let i = 0; i < count && puffs.length < 140; i++) {
    const m = part(scene, geo, colors[i % colors.length], [wx(x), height, wz(y)], 0.01), a = rand(0, 6.28), s = rand(0.8, 2.6);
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
  v.head.rotation.set(-0.08 * go, 0, -s * 0.05 * go);
  v.feet.forEach((f, i) => {
    const q = i ? s : -s;
    f.position.z = 0.04 + q * 0.2 * go; f.position.y = 0.09 + Math.max(0, i ? Math.cos(v.walk) : -Math.cos(v.walk)) * 0.12 * go;
  });
  v.throwT = Math.max(0, v.throwT - dt);
  v.hands.forEach((h, i) => {
    const side = i ? 1 : -1, q = i ? -s : s;
    let to = [side * 0.42, 0.48 + idle * 0.015, 0.06 + q * 0.2 * go];
    if (o.item) to = [side * 0.27, 0.6, 0.46];
    else if (o.reach) to = [side * 0.16, 0.55 + Math.sin(clock * 22) * 0.03, 0.58];
    else if (o.work) to = [side * 0.2 + Math.sin(clock * 13 + i * 2) * 0.1, 0.86 + Math.cos(clock * 13 + i * 3) * 0.08, 0.56];
    else if (o.leash && i) to = [0.32, 0.62, 0.32];
    else if (o.wave && i) to = [0.46 + Math.sin(clock * 9) * 0.1, 1.2, 0.12];
    if (i && v.throwT > 0) to = [0.32, 0.65 + v.throwT * 2, 0.62 - v.throwT * 2.6];
    if (o.stun) to = [side * 0.55, 0.85, 0];
    h.position.set(damp(h.position.x, to[0], 22, dt), damp(h.position.y, to[1], 22, dt), damp(h.position.z, to[2], 22, dt));
  });
  if (o.stun) { v.body.rotation.x = -0.35; v.body.rotation.z = Math.sin(clock * 16) * 0.16; }
  v.stars.visible = !!o.stun; v.stars.rotation.y = clock * 6;
  for (const kind in v.items) v.items[kind].visible = o.item === kind;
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

  v.body.position.set(0, v.low + (zoom ? Math.max(0, s) * 0.24 * big : Math.abs(s) * 0.05 * go), 0);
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
const leashes = ['#ff5a5a', '#28b8ae'].map(c => Array.from({ length: 10 }, () => part(scene, GEO.cyl, c, [0, 0, 0], 0.03)));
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
    const pts = [[-84, -4, 2.1], [965, -4, 1], [-84, 612, 0], [965, 612, 0]], top = 92, bottom = 50, v = new THREE.Vector3();
    const measure = D => {
      camera.position.set(0, Math.sin(PITCH) * D, Math.cos(PITCH) * D); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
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
const font = s => `800 ${s}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
const CARE_ICONS = {
  BATH(c) { c.fillStyle = '#3f9fc4'; c.beginPath(); c.moveTo(0, -10); c.bezierCurveTo(4, -4, 7, 0, 7, 3); c.arc(0, 3, 7, 0, Math.PI); c.bezierCurveTo(-7, 0, -4, -4, 0, -10); c.fill(); },
  DRY(c) { c.strokeStyle = '#8a6cc4'; c.lineWidth = 2.6; c.lineCap = 'round'; for (const y of [-5, 0, 5]) { c.beginPath(); c.moveTo(-9, y); c.bezierCurveTo(-4, y - 5, 2, y + 5, 9, y - 1); c.stroke(); } },
  TRIM(c) { c.scale(0.45, 0.45); c.strokeStyle = '#d2553f'; ROOM_ICONS.salon(c); },
  CHECKUP(c) { c.scale(0.48, 0.48); c.fillStyle = '#e94f64'; ROOM_ICONS.exam(c); },
  'X-RAY'(c) { c.scale(0.46, 0.46); c.fillStyle = '#3f8fb5'; ROOM_ICONS.xray(c); },
  PILLS(c) { c.scale(0.5, 0.5); c.fillStyle = '#e4694f'; ROOM_ICONS.pharmacy(c); },
  SHOT(c) { c.rotate(0.8); c.fillStyle = '#49b8ac'; c.fillRect(-3.5, -4, 7, 10); c.fillStyle = '#33291f'; c.fillRect(-0.8, -11, 1.6, 7); c.fillRect(-1.2, 6, 2.4, 4); c.fillRect(-4, 9, 8, 2); },
  BANDAGE(c) { c.rotate(-0.6); c.fillStyle = '#eebd8a'; c.beginPath(); c.roundRect(-10, -4.5, 20, 9, 4.5); c.fill(); c.fillStyle = '#fff3dc'; c.fillRect(-3.5, -4.5, 7, 9); },
  CONE(c) { c.fillStyle = '#7ccfe0'; c.strokeStyle = '#3f8fb5'; c.lineWidth = 2; c.beginPath(); c.moveTo(-9, -6); c.lineTo(9, -6); c.lineTo(5, 7); c.lineTo(-5, 7); c.closePath(); c.fill(); c.stroke(); },
};
const careLabel = d => { const key = nextStep(d); return key === 'med' ? { pill: 'PILLS', shot: 'SHOT', wrap: 'BANDAGE' }[d.med] : key && STEPS[key].label.toUpperCase(); };
const PROMPT_KEYS = [{ use: 'E', leash: 'Q' }, { use: '.', leash: ',' }];
const PAD_KEYS = [{ use: 'A', leash: 'X' }, { use: 'A', leash: 'X' }];
const padActive = [false, false];
// What the nearest station or counter would do for this player, as [key, words].
function promptFor(p) {
  const q = nearestStation(p), d = q && q.dog;
  if (q && p.dog && !d && nextStep(p.dog) && STEPS[nextStep(p.dog)].at === q.kind) return ['leash', q.kind === 'tub' ? 'Into the tub' : 'Onto the table'];
  if (d) {
    const key = nextStep(d), here = key && STEPS[key].at === q.kind;
    if (p.work === q) return null;
    if (here && STEPS[key].hand) return ['use', `Hold to ${STEPS[key].verb}`];
    if (here && key === 'med') return p.item === d.med ? ['use', 'Give medicine'] : null;
    if (here && key === 'cone') return p.item === 'cone' ? ['use', 'Put cone on'] : null;
    return here || p.dog ? null : ['leash', 'Take down'];
  }
  const pass = nearPassThrough(p);
  if (pass) {
    if (pass.item && !p.item) return ['use', `Grab ${ITEMS[pass.item]}`];
    if (!pass.item && p.item && p.item !== 'mop') return ['use', 'Set on counter'];
    if (pass.item && p.item && p.item !== 'mop') return ['use', `Swap for ${ITEMS[pass.item]}`];
  }
  const s = nearestSupply(p);
  return s && s !== BIN ? ['use', p.item === s.kind ? 'Put back' : `Take ${ITEMS[s.kind]}`] : null;
}
function drawPrompt(p) {
  if (typeof netCoop !== 'undefined' && netCoop.isOnline) {
    if ((netCoop.role === 'host' && p.i !== 0) || (netCoop.role === 'client' && p.i !== 1)) return;
  }
  const hint = p.stun > 0 ? null : promptFor(p);
  if (!hint) return;
  const keySlot = typeof netCoop !== 'undefined' && netCoop.isOnline && netCoop.role === 'client' ? 0 : p.i;
  const key = (padActive[keySlot] ? PAD_KEYS : PROMPT_KEYS)[keySlot][hint[0]], low = p.y > 480, [x, y0] = screen(p.x, p.y, low ? 2.1 : 0), y = y0 + (low ? -14 : 34);
  ctx.font = font(13); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const w = ctx.measureText(hint[1]).width + 40;
  pill(x, y, w + 4, 28, '#203e46'); pill(x, y, w, 24, '#fff8e6');
  ctx.fillStyle = ['#e95445', '#187e79'][p.i]; ctx.beginPath(); ctx.roundRect(x - w / 2 + 5, y - 9, 20, 18, 6); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(key, x - w / 2 + 15, y + 0.5);
  ctx.fillStyle = '#203e46'; ctx.textAlign = 'left'; ctx.fillText(hint[1], x - w / 2 + 31, y + 1);
}
function bubbleIcon(kind, x, y) {
  ctx.save(); ctx.translate(x, y); ctx.lineWidth = 2; ctx.lineJoin = 'round';
  if (kind === 'FOOD') {
    ctx.fillStyle = '#8a4b25'; ctx.beginPath(); ctx.ellipse(0, -2, 8, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#d2553f'; ctx.beginPath(); ctx.moveTo(-10, -1); ctx.lineTo(10, -1); ctx.lineTo(7, 7); ctx.lineTo(-7, 7); ctx.fill();
  } else if (kind === 'PLAY') {
    ctx.fillStyle = '#e94f64'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(-6, -6, 8, 0, 1.6); ctx.stroke();
  } else if (CARE_ICONS[kind]) CARE_ICONS[kind](ctx);
  else {
    ctx.fillStyle = '#237979'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(10, 0); ctx.lineTo(6.5, 0); ctx.lineTo(6.5, 8); ctx.lineTo(-6.5, 8); ctx.lineTo(-6.5, 0); ctx.lineTo(-10, 0); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(-2, 2, 4, 6);
  }
  ctx.restore();
}
function drawLabels() {
  ctx.clearRect(0, 0, viewW, viewH);
  if (mode === 'menu' || mode === 'ready') return;
  for (const q of G.counters) {
    const [x,y] = screen(q.x,q.y+23,0);
    const remaining = Math.ceil(stockPeriod-G.t%stockPeriod);
    ctx.font = font(12); ctx.textAlign='center'; ctx.textBaseline='middle';
    const label = ITEMS[q.kind] + ' · ' + remaining + 's';
    pill(x,y,ctx.measureText(label).width+16,20,'#203e46');
    ctx.fillStyle = remaining <= 3 ? '#ffce54' : '#fff8e6';
    ctx.fillText(label,x,y);
  }
  for (const { d } of doorViews) if (d.push > 0) { const [x, y] = screen(d.x, d.y, 1.25); meter(x, y, 50, d.push, '#ef4b4b'); }
  for (const d of G.dogs) {
    if (d.state === 'away' || d.state === 'home') continue;
    const [x, y] = screen(d.x, d.y, 1.4 * LOOKS[d.look].size + (d.station ? stationViews[d.station.i].lift : 0)), zoom = d.state === 'zoom';
    meter(x, y, 36, d.stress / 100, stressColor(d.stress));
    const step = STEPS[nextStep(d)], busy = d.station && step && step.at === d.station.kind && (step.hand || step.auto);
    if (busy) {
      const by = y - 15; pill(x, by, 76, 16, '#33291f'); pill(x, by, 70, 10, '#5a4d40');
      ctx.fillStyle = '#5fd0e6'; ctx.beginPath(); ctx.roundRect(x - 35, by - 5, Math.max(10, 70 * d.prog), 10, 5); ctx.fill();
    }
    const kind = zoom || busy || (d.eat > 0 && !d.station) ? null : step ? careLabel(d) : d.wanted ? 'HOME' : d.need === 'food' ? 'FOOD' : d.need === 'play' ? 'PLAY' : null;
    if (kind) {
      const by = y - 25 + (calmMotion.matches ? 0 : Math.sin(clock * 5 + d.phase) * 2);
      ctx.font = font(13); const w = ctx.measureText(kind).width + 38;
      pill(x, by, w + 4, 30, '#33291f'); pill(x, by, w, 26, '#fffaf0');
      bubbleIcon(kind, x - w / 2 + 16, by);
      ctx.fillStyle = '#33291f'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(kind, x - w / 2 + 30, by + 1);
    }
    if (d.urgent && G.t < d.triageUntil) {
      const left = Math.ceil(d.triageUntil - G.t), ty = y - (kind ? 50 : 24);
      ctx.font = font(11); const txt = `ER! ${left}s`, tw = ctx.measureText(txt).width + 16;
      pill(x, ty, tw + 2, 18, '#203e46'); pill(x, ty, tw, 15, '#e94f4f');
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x, ty + 0.5);
    }
  }
  for (const p of G.players) drawPrompt(p);
  for (const p of G.players) if (p.hold && p.hold.door.state === 'closed') {
    const [x, y] = screen(p.x, p.y, 2.1); meter(x, y, 44, p.hold.t / TUNE.latchHold, '#5cb85c');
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

/* ---------- Weather (rain) & Mailman ---------- */
const rainGroup = group(scene);
const rainDrops = Array.from({ length: 65 }, () => {
  const m = part(rainGroup, GEO.cyl, '#c8eeff', [wx(rand(625, 955)), rand(0.2, 6.5), wz(rand(10, 590))], [0.018, 0.42, 0.018], [0, 0, 0.14]);
  m.castShadow = m.receiveShadow = false;
  return m;
});
rainGroup.visible = false;
function updateAtmosphere(dt) {
  const night = mode !== 'menu' && !!G.level.night;
  const rain = mode !== 'menu' && !!G.level.rain;
  scene.background.set(night ? '#283d52' : '#86bd68');
  hemi.color.set(night ? '#6a84b8' : '#fff9f1');
  hemi.groundColor.set(night ? '#2c334a' : '#a09abb');
  hemi.intensity = night ? 1.4 : 1.85;
  sun.color.set(night ? '#c8dcff' : '#fff1db');
  sun.intensity = night ? 1.6 : 2.3;
  for (const l of nightLamps) l.intensity = night ? 18 : 0;
  if (winGlass) {
    winGlass.color.set(night ? '#2b476b' : '#9fdcf0');
    winGlass.emissive.set(night ? '#ffcf7a' : '#4a9ab5');
    winGlass.emissiveIntensity = night ? 0.85 : 0.35;
  }
  rainGroup.visible = rain;
  if (rain && !calmMotion.matches) {
    for (const r of rainDrops) {
      r.position.y -= 11 * dt; r.position.x -= 1.4 * dt;
      if (r.position.y < 0.1) { r.position.set(wx(rand(625, 955)), rand(4.5, 6.8), wz(rand(10, 590))); }
    }
  }
}

/* ---------- Per-frame sync ---------- */
let shown = null, views = null, clock = 0;
const treatViews = new Map(), seenFloats = new Set();
function buildViews() {
  if (views) for (const v of [...views.players, ...views.dogs, ...views.owners, views.mailman]) discard(v.root);
  for (const m of treatViews.values()) scene.remove(m);
  treatViews.clear(); seenFloats.clear();
  shown = G;
  if (builtLayout !== LAYOUT) buildClinic();
  const mailman = buildPerson('#3b6ea5', '#e5b28a', '#4a3525', 'cap');
  box(mailman.body, '#8a5a34', 0.22, 0.32, 0.36, [-0.36, 0.42, 0], 0.04); // mail satchel
  mailman.root.visible = false;
  views = {
    players: G.players.map((p, i) => i ? buildPerson('#28b8ae', '#a86f47', '#2f221c', 'cap') : buildPerson('#ff5a5a', '#f3c6a0', '#7b3f22', 'bun')),
    dogs: G.dogs.map(d => buildDog(d.look)),
    owners: G.dogs.map((d, i) => [['#5a7fd0', '#e0a77c', '#3b2a20', ''], ['#8b62c4', '#f3c6a0', '#d99a3a', 'bun'], ['#e0912f', '#8a5a3c', '#231a16', 'cap'], ['#4f9a6a', '#c98d62', '#17110f', 'bun'], ['#d9608a', '#f0c09a', '#5a3320', ''], ['#4b5a78', '#a86f47', '#8f8a86', 'cap']][i % 6]).map(a => buildPerson(...a)),
    mailman,
  };
  views.players.forEach((v, i) => { v.lastCd = 0; v.mark = part(v.root, new THREE.TorusGeometry(0.5, 0.045, 6, 32), ['#ff5a5a', '#28b8ae'][i], [0, 0.03, 0], 1, [Math.PI / 2, 0, 0]); v.mark.castShadow = false; });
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
  let binHot = false, mopHot = false;
  if (mode === 'play') for (const p of G.players) if (nearestStation(p)) continue; else if (nearestSupply(p)) { const s = nearestSupply(p); binHot ||= s === BIN; mopHot ||= s.kind === 'mop'; } else hot.add(nearestDoor(p));
  binMat.emissive.set(binHot ? '#7a4a10' : '#000000');
  if (mopMat) mopMat.emissive.set(mopHot ? '#7a5c00' : '#000000');
  if (passView && G.passThrough) for (const kind in passView) passView[kind].visible = G.passThrough.item === kind;
  const feedable = mode !== 'menu' && G.players.some(p => p.item === 'bowl') ? hungryKennels() : new Set();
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

  for (const v of stationViews) {
    const { q } = v, d = q.dog, step = d && STEPS[nextStep(d)];
    v.since += dt;
    if (v.tick) v.tick(q, d, !!step && step.at === q.kind && (step.auto ? mode !== 'ready' : G.players.some(p => p.work === q)) && dt > 0, dt, v);
  }
  // Light up where a leashed dog goes next, and the medicine or cone a patient on the table needs.
  const nextUp = new Set(G.players.filter(p => p.dog && nextStep(p.dog)).map(p => STEPS[nextStep(p.dog)].at));
  const meds = new Set(G.dogs.filter(d => d.state === 'station' && d.station.kind === 'exam' &&
    ((nextStep(d) === 'med' && !G.players.some(p => p.item === d.med)) || (nextStep(d) === 'cone' && !G.players.some(p => p.item === 'cone'))))
    .map(d => nextStep(d) === 'cone' ? 'cone' : d.med));
  for (const { q, m } of glowPads) {
    m.visible = q.i !== undefined ? !q.dog && nextUp.has(q.kind) : meds.has(q.kind);
    m.material.opacity = pulse;
  }
  if (laneView) {
    laneView.position.z = wz(fastLane());
    const left = stockPeriod - G.t%stockPeriod;
    laneView.material.opacity = !calmMotion.matches && left<2 ? .72+.22*Math.cos(left*9) : .86;
  }
  expressViews.forEach((items,i) => {
    for (const kind of stock) items[kind].visible = G.counters[i].kind === kind;
  });
  puddleViews.forEach((m, i) => {
    const q = G.puddles[i]; m.visible = !!q;
    if (q) { m.position.set(wx(q.x), 0.02 + i * 0.0004, wz(q.y)); m.rotation.z = q.x; m.scale.setScalar(q.r / U * Math.min(1, (9 - q.life) * 4 + 0.2)); m.material.opacity = Math.min(0.7, q.life * 0.35); }
  });

  G.players.forEach((p, i) => {
    const v = views.players[i], speed = track(v, p, dt);
    turn(v, p.work ? Math.atan2(p.work.x - p.x, p.work.y - p.y) : Math.atan2(p.face.x, p.face.y), 16, dt);
    if (p.treatCd > v.lastCd) v.throwT = 0.28;
    v.lastCd = p.treatCd;
    v.root.visible = mode !== 'menu';
    animatePerson(v, p.stun > 0 ? 0 : speed, dt, { item: p.item, work: p.work, stun: p.stun > 0, leash: p.dog, reach: p.hold && p.hold.door.state === 'closed', phase: i });
  });

  G.dogs.forEach((d, i) => {
    const v = views.dogs[i], o = views.owners[i];
    let at = d;
    if (d.state === 'home') { v.leave += dt; at = { x: 40 - v.leave * 70, y: 300 }; }
    v.root.visible = d.state !== 'away' && v.leave < 2.6;
    v.lift = damp(v.lift, d.station ? stationViews[d.station.i].lift : 0, 14, dt);
    const speed = track(v, at, dt);
    if (v.root.visible) {
      v.grow = Math.min(1, v.grow + dt * 3.5);
      v.root.scale.setScalar(LOOKS[d.look].size * (v.grow < 1 ? 0.2 + Math.sin(v.grow * 2.1) * 0.93 : 1));
      v.root.position.y = v.lift; dressDog(v, d);
      if (d.station) turn(v, 1.15, 12, dt); else if (speed > 12 && v.heading !== undefined) turn(v, v.heading, d.state === 'zoom' ? 24 : 11, dt); else turn(v, v.yaw, 1, dt);
      animateDog(v, d, speed, dt);
      if (mode === 'menu') {
        v.root.rotation.y = [.48, -.15, -.55][i];
        v.head.rotation.x -= .22;
        v.head.rotation.z = Math.sin(clock * 1.6 + i * 2) * .13;
      }
    }
    o.root.visible = d.wanted && v.leave < 2.6;
    if (o.root.visible) {
      const os = track(o, { x: -62 - Math.floor(i / 3) * 34 - v.leave * 70, y: d.state === 'home' ? 300 : 262 + (i % 3) * 36 }, dt);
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

  const mv = views.mailman, mm = G.mailman;
  mv.root.visible = !!(mm && mm.active && mode !== 'menu');
  if (mv.root.visible) {
    const ms = track(mv, mm, dt);
    turn(mv, Math.abs(mm.y - 300) < 90 ? Math.PI / 2 : 0, 8, dt);
    animatePerson(mv, ms, dt, { wave: Math.abs(mm.y - 300) < 90, phase: 4 });
  }

  for (const f of G.floats) {
    const fid = f.id ?? f;
    if (seenFloats.has(fid)) continue;
    seenFloats.add(fid);
    if (/POP|Bonk/.test(f.text)) burst(f.x, f.y, ['#ffd84d', '#ffffff'], 12);
    else if (/ZOOMIES|Mailman/.test(f.text)) burst(f.x, f.y, ['#ffd84d', '#ff7a4d', '#ffffff'], 18, GEO.ball, 0.4, 0.18);
    else if (/Good dog|All better|Coned/.test(f.text)) burst(f.x, f.y + 20, ['#ff6f8b', '#ff9db0'], 7, HEART, 1.3, 0.15);
    else if (/Squeaky|^Dry |sharp|Checked|X-ray clear|Clean|Triage/.test(f.text)) burst(f.x, f.y + 20, ['#ffd84d', '#ffffff', '#8fe0d6'], 14, GEO.ball, 1.2, 0.12);
    else if (/Fed|Played|zoomed out|went home/.test(f.text)) burst(f.x, f.y + 26, ['#ff6f8b', '#ff9db0'], 9, HEART, 0.9, 0.17);
    else if (/is here$|arrived/.test(f.text)) burst(45, f.y, ['#ffffff'], 8);
  }
  updateAtmosphere(dt);
  updateBall(dt); updatePuffs(dt);
  frameCamera();
  if (mode === 'menu') {
    portrait.aspect = camera.aspect;
    portrait.updateProjectionMatrix();
    portrait.projectionMatrix.elements[8] = camera.aspect <= .9 ? 0 : -.44;
    portrait.projectionMatrix.elements[9] = camera.aspect <= .9 ? .4 : 0;
    const distance = Math.max(5.6, (camera.aspect <= .9 ? 6 : 10.9) / camera.aspect);
    portrait.position.set(8, .7 + distance * .32, distance);
    portrait.lookAt(8, .7, 0);
    renderer.render(scene, portrait);
  } else renderer.render(scene, camera);
  drawLabels();
}
