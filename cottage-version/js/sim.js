'use strict';

/* ---------- Tuning: change these to change how the game feels ---------- */
const TUNE = {
  shiftSeconds: 180,
  arrivals: [0, 7, 15],          // seconds into the shift
  pickups: [120, 133, 146],
  playerSpeed: 190,
  latchHold: 0.35,               // seconds holding "use" to latch a door
  tapMax: 0.25,                  // a press shorter than this opens a shut door
  unlatchedEscape: 14,           // seconds for any dog to nudge open an unlatched door
  huskyPick: 16,                 // seconds for the husky to work open a latched door
  huskyPickStress: 70,           // it only tries when at least this stressed
  huskyCooldown: 35,
  settle: 3,                     // grace period after you unleash a dog
  needEvery: [11, 17],
  stressNeed: 3,                 // stress per second with an unmet need
  stressLoose: 1.2,
  stressRest: -1,
  stressYard: -8,
  wiggleAt: 70, bowAt: 86,       // zoomies launch at 100
  zoomSpeed: 340,
  zoomSeconds: 14,
  zoomYardSeconds: 5,            // time in the yard needed to burn zoomies out
  contagionRange: 150,
  contagion: 8,                  // stress per second near a zooming dog
  barkRange: 230, barkStress: 4,
  treatRange: 170, treatCooldown: 3, treatEat: 2.2,
};

const BREEDS = [
  { id: 'husky',   name: 'Biscuit', breed: 'Husky',   trait: 'Picks latches if upset', color: '#8fa9c4', excite: 1 },
  { id: 'beagle',  name: 'Waffles', breed: 'Beagle',  trait: 'Barks at neighbors', color: '#d98a4b', excite: 1 },
  { id: 'terrier', name: 'Pixel',   breed: 'Terrier', trait: 'Catches zoomies easily', color: '#e8d9b0', excite: 1.4 },
];

/* ---------- Map ---------- */
const W = 960, H = 600, R = 14, HALF = 36;
const MAT = { x: 10, y: 240, w: 78, h: 120 };
const BIN = { x: 205, y: 212 };
const DOORS = [];
for (let i = 0; i < 6; i++) {
  const top = i < 3, x = (i % 3) * 205 + 102;
  DOORS.push({ id: i, x, y: top ? 185 : 415, vertical: false,
    inner: { x, y: top ? 145 : 455 }, outer: { x, y: top ? 222 : 378 } });
}
DOORS.push({ id: 6, x: 620, y: 300, vertical: true, inner: { x: 660, y: 300 }, outer: { x: 580, y: 300 } });
const GATE = 6;

const WALLS = [
  { x: 0, y: 0, w: W, h: 10 }, { x: 0, y: H - 10, w: W, h: 10 },
  { x: 0, y: 0, w: 10, h: H }, { x: W - 10, y: 0, w: 10, h: H },
  { x: 615, y: 0, w: 10, h: 300 - HALF }, { x: 615, y: 300 + HALF, w: 10, h: 300 - HALF },
];
for (const x of [205, 410]) WALLS.push({ x: x - 5, y: 0, w: 10, h: 190 }, { x: x - 5, y: 410, w: 10, h: 190 });
for (const y of [180, 410]) {
  let from = 0;
  for (const x of [102, 307, 512]) { WALLS.push({ x: from, y, w: x - HALF - from, h: 10 }); from = x + HALF; }
  WALLS.push({ x: from, y, w: 620 - from, h: 10 });
}
WALLS.push({ x: BIN.x - 22, y: 190, w: 44, h: 24 }); // the food counter is solid
// Dog houses are solid too: back-left corner in the top row, beside the gate in the bottom row.
const HOUSES = [];
for (let i = 0; i < 6; i++) HOUSES.push({ x: (i % 3) * 205 + 9, y: i < 3 ? 12 : 422, w: 46, h: 44 });
WALLS.push(...HOUSES);
const doorRect = d => d.vertical
  ? { x: d.x - 5, y: d.y - HALF, w: 10, h: HALF * 2, door: d }
  : { x: d.x - HALF, y: d.y - 5, w: HALF * 2, h: 10, door: d };

