'use strict';

/* ---------- Tuning: change these to change how the game feels. Levels are in levels.js. ---------- */
const TUNE = {
  playerSpeed: 190,
  runBoost: 1.3,                 // running is this much faster, but puddles, dogs and people trip you up
  slipTime: 0.95, slipSlide: 230, // seconds on the floor, and how fast you slide
  slipSafe: 0.9,                 // seconds after getting up when you cannot slip again
  latchHold: 0.35,               // seconds holding "use" to latch a door
  tapMax: 0.25,                  // a press shorter than this opens a shut door
  unlatchedEscape: 14,           // seconds for any dog to nudge open an unlatched door
  chihuahuaEscape: 4.5,          // chihuahuas slip unlatched doors much faster
  dachshundEscape: 6.5,          // dachshunds squeeze past unlatched doors quickly
  goldenCalmRange: 175,          // distance at which a Golden Retriever calms other dogs
  goldenCalmRate: -1.8,          // stress per second removed by a nearby Golden
  daneLeashSlow: 0.72,           // speed multiplier when leading a Great Dane
  triageWindow: 52,              // seconds from arrival to earn an ER triage bonus
  triageBonus: 60,
  mailmanEvery: 30,              // seconds between mailman visits
  mailmanStress: 18,             // stress spike for loose hallway dogs when mailman passes
  huskyPick: 16,                 // seconds for the husky to work open a latched door
  huskyPickStress: 70,           // it only tries when at least this stressed
  huskyCooldown: 35,
  settle: 3,                     // grace period after you unleash a dog
  needEvery: [11, 17],
  stressGain: 0.8,              // Scale positive changes only, including event spikes.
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
  stationWait: 2.2,              // stress per second on a table with nobody helping
  machineRun: 0.8, machineDone: 3.2, // stress per second in the dryer or x-ray, then once it finishes
  wetStress: 1.6, puddleSlow: 0.6,
  tableTreat: 28,                // stress a treat takes off a dog on a table
  stationReach: 38,
  treatRange: 170, treatCooldown: 3, treatEat: 2.2,
};

/* ---------- Map ---------- */
const W = 960, H = 600, R = 14, HALF = 36;
const MAT = { x: 10, y: 240, w: 78, h: 120 };
const BIN = { kind: 'bowl', x: 205, y: 212 };
// The current building. setLayout fills these in. Region ids are room numbers, the yard's (GATE), or 'hall'.
// A room's id is also its door's id.
let LAYOUT = null, ROOMS = [], DOORS = [], WALLS = [], STATIONS = [], SUPPLIES = [], SHELVES = [], TANKS = [], CAGES = [], PERCHES = [], GATE = 6;
function setLayout(name) {
  if (LAYOUT === LAYOUTS[name]) return;
  LAYOUT = LAYOUTS[name]; GATE = LAYOUT.rooms.length;
  ROOMS = LAYOUT.rooms.map((q, id) => ({ ...q, id, y: q.top ? 0 : 415, h: 185 }));
  DOORS = ROOMS.map(({ id, x: left, w, top }) => {
    const x = Math.floor(left + w / 2);
    return { id, x, y: top ? 185 : 415, vertical: false, inner: { x, y: top ? 145 : 455 }, outer: { x, y: top ? 222 : 378 } };
  });
  DOORS.push({ id: GATE, x: 620, y: 300, vertical: true, inner: { x: 660, y: 300 }, outer: { x: 580, y: 300 } });
  STATIONS = LAYOUT.stations.map(([kind, x, y = 46], i) => ({ i, kind, x, y, dog: null, room: ROOMS.findIndex(q => q.top === (y < 185) && x > q.x && x < q.x + q.w) }));
  SHELVES = (LAYOUT.shelves || []).map(([x, y], i) => { // cats jump up here. floor is where they take off and land
    const floor = { x, y: y < 185 ? 76 : y > 415 ? 518 : 250 };
    return { i, x, y, floor, room: region(floor) };
  });
  TANKS = (LAYOUT.tanks || []).map((x, i) => ({ i, x, y: 40, floor: { x, y: 80 }, room: region({ x, y: 80 }) }));
  CAGES = (LAYOUT.cages || []).map((x, i) => ({ i, x, y: 40, floor: { x, y: 80 }, room: region({ x, y: 80 }) }));
  PERCHES = (LAYOUT.perches || []).map(([x, y], i) => ({ i, x, y, room: region({ x, y }) })); // thin poles against the walls, so not solid
  BIN.x = LAYOUT.binX;
  SUPPLIES = [BIN, ...LAYOUT.supplies.map(([kind, x]) => ({ kind, x, y: 548 }))];
  if (LAYOUT.mop) SUPPLIES.push({ kind: 'mop', x: LAYOUT.mop.x, y: LAYOUT.mop.y });

  const own = { own: true }; // walls and furniture that the graphics draw separately
  WALLS = [
    { x: 0, y: 0, w: W, h: 10, ...own }, { x: 0, y: H - 10, w: W, h: 10, ...own },
    { x: 0, y: 0, w: 10, h: H, ...own }, { x: W - 10, y: 0, w: 10, h: H, ...own },
    { x: 615, y: 0, w: 10, h: 300 - HALF }, { x: 615, y: 300 + HALF, w: 10, h: 300 - HALF },
  ];
  for (const x of LAYOUT.islands || []) WALLS.push({x:x-31,y:281,w:62,h:38,...own});
  for (const q of ROOMS) if (q.x > 0) WALLS.push({ x: q.x - 5, y: q.top ? 0 : 410, w: 10, h: 190 });
  for (const top of [true, false]) {
    let from = 0;
    const y = top ? 180 : 410;
    for (const q of ROOMS) if (q.top === top) { const { x } = DOORS[q.id]; WALLS.push({ x: from, y, w: x - HALF - from, h: 10 }); from = x + HALF; }
    WALLS.push({ x: from, y, w: 620 - from, h: 10 });
  }
  WALLS.push({ x: BIN.x - 22, y: 190, w: 44, h: 24, ...own }); // the food counter is solid
  if (LAYOUT.mop) WALLS.push({ x: LAYOUT.mop.x - 20, y: 190, w: 40, h: 24, ...own });
  for (const t of TANKS) WALLS.push({ x: t.x - 32, y: t.y - 20, w: 64, h: 38, ...own });
  for (const c of CAGES) WALLS.push({ x: c.x - 30, y: c.y - 20, w: 60, h: 38, ...own });
  for (const s of SHELVES) WALLS.push({ x: s.x - 15, y: s.y - 14, w: 30, h: 28, ...own });
  for (const q of STATIONS) WALLS.push({ x: q.x - 44, y: q.y - 24, w: 88, h: 46, ...own });
  if (LAYOUT.supplies.length) {
    const pharm = ROOMS.find(r => r.kind === 'pharmacy');
    WALLS.push({ x: 12, y: 554, w: (pharm ? pharm.w : 205) - 25, h: 36, ...own });
  }
}
const doorRect = d => d.vertical
  ? { x: d.x - 5, y: d.y - HALF, w: 10, h: HALF * 2, door: d }
  : { x: d.x - HALF, y: d.y - 5, w: HALF * 2, h: 10, door: d };

