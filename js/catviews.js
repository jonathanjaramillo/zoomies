'use strict';
/* ---------- How cats look and move ----------
   Loaded after render3d.js, and built from the same parts as the dogs. */
Object.assign(LOOKS, {
  tabby:    { size: 1.22, coat: '#e89a4a', under: '#fff1da', leg: '#e89a4a', tip: '#c9722c', ear: '#e89a4a', eye: '#5fae4e', collar: '#3f8fb5', stripe: '#c9722c', long: 0.4 },
  tabby1:   { size: 1.20,  coat: '#8d8a86', under: '#e9e5de', leg: '#8d8a86', tip: '#5b5855', ear: '#8d8a86', eye: '#e0b030', collar: '#e94f64', stripe: '#5b5855', long: 0.4 },
  siamese:  { size: 1.18, coat: '#f3e4cb', under: '#fff8ea', leg: '#5d4236', tip: '#5d4236', ear: '#5d4236', eye: '#3aa0e0', collar: '#7a5cc2', mask: '#6d4f40', long: 0.42 },
  siamese1: { size: 1.18, coat: '#f4eee6', under: '#fffaf2', leg: '#8f9ab0', tip: '#8f9ab0', ear: '#8f9ab0', eye: '#3aa0e0', collar: '#f2b441', mask: '#9ca6ba', long: 0.42 },
  tuxedo:   { size: 1.25, coat: '#34313a', under: '#ffffff', leg: '#ffffff', tip: '#34313a', ear: '#34313a', eye: '#e6c23c', collar: '#e94f64', long: 0.41 },
  tuxedo1:  { size: 1.25, coat: '#5f6b80', under: '#ffffff', leg: '#ffffff', tip: '#5f6b80', ear: '#5f6b80', eye: '#7cc46a', collar: '#ffcf53', long: 0.41 },
});
const SHELF_UP = 1.72;

