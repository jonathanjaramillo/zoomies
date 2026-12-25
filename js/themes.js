'use strict';
/* ---------- Four places, one for each wing ----------
   Boarding is a country kennel, Grooming a salon in blossom season, the Vet office a seaside clinic
   and Emergency a brick city hospital at dusk. A theme sets the colors, floors, walls, sign, fence,
   trees and light. Only looks live here: the floor plans in levels.js stay the same. */

/* ---------- Helpers ---------- */
const seeded = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
// Many copies of one shape in a single draw call. Each spot is { x, y, h, s, turn, tilt, tint } in game pixels.
function many(root, geo, color, spots, shadow = true) {
  const m = new THREE.InstancedMesh(geo, typeof color === 'string' ? mat(color) : color, spots.length), o = new THREE.Object3D();
  spots.forEach((q, i) => {
    o.position.set(wx(q.x), q.h || 0, wz(q.y)); o.rotation.set(q.lean || 0, q.turn || 0, q.tilt || 0);
    if (Array.isArray(q.s)) o.scale.set(...q.s); else o.scale.setScalar(q.s || 1);
    o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    if (q.tint) m.setColorAt(i, new THREE.Color(q.tint));
  });
  m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; root.add(m);
  return m;
}
function groundCover(root, size, repeat, fn) {
  const t = paint(size, size, fn);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  return flat(140, 140, 0, -0.06, 0, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), root);
}
function tufts(c, random, x, y, count, w, h, petals, middle, blades) {
  for (let i = 0; i < count; i++) {
    c.save(); c.translate(x + random() * w, y + random() * h);
    c.rotate(random() - .5);
    if (i % 7 === 0) {
      c.fillStyle = petals[i % 2];
      for (let j = 0; j < 5; j++) { c.rotate(Math.PI * .4); c.beginPath(); c.arc(0, 3, 2.1, 0, 7); c.fill(); }
      c.fillStyle = middle; c.beginPath(); c.arc(0, 0, 2, 0, 7); c.fill();
    } else {
      c.fillStyle = blades[i % 2];
      c.beginPath(); c.moveTo(0, 0); c.lineTo(-5, -5); c.lineTo(-1, -3);
      c.lineTo(1, -8); c.lineTo(2, -3); c.lineTo(6, -5); c.lineTo(3, 0); c.fill();
    }
    c.restore();
  }
}
function heartPath(c, x, y, r) {
  c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.9, y - r * .2, x - r, y - r * 1.35, x, y - r * .45);
  c.bezierCurveTo(x + r, y - r * 1.35, x + r * 1.9, y - r * .2, x, y + r); c.fill();
}
// A line that sags between two points, as a tube.
function swag(root, color, from, to, sag, r = 0.03) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector3(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - Math.sin(Math.PI * t) * sag, from[2] + (to[2] - from[2]) * t)); }
  return part(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, r, 5), color, [0, 0, 0]);
}
const clearOfSign = q => q.x < 172 || q.x > 442;
// Posts around the yard: along the back, down the right side and along the low front.
function yardEdge(step) {
  const out = [];
  for (let x = 634; x <= 950; x += step) { out.push({ x, y: 5, side: 'back' }); out.push({ x, y: 595, side: 'front' }); }
  for (let y = 5 + step; y < 590; y += step) out.push({ x: 955, y, side: 'right' });
  return out;
}
const checker = (a, b) => c => {
  for (let x = 0; x < 620; x += 41) for (let y = 185, r = 0; y < 415; y += 38.4, r++) { c.fillStyle = (x / 41 + r) % 2 ? a : b; c.fillRect(x, y, 41, 39); }
};
const DAY = { sky: '#86bd68', hemi: '#fff9f1', ground: '#a09abb', hemiPower: 1.85, sun: '#fff1db', sunPower: 2.3, lamps: 0, glass: '#9fdcf0', glow: '#4a9ab5', glowPower: .35 };
const NIGHT = { sky: '#283d52', hemi: '#6a84b8', ground: '#2c334a', hemiPower: 1.4, sun: '#c8dcff', sunPower: 1.6, lamps: 18, glass: '#2b476b', glow: '#ffcf7a', glowPower: .85 };