function region(p) {
  if (p.x > 620) return GATE;
  if (p.y >= 185 && p.y <= 415) return 'hall';
  const top = p.y < 185;
  let id = 0;
  for (const q of ROOMS) if (q.top === top && p.x >= q.x - (q.x ? 0 : 99)) id = q.id;
  return id;
}

/* ---------- Helpers ---------- */
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/* ---------- State ---------- */
let G = null, mode = 'menu', playerCount = 1, levelIndex = 0, floatSeq = 1, chosenAvatar = 0;
try { const a = +localStorage.getItem('zoomies-er-avatar'); if (a >= 0 && a < AVATARS.length) chosenAvatar = a; } catch {}

function newGame(n, index = levelIndex, fromNet = false, rosterSeed = Math.floor(Math.random() * 4294967296)) {
  playerCount = n; levelIndex = index;
  const level = LEVELS[index], cfg = n === 1 ? level.one : level.two;
  setLayout(level.layout);
  for (const d of DOORS) { d.state = 'open'; d.push = 0; }
  for (const q of STATIONS) q.dog = null;
  const pickups = shuffled(cfg.pickups || []);
  G = {
    rosterSeed, t: 0, score: 0, shake: 0, treats: [], floats: [], puddles: [], level, cfg, seconds: cfg.seconds,
    call: null, nextCall: 4, counters: (LAYOUT.islands || []).map(x => ({x,y:300})),
    passThrough: LAYOUT.passThrough ? { x: LAYOUT.passThrough.x, y: LAYOUT.passThrough.y, item: null } : null,
    mailman: level.mailman ? { active: false, x: -72, y: -40, nextAt: 20, rang: false } : null,
    stats: { calls: 0, escapes: 0, zoomies: 0, caught: 0, yardBurns: 0, bestChain: 0, home: 0, steps: 0, slips: 0, mopped: 0, triage: 0, hisses: 0, dashes: 0, scooped: 0, hides: 0, squawks: 0, flights: 0 },
    lids: TANKS.map(() => false), covers: CAGES.map(() => false),
    players: Array.from({ length: n }, (_, i) => {
      const av = i === 0 ? chosenAvatar : (typeof netCoop !== 'undefined' && netCoop.remoteAvatar != null ? netCoop.remoteAvatar : (chosenAvatar === 1 ? 0 : 1));
      return {
        i, avatar: av, x: 330 + i * 50, y: 300, dx: 0, dy: 0, face: { x: 1, y: 0 }, color: (AVATARS[av] || AVATARS[i]).shirt,
        item: null, dog: null, hold: null, work: null, stun: 0, slip: false, safe: 0, run: false, treatCd: 0, trail: [], kx: 0, ky: 0 };
    }),
    dogs: shiftRoster(cfg.dogs, rosterSeed).map((c, i) => {
      const b = BREEDS[c.id];
      return { ...b, id: c.id, look: c.id + (c.alt || ''), name: b.names[c.alt], i, x: 45, y: 268 + (i % 3) * 32, vx: 0, vy: 0,
        state: 'away', arriveAt: c.at, plan: c.plan, step: 0, prog: 0, med: null, station: null, wet: false, dripIn: 1,
        urgent: !!c.urgent, triageUntil: c.urgent ? c.at + TUNE.triageWindow : 0, coned: false,
        stress: c.urgent ? 42 : 20, need: null, needIn: rand(7, 12), wanted: false, pickupAt: c.plan.length ? Infinity : pickups.pop(),
        settle: 0, playT: 0, goal: null, goalT: 0, pickCd: 6, barkIn: 2, zoomT: 0, yardT: 0, eat: 0, calm: false, bumpCd: 0,
        perch: null, perchT: 0, flee: 0, leap: null, spook: 0,
        tank: null, climb: 0, dash: 0, pause: 0, blockCd: 0, hide: 0,
        cage: null, roost: null, air: false, to: null, coax: 0, coaxer: null, grip: 0, warn: 0, squawk: 0, ride: null, mount: null, prey: null,
        phase: rand(0, 6) };
    }),
  };
  prepareShift(index);
  restock();
  mode = 'play';
  held.clear();
  overlay.hidden = true;
  if (!fromNet && typeof netCoop !== 'undefined') netCoop.onNewGame();
}
const isDog = d => !d.cat && !d.ham && !d.shell && !d.bird;
const present = d => d.state !== 'away' && d.state !== 'home';
const nextStep = d => d.plan[d.step]; // undefined when there is nothing left to do