// Region ids: 0-5 kennels, 6 yard, 'hall'. A kennel's (or the yard's) id is also its door's id.
function region(p) {
  if (p.x > 620) return GATE;
  const col = Math.min(2, Math.floor(p.x / 205));
  return p.y < 185 ? col : p.y > 415 ? 3 + col : 'hall';
}

/* ---------- Helpers ---------- */
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/* ---------- State ---------- */
let G = null, mode = 'menu', playerCount = 1;

function newGame(n) {
  playerCount = n;
  for (const d of DOORS) { d.state = 'open'; d.push = 0; }
  const order = [0, 1, 2].sort(() => Math.random() - 0.5);
  G = {
    t: 0, score: 0, shake: 0, treats: [], floats: [],
    stats: { escapes: 0, zoomies: 0, caught: 0, yardBurns: 0, bestChain: 0, home: 0 },
    players: Array.from({ length: n }, (_, i) => ({
      i, x: 330 + i * 50, y: 300, dx: 0, dy: 0, face: { x: 1, y: 0 }, color: ['#ff6b6b', '#4ecdc4'][i],
      bowl: false, dog: null, hold: null, stun: 0, treatCd: 0, trail: [], kx: 0, ky: 0 })),
    dogs: BREEDS.map((b, i) => ({
      ...b, i, x: 45, y: 268 + i * 32, vx: 0, vy: 0, state: 'away', stress: 20, need: null,
      needIn: rand(7, 12), wanted: false, pickupAt: TUNE.pickups[order[i]], settle: 0, playT: 0,
      goal: null, goalT: 0, pickCd: 6, barkIn: 2, zoomT: 0, yardT: 0, eat: 0, calm: false, bumpCd: 0,
      phase: rand(0, 6) })),
  };
  mode = 'play';
  held.clear();
  overlay.hidden = true;
}

function say(x, y, text, color = '#fff') { G.floats.push({ x, y, text, color, t: 1.6 }); }
function award(p, points, text) {
  G.score += points;
  say(p.x, p.y - 26, `${text} ${points > 0 ? '+' : ''}${points}`, points > 0 ? '#c8f7a6' : '#ffb3a7');
}

/* ---------- Collision ---------- */
function collide(e, extraGate) {
  const hits = [];
  const solids = WALLS.slice();
  for (const d of DOORS) if (d.state !== 'open' || (extraGate && d.id === GATE)) solids.push(doorRect(d));
  for (const r of solids) {
    const nx = clamp(e.x, r.x, r.x + r.w), ny = clamp(e.y, r.y, r.y + r.h);
    let dx = e.x - nx, dy = e.y - ny, m = Math.hypot(dx, dy);
    if (m >= R) continue;
    if (m < 0.001) { // center is inside the wall: leave along the thin side
      if (r.w < r.h) { dx = e.x < r.x + r.w / 2 ? -1 : 1; dy = 0; e.x = dx < 0 ? r.x - R : r.x + r.w + R; }
      else { dy = e.y < r.y + r.h / 2 ? -1 : 1; dx = 0; e.y = dy < 0 ? r.y - R : r.y + r.h + R; }
    } else {
      dx /= m; dy /= m;
      e.x = nx + dx * R; e.y = ny + dy * R;
    }
    hits.push({ nx: dx, ny: dy, door: r.door });
  }
  return hits;
}

