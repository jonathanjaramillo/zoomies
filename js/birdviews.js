'use strict';
/* ---------- How birds, their cages and their perches look ----------
   Loaded after stations.js, and built from the same parts as the dogs. */
Object.assign(LOOKS, {
  parrot:     { size: 1.12, coat: '#d9433b', under: '#e5594c', wing: '#3f7fc4', band: '#f2c23c', tail: '#3f7fc4', face: '#fff3e6', beak: '#3a3230', long: 0.46 },
  parrot1:    { size: 1.12, coat: '#3a86c8', under: '#f2b93a', wing: '#2f6cab', band: '#57a65b', tail: '#2f6cab', face: '#fff3e6', beak: '#3a3230', long: 0.46 },
  cockatiel:  { size: 0.98, coat: '#9aa0a8', under: '#b9bec4', wing: '#868d96', band: '#f5f3ec', tail: '#7b828b', face: '#f6dc6a', beak: '#b9a892', cheek: '#ee8a3c', crest: '#f0cf52', long: 0.36 },
  cockatiel1: { size: 0.98, coat: '#f7f0d8', under: '#fffaf0', wing: '#efe2b4', band: '#fffaf0', tail: '#efe2b4', face: '#f6dc6a', beak: '#e6b79a', cheek: '#ee8a3c', crest: '#f0cf52', long: 0.36 },
  canary:     { size: 0.84, coat: '#f6cb35', under: '#fbdc68', wing: '#e5b021', band: '#fff0b0', tail: '#dba51c', face: '#f9d64e', beak: '#f0a07a', long: 0.24 },
  canary1:    { size: 0.84, coat: '#ef8f3a', under: '#f7ab62', wing: '#d97825', band: '#ffe0bd', tail: '#cf6f1f', face: '#f39a48', beak: '#f4c0a0', long: 0.24 },
});
const PERCH_UP = 1.72, CAGE_UP = 0.92, AIR_UP = 2.15;
const birdUp = d => d.air ? AIR_UP : roosting(d) ? PERCH_UP : inCage(d) ? CAGE_UP : riding(d) ? 0.54 * LOOKS[G.dogs[d.ride].look].size : 0;
const RING = new THREE.RingGeometry(0.9, 1, 48);

