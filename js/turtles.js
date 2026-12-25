'use strict';
/* ---------- Turtles ----------
   They live in G.dogs with shell: true, and share tickets, needs and stations with the others, but:
   - carrying one fills your hands and slows you down. Or throw a treat and it walks there by itself
   - they need no kennel, but they potter about the hallway, where anyone running trips over them
   - an upset one hides in its shell, and all work on it stops until it comes out
   - the heat lamp is slow but runs by itself, so start it early */
const SHELL = {
  lure: 48, plod: 20,                // walking speeds, to a treat and just wandering
  lureRange: 260,
  rushRange: 95, rush: 75,           // stress per second while somebody runs past this close
  dogWorry: 4, dogWorryRange: 110,   // the same for a dog nearby
  carry: 0.8, hall: -1.8,            // extra stress per second in your arms, and pottering in the hall
  bask: -2.5,                        // under the lamp
  hide: 9, hideMax: 14,              // seconds in the shell
  poke: 1.5,                         // trying to work on a hiding turtle adds this
  company: 1.6, companyRange: 95,    // it comes out this much faster with someone standing quietly by
  treatCalm: 25, treatHide: 6, eat: 1.6,
  wait: 5,                           // seconds on the mat before it wanders in
};
const hiding = d => d.hide > 0;

function pickUpTurtle(p, d) {
  if (p.item) return say(p.x, p.y - 20, 'Hands full!');
  Object.assign(d, { state: 'leashed', goal: null, eat: 0, x: p.x, y: p.y });
  p.dog = d; p.trail = [];
}
function setTurtleDown(p) {
  const d = p.dog; p.dog = null;
  Object.assign(d, { state: 'free', settle: 2, goal: null, x: p.x + p.face.x * 14, y: p.y + p.face.y * 14 });
  collide(d);
}
// A turtle's version of the zoomies.
function tuckIn(d) {
  if (hiding(d)) return;
  Object.assign(d, { hide: SHELL.hide, stress: 70, goal: null, eat: 0 });
  if (d.station) for (const p of G.players) if (p.work === d.station) p.work = null;
  G.stats.hides++;
  say(d.x, d.y - 24, 'Hiding!', '#ffdf6b');
}
function calmTurtle(d) {
  d.stress = Math.max(0, d.stress - SHELL.treatCalm);
  if (hiding(d)) d.hide = Math.max(0.01, d.hide - SHELL.treatHide);
  say(d.x, d.y - 24, 'Munch', '#c8f7a6');
}
const rushing = d => G.players.some(p => p.run && (p.dx || p.dy) && p.stun <= 0 && region(p) === region(d) && dist(p, d) < SHELL.rushRange);
const dogBy = d => G.dogs.some(o => isDog(o) && present(o) && o.state !== 'station' && region(o) === region(d) && dist(o, d) < SHELL.dogWorryRange);