function say(x, y, text, color = '#fff') { G.floats.push({ id: floatSeq++, x, y, text, color, t: 1.6 }); }
function award(p, points, text) {
  G.score = Math.max(0, G.score + points);
  say(p.x, p.y - 26, `${text} ${points > 0 ? '+' : ''}${points}`, points > 0 ? '#c8f7a6' : '#ffb3a7');
}

/* ---------- Collision ---------- */
function collide(e, extraGate, underDoors) {
  const hits = [];
  const solids = WALLS.slice();
  if (!underDoors) for (const d of DOORS) if (d.state !== 'open' || (extraGate && d.id === GATE)) solids.push(doorRect(d));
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
function closeDoor(door) {
  const r = doorRect(door);
  const occupants = [...G.players, ...G.dogs.filter(d => present(d) && !d.ham && !d.bird)];
  const gap = e => Math.hypot(e.x - clamp(e.x, r.x, r.x + r.w),
    e.y - clamp(e.y, r.y, r.y + r.h));
  // Only block on a body in the doorway. Ease grazing contacts onto
  // their current side immediately, including dogs that aren't moving.
  if (occupants.some(e => gap(e) < 5)) return false;
  door.state = 'closed';
  door.push = 0;
  for (const e of occupants) if (gap(e) < R) collide(e);
  return true;
}
const nextNeed = d => rand(...TUNE.needEvery) * (d.id === 'corgi' ? 0.75 : 1);
function feed(p, dog) {
  p.item = null; dog.need = null; dog.needIn = nextNeed(dog);
  dog.stress = Math.max(0, dog.stress - 25);
  resolveCall(dog, 'food');
  award(dog, 20, 'Fed');
}
// Kennels whose hungry dog can be fed through the gate right now.
function hungryKennels() {
  return new Set(G.dogs.filter(d => d.need === 'food' && !d.bird && ['free', 'leashed'].includes(d.state))
    .map(region).filter(r => r !== 'hall' && r !== GATE));
}
function notHungry(p) { say(p.x, p.y, 'Not hungry'); }
/* Stations: tubs, dryers, tables and the x-ray */
const stationGap = (p, q) => Math.hypot(p.x - clamp(p.x, q.x - 44, q.x + 44), p.y - clamp(p.y, q.y - 24, q.y + 22));
function nearestStation(p) {
  let best = null, bd = TUNE.stationReach;
  for (const q of STATIONS) { const k = stationGap(p, q); if (k < bd && region(p) === q.room) { bd = k; best = q; } }
  return best;
}
function nearestSupply(p) {
  let best = null, bd = 48;
  for (const q of SUPPLIES.concat(G.counters)) { const k = dist(p, q); if (k < bd && region(p) === region(q)) { bd = k; best = q; } }
  return best;
}
function nearPassThrough(p) {
  return G.passThrough && dist(p, G.passThrough) < 48 ? G.passThrough : null;
}
function seat(p, q) {
  const d = p.dog; p.dog = null;
  Object.assign(d, { state: 'station', station: q, x: q.x, y: q.y, goal: null, eat: 0 });
  q.dog = d;
}
function unseat(d) {
  const q = d.station; q.dog = null; d.station = null;
  d.x = q.x; d.y = q.y + (q.y > 415 ? -42 : 42);
  for (const p of G.players) if (p.work === q) p.work = null;
}
function finishStep(d) {
  const key = nextStep(d), step = STEPS[key];
  resolveCall(d, key);
  d.step++; d.prog = 0; G.stats.steps++;
  const message = treatmentResult(d, key);
  if (key === 'bath') soak(d);
  if (key === 'dry' || key === 'heat') d.wet = false;
  if (key === 'exam' && d.plan.includes('med')) d.med = ['pill', 'shot', 'wrap'][Math.floor(Math.random() * 3)];
  d.stress = Math.max(0, d.stress - 12);
  award({ x: d.x, y: d.y - (key === 'cone' ? 22 : 0) }, step.points, message || step.done); // a cone can tick along with the step before it
  if (!nextStep(d)) d.pickupAt = G.t + 1.5; // all done, so the owner comes in
  else if (nextStep(d) === 'cone' && d.coned) finishStep(d); // it already got its cone earlier
}
// Who a cone in hand would go on: a dog whose ticket asks for one first, then the closest.
const wantsCone = d => d.plan.indexOf('cone') >= d.step;
function coneTarget(p) {
  if (p.item !== 'cone') return null;
  return G.dogs.filter(d => present(d) && d.state !== 'zoom' && !d.coned && !aloft(d) && !covered(d) && region(d) === region(p) && dist(d, p) < 58)
    .sort((a, b) => wantsCone(b) - wantsCone(a) || dist(a, p) - dist(b, p))[0] || null;
}
function putCone(p, d) {
  p.item = null; d.coned = true;
  if (nextStep(d) === 'cone') finishStep(d);
  else if (wantsCone(d)) say(d.x, d.y - 26, 'Cone on early!', '#c8f7a6'); // the ticket ticks when its turn comes
  else award(d, 15, 'Coned!');
}
// Returns true when this press was about a dog on a station.
function useStation(p) {
  const q = nearestStation(p), d = q && q.dog, key = d && nextStep(d);
  if (!key || STEPS[key].at !== q.kind) return false;
  if (hiding(d)) {
    if (!STEPS[key].auto) d.hide = Math.min(SHELL.hideMax, d.hide + SHELL.poke);
    say(q.x, q.y, 'Hiding! Do not rush it');
    return true;
  }
  if (key === 'med') {
    if (!d.med) d.med = ['pill', 'shot', 'wrap'][Math.floor(Math.random() * 3)];
    if (p.item === d.med) { p.item = null; finishStep(d); }
    else say(q.x, q.y, `Needs ${d.med === 'pill' ? '' : 'a '}${ITEMS[d.med]}`);
  } else if (key === 'cone') {
    if (p.item === 'cone') putCone(p, d);
    else say(q.x, q.y, 'Needs a cone');
  } else if (STEPS[key].hand) p.work = q;
  return true;
}
function mopNear(p, radius) {
  let count = 0;
  for (let i = G.puddles.length - 1; i >= 0; i--) {
    if (dist(p, G.puddles[i]) < radius + G.puddles[i].r) { G.puddles.splice(i, 1); count++; }
  }
  if (count) { G.stats.mopped += count; award(p, count * 5, 'Clean!'); }
  return count > 0;
}
function pressUse(p) {
  if (p.stun > 0) return;
  if (useStation(p)) return;
  if (p.item === 'mop' && mopNear(p, 46)) return;
  if (useTank(p) || useCage(p)) return;
  const bare = coneTarget(p);
  if (bare) return putCone(p, bare);
  const pass = !armsFull(p) && nearPassThrough(p);
  if (pass && (pass.item || (p.item && p.item !== 'mop'))) {
    const prev = pass.item;
    pass.item = p.item === 'mop' ? prev : p.item;
    p.item = p.item === 'mop' ? 'mop' : prev;
    if (pass.item && !p.item) say(pass.x, pass.y - 12, 'On counter');
    return;
  }
  const door = nearestDoor(p);
  if (p.item === 'bowl') {
    const hungry = G.dogs.find(d => d.need === 'food' && (d.bird ? d.state === 'leashed' : ['free', 'leashed'].includes(d.state)) &&
      ((region(d) === region(p) && dist(d, p) < 55) || (door && door.id !== GATE && region(d) === door.id)));
    if (hungry) return feed(p, hungry);
  }
  const supply = nearestSupply(p);
  if (supply && armsFull(p)) return say(p.x, p.y - 20, 'Hands full!');
  if (supply) { p.item = p.item === supply.kind ? null : supply.kind; return; }
  const canFeed = d => !d.bird && ['free', 'leashed'].includes(d.state) && d.need !== 'food';
  if (!door) {
    const beside = p.item === 'bowl' && G.dogs.find(d => canFeed(d) && region(d) === region(p) && dist(d, p) < 55);
    if (beside) notHungry(p);
    return;
  }
  // Offering a bowl at a shut gate never opens it by accident. Shooing and hold-to-latch still work.
  const offered = p.item === 'bowl' && door.id !== GATE && door.state !== 'open' && region(p) !== door.id &&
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
    if (!closeDoor(door)) return say(door.x, door.y, 'Doorway blocked');
    p.hold = { door, t: 0, tapOpens: false };
  } else p.hold = { door, t: 0, tapOpens: true };
}
function releaseUse(p) {
  p.work = null;
  const h = p.hold; p.hold = null;
  if (!h || !h.tapOpens || h.door.state === 'open') return;
  if (h.t < TUNE.tapMax) { h.door.state = 'open'; h.door.push = 0; }
  else if (h.door.state === 'latched') say(h.door.x, h.door.y, 'Already latched');
}
function pressLeash(p) {
  if (p.stun > 0) return;
  const spot = nearestStation(p);
  if (p.dog) {
    const key = nextStep(p.dog);
    if (spot && key) {
      if (STEPS[key].at !== spot.kind) say(spot.x, spot.y, `Next: ${STEPS[key].label}`);
      else if (spot.dog) return say(spot.x, spot.y, 'Taken!');
      else return seat(p, spot);
    }
    if (p.dog.cat) return setCatDown(p);
    if (p.dog.shell) return setTurtleDown(p);
    if (p.dog.ham) { const t = nearestTank(p); return t ? intoTank(p, t) : setHamDown(p); }
    if (p.dog.bird) { const c = nearestCage(p); return c ? intoCage(p, c) : takeOff(p.dog); }
    const d = p.dog; p.dog = null; d.state = 'free'; d.settle = TUNE.settle; d.goal = null; return;
  }
  let best = null, bd = 50;
  for (const d of G.dogs) {
    if (!['waiting', 'free', 'zoom'].includes(d.state) || onShelf(d) || inTank(d) || inCage(d) || aloft(d)) continue;
    const k = dist(p, d);
    if (k < bd && (region(p) === region(d) || k < 30)) { bd = k; best = d; }
  }
  if (spot && spot.dog && (!best || stationGap(p, spot) < bd)) {
    if ((spot.dog.cat || spot.dog.shell) && p.item) return say(p.x, p.y - 20, 'Hands full!');
    best = spot.dog; unseat(best); best.x = p.x; best.y = p.y;
  }
  if (best?.shell && riderOf(best)) best = riderOf(best); // whoever is on top comes first
  if (!best) {
    const t = nearestTank(p), pet = t && tankPet(t);
    if (pet) return scoop(p, pet);
    const c = nearestCage(p), bird = c && cagePet(c);
    if (bird) return ontoShoulder(p, bird);
    const high = birdAbove(p);
    if (high) return say(high.x, high.y - 20, 'Too high! Offer a treat');
    const up = G.dogs.find(d => onShelf(d) && dist(p, SHELVES[d.perch].floor) < 50);
    return up && say(up.x, up.y - 20, 'Too high! Leave a treat');
  }
  if (best.cat) return pickUpCat(p, best);
  if (best.ham) return scoop(p, best);
  if (best.shell) return pickUpTurtle(p, best);
  if (best.bird) return ontoShoulder(p, best);
  if (best.state === 'zoom') {
    const cornered = G.players.some(q => q !== p && dist(q, best) < 90);
    if (best.eat <= 0 && !cornered) return say(best.x, best.y - 20, 'Too fast! Use a treat');
    best.stress = 45; best.eat = 0; G.stats.caught++;
    award(best, 40, 'Caught');
  }
  best.dig = 0; best.state = 'leashed'; p.dog = best; p.trail = [];
}
function pressTreat(p) {
  if (p.stun > 0 || p.treatCd > 0 || offerTreat(p)) return;
  p.treatCd = TUNE.treatCooldown * (G.perks.snacks ? 0.5 : 1);
  if (p.dog?.resist > 0) {
    p.dog.resist = 0;
    return say(p.x, p.y, 'Good dog!');
  }
  if (p.dog?.shell) return calmTurtle(p.dog);
  if (armsFull(p)) {
    p.dog.stress = Math.max(0, p.dog.stress - CAT.treatCalm);
    return say(p.x, p.y - 40, 'Purrr...', '#c8f7a6');
  }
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
  const p = hallRoute(d, route(d, target)), k = dist(d, p);
  if (k < 3) return;
  const s = Math.min(speed * dt, k);
  d.x += (p.x - d.x) / k * s; d.y += (p.y - d.y) / k * s;
}
function pointIn(r) {
  if (r === 'hall') return { x: rand(110, 580), y: G.counters.length ? (Math.random()<.5 ? 250 : 350) : rand(220, 380) };
  if (r === GATE) return { x: rand(660, 920), y: rand(50, 550) };
  const q = ROOMS[r], busy = q.kind !== 'kennel'; // stay clear of the furniture
  return { x: q.x + rand(40, q.w - 40), y: q.top ? rand(busy ? 90 : 40, 145) : rand(455, busy ? 525 : 560) };
}
function launch(d) {
  if (d.cat) return hissy(d);
  if (d.ham) return scamper(d);
  if (d.shell) return tuckIn(d);
  if (d.bird) return gettingLoud(d);
  d.resist = d.outside = d.dig = 0;
  if (d.station) unseat(d);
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
  if (onShelf(d)) rate = CAT.perchRest;
  else if (inTank(d)) rate = d.need ? TUNE.stressNeed : G.lids[d.tank] ? HAM.tankRest : -0.5;
  else if (d.station?.kind === 'lamp') rate = SHELL.bask;
  else if (d.state === 'station') {
    const step = STEPS[nextStep(d)], helped = G.players.some(p => p.work === d.station);
    if (step && step.auto && step.at === d.station.kind) rate = TUNE.machineRun;
    else if (d.station.kind === 'dryer' || d.station.kind === 'xray') rate = TUNE.machineDone;
    else rate = helped ? 0.3 : TUNE.stationWait;
  } else if (d.bird) rate = birdRate(d);
  else if (r === GATE && isDog(d)) rate = TUNE.stressYard;
  else if (d.need) rate = TUNE.stressNeed;
  else if (r === 'hall' && d.state !== 'leashed') rate = TUNE.stressLoose;
  else rate = TUNE.stressRest;
  if (d.wet && r !== GATE) rate += TUNE.wetStress * (d.id === 'poodle' ? 2 : 1) * (d.state === 'station' ? 0.4 : 1);
  for (const z of G.dogs) {
    if (z === d || !present(z)) continue;
    if (z.state === 'zoom' && dist(z, d) < TUNE.contagionRange) rate += TUNE.contagion * (d.coned ? 0.5 : 1);
    if (z.id === 'golden' && isDog(d) && z.state !== 'zoom' && dist(z, d) < TUNE.goldenCalmRange) rate += TUNE.goldenCalmRate;
    if (singing(z) && !covered(d) && dist(z, d) < BIRD.songRange) rate += BIRD.song;
  }
  if (d.cat) rate += catStress(d);
  else if (d.ham) rate += hamStress(d);
  else if (d.shell) rate += turtleStress(d);
  else if (d.bird) rate += birdStress(d);
  else if (d.state !== 'station' && hamNear(d)) rate += HAM.excite;
  if (G.events.thunder > G.t) rate += r === GATE ? 12 : 4;
  if (rate > 0) rate *= TUNE.stressGain * (G.perks.calm ? 0.82 : 1) * d.excite * (d.calm ? 0.35 : 1) * G.cfg.stress;
  d.stress = clamp(d.stress + rate * dt, 0, 100);
  if (d.stress >= 100) launch(d);
}
function updateNeeds(d, dt) {
  const inYard = region(d) === GATE;
  if (!d.boarding) return; // dogs here for a bath or the vet are not staying long enough to need much
  if (!isDog(d)) { if (!d.need && !d.wanted && (d.needIn -= dt) <= 0) d.need = 'food'; return; }
  if (!d.need && !d.wanted && !inYard && (d.needIn -= dt) <= 0) d.need = boardingRequest(d);
  if (inYard && !d.played && !d.wanted && !d.need) d.need = 'play';
  if (inYard && d.need === 'play') {
    d.playT += dt;
    if (d.playT > 3) {
      resolveCall(d, 'play');
      d.played = true; d.need = null; d.playT = 0; d.needIn = nextNeed(d); award(d, 25, 'Played');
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
  d.eat = TUNE.treatEat * (d.id === 'dachshund' ? 0.65 : 1);
}
function updateFree(d, dt) {
  if (d.eat > 0) { d.eat -= dt; return; }
  d.settle -= dt; d.pickCd -= dt;
  const treat = nearTreat(d), before = region(d), prey = d.settle <= 0 ? petToChase(d) : null;
  if (treat) { walk(d, treat, 150, dt); eatIfClose(d, treat); }
  else if (d.dig > 0) return;
  else if (G.events.squirrel > G.t && reachable(before, GATE)) walk(d, squirrelPosition(), 145, dt);
  else if (prey) { walk(d, prey, CAT.chaseSpeed, dt); d.goal = null; }
  else if (d.settle <= 0) {
    const door = DOORS[before];
    d.goalT -= dt;
    if (before !== 'hall' && before !== GATE) {
      if (door.state === 'open') { if (!d.goal || region(d.goal) !== 'hall') d.goal = pointIn('hall'); d.goalT = 4; }
      else {
        const picks = d.id === 'husky' && d.stress >= TUNE.huskyPickStress && d.pickCd <= 0;
        if (door.state === 'closed' || picks) {
          d.goal = door.inner; d.goalT = 0.5;
          const guarded = G.dogs.some(o => o !== d && present(o) && o.id === 'shepherd' && o.state !== 'zoom' && region(o) === before);
          const dur = door.state === 'closed'
            ? (d.id === 'chihuahua' ? TUNE.chihuahuaEscape : d.id === 'dachshund' ? TUNE.dachshundEscape : TUNE.unlatchedEscape)
            : TUNE.huskyPick;
          door.push += dt * (guarded ? 0.5 : 1) / dur;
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
    G.stats.yardBurns++;
    if (!d.yardReward) { award(d, 75, 'All zoomed out'); d.yardReward = true; }
    else say(d.x,d.y,'All zoomed out');
  } else if (d.zoomT <= 0) {
    d.state = 'free'; d.stress = 45; d.goal = null; d.settle = 2; d.eat = 0;
    say(d.x, d.y - 24, 'Worn out... for now');
  }
}
function bump(d, p) {
  d.bumpCd = 1; p.stun = 0.6; p.slip = false; p.hold = null; p.work = null;
  const k = dist(p, d) || 1, nx = (p.x - d.x) / k, ny = (p.y - d.y) / k;
  p.kx = nx * 260; p.ky = ny * 260;
  const dot = d.vx * nx + d.vy * ny;
  if (dot > 0) { d.vx -= 2 * dot * nx; d.vy -= 2 * dot * ny; }
  if (armsFull(p)) dropCat(p);
  if (p.dog?.bird) takeOff(p.dog, true);
  if (p.dog) { p.dog.state = 'free'; p.dog.settle = 0.8; p.dog.goal = null; p.dog = null; }
  say(p.x, p.y - 26, p.item ? `Bonk! Dropped the ${ITEMS[p.item]}` : 'Bonk!');
  p.item = null; G.shake = 0.2;
}
function updateStation(d, dt) {
  const q = d.station, key = nextStep(d), step = STEPS[key];
  const treat = G.treats.find(t => dist(t, d) < 68 && region(t) === q.room);
  if (treat) {
    G.treats.splice(G.treats.indexOf(treat), 1);
    d.stress = Math.max(0, d.stress - TUNE.tableTreat); d.eat = 0.9; say(d.x, d.y - 20, d.cat ? 'Purrr...' : d.bird ? 'Chirp!' : 'Good dog!', '#c8f7a6');
  }
  d.eat = Math.max(0, d.eat - dt);
  if (!step || step.at !== q.kind) return;
  const hands = G.players.filter(p => p.work === q).length;
  const team = d.id === 'dane' ? (hands >= 2 ? 2.2 : hands * 0.8) : hands;
  d.prog += dt * (step.auto ? (key === 'dry' && G.perks.dryer ? 1.6 : 1) / step.auto : (team * G.cfg.work) / (step.hand || Infinity));
  if (d.prog >= 1) finishStep(d);
}
function drip(d, dt) {
  if (!d.wet || d.state === 'station' || region(d) === GATE || (d.dripIn -= dt) > 0) return;
  d.dripIn = d.state === 'zoom' ? 0.35 : 1.3;
  G.puddles.push({ x: d.x, y: d.y, life: 9, r: rand(11, 17) });
  if (G.puddles.length > 24) G.puddles.shift();
}
function updateDog(d, dt) {
  if (d.state === 'home') return;
  if (d.state === 'away') {
    if (G.t >= d.arriveAt) { d.state = 'waiting'; say(100, d.y, d.urgent ? `ER! ${d.name} arrived!` : `${d.name} is here`, d.urgent ? '#ffdf6b' : '#fff'); }
    return;
  }
  if (!d.wanted && G.t >= d.pickupAt) {
    d.wanted = true; d.need = null; say(130, 300, `${d.name}'s owner is here!`, '#c8f7a6');
  }
  if (d.cat) return updateCat(d, dt);
  if (d.ham) return updateHam(d, dt);
  if (d.shell) return updateTurtle(d, dt);
  if (d.bird) return updateBird(d, dt);
  if (G.level.rain && region(d) === GATE && !d.wet) soak(d);
  updateMischief(d, dt);
  if (d.id === 'beagle' && !d.coned && (d.need || d.stress > 50 || d.state === 'zoom') && (d.barkIn -= dt) <= 0) {
    d.barkIn = 3; say(d.x, d.y - 22, 'WOOF!', '#ffcf9e');
    for (const o of G.dogs)
      if (o !== d && present(o) && o.state !== 'zoom' && dist(o, d) < TUNE.barkRange)
        o.stress = Math.min(99.9, o.stress + TUNE.stressGain * TUNE.barkStress * (o.calm ? 0.35 : 1));
  }
  drip(d, dt);
  if (d.state === 'station') { updateStation(d, dt); return updateStress(d, dt); }
  if (d.state === 'free') updateFree(d, dt);
  if (d.state === 'zoom') return updateZoom(d, dt);
  updateNeeds(d, dt);
  updateStress(d, dt);
  sendHome(d);
}
// Hand an animal over once it is led or carried to the owner on the mat.
function sendHome(d) {
  if (d.state === 'leashed' && d.wanted && d.x < 100 && d.y > MAT.y && d.y < MAT.y + MAT.h) {
    for (const p of G.players) if (p.dog === d) p.dog = null;
    resolveCall(d, 'home');
    d.state = 'home'; G.stats.home++;
    award({ x: 110, y: d.y }, 100 + Math.round(100 - d.stress), `${d.name} went home`);
    if (d.urgent && G.t <= d.triageUntil) { G.stats.triage++; award({ x: 110, y: d.y - 24 }, TUNE.triageBonus, 'Triage bonus'); }
  }
}

/* ---------- Players ---------- */
// What a running player is about to trip on, if anything. A mop keeps you steady in puddles.
function tripOn(p) {
  if (G.events.holes.some(h => dist(h,p)<18)) return 'Hole!';
  if (p.item !== 'mop' && G.puddles.some(q => dist(p, q) < q.r + 4)) return 'Splash!';
  const ahead = e => dist(p, e) < R * 2 && (e.x - p.x) * p.face.x + (e.y - p.y) * p.face.y > 0;
  return G.players.some(q => q !== p && ahead(q)) ||
    G.dogs.some(d => d !== p.dog && present(d) && d.state !== 'station' && !d.bird && !onShelf(d) && !inTank(d) && ahead(d)) ? 'Oof!' : null;
}
function slip(p, word) {
  p.stun = TUNE.slipTime; p.slip = true; p.safe = TUNE.slipTime + TUNE.slipSafe; p.hold = null; p.work = null;
  p.kx = p.face.x * TUNE.slipSlide; p.ky = p.face.y * TUNE.slipSlide;
  say(p.x, p.y - 26, p.item ? `${word} Dropped the ${ITEMS[p.item]}` : `${word} Slipped`);
  p.item = null; G.stats.slips++;
  if (armsFull(p)) dropCat(p);
  if (p.dog?.bird) takeOff(p.dog, true);
}
function updatePlayer(p, dt) {
  if (p.dog?.ham || p.dog?.shell) p.run = false; // careful, one is tiny and the other heavy
  const boost = (G.counters.length && p.x >= 95 && p.x <= 590 && Math.abs(p.y-fastLane()) <= 21 ? 1.4 : 1) * (p.run ? TUNE.runBoost : 1);
  p.safe = Math.max(0, p.safe - dt); p.stun = Math.max(0, p.stun - dt); p.treatCd = Math.max(0, p.treatCd - dt);
  if (p.stun > 0) {
    p.x += p.kx * dt; p.y += p.ky * dt; p.kx *= 0.9; p.ky *= 0.9;
  } else {
    const m = Math.hypot(p.dx, p.dy);
    if (m) {
      p.face = { x: p.dx / m, y: p.dy / m };
      if (p.dog?.stubborn && G.t >= p.dog.nextStop) {
        p.dog.resist = 2.4;
        p.dog.nextStop = G.t + 22;
        say(p.dog.x, p.dog.y, 'Stubborn! Treat or wait');
      }
      const heavy = p.dog?.resist > 0 ? 0 : p.dog && p.dog.id === 'dane' ? TUNE.daneLeashSlow : p.dog?.shell ? p.dog.carried : 1;
      const wet = p.item !== 'mop' && G.puddles.some(q => dist(p, q) < q.r + 4) ? TUNE.puddleSlow : 1;
      const speed = TUNE.playerSpeed * boost * heavy * wet;
      p.x += p.face.x * speed * dt; p.y += p.face.y * speed * dt;
      const word = p.run && !p.safe && tripOn(p);
      if (word) slip(p, word);
    }
    if (p.item === 'mop') mopNear(p, 24);
  }
  collide(p);
  if (p.work) {
    const d = p.work.dog, step = d && STEPS[nextStep(d)];
    if (!step || !step.hand || step.at !== p.work.kind || stationGap(p, p.work) > TUNE.stationReach + 6) p.work = null;
  }
  if (p.hold) {
    const h = p.hold; h.t += dt;
    if (h.door.state === 'open' || dist(p, h.door) > 70) p.hold = null;
    else if (h.t >= TUNE.latchHold && h.door.state === 'closed') {
      h.door.state = 'latched'; h.door.push = 0; p.hold = null;
      for (const g of G.dogs) if (region(g) === h.door.id) g.pickCd = Math.max(g.pickCd, 6); say(h.door.x, h.door.y, 'Click!');
    }
  }
  const d = p.dog;
  if (d && !isDog(d)) { d.x = p.x; d.y = p.y; }
  else if (d) { // the dog walks the player's own trail, so it never cuts through a wall
    const last = p.trail[p.trail.length - 1];
    if (!last || dist(last, p) > 6) p.trail.push({ x: p.x, y: p.y });
    let budget = 230 * boost * dt;
    while (budget > 0 && p.trail.length && dist(d, p) > 52) {
      const t = p.trail[0], k = dist(d, t);
      if (k <= budget) { d.x = t.x; d.y = t.y; budget -= k; p.trail.shift(); }
      else { d.x += (t.x - d.x) / k * budget; d.y += (t.y - d.y) / k * budget; budget = 0; }
    }
    collide(d);
    if (dist(d, p) > 130) { p.dog = null; d.state = 'free'; d.settle = 0.5; d.goal = null; say(d.x, d.y, 'Leash slipped'); }
  }
}

/* ---------- Scoring ---------- */
function tally() {
  const missed = G.dogs.filter(d => d.state !== 'home').length;
  const bonus = missed ? 0 : Math.max(0, Math.floor(G.seconds - G.t)) * 3;
  const total = Math.max(0, G.score + bonus - missed * 50);
  return { missed, bonus, total, stars: G.cfg.stars.filter(goal => total >= goal).length };
}

/* ---------- Tick ---------- */
function update(dt) {
  G.t += dt; restock(); G.shake = Math.max(0, G.shake - dt);
  for (const p of G.players) updatePlayer(p, dt);
  for (const t of G.treats) {
    if (t.fly > 0) {
      const old = { x: t.x, y: t.y };
      t.x += t.vx * dt; t.y += t.vy * dt; t.fly -= dt;
      if (collide(t).length) { t.fly = 0; if (region(old) !== region(t)) Object.assign(t, old); }
    } else t.life -= dt;
  }
  G.treats = G.treats.filter(t => t.life > 0);
  updateEvents();
  for (const d of G.dogs) updateDog(d, dt);
  updateMailman(dt);
  updateCalls();
  for (const q of G.puddles) q.life -= dt;
  G.puddles = G.puddles.filter(q => q.life > 0);
  for (const f of G.floats) { f.t -= dt; f.y -= 16 * dt; }
  G.floats = G.floats.filter(f => f.t > 0);
  if (G.dogs.every(d => d.state === 'home') || G.t >= G.seconds) endGame();
}

function updateMailman(dt) {
  const m = G.mailman;
  if (!m) return;
  if (!m.active) {
    if (G.t >= m.nextAt && G.seconds - G.t > 12) { m.active = true; m.y = -40; m.rang = false; }
    return;
  }
  m.y += 125 * dt;
  if (!m.rang && m.y >= 260) {
    m.rang = true;
    say(90, 290, 'Mailman!', '#ffdf6b');
    G.shake = 0.2;
    for (const d of G.dogs) {
      if (!present(d) || d.state === 'zoom' || d.calm) continue;
      if (region(d) === 'hall') {
        const add = TUNE.mailmanStress * (d.coned ? 0.5 : 1);
        d.stress = clamp(d.stress + TUNE.stressGain * add, 0, 100);
        if (d.stress >= 100) launch(d);
      }
    }
  }
  if (m.y > 640) { m.active = false; m.nextAt = G.t + TUNE.mailmanEvery; }
}

// Calls only target outstanding jobs. Never penalize skipping a call.
function resolveCall(d, job) {
  const c = G.call;
  if (!c || c.dog !== d || c.job !== job || G.t > c.until) return;
  G.call = null;
  G.stats.calls++;
  G.nextCall = G.t + 10;
  award(d, 20, 'Priority');
  for (const other of G.dogs) if (present(other) && other.state !== 'zoom')
    other.stress = Math.max(0, other.stress - 10);
}
function updateCalls() {
  if (!G.level.callTime) return;
  if (G.call) {
    const {dog, job, until} = G.call;
    if (G.t < until && present(dog) && (!dog.wanted || job === 'home')) return;
    G.call = null;
    G.nextCall = G.t + 5;
  }
  if (G.t < G.nextCall || G.seconds - G.t < 6) return;
  const options = G.dogs.filter(d => present(d) && d.state !== 'zoom' &&
    (d.wanted || nextStep(d) || (d.need && d.pickupAt > G.t + 6)));
  if (!options.length) return;
  // Prefer another patient if several are waiting.
  const others = options.filter(d => d !== G.lastCall);
  const pool = others.length ? others : options;
  const dog = pool[Math.floor(Math.random()*pool.length)];
  const job = dog.wanted ? 'home' : nextStep(dog) || dog.need;
  const label = STEPS[job]?.label || {home:'Send home', play:'Yard', food:'Feed'}[job];
  G.lastCall = dog;
  G.call = {dog, job, label, until: Math.min(G.seconds, G.t + G.level.callTime, dog.wanted ? Infinity : dog.pickupAt)};
}

const stock = ['bowl','pill','shot','wrap'];
const stockPeriod = 12;
const fastLane = () => Math.floor(G.t / stockPeriod) % 2 ? 353 : 247;
function restock() {
  G.counters.forEach((q,i) => {
    q.kind = stock[(Math.floor(G.t/stockPeriod) + 2*i) % stock.length];
  });
}

// A direct segment is safe unless it enters a counter expanded by the dog's radius.
function clearHall(a,b) {
  return G.counters.every(q => {
    let near = 0, far = 1;
    for (const axis of ['x','y']) {
      const radius = (axis === 'x' ? 31 : 19) + R - .01;
      const delta = b[axis]-a[axis], offset = q[axis]-a[axis];
      if (!delta) {
        if (Math.abs(offset) >= radius) return true;
        continue;
      }
      const u = (offset-radius)/delta, v = (offset+radius)/delta;
      near = Math.max(near, Math.min(u,v));
      far = Math.min(far, Math.max(u,v));
      if (far <= near) return true;
    }
    return false;
  });
}

// Find a short path via visible counter corners. Only loose dogs need this.
// Leashed dogs keep following the player's trail and zooming dogs ricochet.
function hallRoute(e,target) {
  if (!G.counters.length || region(e) !== 'hall' || clearHall(e,target)) return target;
  const nodes = [target,e];
  for (const q of G.counters) for (const x of [q.x-51,q.x+51])
    for (const y of [q.y-39,q.y+39]) nodes.push({x,y});
  const cost = nodes.map(() => Infinity), seen = new Set(), next = [];
  cost[0] = 0;
  while (true) {
    let i = -1;
    for (let j=0; j<nodes.length; j++)
      if (!seen.has(j) && cost[j] < (i < 0 ? Infinity : cost[i])) i = j;
    if (i < 0) return target;
    if (i === 1) return next[i];
    seen.add(i);
    for (let j=1; j<nodes.length; j++) {
      if (seen.has(j)) continue;
      const length = cost[i]+dist(nodes[i],nodes[j]);
      if (length < cost[j] && clearHall(nodes[i],nodes[j])) {
        cost[j] = length;
        next[j] = nodes[i];
      }
    }
  }
}