/* ---------- Player actions ---------- */
function nearestDoor(p) {
  let best = null, bd = 58;
  for (const d of DOORS) { const k = dist(p, d); if (k < bd) { bd = k; best = d; } }
  return best;
}
function doorBlocked(d) {
  const r = doorRect(d);
  return [...G.players, ...G.dogs.filter(g => g.state !== 'away' && g.state !== 'home')].some(e =>
    Math.hypot(e.x - clamp(e.x, r.x, r.x + r.w), e.y - clamp(e.y, r.y, r.y + r.h)) < R - 1);
}
function feed(p, dog) {
  p.bowl = false; dog.need = null; dog.needIn = rand(...TUNE.needEvery);
  dog.stress = Math.max(0, dog.stress - 25);
  award(dog, 20, 'Fed');
}
// Kennels whose hungry dog can be fed through the gate right now.
function hungryKennels() {
  return new Set(G.dogs.filter(d => d.need === 'food' && ['free', 'leashed'].includes(d.state))
    .map(region).filter(r => r !== 'hall' && r !== GATE));
}
function notHungry(p) { say(p.x, p.y, 'Not hungry'); }
function pressUse(p) {
  if (p.stun > 0) return;
  const door = nearestDoor(p);
  if (p.bowl) {
    const hungry = G.dogs.find(d => d.need === 'food' && ['free', 'leashed'].includes(d.state) &&
      ((region(d) === region(p) && dist(d, p) < 55) || (door && door.id !== GATE && region(d) === door.id)));
    if (hungry) return feed(p, hungry);
  }
  if (dist(p, BIN) < 48) { p.bowl = !p.bowl; return; }
  const canFeed = d => ['free', 'leashed'].includes(d.state) && d.need !== 'food';
  if (!door) {
    const beside = p.bowl && G.dogs.find(d => canFeed(d) && region(d) === region(p) && dist(d, p) < 55);
    if (beside) notHungry(p);
    return;
  }
  // Offering a bowl at a shut gate never opens it by accident. Shooing and hold-to-latch still work.
  const offered = p.bowl && door.id !== GATE && door.state !== 'open' && region(p) !== door.id &&
    G.dogs.find(d => canFeed(d) && region(d) === door.id);
  if (offered && !(door.state === 'latched' && door.push > 0)) {
    notHungry(p);
    if (door.state === 'closed') p.hold = { door, t: 0, tapOpens: false };
    return;
  }
  if (door.state === 'latched' && door.push > 0) {
    door.push = 0;
    for (const d of G.dogs) if (region(d) === door.id) d.pickCd = TUNE.huskyCooldown;
    return say(door.x, door.y, 'Shooed!');
  }
  if (door.state === 'open') {
    if (doorBlocked(door)) return say(door.x, door.y, 'Doorway blocked');
    door.state = 'closed'; door.push = 0;
    p.hold = { door, t: 0, tapOpens: false };
  } else p.hold = { door, t: 0, tapOpens: true };
}
function releaseUse(p) {
  const h = p.hold; p.hold = null;
  if (!h || !h.tapOpens || h.door.state === 'open') return;
  if (h.t < TUNE.tapMax) { h.door.state = 'open'; h.door.push = 0; }
  else if (h.door.state === 'latched') say(h.door.x, h.door.y, 'Already latched');
}
function pressLeash(p) {
  if (p.stun > 0) return;
  if (p.dog) {
    const d = p.dog; p.dog = null; d.state = 'free'; d.settle = TUNE.settle; d.goal = null; return;
  }
  let best = null, bd = 50;
  for (const d of G.dogs) {
    if (!['waiting', 'free', 'zoom'].includes(d.state)) continue;
    const k = dist(p, d);
    if (k < bd && (region(p) === region(d) || k < 30)) { bd = k; best = d; }
  }
  if (!best) return;
  if (best.state === 'zoom') {
    const cornered = G.players.some(q => q !== p && dist(q, best) < 90);
    if (best.eat <= 0 && !cornered) return say(best.x, best.y - 20, 'Too fast! Use a treat');
    best.stress = 45; best.eat = 0; G.stats.caught++;
    award(best, 40, 'Caught');
  }
  best.state = 'leashed'; p.dog = best; p.trail = [];
}
function pressTreat(p) {
  if (p.stun > 0 || p.treatCd > 0) return;
  p.treatCd = TUNE.treatCooldown;
  G.treats.push({ x: p.x, y: p.y, vx: p.face.x * 420, vy: p.face.y * 420, fly: 0.38, life: 7 });
}