function buildCat(look) {
  const k = LOOKS[look], root = group(scene), body = group(root), L = k.long;
  root.scale.setScalar(k.size);
  const torso = group(body, 0, 0.36, 0);
  part(torso, GEO.ball, k.coat, [0, 0, 0], [0.2, 0.21, L]);
  part(torso, GEO.ball, k.under, [0, -0.05, L * 0.45], [0.17, 0.17, L * 0.52]);
  if (k.stripe) for (let i = 0; i < 4; i++) part(torso, GEO.ring, k.stripe, [0, 0.03, -0.24 + i * 0.13], [0.178 - Math.abs(i - 1.6) * 0.012, 0.172, 0.16]);
  part(torso, GEO.ring, k.collar, [0, 0.11, L * 0.72], [0.15, 0.15, 0.24], [-0.6, 0, 0]);
  part(torso, GEO.ball, '#ffcf53', [0, 0, L * 0.72 + 0.14], 0.045); // bell
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => {
    const g = group(body, s * 0.11, 0.28, f * L * 0.62);
    part(g, GEO.cyl, k.leg === k.under ? k.coat : k.leg, [0, -0.1, 0], [0.055, 0.22, 0.055]);
    part(g, GEO.ball, k.leg, [0, -0.225, 0.025], [0.068, 0.055, 0.09]);
    return g;
  });
  const head = group(body, 0, 0.64, L * 0.84);
  part(head, GEO.ball, k.coat, [0, 0, 0], [0.285, 0.245, 0.24]);
  if (k.mask) part(head, GEO.ball, k.mask, [0, -0.045, 0.09], [0.19, 0.17, 0.175]);
  for (const s of [-1, 1]) {
    part(head, GEO.ball, k.mask || k.under, [s * 0.055, -0.085, 0.215], [0.075, 0.062, 0.06]);
    part(head, GEO.ball, k.eye, [s * 0.115, 0.03, 0.2], [0.062, 0.068, 0.045]);
    part(head, GEO.ball, '#1d1a1a', [s * 0.112, 0.03, 0.238], [0.018, 0.05, 0.014]);
    part(head, GEO.ball, '#ffffff', [s * 0.112 + 0.02, 0.055, 0.243], 0.013);
    for (const a of [-0.16, 0.08]) part(head, GEO.cyl, '#fffaf0', [s * 0.21, -0.075 + a * 0.12, 0.2], [0.006, 0.2, 0.006], [0, 0, Math.PI / 2 + s * a]).castShadow = false;
  }
  if (k.stripe) for (const x of [-0.07, 0, 0.07]) part(head, GEO.ball, k.stripe, [x, 0.175, 0.13], [0.018, 0.075, 0.045], [-0.6, 0, 0]);
  if (!k.stripe && !k.mask) part(head, GEO.ball, k.under, [0, -0.02, 0.2], [0.04, 0.11, 0.045]); // blaze
  part(head, GEO.ball, '#ee8f97', [0, -0.045, 0.268], [0.032, 0.024, 0.022]);
  const jaw = group(head, 0, -0.13, 0.17);
  part(jaw, GEO.ball, k.under, [0, 0, 0.03], [0.06, 0.03, 0.06]);
  const ears = [-1, 1].map(s => {
    const g = group(head, s * 0.165, 0.17, -0.01); g.rotation.z = -s * 0.22;
    part(g, GEO.cone, k.ear, [0, 0.085, 0], [0.105, 0.24, 0.06]);
    part(g, GEO.cone, '#f6b9b6', [0, 0.075, 0.032], [0.062, 0.16, 0.035]);
    return g;
  });
  // The tail is a chain of short pieces, so it can curl, flick and puff up.
  const tail = []; let at = group(body, 0, 0.42, -L * 0.9);
  for (let i = 0; i < 6; i++) {
    if (i) at = group(at, 0, 0.115, 0);
    part(at, GEO.ball, i > 3 ? k.tip : k.coat, [0, 0.055, 0], [0.054, 0.112, 0.054]);
    tail.push(at);
  }
  // The same things that come and go on dogs
  const mud = group(torso), suds = group(torso), drops = group(torso), scarf = group(torso, 0, 0.08, L * 0.76), plaster = group(torso), face = group(head);
  part(face, GEO.ball, '#6b4a30', [0.17, -0.02, 0.15], [0.05, 0.045, 0.04]);
  const muddy = legs.map(g => { const m = group(g); part(m, GEO.ball, '#6b4a30', [0, -0.2, 0.02], [0.074, 0.06, 0.095]); return m; });
  for (const [x, y, z] of [[0.15, 0.05, 0.1], [-0.15, 0.04, -0.12], [0.05, 0.17, -0.1]]) part(mud, GEO.ball, '#6b4a30', [x, y, z], [0.07, 0.055, 0.09]);
  for (let i = 0; i < 12; i++) part(suds, GEO.ball, '#ffffff', [Math.sin(i * 2.4) * 0.16, 0.13 + (i % 3) * 0.04, (i / 11 - 0.5) * L * 1.7], 0.06 + (i % 4) * 0.018);
  for (let i = 0; i < 7; i++) part(drops, GEO.ball, '#7ed3ec', [Math.sin(i * 2.2) * 0.19, 0.05 + Math.cos(i * 2.2) * 0.1, (i / 6 - 0.5) * L * 1.7], [0.025, 0.038, 0.025]);
  const scarfColor = k.collar === '#e94f64' ? '#ffcf53' : '#e94f64';
  part(scarf, GEO.ring, scarfColor, [0, 0.03, -0.02], [0.17, 0.17, 0.36], [-0.6, 0, 0]);
  const bow = group(head, 0.13, 0.25, 0.05); bow.rotation.z = -0.35;
  for (const s of [-1, 1]) part(bow, GEO.ball, scarfColor, [s * 0.075, 0, 0], [0.075, 0.056, 0.04], [0, 0, s * 0.35]);
  part(bow, GEO.ball, '#fffaf0', [0, 0, 0.02], 0.034);
  for (const a of [0.7, -0.7]) box(plaster, '#f3cfa4', 0.18, 0.03, 0.07, [0, 0.21, -L * 0.45], 0.012).rotation.y = a;
  const cone = new THREE.Mesh(CONE, CONE_MAT); cone.position.set(0, -0.02, 0.02); cone.scale.setScalar(0.85); cone.castShadow = true; head.add(cone);
  return { cat: true, extras: { mud, face, suds, drops, scarf, bow, plaster, cone, legs: muddy }, lift: 0, root, body, torso, legs, head, jaw, ears, tail,
    walk: 0, yaw: Math.PI / 2, px: null, leave: 0, grow: 0, dust: 0, sit: 0, loaf: 0, arch: 0, held: 0 };
}