function buildBird(look) {
  const k = LOOKS[look], root = group(scene), body = group(root);
  root.scale.setScalar(k.size);
  const torso = group(body, 0, 0.3, 0); torso.rotation.x = -0.5; // upright, with the tail down behind
  part(torso, GEO.ball, k.coat, [0, 0, 0], [0.17, 0.18, 0.25]);
  part(torso, GEO.ball, k.under, [0, -0.035, 0.06], [0.145, 0.15, 0.2]);
  const tail = group(torso, 0, 0.02, -0.2);
  for (const s of [-1, 0, 1]) part(tail, GEO.ball, s ? k.tail : k.coat, [s * 0.035, 0, -k.long * 0.45], [0.04, 0.022, k.long * 0.55], [0, s * 0.12, 0]);
  const wings = [-1, 1].map(s => {
    const g = group(torso, s * 0.14, 0.07, 0.06);
    part(g, GEO.ball, k.wing, [s * 0.02, -0.04, -0.12], [0.045, 0.125, 0.22]);
    part(g, GEO.ball, k.band, [s * 0.03, 0.0, -0.05], [0.042, 0.07, 0.12]);
    return g;
  });
  const feet = [-1, 1].map(s => {
    const g = group(body, s * 0.075, 0.1, 0.03);
    part(g, GEO.cyl, k.beak, [0, 0, 0], [0.014, 0.13, 0.014]);
    for (const t of [-1, 0, 1]) part(g, GEO.ball, k.beak, [t * 0.028, -0.075, 0.035], [0.014, 0.014, 0.045], [0, t * 0.4, 0]);
    return g;
  });
  const head = group(body, 0, 0.55, 0.1);
  part(head, GEO.ball, k.coat, [0, 0, 0], [0.155, 0.15, 0.15]);
  for (const s of [-1, 1]) {
    part(head, GEO.ball, k.face, [s * 0.075, -0.005, 0.065], [0.075, 0.085, 0.08]);
    part(head, GEO.ball, DARK, [s * 0.105, 0.03, 0.105], [0.029, 0.034, 0.026]);
    part(head, GEO.ball, '#ffffff', [s * 0.104, 0.045, 0.126], 0.009);
    if (k.cheek) part(head, GEO.ball, k.cheek, [s * 0.132, -0.04, 0.05], [0.025, 0.04, 0.04]);
  }
  const small = look.startsWith('canary') ? 0.75 : 1;
  part(head, GEO.cone, k.beak, [0, -0.02, 0.17], [0.05 * small, 0.12 * small, 0.045 * small], [Math.PI / 2 + 0.5, 0, 0]);
  const jaw = part(head, GEO.ball, k.beak, [0, -0.06, 0.14], [0.03 * small, 0.02, 0.04]);
  const crest = group(head, 0, 0.12, 0.02);
  if (k.crest) for (let i = 0; i < 4; i++) part(crest, GEO.ball, k.crest, [0, 0.06 - i * 0.004, -0.02 - i * 0.03], [0.018, 0.1 - i * 0.012, 0.024], [-0.35 - i * 0.25, 0, 0]);
  // The same things that come and go on dogs
  const mud = group(torso), face = group(head), suds = group(torso), drops = group(torso), scarf = group(torso), bow = group(head, 0.09, 0.13, 0), plaster = group(torso);
  for (const s of [-1, 1]) part(bow, GEO.ball, '#e94f64', [s * 0.045, 0, 0], [0.045, 0.032, 0.02], [0, 0, s * 0.4]);
  part(bow, GEO.ball, '#fff3dc', [0, 0, 0.01], 0.02);
  for (const a of [0.7, -0.7]) box(plaster, '#f3cfa4', 0.12, 0.05, 0.02, [0, 0.0, 0.25], 0.008).rotation.z = a;
  const cone = new THREE.Mesh(CONE, CONE_MAT); cone.position.set(0, -0.02, 0.02); cone.scale.setScalar(0.48); cone.castShadow = true; head.add(cone);
  // Music notes for the canary, and the rings a squawk sends out along the floor
  const notes = look.startsWith('canary') ? [0, 1].map(() => {
    const g = group(root);
    part(g, GEO.ball, '#7a4fa3', [0, 0, 0], [0.055, 0.042, 0.03], [0, 0, 0.4]); part(g, GEO.cyl, '#7a4fa3', [0.045, 0.11, 0], [0.012, 0.22, 0.012]);
    part(g, GEO.ball, '#7a4fa3', [0.08, 0.19, 0], [0.045, 0.018, 0.015], [0, 0, -0.5]);
    g.traverse(m => { m.castShadow = false; }); g.visible = false; return g;
  }) : [];
  const rings = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: '#ff7a5c', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.visible = false; root.add(m); return m;
  });
  return { bird: true, extras: { mud, face, suds, drops, scarf, bow, plaster, cone, legs: [] }, lift: 0, root, body, torso, tail, wings, feet, head, jaw, crest, notes, rings,
    walk: 0, yaw: Math.PI / 2, px: null, leave: 0, grow: 0, flap: 0, held: 0, look: 0, lookAt: 0 };
}