/* ---------- Dog brains ---------- */
function reachable(a, b) {
  if (a === b) return true;
  return (a === 'hall' || DOORS[a].state === 'open') && (b === 'hall' || DOORS[b].state === 'open');
}
// Next straight-line point on the way to a target, going through doorways squarely.
function route(e, target) {
  const a = region(e), b = region(target);
  if (a === b) return target;
  const d = DOORS[a === 'hall' ? b : a];
  const from = a === 'hall' ? d.outer : d.inner, to = a === 'hall' ? d.inner : d.outer;
  const lined = d.vertical ? Math.abs(e.y - d.y) < 12 : Math.abs(e.x - d.x) < 12;
  return lined ? to : from;
}
function walk(d, target, speed, dt) {
  const p = route(d, target), k = dist(d, p);
  if (k < 3) return;
  const s = Math.min(speed * dt, k);
  d.x += (p.x - d.x) / k * s; d.y += (p.y - d.y) / k * s;
}
function pointIn(r) {
  if (r === 'hall') return { x: rand(110, 580), y: rand(220, 380) };
  if (r === GATE) return { x: rand(660, 920), y: rand(50, 550) };
  return { x: (r % 3) * 205 + rand(82, 170), y: r < 3 ? rand(40, 145) : rand(455, 560) };
}
function launch(d) {
  for (const p of G.players) if (p.dog === d) p.dog = null;
  const a = rand(0, Math.PI * 2);
  Object.assign(d, { state: 'zoom', stress: 100, zoomT: TUNE.zoomSeconds, yardT: 0, eat: 0,
    vx: Math.cos(a) * TUNE.zoomSpeed, vy: Math.sin(a) * TUNE.zoomSpeed });
  G.stats.zoomies++;
  G.stats.bestChain = Math.max(G.stats.bestChain, G.dogs.filter(o => o.state === 'zoom').length);
  G.shake = 0.35;
  say(d.x, d.y - 24, 'ZOOMIES!', '#ffdf6b');
}
function updateStress(d, dt) {
  const r = region(d);
  let rate = 0;
  if (r === GATE) rate = TUNE.stressYard;
  else if (d.need) rate = TUNE.stressNeed;
  else if (r === 'hall' && d.state !== 'leashed') rate = TUNE.stressLoose;
  else rate = TUNE.stressRest;
  for (const z of G.dogs)
    if (z !== d && z.state === 'zoom' && dist(z, d) < TUNE.contagionRange) rate += TUNE.contagion;
  if (rate > 0) rate *= d.excite * (d.calm ? 0.35 : 1);
  d.stress = clamp(d.stress + rate * dt, 0, 100);
  if (d.stress >= 100) launch(d);
}
function updateNeeds(d, dt) {
  const inYard = region(d) === GATE;
  if (!d.need && !d.wanted && !inYard && (d.needIn -= dt) <= 0) d.need = Math.random() < 0.5 ? 'food' : 'play';
  if (inYard && d.need === 'play') {
    d.playT += dt;
    if (d.playT > 3) {
      d.need = null; d.playT = 0; d.needIn = rand(...TUNE.needEvery); award(d, 25, 'Played');
    }
  }
}
function nearTreat(d) {
  let best = null, bd = TUNE.treatRange;
  for (const t of G.treats) {
    const k = dist(t, d);
    if (t.fly <= 0 && k < bd && reachable(region(d), region(t))) { bd = k; best = t; }
  }
  return best;
}
function eatIfClose(d, t) {
  if (dist(d, t) > 16) return;
  G.treats.splice(G.treats.indexOf(t), 1);
  d.eat = TUNE.treatEat;
}
function updateFree(d, dt) {
  if (d.eat > 0) { d.eat -= dt; return; }
  d.settle -= dt; d.pickCd -= dt;
  const treat = nearTreat(d), before = region(d);
  if (treat) { walk(d, treat, 150, dt); eatIfClose(d, treat); }
  else if (d.settle <= 0) {
    const door = DOORS[before];
    d.goalT -= dt;
    if (before !== 'hall' && before !== GATE) {
      if (door.state === 'open') { if (!d.goal || region(d.goal) !== 'hall') d.goal = pointIn('hall'); d.goalT = 4; }
      else {
        const picks = d.id === 'husky' && d.stress >= TUNE.huskyPickStress && d.pickCd <= 0;
        if (door.state === 'closed' || picks) {
          d.goal = door.inner; d.goalT = 0.5;
          door.push += dt / (door.state === 'closed' ? TUNE.unlatchedEscape : TUNE.huskyPick);
          if (door.push >= 1) {
            door.state = 'open'; door.push = 0; d.pickCd = TUNE.huskyCooldown;
            say(door.x, door.y, 'Door open!', '#ffb3a7');
          }
        }
      }
    }
    if (!d.goal || d.goalT <= 0 || !reachable(before, region(d.goal))) {
      const wanders = (before === 'hall' || before === GATE) && DOORS[GATE].state === 'open' && Math.random() < 0.25;
      d.goal = pointIn(wanders ? (before === 'hall' ? GATE : 'hall') : before);
      d.goalT = rand(1.5, 4);
    }
    walk(d, d.goal, 75, dt);
  }
  collide(d);
  if (before !== 'hall' && before !== GATE && region(d) === 'hall') {
    G.stats.escapes++; award(d, -15, 'Escaped');
  }
}
function updateZoom(d, dt) {
  d.zoomT -= dt; d.bumpCd -= dt;
  const inYard = region(d) === GATE;
  if (d.eat > 0) d.eat -= dt;
  else {
    const treat = nearTreat(d);
    if (treat) { walk(d, treat, TUNE.zoomSpeed * 0.8, dt); eatIfClose(d, treat); collide(d); }
    else {
      d.x += d.vx * dt; d.y += d.vy * dt;
      let bounced = false;
      for (const h of collide(d, inYard)) {
        if (h.door && h.door.state === 'closed') {
          h.door.state = 'open'; h.door.push = 0; say(h.door.x, h.door.y, 'POP!', '#ffdf6b'); G.shake = 0.15;
        }
        const dot = d.vx * h.nx + d.vy * h.ny;
        if (dot < 0) { d.vx -= 2 * dot * h.nx; d.vy -= 2 * dot * h.ny; bounced = true; }
      }
      if (bounced) {
        const a = Math.atan2(d.vy, d.vx) + rand(-0.35, 0.35);
        d.vx = Math.cos(a) * TUNE.zoomSpeed; d.vy = Math.sin(a) * TUNE.zoomSpeed;
      }
    }
    for (const p of G.players) if (d.bumpCd <= 0 && dist(p, d) < R * 2) bump(d, p);
  }
  if (inYard && (d.yardT += dt) >= TUNE.zoomYardSeconds) {
    d.state = 'free'; d.stress = 10; d.calm = true; d.goal = null; d.settle = 1; d.eat = 0;
    G.stats.yardBurns++; award(d, 75, 'All zoomed out');
  } else if (d.zoomT <= 0) {
    d.state = 'free'; d.stress = 45; d.goal = null; d.settle = 2; d.eat = 0;
    say(d.x, d.y - 24, 'Worn out... for now');
  }
}
function bump(d, p) {
  d.bumpCd = 1; p.stun = 0.6; p.hold = null;
  const k = dist(p, d) || 1, nx = (p.x - d.x) / k, ny = (p.y - d.y) / k;
  p.kx = nx * 260; p.ky = ny * 260;
  const dot = d.vx * nx + d.vy * ny;
  if (dot > 0) { d.vx -= 2 * dot * nx; d.vy -= 2 * dot * ny; }
  if (p.dog) { p.dog.state = 'free'; p.dog.settle = 0.8; p.dog.goal = null; p.dog = null; }
  say(p.x, p.y - 26, p.bowl ? 'Bonk! Dropped the bowl' : 'Bonk!');
  p.bowl = false; G.shake = 0.2;
}
function updateDog(d, dt) {
  if (d.state === 'home') return;
  if (d.state === 'away') {
    if (G.t >= TUNE.arrivals[d.i]) { d.state = 'waiting'; say(100, d.y, `${d.name} is here`); }
    return;
  }
  if (!d.wanted && G.t >= d.pickupAt) {
    d.wanted = true; d.need = null; say(130, 300, `${d.name}'s owner is here!`, '#c8f7a6');
  }
  if (d.id === 'beagle' && (d.need || d.stress > 50 || d.state === 'zoom') && (d.barkIn -= dt) <= 0) {
    d.barkIn = 3; say(d.x, d.y - 22, 'WOOF!', '#ffcf9e');
    for (const o of G.dogs)
      if (o !== d && !['away', 'home', 'zoom'].includes(o.state) && dist(o, d) < TUNE.barkRange)
        o.stress = Math.min(99.9, o.stress + TUNE.barkStress * (o.calm ? 0.35 : 1));
  }
  if (d.state === 'free') updateFree(d, dt);
  if (d.state === 'zoom') return updateZoom(d, dt);
  updateNeeds(d, dt);
  updateStress(d, dt);
  if (d.state === 'leashed' && d.wanted && d.x < 100 && d.y > MAT.y && d.y < MAT.y + MAT.h) {
    for (const p of G.players) if (p.dog === d) p.dog = null;
    d.state = 'home'; G.stats.home++;
    award({ x: 110, y: d.y }, 100 + Math.round(100 - d.stress), `${d.name} went home`);
  }
}