function animateCat(v, d, speed, dt, held) {
  const up = onShelf(d), run = d.flee > 0, eat = d.eat > 0 && !run, big = calmMotion.matches ? 0.4 : 1;
  const cross = !run && !eat && d.state !== 'home' && d.stress >= CAT.hissAt, go = held || up ? 0 : Math.min(1, speed / 60);
  v.walk += dt * (run ? 24 : 3 + speed * 0.15);
  v.held = damp(v.held, held ? 1 : 0, 14, dt);
  v.arch = damp(v.arch, cross ? 1 : 0, 10, dt);
  v.loaf = damp(v.loaf, up || (d.state === 'free' && go < 0.1 && d.stress < 15 && !eat && !d.need) ? 1 : 0, 6, dt);
  v.sit = damp(v.sit, !held && !cross && !eat && go < 0.15 && v.loaf < 0.4 && d.state !== 'station' ? 1 : 0, 7, dt);
  const s = Math.sin(v.walk), c = Math.cos(v.walk), breathe = Math.sin(clock * (cross ? 9 : 2.6) + d.phase);

  v.body.position.set(0, (run ? Math.max(0, s) * 0.18 * big : Math.abs(s) * 0.03 * go) - v.loaf * 0.17 - v.sit * 0.03 + v.arch * 0.05, 0);
  v.body.rotation.set((run ? c * 0.22 * big : 0) - v.sit * 0.5 - v.held * 0.12, 0, s * 0.03 * go);
  v.torso.scale.set(1 + breathe * 0.02, 1 + breathe * 0.02 + v.arch * 0.22, (run ? 1 + s * 0.2 * big : 1) - v.arch * 0.14);
  v.legs.forEach((leg, i) => {
    const front = i < 2;
    let a = run ? (front ? s : -s) * 1.2 : (i === 0 || i === 3 ? s : -s) * 0.55 * go;
    a += front ? v.sit * 0.5 : -v.sit * 0.95;
    a += v.held * (front ? -0.5 : 0.7);
    leg.rotation.x = a; leg.scale.y = Math.max(0.2, 1 - v.loaf * 0.75);
  });
  const look = go < 0.2 && !eat && !cross ? Math.sin(clock * 0.7 + d.phase) * 0.4 : 0;
  // Stalking: low and wiggling, eyes on whatever it wants
  if (d.prey != null && d.state === 'free' && !run && !eat && !up) {
    const o = G.dogs[d.prey];
    if (go < 0.3) { turn(v, Math.atan2(o.x - d.x, o.y - d.y), 8, dt); v.body.rotation.z += Math.sin(clock * 15) * 0.05 * big; }
    v.body.position.y -= 0.06;
  }
  v.head.position.y = (eat ? 0.36 : 0.64) - v.arch * 0.08;
  v.head.rotation.set(eat ? 0.7 + Math.sin(clock * 18) * 0.12 : v.sit * 0.45 + v.held * 0.12, look * (1 - v.held * 0.5), d.need && go < 0.2 ? Math.sin(clock * 1.6 + d.phase) * 0.2 : 0);
  v.jaw.rotation.x = cross ? 0.7 : eat ? 0.2 + Math.sin(clock * 18) * 0.2 : 0;
  v.ears.forEach((e, i) => {
    const side = i ? 1 : -1, back = Math.max(v.arch, run ? 0.8 : 0);
    e.rotation.x = -back * 0.7; e.rotation.z = -side * (0.22 + back * 0.55) + (Math.sin(clock * 1.3 + d.phase + i * 2) > 0.97 ? 0.2 : 0);
  });
  // Upright and easy when calm, wrapped round when loafing, a stiff bottlebrush when cross.
  const flick = Math.sin(clock * (cross ? 17 : 2.2) + d.phase);
  v.tail.forEach((g, i) => {
    g.rotation.x = (i ? 0.1 : -0.75) * (1 - v.arch * 0.85) + v.loaf * (i ? 0.02 : -0.55) - (run ? (i ? 0 : 0.5) : 0) + v.sit * (i ? 0.05 : -0.35);
    g.rotation.z = flick * (0.05 + i * 0.035) * big + (v.loaf + v.sit * 0.6) * (i ? 0.38 : 0.2);
    g.scale.set(1 + v.arch * (i ? 0.12 : 0.6), 1, 1 + v.arch * (i ? 0.12 : 0.6));
  });
  if (run && dt && (v.dust -= dt) <= 0) { v.dust = 0.06; burst(d.x, d.y, ['#fff8ea', '#eadfc8'], 1, GEO.ball, 0.1, 0.13); }
}
// Held across the chest, moving with whoever carries it.
function holdCat(v, carrier) {
  const p = views.players[carrier.i], a = p.yaw;
  v.root.position.set(p.root.position.x + Math.sin(a) * 0.56, 0.46 + p.body.position.y, p.root.position.z + Math.cos(a) * 0.56);
  v.yaw = a + Math.PI / 2; v.root.rotation.y = v.yaw; v.lift = 0.5;
}

/* A tall post with a padded platform, a scratching wrap and a dangling mouse */
function buildShelf(parent, s, i) {
  const g = group(parent, wx(s.x), 0, wz(s.y)), pad = ['#e4694f', '#3f8fb5', '#f2b441', '#7a5cc2'][i % 4];
  box(g, '#a86f47', 0.72, 0.1, 0.62, [0, 0.05, 0]);
  part(g, GEO.cyl, '#d9bb8c', [0, 0.84, 0], [0.12, 1.55, 0.12]);
  for (let j = 0; j < 9; j++) part(g, GEO.ring, j % 2 ? '#c9a670' : '#e6cda3', [0, 0.32 + j * 0.13, 0], [0.12, 0.12, 0.3], [Math.PI / 2, 0, 0]);
  box(g, '#a86f47', 0.98, 0.09, 0.76, [0, SHELF_UP - 0.12, 0]);
  box(g, pad, 0.9, 0.1, 0.68, [0, SHELF_UP - 0.04, 0], 0.045);
  part(g, GEO.cyl, '#fff3dc', [0.4, SHELF_UP - 0.36, 0.3], [0.012, 0.4, 0.012]);
  part(g, GEO.ball, '#8d8a86', [0.4, SHELF_UP - 0.58, 0.3], [0.06, 0.05, 0.085]);
}