function animateBird(v, d, speed, dt, held) {
  const loud = d.squawk > 0, warn = d.warn > 0, eat = d.eat > 0, sing = singing(d), big = calmMotion.matches ? 0.4 : 1;
  v.root.visible &&= !(covered(d) && cageViews[d.cage].drop > 0.8); // tucked away under the cover
  if (inCage(d) || roosting(d)) turn(v, Math.sin(clock * 0.3 + d.phase) * 0.7, 3, dt); // mostly facing us
  if (riding(d)) turn(v, views.dogs[d.ride].yaw, 8, dt);
  v.flap = damp(v.flap, d.air ? 1 : loud ? 0.6 : d.grip > 0 ? 0.5 : 0, 12, dt);
  const beat = Math.sin(clock * (d.air ? 26 : 20)), breathe = Math.sin(clock * 3 + d.phase);
  v.body.position.y = d.air ? beat * -0.05 * big : sing ? Math.abs(Math.sin(clock * 5)) * 0.03 : 0;
  v.body.rotation.x = d.air ? 0.75 : 0;
  // Feathers puff up before a squawk.
  const puff = 1 + (warn ? 0.16 + Math.sin(clock * 24) * 0.025 * big : 0) + breathe * 0.012;
  v.torso.scale.set(puff, puff, 1);
  v.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.z = s * v.flap * (1.35 + beat * 0.75 * big) + s * (warn ? 0.22 : 0); w.rotation.y = s * v.flap * 0.25; });
  v.tail.rotation.x = v.flap * 0.3 + (sing ? Math.sin(clock * 10) * 0.08 : 0);
  v.feet.forEach(f => { f.rotation.x = d.air ? 1.2 : 0; });
  // Birds look about in quick jerks, not slow turns.
  if ((v.lookAt -= dt) <= 0) { v.lookAt = rand(0.5, 1.8); v.look = rand(-0.8, 0.8); }
  v.head.rotation.set(d.air ? -0.6 : eat ? 0.5 + Math.sin(clock * 16) * 0.3 : loud || sing ? -0.35 : 0, damp(v.head.rotation.y, d.air || loud ? 0 : v.look, 18, dt), sing ? Math.sin(clock * 4) * 0.2 : d.coaxer != null ? 0.35 : 0);
  v.jaw.position.y = -0.06 - (loud ? 0.035 : sing ? Math.max(0, Math.sin(clock * 13)) * 0.022 : 0);
  v.crest.rotation.x = warn || loud || d.air ? 0.25 : -0.35;
  v.notes.forEach((n, i) => {
    const t = (clock * 0.55 + i * 0.5) % 1; n.visible = sing && !!dt;
    n.position.set((i ? 0.22 : -0.22) + Math.sin(t * 6) * 0.07, 0.75 + t * 0.7, 0.1); n.scale.setScalar(Math.sin(t * Math.PI) * 1.2 + 0.01);
    n.rotation.y = -v.yaw;
  });
  v.rings.forEach((r, i) => {
    const t = loud ? (1.6 - d.squawk) / 1.2 - i * 0.16 : -1; r.visible = t > 0 && t < 1;
    if (!r.visible) return;
    r.position.y = (0.07 - v.root.position.y) / v.root.scale.x; r.scale.setScalar(0.4 + t * 7); r.material.opacity = (1 - t) * 0.55;
  });
}
// Perched on the right shoulder, facing the way the player does.
function holdBird(v, carrier) {
  const p = views.players[carrier.i], a = p.yaw, side = -0.5, ahead = -0.02;
  v.root.position.set(p.root.position.x + Math.cos(a) * side + Math.sin(a) * ahead, 0.74 + p.body.position.y, p.root.position.z - Math.sin(a) * side + Math.cos(a) * ahead);
  v.yaw = a; v.root.rotation.y = a; v.lift = 0.74;
}

