'use strict';
/* Tubs, dryers, tables, the x-ray and the pharmacy counter: how they look and move.
   Each builder returns { lift, tick }: how high the dog stands, and an optional animation. */

const CARE = { steel: '#cdd6da', cream: '#fff3dc', white: '#fffaf0', teal: '#237979', wood: '#d8aa75', violet: '#8a6cc4', blue: '#3f8fb5', coral: '#e4694f', gold: '#f2b441' };
const lamp = color => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0, roughness: 0.4 });

function tableBase(g, top, leg) {
  for (const x of [-0.82, 0.82]) for (const z of [-0.36, 0.36]) part(g, GEO.cyl, leg, [x, 0.24, z], [0.06, 0.48, 0.06]);
  box(g, leg, 1.6, 0.07, 0.72, [0, 0.16, 0], 0.03);
  box(g, CARE.cream, 2.1, 0.12, 1.06, [0, 0.47, 0], 0.05);
  box(g, top, 1.94, 0.1, 0.92, [0, 0.55, 0], 0.05);
}
const STATION_LOOKS = {
  tub(g) {
    for (const x of [-0.72, 0.72]) for (const z of [-0.3, 0.3]) part(g, GEO.ball, CARE.gold, [x, 0.08, z], [0.12, 0.1, 0.12]);
    part(g, GEO.ball, CARE.white, [0, 0.42, 0], [1.08, 0.38, 0.58]);
    part(g, GEO.cyl, CARE.white, [0, 0.5, 0], [1.06, 0.2, 0.56]);
    part(g, GEO.ring, CARE.white, [0, 0.62, 0], [1.04, 0.55, 0.5], [Math.PI / 2, 0, 0]);
    part(g, GEO.cyl, '#7ccfe0', [0, 0.6, 0], [0.96, 0.06, 0.47]);
    // Taps at one end, duck and bottles at the other
    part(g, GEO.cyl, CARE.gold, [0.98, 0.82, -0.2], [0.045, 0.5, 0.045]);
    part(g, GEO.cyl, CARE.gold, [0.86, 1.04, -0.2], [0.045, 0.3, 0.045], [0, 0, Math.PI / 2]);
    for (const z of [-0.36, -0.04]) part(g, GEO.ball, CARE.coral, [0.98, 0.74, z], 0.07);
    const duck = moves(group(g, -0.78, 0.68, 0.2));
    part(duck, GEO.ball, '#ffcf53', [0, 0, 0], [0.13, 0.09, 0.1]); part(duck, GEO.ball, '#ffcf53', [0.07, 0.12, 0], 0.075); part(duck, GEO.cone, '#ff8a4c', [0.16, 0.12, 0], [0.03, 0.06, 0.03], [0, 0, -Math.PI / 2]);
    const suds = moves(group(g, 0, 0.64, 0));
    for (let i = 0; i < 20; i++) { const a = i * 2.4, k = 0.55 + (i % 4) * 0.13; part(suds, GEO.ball, '#ffffff', [Math.cos(a) * k * 0.95, 0.02, Math.sin(a) * k * 0.45], 0.09 + (i % 3) * 0.035); }
    return { lift: 0.3, tick(q, d, busy, dt, v) {
      const want = d && (nextStep(d) === 'bath' ? 0.25 + d.prog * 0.75 : 0.5);
      v.foam = damp(v.foam || 0, want || 0, 5, dt); suds.visible = v.foam > 0.03; suds.scale.set(1, v.foam * 1.3 + 0.01, 1);
      duck.position.y = 0.68 + Math.sin(clock * 2 + q.x) * 0.02; duck.rotation.z = Math.sin(clock * 1.6 + q.x) * 0.12;
      if (busy && v.every(0.13)) burst(q.x + rand(-30, 30), q.y + rand(-8, 14), ['#ffffff', '#cfeff7'], 1, GEO.ball, 0.95, 0.12);
    } };
  },
  dryer(g) {
    tableBase(g, '#c9b8ee', CARE.steel);
    // Blower on a stand behind the table
    box(g, CARE.violet, 0.5, 0.62, 0.34, [-0.78, 1.0, -0.42], 0.12);
    box(g, CARE.violet, 0.2, 0.5, 0.18, [-0.78, 0.6, -0.44], 0.05);
    part(g, GEO.cyl, CARE.cream, [-0.78, 1.04, -0.23], [0.2, 0.05, 0.2], [Math.PI / 2, 0, 0]);
    const fan = moves(group(g, -0.78, 1.04, -0.19));
    for (let i = 0; i < 3; i++) box(fan, '#5d469a', 0.3, 0.07, 0.02, [0, 0, 0], 0.01).rotation.z = i * 2.094 / 2;
    const nozzle = group(g, -0.46, 1.16, -0.32); nozzle.rotation.set(0.35, -0.5, -0.5);
    part(nozzle, GEO.cyl, CARE.cream, [0.12, 0, 0], [0.09, 0.34, 0.09], [0, 0, Math.PI / 2]);
    part(nozzle, GEO.cyl, '#ffcf53', [0.32, 0, 0], [0.13, 0.12, 0.13], [0, 0, Math.PI / 2]);
    const light = lamp('#6fd08c'); part(g, GEO.ball, light, [-0.62, 1.32, -0.3], 0.055);
    for (let i = 0; i < 3; i++) box(g, ['#fff3dc', '#ff9db0', '#8fcfc4'][i], 0.5, 0.09, 0.34, [0.68, 0.66 + i * 0.09, -0.3], 0.04); // towels
    return { lift: 0.6, tick(q, d, busy, dt, v) {
      v.spin = damp(v.spin || 0, busy ? 26 : 0, 3, dt); fan.rotation.z += v.spin * dt;
      light.color.set(busy ? '#ffb646' : '#6fd08c'); light.emissive.copy(light.color); light.emissiveIntensity = busy || d ? 0.9 : 0.2;
      if (busy && v.every(0.16)) burst(q.x + rand(-6, 14), q.y - 4, ['#ffffff', '#e6dcff'], 1, GEO.ball, 1.35, 0.09);
    } };
  },
  trim(g) {
    tableBase(g, '#f6b3a4', CARE.wood);
    // Vanity mirror with bulbs
    box(g, CARE.coral, 1.2, 0.72, 0.08, [0, 1.12, -0.52], 0.1);
    box(g, '#bfe6ee', 0.98, 0.52, 0.06, [0, 1.12, -0.48], 0.06);
    const bulbs = lamp('#ffe6a3'); bulbs.emissiveIntensity = 0.5;
    for (let i = 0; i < 5; i++) part(g, GEO.ball, bulbs, [-0.52 + i * 0.26, 1.49, -0.5], 0.06);
    // Grooming arm and tools
    part(g, GEO.cyl, CARE.steel, [0.92, 1.02, -0.3], [0.035, 1, 0.035]);
    part(g, GEO.cyl, CARE.steel, [0.74, 1.5, -0.3], [0.035, 0.38, 0.035], [0, 0, Math.PI / 2]);
    box(g, CARE.white, 0.4, 0.05, 0.3, [-0.74, 0.63, -0.26], 0.02);
    for (const s of [-1, 1]) { part(g, GEO.ring, CARE.teal, [-0.74 + s * 0.06, 0.68, -0.18], [0.05, 0.05, 0.08], [Math.PI / 2, 0, 0]); box(g, CARE.steel, 0.03, 0.02, 0.2, [-0.74 - s * 0.03, 0.68, -0.32], 0.01).rotation.y = s * 0.25; }
    return { lift: 0.6, tick(q, d, busy, dt, v) {
      bulbs.emissiveIntensity = damp(bulbs.emissiveIntensity, d ? 1.1 : 0.35, 6, dt);
      if (busy && v.every(0.12)) burst(q.x + rand(-24, 24), q.y, [LOOKS[d.look].coat, LOOKS[d.look].under], 1, GEO.ball, 1.2, 0.1);
    } };
  },
  exam(g) {
    tableBase(g, '#9cc8dc', CARE.steel);
    part(g, GEO.cyl, CARE.white, [0.98, 0.62, 0], [0.09, 0.8, 0.09], [Math.PI / 2, 0, 0]); // paper roll
    box(g, CARE.white, 1.9, 0.02, 0.6, [0, 0.61, 0], 0.01);
    // Lamp on a bent arm, and a pulse monitor
    part(g, GEO.cyl, CARE.steel, [-0.9, 1.1, -0.42], [0.035, 1.1, 0.035]);
    part(g, GEO.cyl, CARE.steel, [-0.66, 1.62, -0.38], [0.035, 0.5, 0.035], [0, 0, Math.PI / 2 - 0.15]);
    const glow = lamp('#fff0b8'); part(g, GEO.cone, CARE.teal, [-0.42, 1.6, -0.36], [0.2, 0.2, 0.2]); part(g, GEO.ball, glow, [-0.42, 1.5, -0.36], [0.13, 0.06, 0.13]);
    box(g, CARE.cream, 0.56, 0.44, 0.14, [0.62, 1.12, -0.46], 0.06); part(g, GEO.cyl, CARE.steel, [0.62, 0.78, -0.46], [0.04, 0.34, 0.04]);
    const screen = document.createElement('canvas'); screen.width = 96; screen.height = 64;
    const sc = screen.getContext('2d'), tex = new THREE.CanvasTexture(screen); tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.32), new THREE.MeshBasicMaterial({ map: tex })); face.position.set(0.62, 1.12, -0.38); g.add(face);
    return { lift: 0.6, tick(q, d, busy, dt, v) {
      glow.emissiveIntensity = damp(glow.emissiveIntensity, d ? 1.2 : 0.1, 6, dt);
      if (!v.every(0.08) && v.drawn) return;
      v.drawn = true; sc.fillStyle = '#17434b'; sc.fillRect(0, 0, 96, 64);
      sc.strokeStyle = d ? stressColor(d.stress) : '#4c8f91'; sc.lineWidth = 4; sc.beginPath();
      for (let x = 0; x <= 96; x += 4) { const k = ((x / 48 + (d ? clock * 1.2 : 0)) % 1 + 1) % 1; sc.lineTo(x, 34 - (d ? (k > 0.4 && k < 0.5 ? 22 : k >= 0.5 && k < 0.6 ? -14 : 0) : 0)); }
      sc.stroke(); tex.needsUpdate = true;
    } };
  },
  xray(g) {
    tableBase(g, '#8fcfc4', CARE.steel);
    for (const x of [-0.98, 0.98]) box(g, CARE.cream, 0.16, 1.5, 0.3, [x, 0.75, -0.3], 0.06);
    box(g, CARE.blue, 2.2, 0.3, 0.42, [0, 1.56, -0.3], 0.1);
    const beam = new THREE.MeshBasicMaterial({ color: '#7ff0ff', transparent: true, opacity: 0.4, depthWrite: false });
    const scan = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.86, 0.9), beam); scan.position.set(0, 1.02, 0); g.add(scan);
    const film = paint(256, 128, c => { // a bone on the lightbox
      c.fillStyle = '#123f52'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#d9f6ff'; c.beginPath();
      c.roundRect(76, 54, 104, 22, 10); for (const [x, y] of [[74, 50], [74, 80], [182, 50], [182, 80]]) { c.moveTo(x, y); c.arc(x, y, 17, 0, 7); } c.fill();
    });
    const board = new THREE.MeshBasicMaterial({ map: film }), f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.44), board); f.position.set(0, 1.0, -0.44);
    box(g, CARE.cream, 1.24, 0.56, 0.06, [0, 1.0, -0.49], 0.04); g.add(f);
    const light = lamp('#6fd08c'); part(g, GEO.ball, light, [0.9, 1.58, -0.06], 0.07);
    return { lift: 0.6, tick(q, d, busy, dt) {
      scan.visible = busy; scan.position.x = Math.sin(clock * 2.6) * 0.78; board.color.setScalar(d ? 1 : 0.55);
      light.color.set(busy ? '#ffb646' : '#6fd08c'); light.emissive.copy(light.color); light.emissiveIntensity = d ? 1 : 0.2;
    } };
  },
};