/* ---------- Players ---------- */
function updatePlayer(p, dt) {
  p.stun = Math.max(0, p.stun - dt); p.treatCd = Math.max(0, p.treatCd - dt);
  if (p.stun > 0) {
    p.x += p.kx * dt; p.y += p.ky * dt; p.kx *= 0.9; p.ky *= 0.9;
  } else {
    const m = Math.hypot(p.dx, p.dy);
    if (m) {
      p.face = { x: p.dx / m, y: p.dy / m };
      p.x += p.face.x * TUNE.playerSpeed * dt; p.y += p.face.y * TUNE.playerSpeed * dt;
    }
  }
  collide(p);
  if (p.hold) {
    const h = p.hold; h.t += dt;
    if (h.door.state === 'open' || dist(p, h.door) > 70) p.hold = null;
    else if (h.t >= TUNE.latchHold && h.door.state === 'closed') {
      h.door.state = 'latched'; h.door.push = 0; p.hold = null;
      for (const g of G.dogs) if (region(g) === h.door.id) g.pickCd = Math.max(g.pickCd, 6); say(h.door.x, h.door.y, 'Click!');
    }
  }
  const d = p.dog;
  if (d) { // the dog walks the player's own trail, so it never cuts through a wall
    const last = p.trail[p.trail.length - 1];
    if (!last || dist(last, p) > 6) p.trail.push({ x: p.x, y: p.y });
    let budget = 230 * dt;
    while (budget > 0 && p.trail.length && dist(d, p) > 52) {
      const t = p.trail[0], k = dist(d, t);
      if (k <= budget) { d.x = t.x; d.y = t.y; budget -= k; p.trail.shift(); }
      else { d.x += (t.x - d.x) / k * budget; d.y += (t.y - d.y) / k * budget; budget = 0; }
    }
    collide(d);
    if (dist(d, p) > 130) { p.dog = null; d.state = 'free'; d.settle = 0.5; d.goal = null; say(d.x, d.y, 'Leash slipped'); }
  }
}

/* ---------- Tick ---------- */
function update(dt) {
  G.t += dt; G.shake = Math.max(0, G.shake - dt);
  for (const p of G.players) updatePlayer(p, dt);
  for (const t of G.treats) {
    if (t.fly > 0) {
      const old = { x: t.x, y: t.y };
      t.x += t.vx * dt; t.y += t.vy * dt; t.fly -= dt;
      if (collide(t).length) { t.fly = 0; if (region(old) !== region(t)) Object.assign(t, old); }
    } else t.life -= dt;
  }
  G.treats = G.treats.filter(t => t.life > 0);
  for (const d of G.dogs) updateDog(d, dt);
  for (const f of G.floats) { f.t -= dt; f.y -= 16 * dt; }
  G.floats = G.floats.filter(f => f.t > 0);
  if (G.dogs.every(d => d.state === 'home') || G.t >= TUNE.shiftSeconds) endGame();
}
