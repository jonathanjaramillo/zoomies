'use strict';
/* ---------- How turtles and the heat lamp look ----------
   Loaded after stations.js, and built from the same parts as the dogs. */
Object.assign(LOOKS, {
  slider:    { size: 1.08, coat: '#7fae58', under: '#f2dc8c', shell: '#4f7a45', plate: '#6f9c56', rim: '#dcc25e', cheek: '#e0533f' },
  slider1:   { size: 1.08, coat: '#6aa58c', under: '#f4e3a4', shell: '#35695f', plate: '#4f8c7c', rim: '#e6cf74', cheek: '#f09a3e' },
  box:       { size: 1.0,  coat: '#a5764a', under: '#efd29a', shell: '#6d4630', plate: '#e0a344', rim: '#8a5a3a' },
  box1:      { size: 1.0,  coat: '#8d8a5c', under: '#ece0ae', shell: '#54482f', plate: '#cfc06a', rim: '#6f6240' },
  tortoise:  { size: 1.3,  coat: '#cdb27c', under: '#ecdcb2', shell: '#a27a45', plate: '#c99f5e', rim: '#8a6436' },
  tortoise1: { size: 1.3,  coat: '#a39d8c', under: '#ddd6c2', shell: '#6b6156', plate: '#94887a', rim: '#564d44' },
});

function buildTurtle(look) {
  const k = LOOKS[look], root = group(scene), body = group(root);
  root.scale.setScalar(k.size);
  const torso = group(body, 0, 0.24, 0);
  part(torso, GEO.ball, k.shell, [0, 0.03, 0], [0.36, 0.29, 0.42]);
  part(torso, GEO.ball, k.under, [0, -0.06, 0], [0.33, 0.13, 0.39]);
  part(torso, GEO.ring, k.rim, [0, -0.01, 0], [0.35, 0.41, 0.42], [Math.PI / 2, 0, 0]);
  // Raised plates: one down the middle, then a ring round it
  const plate = (x, z, r) => {
    const y = 0.03 + 0.29 * Math.sqrt(Math.max(0, 1 - (x / 0.36) ** 2 - (z / 0.42) ** 2));
    part(torso, GEO.ball, k.plate, [x, y - 0.012, z], [r, 0.035, r], [z * 1.5, 0, -x * 1.9]);
  };
  for (const z of [-0.2, 0, 0.2]) plate(0, z, 0.095);
  for (const s of [-1, 1]) for (const z of [-0.2, 0, 0.2]) plate(s * 0.19, z, 0.08);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => {
    const g = group(body, s * 0.25, 0.15, f * 0.26); g.userData.at = [s * 0.25, f * 0.26];
    part(g, GEO.ball, k.coat, [s * 0.03, -0.03, f * 0.03], [0.095, 0.11, 0.115]);
    for (const t of [-1, 0, 1]) part(g, GEO.ball, k.under, [s * 0.03 + t * 0.04, -0.11, f * 0.03 + 0.09], 0.022);
    return g;
  });
  const tail = group(body, 0, 0.18, -0.4);
  part(tail, GEO.cone, k.coat, [0, 0, -0.05], [0.05, 0.14, 0.05], [-Math.PI / 2, 0, 0]);
  const neck = group(body, 0, 0.25, 0.3);
  part(neck, GEO.ball, k.coat, [0, 0.03, 0.06], [0.1, 0.1, 0.17], [-0.5, 0, 0]);
  const head = group(neck, 0, 0.15, 0.2);
  part(head, GEO.ball, k.coat, [0, 0, 0], [0.175, 0.16, 0.18]);
  part(head, GEO.ball, k.under, [0, -0.06, 0.05], [0.13, 0.08, 0.135]);
  const lids = [-1, 1].map(s => {
    part(head, GEO.ball, DARK, [s * 0.105, 0.035, 0.115], [0.04, 0.047, 0.036]);
    part(head, GEO.ball, '#ffffff', [s * 0.1, 0.055, 0.145], 0.012);
    if (k.cheek) part(head, GEO.ball, k.cheek, [s * 0.15, 0.005, 0.02], [0.035, 0.035, 0.075]);
    part(head, GEO.ball, DARK, [s * 0.02, 0, 0.178], 0.008);
    return part(head, GEO.ball, k.coat, [s * 0.107, 0.05, 0.118], [0.046, 0.05, 0.042]); // sleepy eyelids
  });
  // The same things that come and go on dogs
  const mud = group(torso), face = group(head), suds = group(torso), drops = group(torso), scarf = group(torso), bow = group(head), plaster = group(torso);
  for (const [x, z, r] of [[0.2, 0.12, 0.1], [-0.16, -0.2, 0.12], [0.05, -0.02, 0.09], [-0.24, 0.1, 0.08], [0.16, -0.26, 0.08]])
    part(mud, GEO.ball, '#6b4a30', [x, 0.03 + 0.29 * Math.sqrt(1 - (x / 0.36) ** 2 - (z / 0.42) ** 2), z], [r, r * 0.45, r]);
  part(face, GEO.ball, '#6b4a30', [0.06, 0.13, 0.03], [0.07, 0.04, 0.07]);
  for (let i = 0; i < 14; i++) part(suds, GEO.ball, '#ffffff', [Math.sin(i * 2.4) * 0.24, 0.27 + (i % 3) * 0.04, Math.cos(i * 1.9) * 0.28], 0.07 + (i % 4) * 0.02);
  for (let i = 0; i < 9; i++) part(drops, GEO.ball, '#7ed3ec', [Math.sin(i * 0.7) * 0.36, 0.08 + (i % 3) * 0.05, Math.cos(i * 0.7) * 0.41], [0.03, 0.045, 0.03]);
  for (const a of [0.7, -0.7]) box(plaster, '#f3cfa4', 0.2, 0.03, 0.075, [0, 0.35, 0], 0.012).rotation.y = a;
  const cone = new THREE.Mesh(CONE, CONE_MAT); cone.scale.setScalar(0.55); cone.castShadow = true; head.add(cone);
  return { shell: true, extras: { mud, face, suds, drops, scarf, bow, plaster, cone, legs: [] }, lift: 0, root, body, torso, legs, tail, neck, head, lids,
    walk: 0, yaw: Math.PI / 2, px: null, leave: 0, grow: 0, tuck: 0, held: 0 };
}