function updateHiding(d, dt) {
  d.stress = Math.max(25, d.stress - 6 * dt);
  const treat = G.treats.find(t => t.fly <= 0 && region(t) === region(d) && dist(t, d) < 68);
  if (treat) { G.treats.splice(G.treats.indexOf(treat), 1); calmTurtle(d); }
  if (rushing(d) || dogBy(d)) return; // not while that is going on
  const company = G.players.some(p => region(p) === region(d) && dist(p, d) < SHELL.companyRange && !(p.dx || p.dy));
  if ((d.hide -= dt * (company ? SHELL.company : 1)) > 0) return;
  d.hide = 0; d.stress = Math.min(d.stress, 40); d.settle = 1;
  say(d.x, d.y - 24, 'Peekaboo', '#c8f7a6');
}
function turtleTreat(d) {
  return G.treats.filter(t => t.fly <= 0 && dist(t, d) < SHELL.lureRange && reachable(region(d), region(t)))
    .sort((a, b) => dist(a, d) - dist(b, d))[0] || null;
}
// Slow walkers snag on corners, so go squarely through doors before turning.
function stroll(d, target, speed, dt) {
  const D = DOORS.find(q => !q.vertical && Math.abs(d.x - q.x) < HALF && Math.abs(d.y - q.y) < R + 8);
  // The food counter sticks out into the hall. Step clear of the wall before passing it.
  const past = region(d) === 'hall' && d.y < 232 && (d.x - BIN.x) * (route(d, target).x - BIN.x) < 0 && Math.abs(d.x - BIN.x) < 80;
  if (!D && !past) return walk(d, target, speed, dt);
  const to = past ? { x: d.x, y: 240 } : region(target) === D.id ? D.inner : D.outer, k = dist(d, to) || 1;
  d.x += (to.x - d.x) / k * speed * dt; d.y += (to.y - d.y) / k * speed * dt;
}
function updatePlod(d, dt) {
  if (d.eat > 0) { d.eat -= dt; return; }
  const treat = turtleTreat(d);
  d.settle -= dt; d.goalT -= dt;
  if (treat) {
    treat.life = Math.max(treat.life, 0.5); // it is coming, give it time
    stroll(d, treat, SHELL.lure * d.pace, dt); d.goal = null;
    if (dist(d, treat) <= 18) { G.treats.splice(G.treats.indexOf(treat), 1); d.eat = SHELL.eat; calmTurtle(d); }
  } else if (d.settle <= 0) {
    if (!d.goal || d.goalT <= 0 || dist(d, d.goal) < 6 || !reachable(region(d), region(d.goal))) {
      const here = region(d);
      d.goal = pointIn(here !== GATE && here !== 'hall' && DOORS[here].state === 'open' && Math.random() < 0.4 ? 'hall' : here);
      d.goalT = rand(5, 10);
    }
    stroll(d, d.goal, SHELL.plod * d.pace, dt);
  }
  collide(d);
}
function updateTurtle(d, dt) {
  if (d.state === 'waiting' && G.t > d.arriveAt + SHELL.wait) Object.assign(d, { state: 'free', settle: 0, goal: null });
  // Someone just went flying over it
  if (d.state === 'free' && !hiding(d) && G.players.some(p => p.slip && p.stun > TUNE.slipTime - 0.1 && dist(p, d) < R * 3)) tuckIn(d);
  if (hiding(d)) updateHiding(d, dt);
  else if (d.state === 'station') updateStation(d, dt);
  else if (d.state === 'free') updatePlod(d, dt);
  if (d.state !== 'station') updateNeeds(d, dt);
  if (!hiding(d)) updateStress(d, dt);
  sendHome(d);
}
// Added to the usual stress per second.
function turtleStress(d) {
  if (d.state === 'waiting') return 0;
  return ((rushing(d) ? SHELL.rush : 0) + (dogBy(d) && d.state !== 'station' ? SHELL.dogWorry : 0)) * d.nerve +
    (riderOf(d) ? MIX.ride : 0) + (d.state === 'leashed' ? SHELL.carry : d.state === 'free' && region(d) === 'hall' && !d.need ? SHELL.hall : 0);
}

function turtleStatus(d) {
  if (hiding(d)) return 'Hiding! Wait or treat';
  if (d.state === 'station') return d.station.kind !== 'lamp' ? undefined : nextStep(d) === 'heat' ? 'Warming up...' : undefined;
  if (d.wanted || nextStep(d) || d.need) return d.stress >= TUNE.wiggleAt ? 'Nervous. Slow down!' : undefined;
  if (d.stress >= TUNE.wiggleAt) return 'Nervous. Slow down!';
  return riderOf(d) ? 'Giving a ride' : d.state === 'leashed' ? 'Enjoying the view' : 'Pottering about';
}
function turtleHint(p) {
  if (p.dog) return null;
  const d = G.dogs.find(t => t.shell && ['free', 'waiting'].includes(t.state) && region(t) === region(p) && dist(t, p) < 50);
  if (!d) return null;
  if (hiding(d)) return ['treat', 'Coax it out'];
  if (p.item) return p.item === 'bowl' && d.need === 'food' ? ['use', 'Feed'] : null;
  return ['leash', 'Pick up'];
}