/* What a player carries, also used for the stock on the pharmacy counter */
const ITEM_LOOKS = {
  bowl(g) { part(g, GEO.cyl, '#d2553f', [0, 0, 0], [0.25, 0.16, 0.25]); part(g, GEO.ball, '#8a4b25', [0, 0.08, 0], [0.21, 0.09, 0.21]); },
  pill(g) {
    part(g, GEO.cyl, '#f08a3c', [0, 0.02, 0], [0.13, 0.28, 0.13]); part(g, GEO.cyl, '#fffaf0', [0, 0.2, 0], [0.145, 0.09, 0.145]);
    part(g, GEO.cyl, '#fffaf0', [0, 0.01, 0], [0.135, 0.13, 0.135]); part(g, HEART, '#e94f64', [0, 0.02, 0.13], [0.045, 0.045, 0.03]);
  },
  shot(g) {
    const s = group(g, 0, 0.06, 0); s.rotation.z = -1.0;
    part(s, GEO.cyl, '#d8f3fa', [0, 0, 0], [0.075, 0.3, 0.075]); part(s, GEO.cyl, '#49b8ac', [0, -0.05, 0], [0.08, 0.17, 0.08]);
    part(s, GEO.cyl, '#cdd6da', [0, 0.24, 0], [0.014, 0.2, 0.014]); part(s, GEO.cyl, '#fffaf0', [0, -0.22, 0], [0.03, 0.16, 0.03]); part(s, GEO.cyl, '#fffaf0', [0, -0.3, 0], [0.09, 0.03, 0.09]);
  },
  wrap(g) {
    part(g, GEO.cyl, '#fffaf0', [0, 0.02, 0], [0.17, 0.2, 0.17]); part(g, GEO.cyl, '#e8c9a0', [0, 0.02, 0], [0.07, 0.21, 0.07]);
    box(g, '#e94f64', 0.13, 0.045, 0.02, [0, 0.02, 0.17], 0.01); box(g, '#e94f64', 0.045, 0.13, 0.02, [0, 0.02, 0.17], 0.01);
  },
  cone(g) {
    const m = new THREE.Mesh(CONE, CONE_MAT); m.scale.setScalar(0.55); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.04, 0); g.add(m);
    part(g, GEO.ring, '#3f8fb5', [0, -0.05, 0], [0.15, 0.15, 0.18], [Math.PI / 2, 0, 0]);
  },
  mop(g) {
    const s = group(g, 0.05, 0.08, 0.05); s.rotation.x = 0.45;
    part(s, GEO.cyl, '#d8aa75', [0, 0.18, 0], [0.035, 0.92, 0.035]);
    box(s, '#3f8fb5', 0.34, 0.08, 0.12, [0, -0.28, 0], 0.03);
    for (let i = -2; i <= 2; i++) part(s, GEO.cyl, '#fffaf0', [i * 0.065, -0.36, 0], [0.032, 0.14, 0.032]);
  },
};
function buildPharmacy(parent, glows) {
  const pharm = ROOMS.find(r => r.kind === 'pharmacy'), pw = pharm ? pharm.w : 205, cx = pw / 2;
  const items = SUPPLIES.filter(q => q !== BIN && q.kind !== 'mop');
  const g = group(parent, wx(cx), 0, wz(572)), bw = (pw - 24) / U;
  box(g, '#b9713f', bw, 0.62, 0.82, [0, 0.31, 0], 0.05);
  box(g, CARE.cream, bw + 0.14, 0.1, 0.92, [0, 0.67, 0], 0.04);
  const trayColors = ['#8fcfc4', '#a9c6ea', '#f2b6a0', '#c9b8ee'];
  const trayW = Math.min(1.2, (bw - 0.3) / items.length - 0.14);
  items.forEach((q, i) => {
    const x = (q.x - cx) / U;
    box(g, trayColors[i % trayColors.length], trayW, 0.07, 0.72, [x, 0.75, 0], 0.03);
    const spots = items.length > 3 ? [[-0.24, -0.12], [0.24, 0.12]] : [[-0.36, -0.14], [0, 0.12], [0.36, -0.14]];
    for (const [dx, dz] of spots) { const it = group(g, x + dx, 0.94, dz); it.scale.setScalar(1.0); ITEM_LOOKS[q.kind](it); }
    glows.push({ q, at: [q.x, 530] });
  });
}
function buildMopStation(parent) {
  const m = LAYOUT.mop;
  const mat = new THREE.MeshStandardMaterial({ color: '#f2b441', roughness: 0.55 });
  const g = group(parent, wx(m.x), 0, wz(202));
  part(g, softBox(0.86, 0.62, 0.62, 0.08), mat, [0, 0.31, 0]);
  part(g, GEO.cyl, '#7ccfe0', [0, 0.61, 0], [0.34, 0.05, 0.24]);
  const handle = group(g, 0.12, 0.86, -0.05); handle.rotation.z = -0.22;
  part(handle, GEO.cyl, '#d8aa75', [0, 0.25, 0], [0.035, 0.95, 0.035]);
  return mat;
}
function buildPassThrough(parent) {
  const pt = LAYOUT.passThrough;
  const g = group(parent, wx(pt.x), 0, wz(pt.y));
  box(g, '#fff3dc', 1.4, 0.14, 0.86, [0, 0.88, 0], 0.04);
  box(g, '#ffcf53', 1.32, 0.05, 0.78, [0, 0.96, 0], 0.02);
  const items = {};
  for (const kind of ['bowl', 'pill', 'shot', 'wrap', 'cone']) {
    const it = moves(group(g, 0, 1.18, 0));
    ITEM_LOOKS[kind](it);
    it.scale.setScalar(1.35);
    it.visible = false;
    items[kind] = it;
  }
  return items;
}