function animateTurtle(v, d, speed, dt, held) {
  const tucked = hiding(d), eat = d.eat > 0, go = held ? 0 : Math.min(1, speed / 25), big = calmMotion.matches ? 0.4 : 1;
  // Snaps shut, then comes out one cautious bit at a time.
  const peek = tucked && d.hide < 2 ? 0.55 : 1;
  v.tuck = damp(v.tuck, tucked ? peek : 0, tucked && peek === 1 ? 20 : 4, dt);
  v.held = damp(v.held, held ? 1 : 0, 14, dt);
  v.walk += dt * (2 + speed * 0.14);
  const s = Math.sin(v.walk), out = 1 - v.tuck, basking = d.station && d.station.kind === 'lamp' && !tucked;
  v.body.position.y = -v.tuck * 0.09 + Math.abs(s) * 0.015 * go;
  v.body.rotation.set(0, 0, s * 0.06 * go + (tucked ? Math.sin(clock * 30) * 0.02 * big * Math.max(0, d.hide - 8) : 0));
  v.legs.forEach((leg, i) => {
    const step = (i === 0 || i === 3 ? s : -s), [x, z] = leg.userData.at;
    leg.position.set(x * (1 - v.tuck * 0.5), 0.15 + v.tuck * 0.07 + Math.max(0, step) * 0.04 * go, z * (1 - v.tuck * 0.5) + step * 0.06 * go);
    leg.rotation.x = v.held ? Math.sin(clock * 3 + i * 1.6) * 0.5 * v.held * out : 0; // swimming in mid-air
    leg.scale.setScalar(Math.max(0.05, 1 - v.tuck * 0.8));
  });
  v.tail.scale.setScalar(Math.max(0.05, out)); v.tail.rotation.y = Math.sin(clock * 2 + d.phase) * 0.3;
  const stretch = basking ? 0.08 : 0;
  v.neck.position.set(0, 0.25 - v.tuck * 0.03, 0.3 - v.tuck * 0.38 + s * 0.02 * go);
  v.neck.scale.setScalar(Math.max(0.05, 1 - v.tuck * 0.55));
  v.head.position.set(0, 0.15 + stretch - (eat ? 0.13 : 0), 0.2 + (eat ? 0.05 : 0));
  v.head.rotation.set(eat ? 0.4 + Math.sin(clock * 9) * 0.18 : basking ? -0.3 : 0, go < 0.3 && !eat ? Math.sin(clock * 0.5 + d.phase) * 0.45 : 0, 0);
  const blink = Math.sin(clock * 0.8 + d.phase) > 0.95, shut = basking || blink;
  v.lids.forEach(l => { l.position.y = shut ? 0.045 : 0.088; l.position.z = shut ? 0.126 : 0.098; });
}
// Held out in both hands, like a full tray.
function holdTurtle(v, carrier) {
  const p = views.players[carrier.i], a = p.yaw;
  v.root.position.set(p.root.position.x + Math.sin(a) * 0.62, 0.5 + p.body.position.y, p.root.position.z + Math.cos(a) * 0.62);
  v.yaw = a; v.root.rotation.y = a; v.lift = 0.5;
}

