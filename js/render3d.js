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
renderer.shadowMap.autoUpdate = false; // refreshShadows decides when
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
// The clinic and yard share one floor texture. Apply storm light in world
// space so the boundary stays at the outside wall as the camera moves.
const whiteLight = new THREE.Vector3(1,1,1);
const yardLight = { value: whiteLight.clone() };
function weatherMaterial(options) {
  const material = new THREE.MeshStandardMaterial(options);
  material.onBeforeCompile = shader => {
    shader.uniforms.yardLight = yardLight;
    shader.vertexShader = 'varying float yardX;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nyardX = (modelMatrix * vec4(transformed, 1.0)).x;');
    shader.fragmentShader = 'varying float yardX; uniform vec3 yardLight;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `outgoingLight *= mix(vec3(1.0), yardLight, smoothstep(${wx(627)}, ${wx(638)}, yardX));
      #include <opaque_fragment>`);
  };
  return material;
}
const mat = c => matCache[c] ||= weatherMaterial({ color: c, roughness: 0.75 });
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
// Marks a group that moves or hides on its own, so mergeStill leaves it alone.
const moves = g => { g.userData.moves = true; return g; };
const stillMat = weatherMaterial({ vertexColors: true, roughness: 0.75 });
// Joins every still, plainly colored piece under root into one or two meshes. The picture is the
// same, but the clinic no longer costs hundreds of draw calls, twice each because of shadows.
function mergeStill(root) {
  const plain = new Set(Object.values(matCache)), shared = new Set([...Object.values(GEO), HEART, CONE]), sets = {};
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert(), at = new THREE.Matrix4();
  (function visit(o) {
    if (o.userData.moves || !o.visible) return;
    if (o.isMesh && !o.isInstancedMesh && plain.has(o.material) && !o.children.length && o.matrixWorld.determinant() > 0)
      (sets[`${o.castShadow} ${o.receiveShadow}`] ||= []).push(o);
    o.children.forEach(visit);
  })(root);
  for (const list of Object.values(sets)) {
    let verts = 0, corners = 0;
    for (const { geometry: g } of list) { verts += g.attributes.position.count; corners += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * 3), index = new Uint32Array(corners);
    let v = 0, k = 0;
    for (const m of list) {
      const g = m.geometry, n = g.attributes.position.count, { r, g: green, b } = m.material.color;
      at.multiplyMatrices(toRoot, m.matrixWorld);
      const P = g.attributes.position.clone().applyMatrix4(at), N = g.attributes.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(at));
      pos.set(P.array, v * 3); nor.set(N.array, v * 3);
      for (let i = v; i < v + n; i++) { col[i * 3] = r; col[i * 3 + 1] = green; col[i * 3 + 2] = b; }
      if (g.index) for (let i = 0; i < g.index.count; i++) index[k++] = v + g.index.getX(i); else for (let i = 0; i < n; i++) index[k++] = v + i;
      v += n;
      m.removeFromParent(); if (!shared.has(g)) g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(index, 1));
    const m = new THREE.Mesh(g, stillMat);
    m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; root.add(m);
  }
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
let binMat, mopMat = null, passView = null, clinic = null, builtLayout = null, stationViews = [], glowPads = [];
const flat = (w, d, x, y, z, material, parent = scene) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; parent.add(m);
  return m;
};
const ball = { m: null, x: 740, y: 200, vx: 0, vy: 0 }; // each theme in themes.js brings its own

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
    theme.hall(c);
    let number = 0;
    for (const q of ROOMS) {
      const { x, y, w, kind } = q, cols = Math.round(w / 41), step = w / cols;
      const tone = kind === 'kennel' ? (Math.round(x / 205) + !q.top) % 3 : { wash: 0, salon: 1, exam: 2, surgery: 1, xray: 0, pharmacy: 1, tanks: 0, warm: 1, cages: 2 }[kind];
      c.fillStyle = theme.rooms[tone]; c.fillRect(x, y, w, 185);
      if (theme.roomTile) theme.roomTile(c, x, y, w); else {
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5; c.beginPath();
      for (let k = 1; k < cols; k++) { c.moveTo(x + k * step, y); c.lineTo(x + k * step, y + 185); }
      for (let k = 1; k < 5; k++) { c.moveTo(x, y + k * 37); c.lineTo(x + w, y + k * 37); }
      c.stroke();
      }
      // Inlaid border, stitched medallion and soft contact shadows.
      c.save(); c.translate(x,y);
      c.strokeStyle=theme.inlay[0]; c.lineWidth=12; c.strokeRect(6,6,w-12,173);
      c.strokeStyle=theme.inlay[1]; c.lineWidth=2; c.strokeRect(14,14,w-28,157);
      const shade = (cx,cy,r,wide=1) => {
        c.save(); c.translate(cx,cy); c.scale(wide,1);
        const g=c.createRadialGradient(0,0,r*.35,0,0,r);
        g.addColorStop(0,'#45334860'); g.addColorStop(1,'#45334800');
        c.fillStyle=g; c.fillRect(-r,-r,r*2,r*2); c.restore();
      };
      if (kind === 'kennel') { shade(48,q.top?48:137,44); shade(166,q.top?48:137,21); }
      for (const t of STATIONS) if (t.room === q.id) shade(t.x-x,t.y-y+10,38,1.55);
      for (const t of TANKS) if (t.room === q.id) shade(t.x-x,t.y-y+8,34,1.25);
      for (const t of CAGES) if (t.room === q.id) shade(t.x-x,t.y-y+8,34,1.15);
      if (kind === 'pharmacy') shade(102,148,42,2.3);
      c.translate(kind === 'kennel' ? 102 : kind === 'surgery' ? w/2 + 32 : w/2, // clear of the operating light
        kind === 'kennel' ? 94 : q.top ? 122 : kind === 'surgery' ? 51 : 78);
      c.fillStyle=theme.badges[tone];
      if (theme.badge) theme.badge(c,34,theme.badges[tone]); else { c.beginPath(); c.arc(0,0,34,0,7); c.fill(); }
      c.strokeStyle=theme.inlay[1];
      c.setLineDash([4,4]); c.beginPath(); c.arc(0,0,29,0,7); c.stroke(); c.setLineDash([]);
      c.fillStyle=c.strokeStyle='#fff9e8'; c.font='900 42px ui-rounded, system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (kind === 'kennel') c.fillText(++number, 0, 1); else ROOM_ICONS[kind](c);
      c.restore();
    }
    c.drawImage(theme.yard, 1240, 0, 680, 1200, 620, 0, 340, 600);

    // A trail from check-in to the exercise yard.
    for (let i=0; i<12; i++) {
      c.save(); c.translate(125+i*42,300+(i%2?8:-8)); c.rotate(Math.PI/2+.16*Math.sin(i));
      c.fillStyle=theme.trail;
      for(const [x,y,r] of [[0,3,6],[-7,-2,2.3],[-3,-6,2.4],[3,-6,2.4],[7,-2,2.3]]) {
        c.beginPath(); c.arc(x,y,r,0,7); c.fill();
      }
      c.restore();
    }
    c.fillStyle = theme.mat[0]; c.fillRect(MAT.x, MAT.y, MAT.w, MAT.h);
    c.strokeStyle = theme.mat[1]; c.lineWidth = 4; c.strokeRect(MAT.x + 7, MAT.y + 7, MAT.w - 14, MAT.h - 14);
    c.fillStyle = theme.mat[1]; c.beginPath(); c.ellipse(49, 308, 14, 11, 0, 0, 7); c.fill();
    for (const [x, y] of [[33, 294], [43, 285], [55, 285], [65, 294]]) { c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.fill(); }
  });
  flat(W / U, H / U, 0, 0, 0, weatherMaterial({ map: floor, roughness: 0.85 }), clinic);

  const body = theme.wall, { cap, skirt } = theme;
  const wall = (x, y, w, h, tall) => {
    const X = wx(x + w / 2), Z = wz(y + h / 2);
    part(clinic, softBox(w / U, tall, h / U, 0.02), body, [X, tall / 2, Z]);
    box(clinic, skirt, w/U+.045, .14, h/U+.045, [X,.08,Z], .025);
    box(clinic, cap, w / U + 0.08, 0.14, h / U + 0.08, [X, tall + 0.05, Z], 0.05);
  };
  // Outer walls: tall at the back, low at the front so they never hide the action.
  wall(-4, -4, 629, 14, 1.9);
  wall(-4, H - 10, 629, 12, 0.4);
  wall(-4, 0, 14, 240, 0.8); wall(-4, 360, 14, 240, 0.8);
  // Inner walls, skipping the outer ones and the furniture, which are drawn separately.
  for (const w of WALLS) if (!w.own) wall(w.x, w.y, w.w, w.h, 0.8);

  // Entrance: posts and a striped awning
  for (const y of [236, 364]) box(clinic, theme.post, 0.3, 1.5, 0.3, [wx(3), 0.75, wz(y)]);
  for (let i = 0; i < 8; i++) part(clinic, softBox(0.6, 0.09, 0.42), theme.awning[i % 2 ? 0 : 1], [wx(-4), 1.55, wz(244 + i * 16)], 1, [0, 0, 0.35]);

  // Back wall: windows and sign
  if (theme.facade) theme.facade(clinic); else for (const x of [55, 560]) {
    const glass = windowGlass();
    box(clinic, '#ffffff', 1.7, 0.95, 0.1, [wx(x), 1.15, wz(10)]);
    part(clinic, softBox(1.45, 0.7, 0.1), glass, [wx(x), 1.15, wz(12)]);
    box(clinic, '#ffffff', 0.08, 0.75, 0.12, [wx(x), 1.15, wz(13)], 0.02);
  }
  const sign = paint(1024, 200, c => {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    theme.sign(c, LAYOUT.sign === 'BOARDING' ? '' : LAYOUT.sign);
  });
  box(clinic, theme.signFrame, 6.1, 1.3, 0.16, [wx(307), 1.35, wz(11)], 0.08);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.08), new THREE.MeshStandardMaterial(theme.signGlow ? { map: sign, emissiveMap: sign, emissive: '#ffffff', emissiveIntensity: theme.signGlow } : { map: sign }));
  face.position.set(wx(307), 1.35, wz(15)); clinic.add(face);

  // Kennel beds and water bowls
  for (const q of ROOMS) if (q.kind === 'kennel') {
    const i = Math.round(q.x / 205) + (q.top ? 0 : 3), x = q.x + 48, y = q.top ? 48 : 552, c = theme.beds[i % 3];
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
    const pivot = moves(d.vertical ? group(clinic, wx(d.x), 0, wz(d.y - HALF)) : group(clinic, wx(d.x - HALF), 0, wz(d.y)));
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
      const item = moves(group(g,0,.95,0));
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
    glowPads.push({ q, at: [q.x, q.y + (q.y > 415 ? -42 : 42)] });
    return Object.assign(v, { q });
  });
  SHELVES.forEach((s, i) => buildShelf(clinic, s, i));
  tankViews = TANKS.map(t => buildTank(clinic, t));
  cageViews = CAGES.map(c => buildCage(clinic, c));
  for (const q of PERCHES) buildPerch(clinic, q);
  if (LAYOUT.supplies.length) buildPharmacy(clinic, glowPads);
  mopMat = LAYOUT.mop ? buildMopStation(clinic) : null;
  passView = LAYOUT.passThrough ? buildPassThrough(clinic) : null;
  for (const p of glowPads) {
    p.m = flat(2.4, 1.5, wx(p.at[0]), 0.035, wz(p.at[1]), new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, depthWrite: false }), clinic);
    p.m.receiveShadow = false; p.m.visible = false;
  }
  mergeStill(clinic);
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
  if (style === 'beanie') {
    part(head, GEO.ball, shirt, [0, 0.18, -0.02], [0.44, 0.32, 0.42]);
    part(head, GEO.ring, '#fffaf0', [0, 0.1, -0.01], [0.41, 0.41, 0.32], [Math.PI / 2, 0, 0]);
    part(head, GEO.ball, '#fffaf0', [0, 0.5, -0.04], 0.12);
  }
  if (style === 'curly') {
    for (const [x, y, z, s] of [[-0.26, 0.3, -0.05, 0.18], [0.26, 0.3, -0.05, 0.18], [0, 0.4, -0.04, 0.2], [-0.34, 0.12, -0.1, 0.16], [0.34, 0.12, -0.1, 0.16], [0, 0.26, -0.28, 0.19]])
      part(head, GEO.ball, hair, [x, y, z], s);
  }
  if (style === 'bob') {
    for (const s of [-1, 1]) part(head, GEO.ball, hair, [s * 0.34, -0.06, -0.08], [0.14, 0.3, 0.2]);
    part(head, GEO.ball, hair, [0, -0.06, -0.28], [0.32, 0.28, 0.16]);
  }
  if (style === 'headband') {
    part(head, GEO.ring, shirt, [0, 0.15, -0.01], [0.41, 0.41, 0.26], [Math.PI / 2 - 0.12, 0, 0]);
    for (const [x, z] of [[-0.12, 0.04], [0, 0.02], [0.12, 0.04], [-0.06, -0.08], [0.06, -0.08]])
      part(head, GEO.cone, hair, [x, 0.44, z], [0.08, 0.18, 0.08]);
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
  dachshund:  { breed: 'dachshund', size: 1.08, coat: '#9e4726', under: '#c46c3b', leg: '#9e4726', long: 0.78, eye: DARK, collar: '#ffcf53', ear: '#753118', short: 0.44 },
  dachshund1: { breed: 'dachshund', size: 1.08, coat: '#2d2624', under: '#c47a3e', leg: '#c47a3e', long: 0.78, eye: DARK, collar: '#e94f64', ear: '#1f1a18', short: 0.44 },
  shepherd:   { breed: 'shepherd',  size: 1.46, coat: '#c98842', under: '#e8c48a', leg: '#d99a4c', long: 0.54, eye: DARK, collar: '#237979', saddle: '#2b2522', ear: '#2b2522', mask: '#2b2522' },
  shepherd1:  { breed: 'shepherd',  size: 1.44, coat: '#8b857e', under: '#d6cfc7', leg: '#a69f96', long: 0.54, eye: DARK, collar: '#c93434', saddle: '#262321', ear: '#262321', mask: '#262321' },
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
  if (id === 'beagle' || id === 'dane' || id === 'shepherd') part(torso, GEO.ball, k.saddle, [0, 0.06, -0.06], [0.265, 0.23, L * 0.68]);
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
  if (k.mask) part(head, GEO.ball, k.mask, [0, -0.075, 0.3], [0.16, 0.125, 0.175]);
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
    if (id === 'husky' || id === 'shepherd') {
      part(g, GEO.cone, id === 'shepherd' ? k.ear : k.coat, [0, 0.15, 0], [0.11, id === 'shepherd' ? 0.34 : 0.3, 0.08]);
      part(g, GEO.cone, id === 'shepherd' ? '#d9a46c' : '#f6c9c0', [0, 0.12, 0.045], [0.06, 0.21, 0.045]);
    } else if (id === 'beagle' || id === 'golden' || id === 'dane' || id === 'dachshund') part(g, GEO.ball, k.ear, [s * 0.11, -0.18, 0], [0.06, id === 'dachshund' ? 0.28 : id === 'golden' ? 0.26 : 0.24, 0.13], [0, 0, s * 0.2]);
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
  else if (id === 'shepherd') {
    part(tail, GEO.cyl, k.coat, [0, 0.06, -0.1], [0.06, 0.36, 0.06], [-0.95, 0, 0]);
    part(tail, GEO.ball, k.saddle, [0, 0.01, -0.27], [0.065, 0.11, 0.065]);
  } else {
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
  v.body.rotation.set((o.run ? 0.32 : 0.14) * go, 0, s * 0.07 * go);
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
    if (o.cup && !i) to = [-0.44, 0.52, 0.32];
    if (i && v.throwT > 0) to = [0.32, 0.65 + v.throwT * 2, 0.62 - v.throwT * 2.6];
    if (o.stun) to = [side * 0.55, 0.85, 0];
    h.position.set(damp(h.position.x, to[0], 22, dt), damp(h.position.y, to[1], 22, dt), damp(h.position.z, to[2], 22, dt));
  });
  v.fall = damp(v.fall || 0, o.stun && o.slip ? 1 : 0, 15, dt); // flat on their back, then up again
  if (o.stun && !o.slip) { v.body.rotation.x = -0.35; v.body.rotation.z = Math.sin(clock * 16) * 0.16; }
  if (v.fall > 0.01) { v.body.rotation.x += (-1.4 - v.body.rotation.x) * v.fall; v.body.position.y += 0.34 * v.fall; }
  if (o.run && go > 0.5 && dt && (v.dust = (v.dust || 0) - dt) <= 0) { v.dust = 0.09; burst(v.px, v.py, ['#fff8ea', '#eadfc8'], 1, GEO.ball, 0.1, 0.12); }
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
  v.sit = damp(v.sit, d.resist > 0 || d.state === 'waiting' || (d.calm && still > 0.8 && !eat && !d.need && !d.wanted) ? 1 : 0, 8, dt);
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
  if (d.splash > G.t) {
    v.body.rotation.z += Math.sin(clock*38)*.27*big;
    v.head.rotation.z += Math.sin(clock*38-.8)*.45*big;
  }
  if (d.dig > 0) {
    v.body.rotation.x = .32;
    v.head.rotation.x = .55;
    v.legs[0].rotation.x = Math.sin(clock*18)*.85*big;
    v.legs[1].rotation.x = -v.legs[0].rotation.x;
  }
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
  SURGERY(c) { c.scale(.46,.46); c.fillStyle='#228879'; ROOM_ICONS.surgery(c); },
  CHECKUP(c) { c.scale(0.48, 0.48); c.fillStyle = '#e94f64'; ROOM_ICONS.exam(c); },
  'X-RAY'(c) { c.scale(0.46, 0.46); c.fillStyle = '#3f8fb5'; ROOM_ICONS.xray(c); },
  PILLS(c) { c.scale(0.5, 0.5); c.fillStyle = '#e4694f'; ROOM_ICONS.pharmacy(c); },
  SHOT(c) { c.rotate(0.8); c.fillStyle = '#49b8ac'; c.fillRect(-3.5, -4, 7, 10); c.fillStyle = '#33291f'; c.fillRect(-0.8, -11, 1.6, 7); c.fillRect(-1.2, 6, 2.4, 4); c.fillRect(-4, 9, 8, 2); },
  BANDAGE(c) { c.rotate(-0.6); c.fillStyle = '#eebd8a'; c.beginPath(); c.roundRect(-10, -4.5, 20, 9, 4.5); c.fill(); c.fillStyle = '#fff3dc'; c.fillRect(-3.5, -4.5, 7, 9); },
  TREAT(c) { c.rotate(-0.5); c.fillStyle = '#c98242'; c.beginPath(); c.roundRect(-6, -2.5, 12, 5, 2); for (const x of [-7, 7]) for (const y of [-3, 3]) { c.moveTo(x, y); c.arc(x, y, 3.6, 0, 7); } c.fill(); },
  CONE(c) { c.fillStyle = '#7ccfe0'; c.strokeStyle = '#3f8fb5'; c.lineWidth = 2; c.beginPath(); c.moveTo(-9, -6); c.lineTo(9, -6); c.lineTo(5, 7); c.lineTo(-5, 7); c.closePath(); c.fill(); c.stroke(); },
};
const careLabel = d => { const key = nextStep(d); return key === 'med' ? { pill: 'PILLS', shot: 'SHOT', wrap: 'BANDAGE' }[d.med] : key && STEPS[key].label.toUpperCase(); };
const PROMPT_KEYS = { use: 'E', leash: 'Q', treat: 'F' }, PAD_KEYS = { use: 'A', leash: 'X', treat: 'B' };
let padActive = false; // true while this player is using a gamepad
// What the nearest station or counter would do for this player, as [key, words].
function promptFor(p) {
  const q = nearestStation(p), d = q && q.dog;
  if (q && p.dog && !d && nextStep(p.dog) && STEPS[nextStep(p.dog)].at === q.kind) return ['leash', q.kind === 'tub' ? 'Into the tub' : 'Onto the table'];
  if (d) {
    const key = nextStep(d), here = key && STEPS[key].at === q.kind;
    if (p.work === q) return null;
    if (hiding(d)) return ['treat', 'Coax it out'];
    if (here && STEPS[key].hand) return ['use', `Hold to ${STEPS[key].verb}`];
    if (here && key === 'med') return p.item === d.med ? ['use', 'Give medicine'] : null;
    if (here && key === 'cone') return p.item === 'cone' ? ['use', 'Put cone on'] : null;
    return here || p.dog ? null : ['leash', 'Take down'];
  }
  const ham = hamHint(p) || birdHint(p);
  if (ham) return ham;
  if (coneTarget(p)) return ['use', 'Put cone on'];
  const pass = !armsFull(p) && nearPassThrough(p);
  if (pass) {
    if (pass.item && !p.item) return ['use', `Grab ${ITEMS[pass.item]}`];
    if (!pass.item && p.item && p.item !== 'mop') return ['use', 'Set on counter'];
    if (pass.item && p.item && p.item !== 'mop') return ['use', `Swap for ${ITEMS[pass.item]}`];
  }
  const s = !armsFull(p) && nearestSupply(p);
  const cat = !p.dog && G.dogs.find(c => c.cat && ['free', 'waiting'].includes(c.state) && region(c) === region(p) && dist(p, onShelf(c) ? SHELVES[c.perch].floor : c) < 50);
  if (cat && onShelf(cat)) return ['treat', 'Leave a treat, step away'];
  if (cat && !p.item && !(cat.flee > 0)) return cat.stress >= CAT.hissAt && cat.eat <= 0 ? ['treat', 'Calm it with a treat'] : ['leash', 'Pick up'];
  const turtle = turtleHint(p);
  if (turtle) return turtle;
  return s && s !== BIN ? ['use', p.item === s.kind ? 'Put back' : `Take ${ITEMS[s.kind]}`] : null;
}
function drawPrompt(p) {
  if (p.i !== (netCoop.role === 'client' ? 1 : 0)) return; // hints are only for whoever is at this screen
  const hint = p.stun > 0 ? null : promptFor(p);
  if (!hint) return;
  const key = (padActive ? PAD_KEYS : PROMPT_KEYS)[hint[0]], low = p.y > 480, [x, y0] = screen(p.x, p.y, low ? 2.1 : 0), y = y0 + (low ? -14 : 34);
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
// Tickets sit on top of these labels, so anything that would end up behind one slides down below it.
let ticketBoxes = [];
function measureTickets() {
  ticketBoxes = [...ticketsEl.children].map(t => {
    const r = t.getBoundingClientRect(), flag = t.lastElementChild;
    return { left: r.left, right: r.right, bottom: flag.textContent ? flag.getBoundingClientRect().bottom : r.bottom };
  }).filter(b => b.right > b.left);
}
const slideDown = (x, half, top) => ticketBoxes.reduce((s, b) => x + half > b.left && x - half < b.right ? Math.max(s, b.bottom + 7 - top) : s, 0);
function drawLabels() {
  ctx.clearRect(0, 0, viewW, viewH);
  if (mode === 'menu' || mode === 'ready') return;
  measureTickets();
  drawShiftEffects();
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
    let [x, y] = screen(d.x, d.y, 1.4 * LOOKS[d.look].size + (d.station ? stationViews[d.station.i].lift : onShelf(d) ? SHELF_UP : inTank(d) ? TANK_UP : d.bird ? birdUp(d) + (riding(d) ? 0.75 : 0) : 0) + (G.players.some(p => p.dog === d && !isDog(d)) ? 1.1 : 0)); const zoom = d.state === 'zoom';
    const step = STEPS[nextStep(d)], busy = d.station && step && step.at === d.station.kind && (step.hand || step.auto) && !hiding(d);
    const kind = hiding(d) ? 'HIDING' : d.warn > 0 ? 'CALM IT' : zoom || busy || d.air || (d.eat > 0 && !d.station) ? null : onShelf(d) || (d.cat && d.state === 'free' && d.stress >= CAT.hissAt) ? 'TREAT' : (d.ham && hamLabel(d)) ? hamLabel(d) : (d.bird && birdLabel(d)) ? birdLabel(d) : step ? careLabel(d) : d.wanted ? 'HOME' : d.need === 'food' ? 'FOOD' : d.need === 'play' ? 'PLAY' : null;
    const triage = d.urgent && G.t < d.triageUntil;
    ctx.font = font(13);
    y += slideDown(x, kind ? ctx.measureText(kind).width / 2 + 21 : 38, y - (triage ? (kind ? 60 : 34) : kind ? 42 : busy ? 23 : 6));
    meter(x, y, 36, d.stress / 100, stressColor(d.stress));
    if (inTank(d) && d.climb > 0) meter(x, y + 12, 50, d.climb, '#ef4b4b'); // nearly over the rim
    if (d.coaxer != null) meter(x, y + 12, 50, d.coax, '#5cb85c'); // on its way down to you
    if (busy) {
      const by = y - 15; pill(x, by, 76, 16, '#33291f'); pill(x, by, 70, 10, '#5a4d40');
      ctx.fillStyle = '#5fd0e6'; ctx.beginPath(); ctx.roundRect(x - 35, by - 5, Math.max(10, 70 * d.prog), 10, 5); ctx.fill();
    }
    if (kind) {
      const by = y - 25 + (calmMotion.matches ? 0 : Math.sin(clock * 5 + d.phase) * 2);
      ctx.font = font(13); const w = ctx.measureText(kind).width + 38;
      pill(x, by, w + 4, 30, '#33291f'); pill(x, by, w, 26, '#fffaf0');
      bubbleIcon(kind, x - w / 2 + 16, by);
      ctx.fillStyle = '#33291f'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(kind, x - w / 2 + 30, by + 1);
    }
    if (triage) {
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
    x = clamp(x, half, viewW - half); y = Math.max(16, y); y += slideDown(x, half, y - 12);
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
// The squirrel faces local +Z, like the dogs. Its root follows the same
// ground target the dogs chase, with the bounding motion above that point.
function buildSquirrel() {
  const root = group(scene), body = group(root), head = group(body,0,.67,.32);
  const tail = group(body,0,.32,-.28), feet = [];
  const fur = '#ce622c', rust = '#a54322', cream = '#ffdfae', ink = '#38221e';
  const oval = (parent, color, x,y,z, a,b,c, tilt=0) =>
    part(parent,GEO.ball,color,[x,y,z],[a,b,c],[tilt,0,0]);
  oval(body,fur,0,.38,0,.30,.32,.45,.32);
  oval(body,cream,0,.34,.18,.24,.27,.32,.32);
  oval(head,fur,0,0,0,.36,.32,.33);
  oval(head,cream,0,-.09,.24,.25,.16,.16);
  oval(head,ink,0,-.015,.397,.066,.05,.046);
  for (const side of [-1,1]) {
    const ear = group(head,side*.225,.245,-.06);
    ear.rotation.z = -side*.26;
    oval(ear,rust,0,0,0,.104,.18,.087);
    oval(ear,'#f39a76',0,.01,.054,.068,.119,.046);
    oval(head,ink,side*.201,.043,.259,.065,.084,.057);
    oval(head,'#fffaf0',side*.21,.078,.303,.022,.022,.017);
    oval(body,fur,side*.195,.275,-.18,.164,.212,.215);
    for (const front of [false,true]) {
      const foot = group(body,side*.18,.2,front ? .25 : -.23);
      oval(foot,rust,0,-.1,.025,.095,.095,.15);
      feet.push(foot);
    }
  }
  // Overlapping lobes form a curled brush with a pale tip.
  oval(tail,rust,0,.19,-.22,.19,.36,.19,-.78);
  oval(tail,fur,0,.55,-.49,.30,.52,.32,-.24);
  oval(tail,'#ed843a',0,.91,-.40,.31,.335,.40,.32);
  oval(tail,cream,0,.94,-.13,.205,.215,.25,.62);
  root.visible = false;
  root.scale.setScalar(0.6);
  return {root,body,head,tail,feet};
}
const squirrelView = buildSquirrel(), holeViews = [];
function updateYardViews() {
  const {root,body,head,tail,feet} = squirrelView;
  root.visible = mode !== 'menu' && G.events.squirrel > G.t;
  if (root.visible) {
    const pos = squirrelPosition(), t = G.t, phase = t*21;
    const motion = calmMotion.matches ? 0 : 1;
    root.position.set(wx(pos.x),0,wz(pos.y));
    root.rotation.y = Math.atan2(220*Math.cos(2*t),145*Math.cos(t));
    body.position.y = motion*.19*Math.max(0,Math.sin(phase));
    body.rotation.x = motion*.12*Math.cos(phase);
    head.rotation.x = -.18-body.rotation.x*.6;
    tail.rotation.x = motion*.18*Math.sin(phase-.9);
    tail.rotation.z = .18+motion*.13*Math.sin(8*t);
    feet.forEach((foot,i) => foot.rotation.x = motion*(i%2?1:-1)*.75*Math.cos(phase));
  }
  while (holeViews.length < G.events.holes.length) {
    const hole = group(scene);
    part(hole,GEO.ball,'#51352b',[0,.022,0],[.44,.032,.36]);
    for (let i=0;i<10;i++) {
      const a = i*Math.PI/5;
      part(hole,GEO.ball,i%2?'#ac7044':'#925736',[.43*Math.cos(a),.04,.35*Math.sin(a)],[.15,.09,.13]);
    }
    holeViews.push(hole);
  }
  holeViews.forEach((v,i) => {
    const h = G.events.holes[i];
    v.visible = !!h && mode !== 'menu';
    if (h) v.position.set(wx(h.x),0,wz(h.y));
  });
}
function updateAtmosphere(dt) {
  updateYardViews();
  const night = mode !== 'menu' && !!G.level.night;
  const rain = mode !== 'menu' && !!G.level.rain;
  const light = night ? theme.night : theme.light;
  scene.background.set(light.sky);
  hemi.color.set(light.hemi); hemi.groundColor.set(light.ground); hemi.intensity = light.hemiPower;
  sun.color.set(light.sun); sun.intensity = light.sunPower;
  // A lamp at zero still costs time on every pixel, so switch it right off by day.
  for (const l of nightLamps) { l.intensity = light.lamps; l.visible = light.lamps > 0; }
  if (winGlass) { winGlass.color.set(light.glass); winGlass.emissive.set(light.glow); winGlass.emissiveIntensity = light.glowPower; }
  if (theme.tick && !calmMotion.matches) theme.tick(dt);
  const remaining = G.events.thunder - G.t;
  if (mode !== 'menu' && mode !== 'ready' && remaining > 0) {
    const elapsed = THUNDER_SECONDS - remaining;
    const pulse = at => Math.max(0, 1 - Math.abs(elapsed - at) / .22);
    const flash = calmMotion.matches ? 0 : pulse(.62) + .75*pulse(2.75);
    const strength = Math.min(1, elapsed / .35, remaining / .65);
    yardLight.value.set(.33 + flash, .44 + flash*1.1, .66 + flash*1.25)
      .lerp(whiteLight, 1 - strength);
  } else yardLight.value.copy(whiteLight);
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
function buildPlayerView(p, i) {
  const av = AVATARS[p.avatar ?? i] || AVATARS[i % AVATARS.length];
  const v = buildPerson(av.shirt, av.skin, av.hair, av.style);
  v.avatar = p.avatar ?? i;
  v.lastCd = 0;
  v.mark = part(v.root, new THREE.TorusGeometry(0.5, 0.045, 6, 32), av.shirt, [0, 0.03, 0], 1, [Math.PI / 2, 0, 0]);
  v.mark.castShadow = false;
  if (leashes[i]) leashes[i].forEach(l => { l.material = mat(av.shirt); });
  return v;
}
function buildViews() {
  if (views) for (const v of [...views.players, ...views.dogs, ...views.owners, views.mailman]) discard(v.root);
  for (const m of treatViews.values()) scene.remove(m);
  treatViews.clear(); seenFloats.clear();
  shown = G;
  if (setTheme() || builtLayout !== LAYOUT) buildClinic();
  const mailman = buildPerson('#3b6ea5', '#e5b28a', '#4a3525', 'cap');
  box(mailman.body, '#8a5a34', 0.22, 0.32, 0.36, [-0.36, 0.42, 0], 0.04); // mail satchel
  mailman.root.visible = false;
  views = {
    players: G.players.map((p, i) => buildPlayerView(p, i)),
    dogs: G.dogs.map(d => d.cat ? buildCat(d.look) : d.ham ? buildHam(d.look) : d.shell ? buildTurtle(d.look) : d.bird ? buildBird(d.look) : buildDog(d.look)),
    owners: G.dogs.map((d, i) => [['#5a7fd0', '#e0a77c', '#3b2a20', ''], ['#8b62c4', '#f3c6a0', '#d99a3a', 'bun'], ['#e0912f', '#8a5a3c', '#231a16', 'cap'], ['#4f9a6a', '#c98d62', '#17110f', 'bun'], ['#d9608a', '#f0c09a', '#5a3320', ''], ['#4b5a78', '#a86f47', '#8f8a86', 'cap']][i % 6]).map(a => buildPerson(...a)),
    mailman,
  };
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

// Shadows follow every frame while anything travels or swings, since a late shadow would shimmer.
// When everyone is only breathing or wagging, every second frame looks the same for less work.
let shadowSkipped = false;
function refreshShadows() {
  const swinging = k => k > 0.01 && k < 0.99;
  const busy = [...views.players, ...views.dogs, ...views.owners, views.mailman].some(v => v.root.visible && (v.speed > 8 || swinging(v.grow) || v.fall > 0.01))
    || Math.hypot(ball.vx, ball.vy) > 4 || G.treats.some(t => t.fly > 0) || G.events.squirrel > G.t
    || doorViews.some(v => v.d.push > 0 || swinging(v.open)) || tankViews.some(v => swinging(v.open)) || cageViews.some(v => swinging(v.drop));
  shadowSkipped = !busy && !shadowSkipped;
  renderer.shadowMap.needsUpdate = !shadowSkipped;
}

function draw(realDt = 1 / 60) {
  const dt = mode === 'paused' ? 0 : Math.min(realDt, 0.1);
  clock += dt;
  if (shown !== G) { buildViews(); shadowSkipped = true; } // a new scene always gets fresh shadows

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
    if (v.tick) v.tick(q, d, !!step && step.at === q.kind && !hiding(d) && (step.auto ? mode !== 'ready' : G.players.some(p => p.work === q)) && dt > 0, dt, v);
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
  updateTanks(dt); updateCages(dt);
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
    if (views.players[i].avatar !== (p.avatar ?? i)) { discard(views.players[i].root); views.players[i] = buildPlayerView(p, i); }
    const v = views.players[i], speed = track(v, p, dt);
    turn(v, p.work ? Math.atan2(p.work.x - p.x, p.work.y - p.y) : Math.atan2(p.face.x, p.face.y), 16, dt);
    if (p.treatCd > v.lastCd) v.throwT = 0.28;
    v.lastCd = p.treatCd;
    v.root.visible = mode !== 'menu';
    animatePerson(v, p.stun > 0 ? 0 : speed, dt, { item: p.item || (armsFull(p) ? 'pet' : null), work: p.work, stun: p.stun > 0, slip: p.slip, run: p.run && !p.stun, leash: p.dog && !p.dog.ham && !p.dog.bird, cup: p.dog?.ham, reach: p.hold && p.hold.door.state === 'closed', phase: i });
  });

  G.dogs.forEach((d, i) => {
    const v = views.dogs[i], o = views.owners[i];
    let at = d;
    if (d.state === 'home') { v.leave += dt; at = { x: 40 - v.leave * 70, y: 300 }; }
    v.root.visible = d.state !== 'away' && v.leave < 2.6;
    v.lift = damp(v.lift, d.station ? stationViews[d.station.i].lift : onShelf(d) ? SHELF_UP : inTank(d) ? TANK_UP : d.bird ? birdUp(d) : 0, d.bird ? 6 : 14, dt);
    const speed = track(v, at, dt);
    if (v.root.visible) {
      v.grow = Math.min(1, v.grow + dt * 3.5);
      v.root.scale.setScalar(LOOKS[d.look].size * (v.grow < 1 ? 0.2 + Math.sin(v.grow * 2.1) * 0.93 : 1));
      v.root.position.y = v.lift; dressDog(v, d);
      if (d.station) turn(v, 1.15, 12, dt); else if (speed > 12 && v.heading !== undefined) turn(v, v.heading, d.state === 'zoom' ? 24 : 11, dt); else turn(v, v.yaw, 1, dt);
      const carrier = !isDog(d) && G.players.find(p => p.dog === d);
      if (carrier) (d.cat ? holdCat : d.ham ? holdHam : d.shell ? holdTurtle : holdBird)(v, carrier);
      if (inTank(d)) settleHam(v, d, dt);
      if (d.cat) animateCat(v, d, speed, dt, !!carrier); else if (d.ham) animateHam(v, d, speed, dt, !!carrier); else if (d.shell) animateTurtle(v, d, speed, dt, !!carrier); else if (d.bird) animateBird(v, d, speed, dt, !!carrier); else animateDog(v, d, speed, dt);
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
  G.players.forEach((p, i) => p.dog && isDog(p.dog)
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
    if (/^SHAKE/.test(f.text)) burst(f.x,f.y,['#75deff','#d8f3fa'],22,GEO.ball,.76,.12);
    else if (/^Dug a hole/.test(f.text)) burst(f.x,f.y,['#925736','#ac7044'],10,GEO.ball,.15,.1);
    else if (/^Splash/.test(f.text)) burst(f.x, f.y + 26, ['#7ed3ec', '#d8f3fa'], 14, GEO.ball, 0.2, 0.13);
    else if (/POP|Bonk|^Oof|HISSS|^Ouch/.test(f.text)) burst(f.x, f.y, ['#ffd84d', '#ffffff'], 12);
    else if (/ZOOMIES|Mailman/.test(f.text)) burst(f.x, f.y, ['#ffd84d', '#ff7a4d', '#ffffff'], 18, GEO.ball, 0.4, 0.18);
    else if (/Good dog|Purrr|All better|Coned/.test(f.text)) burst(f.x, f.y + 20, ['#ff6f8b', '#ff9db0'], 7, HEART, 1.3, 0.15);
    else if (/Squeaky|^Dry |sharp|Checked|X-ray clear|Clean|Triage/.test(f.text)) burst(f.x, f.y + 20, ['#ffd84d', '#ffffff', '#8fe0d6'], 14, GEO.ball, 1.2, 0.12);
    else if (/Fed|Played|zoomed out|went home/.test(f.text)) burst(f.x, f.y + 26, ['#ff6f8b', '#ff9db0'], 9, HEART, 0.9, 0.17);
    else if (/is here$|arrived/.test(f.text)) burst(45, f.y, ['#ffffff'], 8);
  }
  updateAtmosphere(dt);
  updateBall(dt); updatePuffs(dt);
  frameCamera(); refreshShadows();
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