/* Medallion pictures for the rooms that are not kennels, drawn around 0,0 */
const ROOM_ICONS = {
  wash(c) { c.beginPath(); c.moveTo(0, -21); c.bezierCurveTo(8, -8, 15, -1, 15, 7); c.arc(0, 7, 15, 0, Math.PI); c.bezierCurveTo(-15, -1, -8, -8, 0, -21); c.fill(); },
  salon(c) {
    c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-9, -19); c.lineTo(8, 8); c.moveTo(9, -19); c.lineTo(-8, 8); c.stroke();
    c.lineWidth = 4; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 11, 13, 6, 0, 7); c.stroke(); }
  },
  exam(c) { c.beginPath(); c.roundRect(-6, -19, 12, 38, 3); c.roundRect(-19, -6, 38, 12, 3); c.fill(); },
  xray(c) { c.rotate(-0.5); c.beginPath(); c.roundRect(-14, -5, 28, 10, 3); for (const x of [-15, 15]) for (const y of [-6, 6]) { c.moveTo(x, y); c.arc(x, y, 7.5, 0, 7); } c.fill(); },
  pharmacy(c) { c.rotate(-0.7); c.beginPath(); c.roundRect(-20, -9, 40, 18, 9); c.fill(); c.fillStyle = '#ffcf53'; c.beginPath(); c.roundRect(0, -9, 20, 18, [0, 9, 9, 0]); c.fill(); },
};

// A scalpel: handle, collar and curved blade.
ROOM_ICONS.surgery = c => {
  c.rotate(-0.75);
  c.beginPath(); c.roundRect(-24, -4.5, 25, 9, 4); c.fill();
  c.beginPath(); c.rect(3, -4.5, 3, 9); c.fill();
  c.beginPath(); c.moveTo(8, -5); c.lineTo(25, -5); c.quadraticCurveTo(20, 7, 8, 7); c.closePath(); c.fill();
};
STATION_LOOKS.surgery = g => {
  tableBase(g, '#198979');
  box(g, CARE.steel, .07, 1.9, .07, [-.92,1,-.46]);
  box(g, CARE.cream, .85,.09,.48, [-.57,1.94,-.46],.04);
  box(g, '#254253', .68,.46,.1, [.78,1.08,-.46],.04);
  const light = lamp('#57ebb5');
  box(g, light,.48,.05,.03,[.78,1.08,-.39]);
  box(g, light,.06,.29,.03,[.78,1.08,-.39]);
  return {lift:.6, tick(q,d,busy) { light.emissiveIntensity = busy ? 1+Math.sin(clock*7) : .2; }};
};
