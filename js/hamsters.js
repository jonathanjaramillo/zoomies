'use strict';
/* ---------- Hamsters ----------
   They live in G.dogs with ham: true, and share tickets, needs and stations with the others, but:
   - you scoop one up in one hand (p.dog). The other hand can still hold an item, but you cannot run
   - gates do not hold them, latched or not. Only a tank with its lid on does
   - an upset one makes a dash for it. Stand in its way or drop a treat, then scoop it up */
const HAM = {
  climb: 9,                          // seconds to climb out of a tank with no lid
  scurry: 85, dash: 215, dashTime: 11,
  bolt: 6,                           // how long the dash lasts after climbing out
  block: 30, blocked: 1.6,           // stand this close in front of a dashing one and it freezes this long
  tankReach: 42, tankRest: -3,
  carry: 1.8,                        // stress per second in your hand
  dogWorry: 3.5, dogWorryRange: 130, // stress per second with a dog around, unless it is in a tank
  excite: 2.5, exciteRange: 140,     // what a loose hamster does to dogs
  treatCalm: 25, eat: 2.6, caught: 15, // less than climbing out costs, so letting one go never pays
};
const inTank = d => d.tank != null;
const looseHam = d => d.ham && d.state === 'free' && !inTank(d);
const tankPet = t => G.dogs.find(d => d.tank === t.i);
function nearestTank(p) {
  return TANKS.filter(t => region(p) === t.room && Math.hypot(Math.max(0, Math.abs(p.x - t.x) - 14), p.y - t.floor.y) < HAM.tankReach)
    .sort((a, b) => dist(p, a) - dist(p, b))[0] || null;
}

