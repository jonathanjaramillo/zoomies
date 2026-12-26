'use strict';
/* ---------- How hamsters and their tanks look ----------
   Loaded after stations.js, and built from the same parts as the dogs. */
Object.assign(LOOKS, {
  syrian:  { size: 0.98, coat: '#e8a04f', under: '#fff6e4', ear: '#d98d86', patch: '#fff6e4' },
  syrian1: { size: 0.98, coat: '#f4e2c0', under: '#fffaf0', ear: '#e3a29b', patch: '#d9a867' },
  dwarf:   { size: 0.8,  coat: '#9a9690', under: '#f5f1ea', ear: '#c98f8b', stripe: '#55504c' },
  dwarf1:  { size: 0.8,  coat: '#b98a62', under: '#fff3e2', ear: '#c98f8b', stripe: '#6d4a33' },
  teddy:   { size: 1.06, coat: '#c98a5b', under: '#f8e6cd', ear: '#d98d86', fluff: '#dba67a' },
  teddy1:  { size: 1.06, coat: '#5a5560', under: '#d9d4dc', ear: '#c98f95', fluff: '#756f7c' },
});
const TANK_UP = 0.5;

function buildHam(look) {
  const k = LOOKS[look], root = group(scene), body = group(root);
  root.scale.setScalar(k.size);
  const torso = group(body, 0, 0.27, 0);
  part(torso, GEO.ball, k.coat, [0, 0, -0.05], [0.27, 0.25, 0.32]);
  part(torso, GEO.ball, k.under, [0, -0.07, 0.03], [0.225, 0.19, 0.28]);
  if (k.patch) part(torso, GEO.ball, k.patch, [0, 0.04, -0.09], [0.278, 0.225, 0.13]); // a band round the middle
  if (k.stripe) part(torso, GEO.ball, k.stripe, [0, 0.13, -0.07], [0.045, 0.135, 0.27]);
  if (k.fluff) for (let i = 0; i < 11; i++) part(torso, GEO.ball, i % 2 ? k.coat : k.fluff, [Math.sin(i * 2.4) * 0.2, 0.06 + Math.cos(i * 1.7) * 0.08, -0.05 - (i / 10) * 0.24], 0.1);
  part(torso, GEO.ball, k.ear, [0, -0.04, -0.37], [0.035, 0.035, 0.05]);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => {
    const g = group(body, s * 0.14, 0.09, f > 0 ? 0.16 : -0.2);
    part(g, GEO.ball, '#f0b4aa', [0, -0.045, 0.03], [0.05, 0.04, 0.075]);
    return g;
  });
  const head = group(body, 0, 0.36, 0.2);
  part(head, GEO.ball, k.coat, [0, 0, 0], [0.235, 0.21, 0.21]);
  part(head, GEO.ball, k.under, [0, -0.07, 0.09], [0.15, 0.11, 0.13]);
  const cheeks = [-1, 1].map(s => {
    part(head, GEO.ball, DARK, [s * 0.115, 0.035, 0.165], [0.04, 0.047, 0.034]);
    part(head, GEO.ball, '#ffffff', [s * 0.105, 0.057, 0.192], 0.012);
    for (const a of [-0.14, 0.1]) part(head, GEO.cyl, '#fffaf0', [s * 0.17, -0.05 + a * 0.12, 0.17], [0.005, 0.15, 0.005], [0, 0, Math.PI / 2 + s * a]).castShadow = false;
    return part(head, GEO.ball, k.under, [s * 0.12, -0.075, 0.08], [0.1, 0.085, 0.1]);
  });
  part(head, GEO.ball, '#e98a90', [0, -0.015, 0.215], [0.028, 0.02, 0.018]);
  box(head, '#fffdf4', 0.045, 0.04, 0.015, [0, -0.075, 0.215], 0.006); // front teeth
  const ears = [-1, 1].map(s => {
    const g = group(head, s * 0.145, 0.155, -0.02); g.rotation.z = -s * 0.45;
    part(g, GEO.ball, k.coat, [0, 0.03, 0], [0.075, 0.085, 0.035]);
    part(g, GEO.ball, k.ear, [0, 0.03, 0.02], [0.05, 0.06, 0.025]);
    return g;
  });
  // The same things that come and go on dogs
  const mud = group(torso), face = group(head), suds = group(torso), drops = group(torso), scarf = group(torso), bow = group(head, 0.1, 0.21, 0.04), plaster = group(torso);
  for (const a of [0.7, -0.7]) box(plaster, '#f3cfa4', 0.17, 0.03, 0.065, [0, 0.215, -0.09], 0.012).rotation.y = a;
  const cone = new THREE.Mesh(CONE, CONE_MAT); cone.position.set(0, -0.02, 0.02); cone.scale.setScalar(0.7); cone.castShadow = true; head.add(cone);
  return { ham: true, extras: { mud, face, suds, drops, scarf, bow, plaster, cone, legs: [] }, lift: 0, root, body, torso, legs, head, cheeks, ears,
    walk: 0, yaw: Math.PI / 2, px: null, leave: 0, grow: 0, dust: 0, sit: 0, held: 0 };
}