/* A sandy basking table with a lamp that hangs over it */
STATION_LOOKS.lamp = g => {
  for (const x of [-0.86, 0.86]) for (const z of [-0.36, 0.36]) part(g, GEO.cyl, CARE.wood, [x, 0.1, z], [0.07, 0.2, 0.07]);
  box(g, '#a86f47', 2.1, 0.24, 1.06, [0, 0.28, 0], 0.06);
  box(g, '#ecd7a4', 1.94, 0.08, 0.92, [0, 0.4, 0], 0.03);
  part(g, GEO.ball, '#b9ab98', [0, 0.42, 0], [0.56, 0.07, 0.36]); // flat basking rock
  for (const [x, z, r] of [[-0.78, 0.26, 0.09], [-0.66, 0.34, 0.06], [0.8, 0.3, 0.08]]) part(g, GEO.ball, '#a39685', [x, 0.46, z], [r, r * 0.7, r]);
  const dish = group(g, 0.72, 0.46, -0.1); part(dish, GEO.cyl, CARE.blue, [0, 0, 0], [0.17, 0.05, 0.17]); part(dish, GEO.cyl, '#9adcea', [0, 0.025, 0], [0.14, 0.02, 0.14]);
  for (let i = 0; i < 4; i++) part(g, GEO.cone, i % 2 ? '#5f9f63' : '#7cb66f', [-0.8 + (i % 2) * 0.13, 0.62, -0.32 + i * 0.05], [0.05, 0.36, 0.05], [0, 0, (i - 1.5) * 0.22]);
  // Post, arm and shade
  part(g, GEO.cyl, CARE.steel, [0.5, 1.05, -0.44], [0.04, 1.4, 0.04]);
  part(g, GEO.cyl, CARE.steel, [0.25, 1.74, -0.3], [0.035, 0.6, 0.035], [0.5, 0, Math.PI / 2 - 0.05]);
  part(g, GEO.cone, CARE.coral, [0, 1.66, -0.16], [0.3, 0.32, 0.3]);
  const bulb = lamp('#ffb347'); part(g, GEO.ball, bulb, [0, 1.5, -0.16], 0.13);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.62, 1.05, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.set(0, 0.97, -0.08); g.add(beam);
  return { lift: 0.48, tick(q, d, busy, dt, v) {
    v.on = damp(v.on || 0, busy ? 1 : d ? 0.35 : 0, 4, dt);
    bulb.emissiveIntensity = 0.15 + v.on * 1.5; beam.material.opacity = v.on * (0.26 + Math.sin(clock * 3) * 0.03);
    if (busy && v.every(0.5)) burst(q.x + rand(-16, 16), q.y, ['#ffe2a6', '#ffd27a'], 1, GEO.ball, 1.0, 0.07);
  } };
};
ROOM_ICONS.warm = c => {
  c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fill(); c.lineWidth = 4.5; c.lineCap = 'round';
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); c.lineTo(Math.cos(a) * 21, Math.sin(a) * 21); c.stroke(); }
};
CARE_ICONS['HEAT LAMP'] = c => { c.scale(0.46, 0.46); c.fillStyle = c.strokeStyle = '#e08a2c'; ROOM_ICONS.warm(c); };
CARE_ICONS.HIDING = c => {
  c.fillStyle = '#4f7a45'; c.beginPath(); c.arc(0, 4, 10, Math.PI, 0); c.fill(); c.fillStyle = '#dcc25e'; c.beginPath(); c.roundRect(-11, 3, 22, 4, 2); c.fill();
};