function scoop(p, d) {
  if (d.dash > 0 && d.pause <= 0 && d.eat <= 0) return say(d.x, d.y - 20, 'Too fast! Block it or use a treat');
  if (inTank(d)) G.lids[d.tank] = false; // the lid comes off to reach in
  if (d.dash > 0) { d.stress = Math.min(d.stress, 45); G.stats.scooped++; award(d, HAM.caught, 'Caught'); }
  Object.assign(d, { state: 'leashed', tank: null, dash: 0, pause: 0, eat: 0, climb: 0, goal: null, x: p.x, y: p.y });
  p.dog = d; p.trail = [];
}
function intoTank(p, t) {
  if (tankPet(t)) return say(t.x, t.y, 'Taken!');
  const d = p.dog; p.dog = null;
  Object.assign(d, { state: 'free', tank: t.i, climb: 0, dash: 0, goal: null, x: t.x, y: t.y });
  G.lids[t.i] = false;
  say(t.x, t.y, 'Now the lid!');
}
function setHamDown(p) {
  const d = p.dog; p.dog = null;
  Object.assign(d, { state: 'free', settle: 1, goal: null, x: p.x + p.face.x * 12, y: p.y + p.face.y * 12 });
  collide(d, false, true);
}
// Use at a tank: feed through the bars, or put the lid on. True when this press was about the tank.
function useTank(p) {
  const t = nearestTank(p), d = t && tankPet(t);
  if (!d) return false;
  if (p.item === 'bowl' && d.need === 'food') { feed(p, d); return true; }
  if (G.lids[t.i]) { say(t.x, t.y, p.item === 'bowl' ? 'Not hungry' : 'Lid is on'); return true; }
  G.lids[t.i] = true; d.climb = 0;
  say(t.x, t.y, 'Click!');
  return true;
}
// A hamster's version of the zoomies.
function scamper(d) {
  if (inTank(d) && G.lids[d.tank]) { d.stress = 95; return; }
  if (d.station) unseat(d);
  for (const p of G.players) if (p.dog === d) p.dog = null;
  if (inTank(d)) leaveTank(d);
  Object.assign(d, { state: 'free', dash: HAM.dashTime, pause: 0, blockCd: 0.5, eat: 0, stress: 60, goal: null });
  G.stats.dashes++; G.shake = 0.12;
  say(d.x, d.y - 24, 'SQUEAK! Catch it!', '#ffdf6b');
}
function leaveTank(d) {
  const { floor } = TANKS[d.tank];
  Object.assign(d, { tank: null, climb: 0, x: floor.x, y: floor.y, goal: null, settle: 0 });
}
// Any room will do, except the yard. They mostly head for the hall.
const somewhere = () => pointIn(Math.random() < 0.45 ? 'hall' : ROOMS[Math.floor(Math.random() * ROOMS.length)].id);
function updateLooseHam(d, dt) {
  d.blockCd = Math.max(0, d.blockCd - dt);
  if (d.eat > 0) { d.eat -= dt; return; }
  if (d.pause > 0) { if ((d.pause -= dt) <= 0) Object.assign(d, { pause: 0, blockCd: 1, goal: null }); return; }
  const quick = d.id === 'dwarf' ? 1.2 : 1, treat = nearTreat(d);
  d.settle -= dt; d.goalT -= dt;
  if (treat) {
    walk(d, treat, 150, dt);
    if (dist(d, treat) <= 16) {
      G.treats.splice(G.treats.indexOf(treat), 1);
      d.eat = HAM.eat; d.stress = Math.max(0, d.stress - HAM.treatCalm); say(d.x, d.y - 20, 'Nom nom', '#c8f7a6');
    }
  } else if (d.dash > 0 || d.settle <= 0) {
    if (!d.goal || d.goalT <= 0 || dist(d, d.goal) < 6) {
      d.goal = d.dash > 0 || Math.random() < 0.35 ? somewhere() : pointIn(region(d) === GATE ? 'hall' : region(d));
      d.goalT = d.dash > 0 ? 4 : rand(2, 5);
    }
    const next = route(d, d.goal), k = dist(d, next) || 1, hx = (next.x - d.x) / k, hy = (next.y - d.y) / k;
    if (d.dash > 0) {
      const wall = d.blockCd <= 0 && G.players.find(p => p.stun <= 0 && !(p.run && (p.dx || p.dy)) && region(p) === region(d) &&
        dist(p, d) < HAM.block && (p.x - d.x) * hx + (p.y - d.y) * hy > 0);
      if (wall) { d.pause = HAM.blocked; return say(d.x, d.y - 20, 'Blocked! Scoop it', '#c8f7a6'); }
      if (d.blockCd <= 0 && turtleWall(d, hx, hy)) { d.pause = HAM.blocked; return say(d.x, d.y - 20, 'Turtle roadblock! Scoop it', '#c8f7a6'); }
      if ((d.dash -= dt) <= 0) { Object.assign(d, { dash: 0, stress: 40, settle: 1.5, goal: null }); say(d.x, d.y - 20, 'Out of puff'); return; }
    }
    walk(d, d.goal, (d.dash > 0 ? HAM.dash : HAM.scurry) * quick, dt);
  }
  collide(d, false, true);
  const chaser = !(d.dash > 0) && G.dogs.find(o => isDog(o) && ['free', 'zoom'].includes(o.state) && region(o) === region(d) && dist(o, d) < 32) ||
    !(d.dash > 0) && G.dogs.find(o => hunting(o) && region(o) === region(d) && dist(o, d) < MIX.pounce);
  if (chaser) scamper(d);
}
function updateHam(d, dt) {
  if (d.state === 'station') { updateStation(d, dt); return updateStress(d, dt); }
  if (inTank(d)) {
    if (!G.lids[d.tank] && (d.climb += dt / (HAM.climb * (d.id === 'syrian' ? 0.7 : 1))) >= 1) {
      leaveTank(d); G.stats.escapes++; award(d, -25, 'Climbed out!');
      Object.assign(d, { dash: HAM.bolt, pause: 0, blockCd: 0.5 }); G.stats.dashes++;
    }
  } else if (d.state === 'free') updateLooseHam(d, dt);
  updateNeeds(d, dt);
  if (!(d.dash > 0)) updateStress(d, dt);
  sendHome(d);
}
// Added to the usual stress per second.
function hamStress(d) {
  if (inTank(d) || d.state === 'waiting') return 0;
  const dog = G.dogs.some(o => isDog(o) && present(o) && o.state !== 'station' && region(o) === region(d) && dist(o, d) < HAM.dogWorryRange);
  return (d.state === 'leashed' ? HAM.carry : 0) + (dog ? HAM.dogWorry : 0);
}
const hamNear = d => G.dogs.some(o => looseHam(o) && region(o) === region(d) && dist(o, d) < HAM.exciteRange);

function hamStatus(d) {
  if (d.dash > 0) return d.pause > 0 || d.eat > 0 ? 'Scoop it up now' : 'Loose! Block or treat';
  if (inTank(d) && !G.lids[d.tank]) return 'Climbing out! Lid on';
  if (d.state === 'waiting' && !nextStep(d)) return 'Needs a tank';
  if (looseHam(d) && !d.wanted) return 'Loose on the floor';
}
function hamHint(p) {
  const t = nearestTank(p), d = t && tankPet(t);
  if (p.dog?.ham && t && !d && !nextStep(p.dog)) return ['leash', 'Into the tank'];
  if (d && p.item === 'bowl' && d.need === 'food') return ['use', 'Feed'];
  if (d && !G.lids[t.i]) return ['use', 'Put the lid on'];
  if (p.dog) return null;
  if (d && (d.wanted || nextStep(d))) return ['leash', 'Scoop up'];
  const loose = G.dogs.find(h => h.ham && ['free', 'waiting'].includes(h.state) && !inTank(h) && region(h) === region(p) && dist(h, p) < 50);
  return loose ? (loose.dash > 0 && loose.pause <= 0 && loose.eat <= 0 ? ['treat', 'Lure it with a treat'] : ['leash', 'Scoop up']) : null;
}