function animateHam(v, d, speed, dt, held) {
  const run = d.dash > 0 && d.pause <= 0 && d.eat <= 0, frozen = d.dash > 0 && d.pause > 0, eat = d.eat > 0, big = calmMotion.matches ? 0.4 : 1;
  const climbing = inTank(d) && !G.lids[d.tank], go = held || inTank(d) ? 0 : Math.min(1, speed / 60);
  v.walk += dt * (run ? 34 : 4 + speed * 0.25);
  v.held = damp(v.held, held ? 1 : 0, 14, dt);
  // Upright on its back feet to eat, look around or reach for the rim.
  v.sit = damp(v.sit, climbing || eat || frozen || (go < 0.15 && !held && Math.sin(clock * 0.6 + d.phase * 3) > 0.1) ? 1 : 0, 9, dt);
  const s = Math.sin(v.walk), breathe = Math.sin(clock * (frozen ? 16 : 5) + d.phase);
  v.body.position.set(0, (run ? Math.abs(s) * 0.07 * big : Math.abs(s) * 0.02 * go) + v.sit * 0.07, 0);
  v.body.rotation.set(-v.sit * 0.75, 0, s * 0.05 * go);
  v.torso.scale.set(1 + breathe * 0.02, 1 + breathe * 0.025, run ? 1.12 + s * 0.08 * big : 1);
  v.legs.forEach((leg, i) => {
    const front = i < 2, step = (i === 0 || i === 3 ? s : -s);
    leg.position.z = (front ? 0.16 : -0.2) + step * 0.08 * go;
    leg.position.y = 0.09 + (front ? v.sit * (0.1 + (climbing || eat ? Math.sin(clock * 20 + i * 3) * 0.035 : 0)) : 0) - v.held * 0.03;
    leg.rotation.x = front ? 0 : v.sit * 0.75;
  });
  v.head.rotation.set(v.sit * 0.55, go < 0.2 && !eat ? Math.sin(clock * 0.9 + d.phase) * 0.35 : 0, 0);
  const chew = eat ? 1.25 + Math.sin(clock * 24) * 0.12 : 1 + Math.max(0, Math.sin(clock * 11 + d.phase)) * 0.05;
  v.cheeks.forEach(c => c.scale.set(0.1 * chew, 0.085 * chew, 0.1 * chew));
  v.ears.forEach((e, i) => { e.rotation.x = run ? -0.8 : 0; e.rotation.z = (i ? -1 : 1) * 0.45 + (Math.sin(clock * 1.7 + d.phase + i * 2) > 0.96 ? 0.25 : 0); });
  if (run && dt && (v.dust -= dt) <= 0) { v.dust = 0.05; burst(d.x, d.y, ['#fff8ea', '#eadfc8'], 1, GEO.ball, 0.08, 0.1); }
}
// Cupped in the left hand, out of the way of whatever is in front.
function holdHam(v, carrier) {
  const p = views.players[carrier.i], a = p.yaw, side = -0.46, ahead = 0.34;
  v.root.position.set(p.root.position.x + Math.cos(a) * side + Math.sin(a) * ahead, 0.6 + p.body.position.y, p.root.position.z - Math.sin(a) * side + Math.cos(a) * ahead);
  v.yaw = a; v.root.rotation.y = a; v.lift = 0.5;
}
// Pottering about inside the glass, or up at the front with paws on the rim when there is no lid.
function settleHam(v, d, dt) {
  const open = !G.lids[d.tank], t = clock * 0.5 + d.phase * 5;
  v.root.position.x += (open ? Math.sin(t) * 0.12 : Math.sin(t) * 0.36);
  v.root.position.z += open ? 0.12 : Math.sin(t * 1.7) * 0.1;
  v.root.position.y += open ? d.climb * 0.42 : 0;
  turn(v, open ? 0.15 : Math.cos(t) > 0 ? 1.2 : -1.2, 7, dt);
}