/* A round wire cage on a little cabinet, with a cloth cover that drops over it */
let cageViews = [];
const COVER_SHAPE = new THREE.LatheGeometry([[0.03, 1.02], [0.2, 0.98], [0.38, 0.86], [0.49, 0.68], [0.53, 0.46], [0.55, 0.2], [0.6, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 36);
const HOOP = new THREE.TorusGeometry(1, 0.03, 6, 40), RIB = new THREE.TorusGeometry(1, 0.026, 5, 20, Math.PI);
function buildCage(parent, c) {
  const g = group(parent, wx(c.x), 0, wz(c.y)), color = ['#e4694f', '#3f8fb5', '#f2b441', '#7a5cc2'][c.i % 4], wire = '#f3e3b8';
  box(g, '#a86f47', 1.24, 0.52, 0.9, [0, 0.26, 0]);
  box(g, color, 1.08, 0.3, 0.03, [0, 0.27, 0.455], 0.03);
  part(g, GEO.ball, '#fff3dc', [0, 0.27, 0.485], 0.035);
  part(g, GEO.cyl, color, [0, 0.58, 0], [0.52, 0.11, 0.52]);
  part(g, GEO.cyl, '#ecd7a4', [0, 0.64, 0], [0.46, 0.02, 0.46]);
  for (const y of [0.92, 1.18]) part(g, HOOP, wire, [0, y, 0], 0.48, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; part(g, GEO.cyl, wire, [Math.cos(a) * 0.48, 0.9, Math.sin(a) * 0.48], [0.012, 0.58, 0.012]).castShadow = false; }
  for (let i = 0; i < 7; i++) part(g, RIB, wire, [0, 1.18, 0], [0.48, 0.42, 0.48], [0, i / 7 * Math.PI, 0]).castShadow = false;
  part(g, GEO.ring, color, [0, 1.68, 0], 0.075);
  part(g, GEO.cyl, '#8a5a34', [0, 0.91, 0], [0.03, 0.9, 0.03], [0, 0, Math.PI / 2]); // the perch inside
  part(g, GEO.cyl, '#9adcea', [0.3, 0.68, 0.16], [0.08, 0.08, 0.08]);
  const cover = moves(group(g, 0, 0.62, 0)), cloth = new THREE.Mesh(COVER_SHAPE, new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }));
  cloth.castShadow = cloth.receiveShadow = true; cover.add(cloth);
  // Moons and stars sewn round the front
  for (const [a, y, r] of [[-0.75, 0.32, 0.05], [-0.3, 0.52, 0.035], [0.05, 0.26, 0.06], [0.45, 0.5, 0.04], [0.85, 0.3, 0.05]]) part(cover, GEO.ball, '#fff3dc', [Math.sin(a) * 0.545, y, Math.cos(a) * 0.545], [r, r, 0.02], [0, a, 0]);
  part(cover, HOOP, '#fff3dc', [0, 0.03, 0], [0.595, 0.595, 0.8], [Math.PI / 2, 0, 0]);
  return { c, cover, drop: 0 };
}
function updateCages(dt) {
  for (const v of cageViews) {
    v.drop = damp(v.drop, G.covers[v.c.i] ? 1 : 0, 15, dt);
    v.cover.visible = v.drop > 0.02;
    // Folded away at the top, then pulled down over the bars
    v.cover.scale.set(0.9 + v.drop * 0.1, Math.max(0.05, v.drop), 0.9 + v.drop * 0.1); v.cover.position.y = 0.62 + (1 - v.drop) * 1.0;
  }
}
/* A pole with a crossbar, hugging the wall. The ones outside carry a birdhouse. */
function buildPerch(parent, q) {
  const g = group(parent, wx(q.x), 0, wz(q.y)), out = q.room === GATE, side = q.x < 30 || q.x > 930;
  part(g, GEO.cyl, '#8a5a34', [0, 0.05, 0], [0.17, 0.1, 0.17]);
  part(g, GEO.cyl, '#a86f47', [0, PERCH_UP / 2, 0], [0.045, PERCH_UP, 0.045]);
  part(g, GEO.cyl, '#c98d5a', [0, PERCH_UP - 0.03, 0], [0.045, 0.95, 0.045], side ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) part(g, GEO.ball, '#e4694f', side ? [0, PERCH_UP - 0.03, s * 0.48] : [s * 0.48, PERCH_UP - 0.03, 0], 0.07);
  if (!out) return;
  const h = group(g, 0, 1.12, 0.1);
  box(h, '#f3d9a0', 0.4, 0.4, 0.34, [0, 0, 0], 0.03); part(h, GEO.cyl, DARK, [0, 0.03, 0.172], [0.08, 0.01, 0.08], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) box(h, '#d2553f', 0.34, 0.05, 0.44, [s * 0.12, 0.26, 0], 0.015).rotation.z = -s * 0.6;
}
ROOM_ICONS.cages = c => {
  c.lineWidth = 4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-14, 16); c.lineTo(-14, -2); c.arc(0, -2, 14, Math.PI, 0); c.lineTo(14, 16); c.closePath(); c.stroke();
  c.lineWidth = 3; for (const x of [-5, 5]) { c.beginPath(); c.moveTo(x, 15); c.lineTo(x, -13); c.stroke(); }
  c.beginPath(); c.arc(0, -20, 3.5, 0, 7); c.stroke();
};
CARE_ICONS.CAGE = c => { c.scale(0.46, 0.46); c.strokeStyle = '#4d8f5b'; ROOM_ICONS.cages(c); };
CARE_ICONS['CALM IT'] = c => {
  c.fillStyle = '#d2553f'; c.beginPath(); c.moveTo(-9, -3); c.lineTo(-4, -3); c.lineTo(1, -8); c.lineTo(1, 8); c.lineTo(-4, 3); c.lineTo(-9, 3); c.fill();
  c.strokeStyle = '#d2553f'; c.lineWidth = 2; for (const r of [5, 9]) { c.beginPath(); c.arc(1, 0, r, -0.8, 0.8); c.stroke(); }
};