const THEMES = {
  /* ---------- Boarding: a sunny country kennel ---------- */
  country: {
    light: DAY, night: NIGHT,
    wall: '#fff3dc', cap: '#237979', skirt: '#d8aa75', post: '#237979', awning: ['#fff3dc', '#d2553f'],
    hall: checker('#f3e4c3', '#e8d2a6'),
    rooms: ['#8fcfc4', '#f2b6a0', '#a9c6ea'], badges: ['#398e89', '#ca6956', '#597daf'], inlay: ['#34566833', '#fff8e6ba'],
    trail: '#a86e383b', mat: ['#d2553f', '#f6d7a7'], beds: ['#e4694f', '#3f8fb5', '#f2b441'],
    signFrame: '#fff3dc',
    sign(c, name) {
      c.fillStyle = '#d2553f'; c.fillRect(0, 0, 1024, 200);
      c.fillStyle = '#fff3dc'; c.font = `800 ${name ? 96 : 128}px ui-rounded, system-ui, sans-serif`; c.fillText('ZOOMIES ER', 512, name ? 60 : 108);
      if (name) { c.fillStyle = '#ffcf53'; c.font = '900 64px ui-rounded, system-ui, sans-serif'; c.letterSpacing = '10px'; c.fillText(name, 517, 145); }
    },
    scenery(root) {
      const random = seeded(73), o = new THREE.Object3D(), petals = ['#ffcf88', '#fffbe1'], blades = ['#fcffad66', '#316c5940'];
      groundCover(root, 1024, 11, c => {
        c.scale(2, 2); c.fillStyle = '#78b989'; c.fillRect(0, 0, 512, 512);
        tufts(c, random, 6, 6, 450, 500, 500, petals, '#f7ac39', blades);
      });
      flat(9, 3.6, wx(0) - 4.5, -0.04, 0, mat('#d9cfba'), root);
      flat(4, 140, wx(0) - 10, -0.03, 0, mat('#6d7479'), root);
      this.yard = yardCanvas(c => {
        for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#98cf79' : '#8bc671'; c.fillRect(620 + i * 38, 0, 39, 600); }
        tufts(c, random, 632, 14, 235, 310, 570, petals, '#f7ac39', blades);
        c.fillStyle = '#d8b877'; c.beginPath(); c.ellipse(860, 495, 62, 44, 0.2, 0, 7); c.fill();
        c.fillStyle = '#c9a561'; c.beginPath(); c.ellipse(868, 498, 36, 22, 0.2, 0, 7); c.fill();
      });

      // A string of fabric pennants between the yard posts.
      const flag = new THREE.BufferGeometry();
      flag.setAttribute('position', new THREE.Float32BufferAttribute([-.23, 0, 0, 0, -.45, .045, .23, 0, 0], 3));
      flag.computeVertexNormals();
      for (const x of [633, 948]) {
        box(root, '#e8bc83', .14, 1.94, .14, [wx(x), .97, wz(5)]);
        part(root, GEO.ball, '#ffb646', [wx(x), 2, wz(5)], .14);
      }
      const cord = [];
      for (let i = 0; i <= 14; i++) {
        const x = wx(633 + 315 * i / 14), y = 1.87 - .41 * Math.sin(i * Math.PI / 14);
        cord.push(new THREE.Vector3(x, y, wz(5)));
        if (i && i < 14) part(root, flag, ['#ff7865', '#ffcc50', '#fff7dd', '#49b8ac'][i % 4], [x, y, wz(5)]);
      }
      part(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord), 28, .023, 5), '#986344', [0, 0, 0]);

      // Yard fence: pickets on the outer edges
      const pickets = [];
      for (let x = 636; x < 956; x += 14) { pickets.push({ x, y: 5, h: .42 * 1.15, s: [1, 1.15, 1] }); pickets.push({ x, y: 595, h: .42 * .6, s: [1, .6, 1] }); }
      for (let y = 8; y < 596; y += 14) pickets.push({ x: 955, y, h: .42, turn: Math.PI / 2 });
      many(root, softBox(0.24, 0.85, 0.09), '#fffaf0', pickets);
      box(root, '#f3e6cf', 8.2, 0.12, 0.06, [wx(790), 0.62, wz(3)]);
      box(root, '#f3e6cf', 0.06, 0.12, 14.8, [wx(958), 0.5, 0]);

      // Greenery outside, kept behind and beside the play area
      for (const [x, y, s] of [[670, -55, 1], [800, -70, 1.25], [925, -50, 0.95], [1035, 90, 1.2], [1040, 330, 1], [1030, 540, 1.15], [-110, 60, 1.05], [-105, 520, 1.15], [80, -75, 1], [520, -80, 1.1]]) {
        const g = group(root, wx(x), 0, wz(y)); g.scale.setScalar(s);
        part(g, GEO.cyl, '#8a5a34', [0, 0.6, 0], [0.2, 1.2, 0.2]);
        part(g, GEO.ball, '#307f66', [0, 1.8, 0], [1.05, 0.95, 1.05]);
        part(g, GEO.ball, '#77bf66', [0.4, 2.3, 0.15], 0.7);
        part(g, GEO.ball, '#4ea668', [-0.5, 2.1, 0.2], 0.6);
      }
      for (let i = 0; i < 11; i++) part(root, GEO.ball, i % 2 ? '#5ba650' : '#307f66', [wx(20 + i * 92), 0.12, wz(628 + (i % 3) * 5)], [0.6, 0.38, 0.4]);
      part(root, GEO.cyl, '#e23c3c', [wx(-60), 0.35, wz(395)], [0.2, 0.7, 0.2]);
      part(root, GEO.ball, '#e23c3c', [wx(-60), 0.72, wz(395)], 0.22);

      // Flowering shrubs, batched into one draw call.
      const shrubs = [];
      const tuft = (x, y, h, r, tint) => shrubs.push({ x, y, h, s: [r, r * .85, r], tint });
      for (let i = 0; i < 100; i++) {
        const x = i < 40 ? i * 26 - 32 : i < 68 ? (i - 40) * 37 : i < 84 ? -38 : 1000;
        const y = (i < 40 ? 648 : i < 68 ? -36 : i < 84 ? (i < 76 ? i - 68 : i - 61) * 28 : (i - 84) * 39) + random() * 14;
        const r = .28 + random() * .32;
        tuft(x, y, .08, r, ['#348664', '#549e64', '#87b958'][i % 3]);
        for (let k = 0; k < 3; k++) tuft(x + random() * 13 - 6, y + random() * 10 - 5, .07 + r * .79, .075, ['#fff3c2', '#ff9574', '#ffca57'][i % 3]);
      }
      many(root, new THREE.SphereGeometry(1, 10, 7), '#ffffff', shrubs, false);
      this.ball = part(root, GEO.ball, '#e94f64', [wx(740), 0.24, wz(200)], 0.24);
      part(this.ball, GEO.ring, '#ffffff', [0, 0, 0], [0.93, 0.93, 0.7]);
    },
  },

  /* ---------- Grooming: a boutique salon under the cherry blossom ---------- */
  blossom: {
    light: { sky: '#e9bfd0', hemi: '#fff4fb', ground: '#c79bbd', hemiPower: 1.95, sun: '#ffe6e0', sunPower: 2.15, lamps: 0, glass: '#ffe0ec', glow: '#d982a8', glowPower: .3 }, night: NIGHT,
    wall: '#ffeef2', cap: '#c95d8c', skirt: '#e3b65e', post: '#e3b65e', awning: ['#fffafc', '#ee8fb2'],
    hall(c) { // harlequin tiles with little gold studs
      c.fillStyle = '#fff6f3'; c.fillRect(0, 185, 620, 230); c.fillStyle = '#f7cbd8';
      for (let i = 0; i < 16; i++) for (let j = 0; j < 5; j++) { const x = i * 41.4, y = 185 + j * 46 + 23; c.beginPath(); c.moveTo(x, y - 23); c.lineTo(x + 20.7, y); c.lineTo(x, y + 23); c.lineTo(x - 20.7, y); c.fill(); }
      c.fillStyle = '#e3b65e';
      for (let i = 0; i < 16; i++) for (let j = 1; j < 5; j++) { c.beginPath(); c.arc(i * 41.4, 185 + j * 46, 3, 0, 7); c.fill(); }
    },
    rooms: ['#cdb9ec', '#f9b9cd', '#bfe5d3'], badges: ['#8a63bd', '#cf5487', '#4a9c80'], inlay: ['#8d3f6a2b', '#ffffffd0'],
    roomTile(c, x, y, w) { // polka dots
      c.fillStyle = 'rgba(255,255,255,.42)';
      for (let j = 0; j < 8; j++) for (let i = 0; i < Math.ceil(w / 26); i++) { const X = i * 26 + (j % 2) * 13 + 6, Y = j * 24 + 9; if (X < w - 3 && Y < 183) { c.beginPath(); c.arc(x + X, y + Y, 3.6, 0, 7); c.fill(); } }
    },
    badge(c, r) { for (let i = 0; i < 10; i++) { c.beginPath(); c.arc(Math.cos(i * .6283) * r * .8, Math.sin(i * .6283) * r * .8, r * .33, 0, 7); c.fill(); } c.beginPath(); c.arc(0, 0, r * .9, 0, 7); c.fill(); },
    trail: '#c95d8c45', mat: ['#c95d8c', '#ffe3a6'], beds: ['#ee8fb2', '#a98adb', '#79c7a8'],
    signFrame: '#e3b65e',
    sign(c, name) {
      c.fillStyle = '#fff4f6'; c.fillRect(0, 0, 1024, 200);
      c.fillStyle = '#f7cbd8'; for (let i = 0; i <= 26; i++) for (const y of [0, 200]) { c.beginPath(); c.arc(i * 40, y, 22, 0, 7); c.fill(); }
      c.fillStyle = '#b23c72'; c.font = 'italic 700 92px Georgia, "Times New Roman", serif'; c.fillText('Zoomies ER', 512, 72);
      c.fillStyle = '#a57a1f'; c.font = '700 44px Georgia, "Times New Roman", serif'; c.letterSpacing = '12px'; c.fillText(name || 'SALON', 518, 146);
      c.fillStyle = '#ee8fb2'; heartPath(c, 130, 100, 30); heartPath(c, 894, 100, 30);
    },
    facade(root) {
      // Arched windows with flower boxes
      const glass = windowGlass();
      for (const x of [55, 560]) {
        part(root, GEO.cyl, '#e3b65e', [wx(x), 1.32, wz(10)], [.76, .12, .56], [Math.PI / 2, 0, 0]); box(root, '#e3b65e', 1.52, .72, .12, [wx(x), .98, wz(10)]);
        part(root, GEO.cyl, glass, [wx(x), 1.32, wz(12)], [.63, .12, .43], [Math.PI / 2, 0, 0]); part(root, softBox(1.26, .66, .12), glass, [wx(x), 1.02, wz(12)]);
        box(root, '#fffafc', .06, 1.05, .12, [wx(x), 1.2, wz(14)], .02);
        box(root, '#c95d8c', 1.6, .2, .24, [wx(x), .68, wz(17)]);
        for (let i = 0; i < 7; i++) part(root, GEO.ball, ['#ff9dbd', '#fffafc', '#cdb0f0'][i % 3], [wx(x) - .66 + i * .22, .83, wz(18)], .12);
      }
      // Scalloped trim along the top of the back wall
      many(root, new THREE.CylinderGeometry(.27, .27, .1, 20).rotateX(Math.PI / 2), '#ffffff', Array.from({ length: 30 }, (_, i) => ({ x: 6 + i * 21, y: 14, h: 1.86, tint: i % 2 ? '#fffafc' : '#ee8fb2' })).filter(clearOfSign));
      for (const [x, y] of [[3, 236], [3, 364], [3, 3], [619, 3]]) part(root, GEO.ball, '#e3b65e', [wx(x), y < 10 ? 2.12 : 1.62, wz(y)], .17);
    },
    scenery(root) {
      const random = seeded(29), petals = ['#ffd3e2', '#ffffff'], blades = ['#ffffff55', '#5ea58a55'];
      const drift = (c, x, y, n, w, h) => { for (let i = 0; i < n; i++) { c.save(); c.translate(x + random() * w, y + random() * h); c.rotate(random() * 6); c.fillStyle = ['#ffb3cd', '#ffd6e4', '#f58fb4'][i % 3]; c.beginPath(); c.ellipse(0, 0, 3.6, 2.1, 0, 0, 7); c.fill(); c.restore(); } };
      groundCover(root, 1024, 11, c => {
        c.scale(2, 2); c.fillStyle = '#b4dcb4'; c.fillRect(0, 0, 512, 512);
        tufts(c, random, 6, 6, 240, 500, 500, petals, '#f6c453', blades); drift(c, 4, 4, 420, 504, 504);
      });
      // A path of round cream stones to the door
      flat(9, 3.6, wx(0) - 4.5, -0.045, 0, mat('#e8c3cc'), root);
      many(root, GEO.cyl, '#fff3ee', Array.from({ length: 21 }, (_, i) => ({ x: -18 - Math.floor(i / 3) * 34, y: 256 + (i % 3) * 44 + (Math.floor(i / 3) % 2) * 8, h: -.03, s: [.42, .05, .42] })));
      this.yard = yardCanvas(c => {
        c.fillStyle = '#c4e6bd'; c.fillRect(620, 0, 340, 600);
        c.strokeStyle = '#d3efca'; c.lineWidth = 24; for (let i = -14; i < 14; i++) { c.beginPath(); c.moveTo(600 + i * 48, 0); c.lineTo(960 + i * 48, 600); c.stroke(); }
        tufts(c, random, 634, 14, 90, 306, 570, petals, '#f6c453', blades);
        // Winding stepping stones and a heart-shaped rose bed
        for (let i = 0; i < 9; i++) { const t = i / 8, x = 652 + t * 182, y = 300 + (i % 2 ? 9 : -9) + t * t * 118; c.fillStyle = '#d6b2bd'; c.beginPath(); c.ellipse(x, y + 3, 17, 13, t, 0, 7); c.fill(); c.fillStyle = '#fff3ee'; c.beginPath(); c.ellipse(x, y, 17, 13, t, 0, 7); c.fill(); }
        c.fillStyle = '#7fb98d'; heartPath(c, 846, 492, 56); c.fillStyle = '#f7a3c0'; heartPath(c, 846, 490, 47);
        for (let i = 0; i < 34; i++) { const a = i * 2.4, r = Math.sqrt(i) * 6, x = 846 + Math.cos(a) * r, y = 482 + Math.sin(a) * r * .8; c.fillStyle = ['#e2608f', '#ffd6e4', '#cf4a80'][i % 3]; c.beginPath(); c.arc(x, y, 4.6, 0, 7); c.fill(); }
        drift(c, 626, 8, 150, 326, 584); for (const [x, y] of [[640, 20], [860, 40], [880, 330], [640, 470]]) drift(c, x, y, 45, 70, 90);
      });

      // Fence: golden hoops, like a garden border
      const hoops = [], legs = [], knobs = [], tall = { back: 1.25, front: .62, right: 1 };
      for (const q of yardEdge(25)) {
        const k = tall[q.side], turn = q.side === 'right' ? Math.PI / 2 : 0;
        hoops.push({ x: q.x, y: q.y, h: .5 * k, turn, s: [1, k, 1] });
        for (const a of [-.31, .31]) legs.push(q.side === 'right' ? { x: q.x, y: q.y + a * U, h: .25 * k, s: [.032, .5 * k, .032] } : { x: q.x + a * U, y: q.y, h: .25 * k, s: [.032, .5 * k, .032] });
        knobs.push({ x: q.x, y: q.y, h: .84 * k, s: .07 });
      }
      many(root, new THREE.TorusGeometry(.31, .034, 6, 14, Math.PI), '#e3b65e', hoops); many(root, GEO.cyl, '#e3b65e', legs); many(root, GEO.ball, '#fff3ee', knobs);
      box(root, '#e3b65e', 8.2, .06, .06, [wx(790), .34, wz(5)]); box(root, '#e3b65e', .06, .06, 14.8, [wx(955), .28, 0]);

      // Paper lanterns over the yard
      for (const x of [633, 948]) { box(root, '#e3b65e', .12, 2, .12, [wx(x), 1, wz(5)]); part(root, GEO.ball, '#ee8fb2', [wx(x), 2.06, wz(5)], .15); }
      swag(root, '#a8587d', [wx(633), 1.96, wz(5)], [wx(948), 1.96, wz(5)], .36, .02);
      for (let i = 1; i < 9; i++) part(root, GEO.ball, ['#ff9dbd', '#fff3c4', '#cdb0f0', '#a9e0c8'][i % 4], [wx(633 + 35 * i), 1.74 - .36 * Math.sin(i * Math.PI / 9), wz(5)], [.18, .22, .18]);

      // Cherry trees, clipped topiary and rows of lavender
      const trunk = new THREE.CylinderGeometry(.1, .19, 1.5, 8), puffs = [];
      for (const [x, y, s] of [[660, -58, 1.05], [790, -72, 1.25], [930, -52, 1], [1032, 60, 1.15], [1036, 300, 1.05], [1030, 520, 1.15], [-108, 70, 1.05], [-104, 545, 1.1], [90, -78, 1], [300, -84, 1.1], [520, -80, 1.1]]) {
        const g = group(root, wx(x), 0, wz(y)); g.scale.setScalar(s);
        part(g, trunk, '#6b4650', [0, .7, 0], 1, [0, 0, .1]); part(g, trunk, '#6b4650', [.3, 1.3, 0], [.6, .6, .6], [0, 0, -.7]);
        for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? .72 : 0; puffs.push({ x: x + Math.cos(a) * r * s * U, y: y + Math.sin(a) * r * s * U * .8, h: (1.85 + (i % 3) * .28) * s, s: (.5 + (i % 4) * .09) * s, tint: ['#ffb3cd', '#ffd0e0', '#f893b7'][i % 3] }); }
      }
      many(root, new THREE.SphereGeometry(1, 14, 10), '#ffffff', puffs);
      const balls = [], pots = [];
      for (const [x, y] of [[-34, 212], [-34, 392], [-34, 90], [-34, 505], [992, 170], [992, 410]]) {
        pots.push({ x, y, h: .16, s: [.26, .32, .26] });
        balls.push({ x, y, h: .55, s: .34, tint: '#4a9c80' }, { x, y, h: 1.03, s: .25, tint: '#5bb091' }, { x, y, h: 1.38, s: .17, tint: '#73c4a3' });
      }
      many(root, GEO.cyl, '#fff3ee', pots); many(root, GEO.ball, '#ffffff', balls);
      const lavender = [], bush = [];
      for (let i = 0; i < 58; i++) {
        const x = -40 + i * 18.4, y = 630 + (i % 2) * 11; bush.push({ x, y, h: .05, s: [.26, .2, .22], tint: i % 2 ? '#7fb98d' : '#69a87d' });
        for (let k = 0; k < 4; k++) lavender.push({ x: x + (k - 1.5) * 4.4, y: y + random() * 8 - 4, h: .3 + random() * .08, tilt: (k - 1.5) * -.13, s: [.055, .36, .055], tint: ['#a98adb', '#8f6fcb', '#c3a9ec'][(i + k) % 3] });
      }
      many(root, new THREE.SphereGeometry(1, 8, 6), '#ffffff', bush, false); many(root, new THREE.SphereGeometry(1, 6, 5), '#ffffff', lavender, false);

      this.ball = part(root, GEO.ball, '#a98adb', [0, .24, 0], .24); part(this.ball, GEO.ring, '#fff3c4', [0, 0, 0], [.93, .93, .7]);
      // Petals on the breeze
      const petal = new THREE.CircleGeometry(.075, 6), pink = new THREE.MeshBasicMaterial({ color: '#ffc0d6', side: THREE.DoubleSide });
      this.petals = Array.from({ length: 26 }, () => { const m = part(root, petal, pink, [wx(-60 + random() * 1060), random() * 3.4, wz(-20 + random() * 640)], [1, .65, 1]); m.castShadow = m.receiveShadow = false; m.userData.k = random() * 6; return m; });
    },
    tick(dt) {
      for (const m of this.petals) {
        const p = m.position, k = m.userData.k; p.y -= .42 * dt; p.x += (.5 + Math.sin(clock * 1.3 + k) * .4) * dt; m.rotation.set(clock * 1.4 + k, k, clock + k);
        if (p.y < .05) p.y = 3.2 + k * .1; if (p.x > wx(1010)) p.x = wx(-70);
      }
    },
  },

  /* ---------- Vet office: a whitewashed clinic by the sea ---------- */
  seaside: {
    light: { sky: '#7fd4e0', hemi: '#f4fcff', ground: '#c9b48c', hemiPower: 1.9, sun: '#fff4d6', sunPower: 2.45, lamps: 0, glass: '#8fe0ef', glow: '#2f9fc4', glowPower: .35 }, night: NIGHT,
    wall: '#ffffff', cap: '#2c62a3', skirt: '#8fd0de', post: '#ffffff', awning: ['#ffffff', '#2c7fc0'],
    hall(c) { // bleached deck boards with a blue-edged runner
      for (let j = 0; j < 12; j++) {
        c.fillStyle = ['#ecdfc6', '#e3d3b5', '#f2e8d3'][j % 3]; c.fillRect(0, 185 + j * 19.2, 620, 19.2);
        c.fillStyle = '#a98f6655'; c.fillRect(0, 185 + j * 19.2, 620, 1.6);
        for (let i = 0; i < 5; i++) { const x = (i * 137 + j * 71) % 620; c.fillRect(x, 185 + j * 19.2, 1.6, 19.2); c.beginPath(); c.arc(x + 5, 194.6 + j * 19.2, 1.4, 0, 7); c.arc(x - 5, 194.6 + j * 19.2, 1.4, 0, 7); c.fill(); }
      }
      c.fillStyle = '#4fa3cf'; c.fillRect(96, 262, 500, 5); c.fillRect(96, 333, 500, 5);
    },
    rooms: ['#9fdbe6', '#cfe9ef', '#a9c9ec'], badges: ['#1f88a6', '#3c8fae', '#2c62a3'], inlay: ['#1d5f8a26', '#ffffffd8'],
    roomTile(c, x, y, w) { // small waves
      c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.8; c.save(); c.beginPath(); c.rect(x, y, w, 185); c.clip();
      for (let j = 0; j < 9; j++) { c.beginPath(); for (let X = 0; X <= w + 8; X += 4) c.lineTo(x + X, y + 11 + j * 21 + Math.sin(X / 8 + j * 1.6) * 3.4); c.stroke(); }
      c.restore();
    },
    badge(c, r, tone) { // a life ring
      c.beginPath(); c.arc(0, 0, r + 4, 0, 7); c.fillStyle = '#ffffff'; c.fill();
      c.fillStyle = '#e8604c'; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .45; c.beginPath(); c.arc(0, 0, r + 4, a, a + .68); c.lineTo(0, 0); c.fill(); }
      c.fillStyle = tone; c.beginPath(); c.arc(0, 0, r - 5, 0, 7); c.fill();
    },
    trail: '#8a6a3a40', mat: ['#2c62a3', '#ffffff'], beds: ['#e8604c', '#2c7fc0', '#ffd05a'],
    signFrame: '#ffffff',
    sign(c, name) {
      c.fillStyle = '#1f4f8a'; c.fillRect(0, 0, 1024, 200);
      c.fillStyle = '#2c7fc0'; c.beginPath(); c.moveTo(0, 200); for (let x = 0; x <= 1024; x += 8) c.lineTo(x, 168 + Math.sin(x / 26) * 9); c.lineTo(1024, 200); c.fill();
      c.fillStyle = '#ffffff'; c.font = '900 88px "Avenir Next", "Trebuchet MS", system-ui, sans-serif'; c.letterSpacing = '8px'; c.fillText('ZOOMIES ER', 516, 52);
      c.fillStyle = '#ffd05a'; c.font = '800 50px "Avenir Next", "Trebuchet MS", system-ui, sans-serif'; c.letterSpacing = '14px'; c.fillText(name || 'CLINIC', 519, 120);
    },
    facade(root) {
      // Portholes, life rings and a blue wave of roof tiles
      const glass = windowGlass();
      for (const x of [36, 84, 540, 588]) { part(root, GEO.ring, '#c9973f', [wx(x), 1.18, wz(14)], [.4, .4, .6]); part(root, GEO.cyl, glass, [wx(x), 1.18, wz(12)], [.38, .1, .38], [Math.PI / 2, 0, 0]); }
      many(root, new THREE.CylinderGeometry(.17, .17, .5, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), '#ffffff', Array.from({ length: 44 }, (_, i) => ({ x: 6 + i * 14.2, y: 6, h: 1.98, tint: i % 2 ? '#2c62a3' : '#3f86c6' })).filter(clearOfSign));
      for (const [x, z] of [[131, 14], [484, 14]]) {
        const ring = group(root, wx(x), 1.15, wz(z)); part(ring, GEO.ring, '#ffffff', [0, 0, 0], [.33, .33, .9]);
        for (let i = 0; i < 4; i++) box(ring, '#e8604c', .16, .16, .17, [Math.cos(i * 1.571 + .78) * .33, Math.sin(i * 1.571 + .78) * .33, 0], .04).rotation.z = i * 1.571 + .78;
      }
    },
    scenery(root) {
      const random = seeded(41);
      const shells = (c, x, y, n, w, h) => {
        for (let i = 0; i < n; i++) {
          c.save(); c.translate(x + random() * w, y + random() * h); c.rotate(random() * 6);
          if (i % 9 === 0) { c.fillStyle = i % 2 ? '#f08a5a' : '#e86f6a'; for (let k = 0; k < 5; k++) { c.rotate(1.2566); c.beginPath(); c.ellipse(0, 4.4, 2.2, 5.4, 0, 0, 7); c.fill(); } } // starfish
          else if (i % 5 === 0) { c.fillStyle = ['#fff6ea', '#f7c7bb', '#ffffff'][i % 3]; c.beginPath(); c.arc(0, 0, 4.4, Math.PI, 0); c.lineTo(0, 4); c.fill(); }
          else { c.fillStyle = i % 2 ? '#c9a66355' : '#fff7dd88'; c.beginPath(); c.arc(0, 0, 1.2 + random(), 0, 7); c.fill(); }
          c.restore();
        }
      };
      const ripples = (c, x, y, w, h) => { c.strokeStyle = '#d9b97a55'; c.lineWidth = 2; for (let j = 0; j * 22 < h; j++) { c.beginPath(); for (let X = 0; X <= w; X += 8) c.lineTo(x + X, y + 10 + j * 22 + Math.sin(X * Math.PI * 4 / w + j) * 5); c.stroke(); } };
      groundCover(root, 1024, 11, c => { c.scale(2, 2); c.fillStyle = '#f0d9a4'; c.fillRect(0, 0, 512, 512); ripples(c, 0, 0, 512, 512); shells(c, 8, 8, 260, 496, 496); });
      // The sea, past the yard and behind the clinic
      const water = new THREE.MeshStandardMaterial({ color: '#35b2cf', roughness: .25 });
      flat(60, 140, wx(985) + 30, -.03, 0, water, root); flat(140, 40, 0, -.035, wz(-62) - 20, water, root);
      this.foam = [flat(.34, 140, wx(985), -.02, 0, mat('#ffffff'), root), flat(.16, 140, wx(1003), -.02, 0, mat('#a8e8ef'), root), flat(140, .3, 0, -.024, wz(-62), mat('#ffffff'), root)];
      // Boardwalk to the front door
      many(root, softBox(.62, .08, 3.7, .02), '#ffffff', Array.from({ length: 16 }, (_, i) => ({ x: -14 - i * 27, y: 300, h: -.01, tint: ['#d8bf94', '#c9ac7d', '#e3cda6'][i % 3] })));
      this.yard = yardCanvas(c => {
        const g = c.createLinearGradient(620, 0, 960, 0); g.addColorStop(0, '#f6e3b4'); g.addColorStop(.78, '#efd59b'); g.addColorStop(1, '#d9b67a'); c.fillStyle = g; c.fillRect(620, 0, 340, 600);
        ripples(c, 620, 0, 340, 600); shells(c, 634, 14, 130, 280, 570);
        // The tide just reaches the fence
        for (const [dx, color] of [[-10, '#ffffff'], [0, '#8fdfe8'], [9, '#58c5d8']]) { c.fillStyle = color; c.beginPath(); c.moveTo(960, 0); for (let y = 0; y <= 600; y += 6) c.lineTo(934 + dx + Math.sin(y / 34) * 9 + Math.sin(y / 13) * 2.4, y); c.lineTo(960, 600); c.fill(); }
        // Beach towels laid flat on the sand
        for (const [x, y, a, one, two] of [[700, 92, .25, '#e8604c', '#ffffff'], [838, 508, -.3, '#2c7fc0', '#ffe28a']]) {
          c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#b8955a55'; c.fillRect(-46, -23, 96, 52);
          for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? one : two; c.fillRect(-48 + i * 12, -26, 12, 52); } c.restore();
        }
      });

      // Fence: weathered posts and rope
      const posts = yardEdge(45), tall = { back: 1.15, front: .55, right: .95 };
      many(root, GEO.cyl, '#ffffff', posts.map((q, i) => ({ x: q.x, y: q.y, h: tall[q.side] / 2, s: [.12, tall[q.side], .12], tint: i % 2 ? '#a98d6b' : '#b99d7a' })));
      many(root, GEO.cyl, '#ffffff', posts.map(q => ({ x: q.x, y: q.y, h: tall[q.side] - .06, s: [.135, .16, .135] })));
      for (const [side, along] of [['back', 'x'], ['front', 'x'], ['right', 'y']]) {
        const row = posts.filter(q => q.side === side).sort((a, b) => a[along] - b[along]);
        for (let i = 1; i < row.length; i++) for (const k of side === 'front' ? [.72] : [.82, .45]) swag(root, '#d9bd86', [wx(row[i - 1].x), tall[side] * k, wz(row[i - 1].y)], [wx(row[i].x), tall[side] * k, wz(row[i].y)], .12, .032);
      }
      // Signal flags over the yard
      for (const x of [633, 948]) { part(root, GEO.cyl, '#ffffff', [wx(x), 1.05, wz(5)], [.07, 2.1, .07]); part(root, GEO.ball, '#e8604c', [wx(x), 2.14, wz(5)], .12); }
      swag(root, '#8a6f49', [wx(633), 2, wz(5)], [wx(948), 2, wz(5)], .34, .02);
      for (let i = 1; i < 10; i++) { const y = 1.78 - .34 * Math.sin(i * Math.PI / 10); box(root, ['#2c62a3', '#ffd05a', '#e8604c', '#ffffff'][i % 4], .42, .34, .03, [wx(633 + 31.5 * i), y, wz(5)], .01); box(root, ['#ffffff', '#2c62a3', '#ffffff', '#e8604c'][i % 4], .16, .345, .04, [wx(633 + 31.5 * i), y, wz(5)], .01); }

      // Palms
      const leaf = new THREE.SphereGeometry(1, 10, 6).translate(1, 0, 0), leaves = [], rings = [];
      for (const [x, y, s, lean] of [[668, -50, 1, .3], [806, -58, 1.2, -.25], [930, -46, 1, .3], [996, 92, 1.05, -.35], [1000, 470, 1.1, -.35], [-96, 70, 1.05, .3], [-60, 150, .8, -.25], [90, -50, 1, .25], [520, -52, 1.1, -.25]]) {
        let px = 0;
        for (let i = 0; i < 8; i++) { px = lean * (i / 7) ** 2 * 1.6; rings.push({ x: x + px * U * s, y, h: (.16 + i * .28) * s, s: [(.17 - i * .009) * s, .3 * s, (.17 - i * .009) * s], tint: i % 2 ? '#b08a5a' : '#9c774a' }); }
        for (let i = 0; i < 8; i++) for (const [k, reach] of [[-.22, .62], [-.75, .5]]) leaves.push({ x: x + px * U * s, y, h: (2.36 + (k > -.5 ? .06 : 0)) * s, turn: i * .785 + (k < -.5 ? .39 : 0), tilt: k, s: [reach * s, .05 * s, .17 * s], tint: ['#3fa56b', '#5dbd74', '#2f8f63'][i % 3] });
        for (let i = 0; i < 3; i++) part(root, GEO.ball, '#7a5232', [wx(x) + px * s + Math.cos(i * 2.1) * .15, 2.18 * s, wz(y) + Math.sin(i * 2.1) * .15], .11);
      }
      many(root, new THREE.CylinderGeometry(1, .82, 1, 10), '#ffffff', rings); many(root, leaf, '#ffffff', leaves);
      // Dune grass and pebbles along the front and left
      const grass = [], stones = [];
      for (let i = 0; i < 74; i++) {
        const front = i < 56, x = front ? -40 + i * 18.6 : -34 + random() * 10, y = front ? 626 + random() * 26 : (i - 56) < 9 ? (i - 56) * 23 : 380 + (i - 65) * 24;
        if (i % 6 === 5) { stones.push({ x, y, h: .02, s: [.2 + random() * .12, .13, .17], tint: ['#cfd6d3', '#b6c2c4', '#e6dfd2'][i % 3] }); continue; }
        for (let k = 0; k < 7; k++) grass.push({ x: x + random() * 9 - 4, y: y + random() * 6 - 3, h: .16, tilt: (k - 3) * .16, lean: random() * .4 - .2, s: [.035, .36 + random() * .2, .035], tint: ['#a9b665', '#c6c57c', '#8aa65c'][(i + k) % 3] });
      }
      many(root, new THREE.ConeGeometry(1, 1, 5), '#ffffff', grass, false); many(root, GEO.ball, '#ffffff', stones);
      // A little lighthouse, surfboards by the wall and a parasol on the shore
      const light = group(root, wx(-58), 0, wz(520));
      for (let i = 0; i < 5; i++) part(light, new THREE.CylinderGeometry(.5 - i * .055, .55 - i * .055, .42, 20), i % 2 ? '#e8604c' : '#ffffff', [0, .21 + i * .42, 0]);
      part(light, GEO.cyl, '#1f4f8a', [0, 2.14, 0], [.42, .08, .42]);
      this.beacon = new THREE.MeshStandardMaterial({ color: '#ffe59a', emissive: '#ffc94d', emissiveIntensity: .9 }); part(light, GEO.cyl, this.beacon, [0, 2.32, 0], [.2, .3, .2]); part(light, GEO.cone, '#e8604c', [0, 2.6, 0], [.34, .28, .34]);
      for (const [y, a, b] of [[396, '#ffd05a', '#e8604c'], [424, '#58c5d8', '#ffffff']]) { const s = group(root, wx(-20), .85, wz(y)); s.rotation.z = -.16; part(s, GEO.ball, a, [0, 0, 0], [.07, .92, .27]); part(s, GEO.ball, b, [-.02, 0, 0], [.07, .86, .06]); }
      const wedge = new THREE.ConeGeometry(.85, .42, 8, 1, false); part(root, GEO.cyl, '#ffffff', [wx(-66), .7, wz(196)], [.035, 1.4, .035]); part(root, wedge, '#ffd05a', [wx(-66), 1.45, wz(196)]); part(root, GEO.ball, '#e8604c', [wx(-66), 1.68, wz(196)], .08);

      this.ball = part(root, GEO.ball, '#ffffff', [0, .24, 0], .26); // a beach ball
      for (let i = 0; i < 3; i++) part(this.ball, new THREE.SphereGeometry(1.015, 8, 12, i * 2.094, 1.047), ['#e8604c', '#2c7fc0', '#ffd05a'][i], [0, 0, 0]);
    },
    tick() {
      this.foam[0].position.x = wx(985) + Math.sin(clock * .9) * .13; this.foam[1].position.x = wx(1003) + Math.sin(clock * .9 + .8) * .16;
      this.foam[2].position.z = wz(-62) + Math.sin(clock * .8) * .1; this.beacon.emissiveIntensity = .9 + Math.sin(clock * 1.5) * .6;
    },
  },

  /* ---------- Emergency: a brick city hospital at dusk ---------- */
  city: {
    light: { sky: '#3d3f63', hemi: '#c3c0f0', ground: '#5a4a66', hemiPower: 1.55, sun: '#ffc09a', sunPower: 1.9, lamps: 11, glass: '#ffdf9a', glow: '#ffb84d', glowPower: .8 },
    get night() { return this.light; }, // it is already late here
    cap: '#e9edf2', skirt: '#4b5568', post: '#c93434', awning: ['#f4f6f9', '#c93434'],
    get wall() { // bricks; softBox shapes carry their size in world units, so the courses line up
      const t = paint(256, 256, c => {
        c.fillStyle = '#d9b3a4'; c.fillRect(0, 0, 256, 256);
        for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { c.fillStyle = ['#a8503f', '#b65b48', '#9a4537', '#bd6550'][(i * 3 + j * 5 + 9) % 4]; c.fillRect(i * 64 + (j % 2) * 32 + 2, j * 32 + 2, 60, 28); }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.1, 1.1);
      return new THREE.MeshStandardMaterial({ map: t, roughness: .85 });
    },
    hall(c) { // speckled hospital floor with guide lines
      const random = seeded(11);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { c.fillStyle = (i + j) % 2 ? '#d5dbe3' : '#cbd2dc'; c.fillRect(i * 77.5, 185 + j * 76.7, 77.5, 76.7); }
      for (let i = 0; i < 1500; i++) { c.fillStyle = ['#8d99ab66', '#ffffff99', '#6f7f9555'][i % 3]; c.fillRect(random() * 620, 185 + random() * 230, 2, 2); }
      for (const [y, color] of [[232, '#c93434'], [240, '#f2b441'], [360, '#3f7fc4']]) { c.fillStyle = color; c.fillRect(92, y, 516, 4.5); }
      c.fillStyle = '#c93434'; for (const x of [250, 470]) { c.beginPath(); c.moveTo(x, 225); c.lineTo(x + 15, 234.2); c.lineTo(x, 243.5); c.fill(); }
    },
    rooms: ['#9cc7c0', '#b7bfe0', '#a9bccd'], badges: ['#2f7d78', '#4f58a0', '#3e5f80'], inlay: ['#1d274033', '#ffffff90'],
    roomTile(c, x, y, w) { // big tiles, with a hazard strip by the door
      c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 2; c.beginPath(); const n = Math.round(w / 62);
      for (let i = 1; i < n; i++) { c.moveTo(x + i * w / n, y); c.lineTo(x + i * w / n, y + 185); } for (const j of [62, 124]) { c.moveTo(x, y + j); c.lineTo(x + w, y + j); } c.stroke();
      c.save(); c.beginPath(); c.rect(x + w / 2 - 38, y ? y + 5 : y + 169, 76, 11); c.clip(); c.fillStyle = '#f2b441'; c.fillRect(x, y, w, 185); c.fillStyle = '#333c4d';
      for (let i = -2; i < 9; i++) { const X = x + w / 2 - 38 + i * 13, Y = y ? y + 5 : y + 169; c.beginPath(); c.moveTo(X, Y + 11); c.lineTo(X + 7, Y); c.lineTo(X + 13, Y); c.lineTo(X + 6, Y + 11); c.fill(); }
      c.restore();
    },
    badge(c, r) { c.beginPath(); c.roundRect(-r * .92, -r * .92, r * 1.84, r * 1.84, 9); c.fill(); },
    trail: '#3e4a6030', mat: ['#333c4d', '#f2b441'], beds: ['#c93434', '#3f7fc4', '#f2b441'],
    signFrame: '#333c4d', signGlow: .75,
    sign(c, name) { // a lit panel
      c.fillStyle = '#1c2233'; c.fillRect(0, 0, 1024, 200); c.fillStyle = '#c93434'; c.fillRect(0, 0, 200, 200); c.fillRect(824, 0, 200, 200);
      c.fillStyle = '#ffffff'; for (const x of [100, 924]) { c.fillRect(x - 19, 38, 38, 124); c.fillRect(x - 62, 81, 124, 38); }
      const f = '"Helvetica Neue", "Arial Narrow", Arial, sans-serif';
      c.fillStyle = '#ff6a5a'; c.font = `900 82px ${f}`; c.fillText(name || 'EMERGENCY', 512, 58, 590); c.fillStyle = '#ffffff'; c.font = `900 52px ${f}`; c.letterSpacing = '6px'; c.fillText('ZOOMIES ER', 515, 126, 590);
    },
    facade(root) {
      // Rows of lit windows, roof vents and warning lights
      const glass = windowGlass();
      for (const x of [30, 72, 114, 500, 542, 584]) { box(root, '#e9edf2', .84, 1, .1, [wx(x), 1.18, wz(10)], .02); part(root, softBox(.68, .84, .1, .02), glass, [wx(x), 1.18, wz(12)]); box(root, '#e9edf2', .7, .06, .12, [wx(x), 1.2, wz(13)], .01); }
      for (const x of [52, 562]) { box(root, '#8b97a8', 1.3, .34, .3, [wx(x), 2.1, wz(0)]); for (let i = 0; i < 4; i++) box(root, '#5c6779', .2, .22, .04, [wx(x) - .45 + i * .3, 2.1, wz(6.5)], .01); }
      this.siren = [[177, '#ff4a3d'], [437, '#ff4a3d'], [-3, '#4d8dff']].map(([x, color], i) => {
        const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .8, roughness: .3 }), z = i === 2 ? 236 : 4, h = i === 2 ? 1.56 : 2.05;
        part(root, GEO.cyl, '#333c4d', [wx(x), h - .02, wz(z)], [.2, .1, .2]); part(root, GEO.ball, m, [wx(x), h + .08, wz(z)], [.16, .2, .16]); return m;
      });
    },
    scenery(root) {
      const random = seeded(57);
      groundCover(root, 1024, 16, c => { // paving slabs
        c.fillStyle = '#7d8192'; c.fillRect(0, 0, 1024, 1024);
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = ['#a3a6b4', '#9a9dad', '#abaebb', '#9598a9'][(i * 3 + j * 5 + (i * j) % 3) % 4]; c.fillRect(i * 128 + 3, j * 128 + 3, 122, 122); }
        for (let i = 0; i < 2600; i++) { c.fillStyle = i % 2 ? '#6d718366' : '#c4c7d166'; c.fillRect(random() * 1024, random() * 1024, 3, 3); }
      });
      // Streets in front, at the side and behind, with crossings
      const road = mat('#474b5c'), line = mat('#f1ead2'), curb = '#c9ccd6';
      flat(140, 5, 0, -.045, wz(630) + 2.5, road, root); box(root, curb, 140, .1, .16, [0, 0, wz(630)], .02); flat(5, 140, wx(-88) - 2.5, -.043, 0, road, root); flat(140, 3, 0, -.045, wz(-58) - 1.5, road, root);
      many(root, softBox(.9, .02, .12, .005), line, [...Array.from({ length: 22 }, (_, i) => ({ x: -350 + i * 76, y: 652, h: -.03 })), ...Array.from({ length: 22 }, (_, i) => ({ x: -350 + i * 76, y: -86, h: -.03 }))], false);
      many(root, softBox(1.6, .02, .26, .005), line, Array.from({ length: 6 }, (_, i) => ({ x: -124, y: 252 + i * 19, h: -.028 })), false);
      this.yard = yardCanvas(c => { // a rubber sports court
        c.fillStyle = '#5b6a83'; c.fillRect(620, 0, 340, 600); c.fillStyle = '#2f8a86'; c.fillRect(645, 30, 290, 540); c.fillStyle = '#d9764f'; c.fillRect(712, 30, 156, 130); c.fillRect(712, 440, 156, 130);
        for (let i = 0; i < 2600; i++) { c.fillStyle = i % 2 ? '#ffffff16' : '#00000014'; c.fillRect(620 + random() * 340, random() * 600, 2, 2); }
        c.strokeStyle = '#f4f6f9'; c.lineWidth = 4; c.strokeRect(645, 30, 290, 540); c.strokeRect(712, 30, 156, 130); c.strokeRect(712, 440, 156, 130);
        c.beginPath(); c.moveTo(645, 300); c.lineTo(935, 300); c.stroke(); c.beginPath(); c.arc(790, 160, 44, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(790, 440, 44, Math.PI, 0); c.stroke();
        c.fillStyle = '#f2b441'; c.beginPath(); c.arc(790, 300, 58, 0, 7); c.fill(); c.stroke();
        c.fillStyle = '#26324a'; c.beginPath(); c.ellipse(790, 315, 21, 17, 0, 0, 7); c.fill(); for (const [x, y] of [[762, 298], [779, 280], [801, 280], [818, 298]]) { c.beginPath(); c.ellipse(x, y, 7.5, 10, 0, 0, 7); c.fill(); }
      });

      // Fence: chain link on steel posts
      const link = paint(64, 64, c => { c.clearRect(0, 0, 64, 64); c.strokeStyle = '#dfe5ee'; c.lineWidth = 9; c.beginPath(); c.moveTo(0, 32); c.lineTo(32, 0); c.lineTo(64, 32); c.lineTo(32, 64); c.closePath(); c.stroke(); });
      link.wrapS = link.wrapT = THREE.RepeatWrapping;
      const mesh = (w, h, x, y, turn) => { const t = link.clone(); t.needsUpdate = true; t.repeat.set(w * 2.6, h * 2.6); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, metalness: .2, roughness: .5 })); m.position.set(wx(x), h / 2 + .04, wz(y)); m.rotation.y = turn; root.add(m); };
      mesh(8.15, 1.3, 793, 5, 0); mesh(8.15, .5, 793, 595, 0); mesh(14.8, 1.1, 955, 300, Math.PI / 2);
      const tall = { back: 1.4, front: .58, right: 1.2 }, posts = yardEdge(63);
      many(root, GEO.cyl, '#8b97a8', posts.map(q => ({ x: q.x, y: q.y, h: tall[q.side] / 2, s: [.06, tall[q.side], .06] })));
      for (const [y, h] of [[5, 1.36], [595, .56]]) box(root, '#c93434', 8.2, .08, .08, [wx(793), h, wz(y)], .03); box(root, '#c93434', .08, .08, 14.8, [wx(955), 1.16, 0], .03);

      // Street lamps, and trees in steel planters
      this.bulb = new THREE.MeshStandardMaterial({ color: '#fff0c2', emissive: '#ffd27a', emissiveIntensity: 1.3 });
      for (const [x, y, s] of [[633, 5, 1], [948, 5, 1], [986, 300, 1], [-34, 196, .85], [-34, 404, .85]]) {
        const g = group(root, wx(x), 0, wz(y)); g.scale.setScalar(s); part(g, GEO.cyl, '#333c4d', [0, 1.15, 0], [.05, 2.3, .05]); part(g, GEO.cyl, '#333c4d', [0, .1, 0], [.14, .2, .14]);
        part(g, GEO.ball, this.bulb, [0, 2.36, 0], .2); part(g, GEO.cone, '#333c4d', [0, 2.58, 0], [.24, .14, .24]);
      }
      const crowns = [], boxes = [], stems = [];
      for (const [x, y, s] of [[670, -34, 1], [790, -34, 1.1], [905, -34, 1], [992, 110, 1.05], [992, 480, 1.05], [-36, 70, .95], [60, -34, 1], [520, -34, 1]]) {
        boxes.push({ x, y, h: .16 * s, s: [s, s, s] }); stems.push({ x, y, h: .6 * s, s: [.07 * s, .8 * s, .07 * s] });
        for (let i = 0; i < 4; i++) crowns.push({ x, y, h: (1.02 + i * .34) * s, s: [(.42 - i * .07) * s, .34 * s, (.42 - i * .07) * s], tint: ['#2f6d63', '#3b7f6d', '#49917a', '#5aa287'][i] });
      }
      many(root, softBox(.72, .34, .72, .05), '#5c6779', boxes); many(root, GEO.cyl, '#59463e', stems); many(root, GEO.ball, '#ffffff', crowns);
      // The skyline across the street
      const lit = [0, 1, 2].map(k => new THREE.MeshStandardMaterial({ roughness: .9, emissive: '#ffffff', emissiveIntensity: .45, ...(m => ({ map: m, emissiveMap: m }))(paint(128, 256, c => {
        c.fillStyle = ['#3d4468', '#4c4a70', '#35506e'][k]; c.fillRect(0, 0, 128, 256);
        for (let i = 0; i < 5; i++) for (let j = 0; j < 10; j++) { c.fillStyle = random() < .5 ? ['#ffd88a', '#ffc36a', '#cfe4ff'][(i + j) % 3] : '#2b3150'; c.fillRect(9 + i * 23, 10 + j * 24, 14, 15); }
      })) }));
      for (let i = 0; i < 13; i++) { const h = 2.2 + random() * 2.4, w = 1.7 + random() * .7; const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.6), lit[i % 3]); m.position.set(wx(-150 + i * 104), h / 2, wz(-168)); m.castShadow = m.receiveShadow = true; root.add(m); }

      // An ambulance waiting at the door, a hydrant and traffic cones
      const van = group(root, wx(-31), 0, wz(492)); van.scale.setScalar(.84); // clear of the mailman's round at x -72
      box(van, '#ffffff', 1.36, 1.02, 2.1, [0, .8, .35], .12); box(van, '#ffffff', 1.3, .72, .95, [0, .64, -1.05], .16); box(van, '#c93434', 1.39, .2, 2.12, [0, .66, .35], .04); box(van, '#c93434', 1.33, .16, .8, [0, .58, -1.02], .04);
      box(van, '#6fb4d8', 1.14, .3, .1, [0, .86, -1.42], .04).rotation.x = .5; box(van, '#c93434', .52, .02, .16, [0, 1.32, .45], .005); box(van, '#c93434', .16, .02, .52, [0, 1.32, .45], .005);
      for (const x of [-.62, .62]) for (const z of [-.95, .95]) part(van, GEO.cyl, '#2b2f3a', [x, .24, z], [.25, .2, .25], [0, 0, Math.PI / 2]);
      this.beacons = ['#ff4a3d', '#4d8dff'].map((color, i) => { const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .8 }); part(van, softBox(.42, .14, .2, .05), m, [i ? .3 : -.3, 1.38, -.52]); return m; });
      part(root, GEO.cyl, '#e23c3c', [wx(-34), .3, wz(150)], [.16, .6, .16]); part(root, GEO.ball, '#e23c3c', [wx(-34), .62, wz(150)], .18); part(root, GEO.cyl, '#e23c3c', [wx(-34), .4, wz(150)], [.07, .48, .07], [0, 0, Math.PI / 2]);
      const cones = [[-22, 424], [-22, 566], [140, 618], [330, 618], [560, 618], [800, 618]].map(([x, y]) => ({ x, y }));
      many(root, GEO.cone, '#f0793a', cones.map(q => ({ ...q, h: .22, s: [.15, .44, .15] }))); many(root, GEO.cyl, '#ffffff', cones.map(q => ({ ...q, h: .22, s: [.095, .08, .095] }))); many(root, softBox(.36, .05, .36, .02), '#f0793a', cones.map(q => ({ ...q, h: .03 })));

      this.ball = part(root, GEO.ball, '#d6ee4a', [0, .24, 0], .24); part(this.ball, GEO.ring, '#ffffff', [0, 0, 0], [.93, .93, .7]);
    },
    tick() { // slow, gentle pulses: never a hard flash
      const a = calmMotion.matches ? .9 : .9 + Math.sin(clock * 2.6) * .7, b = 1.8 - a;
      this.beacons[0].emissiveIntensity = this.siren[0].emissiveIntensity = a; this.beacons[1].emissiveIntensity = this.siren[1].emissiveIntensity = this.siren[2].emissiveIntensity = b;
    },
  },
};
// Exotics: the country plot at golden hour, with a plum and honey building.
THEMES.exotic = { ...THEMES.country,
  light: { ...DAY, sky: '#c9b26a', hemi: '#fff0dc', ground: '#a58aa8', sun: '#ffd9a0', sunPower: 2.45, glass: '#ffe0a3', glow: '#f2b04a', glowPower: .45 },
  wall: '#f6e6f2', cap: '#6b4391', skirt: '#c9a2d6', post: '#6b4391', awning: ['#fff3dc', '#7a4fa3'],
  hall: checker('#f5ead0', '#ead7e8'),
  rooms: ['#cdb7e6', '#f3cf96', '#b9d8b4'], badges: ['#7a4fa3', '#c47a22', '#4d8f5b'],
  trail: '#7a4fa33b', mat: ['#7a4fa3', '#ffe3a3'], beds: ['#7a5cc2', '#e08a3c', '#4d9f7a'], signFrame: '#ffe3a3',
  sign(c, name) {
    c.fillStyle = '#6b4391'; c.fillRect(0, 0, 1024, 200);
    c.fillStyle = '#ffe3a3'; c.font = '900 104px ui-rounded, system-ui, sans-serif'; c.fillText(name, 512, 74);
    c.fillStyle = '#fff6fb'; c.font = '800 50px ui-rounded, system-ui, sans-serif'; c.letterSpacing = '8px'; c.fillText('ZOOMIES ER', 516, 158);
  } };
const WING_THEMES = { Boarding: 'country', Grooming: 'blossom', 'Vet office': 'seaside', Emergency: 'city', Exotics: 'exotic', 'Mixed company': 'exotic' };

/* ---------- Switching ---------- */
let theme = null;
function yardCanvas(fn) { // the yard's ground, painted once in game coordinates and reused on every floor
  const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
  const x = c.getContext('2d'); x.scale(2, 2); x.beginPath(); x.rect(620, 0, 340, 600); x.clip(); fn(x); return c;
}
function windowGlass() { return winGlass = new THREE.MeshStandardMaterial({ color: theme.light.glass, roughness: .2, emissive: theme.light.glow, emissiveIntensity: theme.light.glowPower }); }
// Shows the place that goes with the current level. Each is built the first time it is needed, then kept.
function setTheme() {
  const next = THEMES[WING_THEMES[G.level.wing]] || THEMES.country;
  document.body.dataset.wing = G.level.wing;
  if (next === theme) return false;
  if (theme) theme.root.visible = false;
  theme = next;
  if (!theme.root) theme.scenery(theme.root = group(scene));
  theme.root.visible = true; ball.m = theme.ball;
  return true;
}