/* A glass tank on a cabinet, with a wheel, bedding and a lid that hinges at the back */
const TANK_GLASS = new THREE.MeshStandardMaterial({ color: '#cfeef2', transparent: true, opacity: 0.2, roughness: 0.1, depthWrite: false });
let tankViews = [];
function buildTank(parent, t) {
  const g = group(parent, wx(t.x), 0, wz(t.y)), pad = ['#e4694f', '#3f8fb5', '#f2b441', '#4f9a6a'][t.i % 4], w = 1.56, dep = 0.88;
  box(g, '#a86f47', w, 0.4, dep, [0, 0.2, 0]);
  box(g, pad, w - 0.16, 0.22, 0.03, [0, 0.2, dep / 2 + 0.005], 0.03);
  part(g, GEO.ball, '#fff3dc', [0, 0.2, dep / 2 + 0.035], 0.035);
  box(g, '#ecd7a4', w - 0.08, 0.08, dep - 0.08, [0, 0.45, 0]);
  for (let i = 0; i < 9; i++) part(g, GEO.ball, i % 2 ? '#f6e7bf' : '#dcc183', [Math.sin(i * 2.4) * 0.6, 0.5, Math.cos(i * 1.9) * 0.3], [0.09, 0.03, 0.07]);
  // The wheel stands at the back, clear of the hamster
  const wheel = moves(group(g, 0.44, 0.83, -0.24));
  part(wheel, GEO.ring, pad, [0, 0, 0], [0.27, 0.27, 0.5]);
  for (let i = 0; i < 3; i++) part(wheel, GEO.cyl, '#fff3dc', [0, 0, 0], [0.014, 0.5, 0.014], [0, 0, i * Math.PI / 3]);
  const glass = (gw, gd, x, z) => { const m = new THREE.Mesh(softBox(gw, 0.7, gd, 0.01), TANK_GLASS); m.position.set(x, 0.79, z); g.add(m); };
  glass(w - 0.04, 0.03, 0, dep / 2 - 0.02); glass(w - 0.04, 0.03, 0, -dep / 2 + 0.02);
  glass(0.03, dep - 0.04, w / 2 - 0.02, 0); glass(0.03, dep - 0.04, -w / 2 + 0.02, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, '#fff3dc', 0.05, 0.74, 0.05, [x * (w / 2 - 0.02), 0.79, z * (dep / 2 - 0.02)], 0.01);
  for (const z of [-1, 1]) box(g, '#fff3dc', w, 0.05, 0.05, [0, 1.15, z * (dep / 2 - 0.02)], 0.01);
  for (const x of [-1, 1]) box(g, '#fff3dc', 0.05, 0.05, dep, [x * (w / 2 - 0.02), 1.15, 0], 0.01);
  // An open frame with bars, so you can still see who is inside
  const lid = moves(group(g, 0, 1.2, -dep / 2));
  for (const z of [0.05, dep - 0.03]) box(lid, pad, w + 0.04, 0.07, 0.1, [0, 0, z], 0.02);
  for (const x of [-1, 1]) box(lid, pad, 0.1, 0.07, dep, [x * (w / 2 - 0.03), 0, dep / 2], 0.02);
  for (let i = 1; i < 8; i++) box(lid, '#fff3dc', 0.025, 0.03, dep - 0.08, [-w / 2 + i * w / 8, 0, dep / 2], 0.008);
  part(lid, GEO.ball, '#ffcf53', [0, 0.05, dep - 0.03], 0.055);
  return { t, wheel, lid, open: 1 };
}
function updateTanks(dt) {
  for (const v of tankViews) {
    const d = tankPet(v.t), shut = !d || G.lids[v.t.i]; // an empty tank waits with its lid up
    v.open = damp(v.open, d && shut ? 0 : 1, 16, dt);
    v.lid.rotation.x = -1.75 * v.open;
    if (d && shut && d.stress < 50) v.wheel.rotation.z += dt * (2 + 2 * Math.sin(clock * 0.8 + v.t.i));
  }
}
ROOM_ICONS.tanks = c => {
  c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 17, 0, 7); c.stroke();
  c.lineWidth = 3; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; c.beginPath(); c.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); c.lineTo(-Math.cos(a) * 15, -Math.sin(a) * 15); c.stroke(); }
  c.beginPath(); c.arc(0, 0, 4.5, 0, 7); c.fill();
};
CARE_ICONS.LID = c => { c.fillStyle = '#7a4fa3'; c.beginPath(); c.roundRect(-10, -6, 20, 5, 2); c.arc(0, -8, 2.6, 0, 7); c.fill(); c.strokeStyle = '#3f8fb5'; c.lineWidth = 2; c.strokeRect(-8, 1, 16, 7); };
CARE_ICONS.CATCH = c => { c.strokeStyle = '#d2553f'; c.lineWidth = 2.6; c.beginPath(); c.arc(0, -1, 7, 0, 7); c.moveTo(-11, -1); c.lineTo(11, -1); c.moveTo(0, -11); c.lineTo(0, 9); c.stroke(); };
CARE_ICONS.TANK = c => { c.strokeStyle = '#3f8fb5'; c.lineWidth = 2.4; c.strokeRect(-9, -6, 18, 13); c.fillStyle = '#dcb765'; c.fillRect(-8, 3, 16, 3.5); };
function hamLabel(d) {
  if (d.dash > 0) return d.pause > 0 ? 'SCOOP' : 'CATCH';
  if (inTank(d) && !G.lids[d.tank]) return 'LID';
  return !inTank(d) && !d.station && !d.wanted && !nextStep(d) ? 'TANK' : null;
}
CARE_ICONS.SCOOP = CARE_ICONS.CATCH;
