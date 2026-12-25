'use strict';
/* ---------- Birds ----------
   They live in G.dogs with bird: true, and share tickets, needs and stations with the others, but:
   - one rides on your shoulder (p.dog), so both hands stay free. Run, slip or get bumped and it flies off
   - nothing on the ground stops a loose one. It lands on a high perch, or in the yard if the gate is open
   - stand still under the perch with a treat and it comes down to you
   - an upset one squawks after a short warning, and that upsets everybody in the building
   - a cover over its cage keeps it quiet, but nobody can feed or treat it until the cover comes off */
const BIRD = {
  fly: 250, startled: 330,
  reach: 66, cageReach: 42,
  coax: 1.6, yardCoax: 3.2,          // seconds standing still under the perch, indoors and out
  grip: 0.35,                        // seconds of running before it lets go
  yardChance: 0.35,                  // how often one picks the yard when the gate is open
  warnAt: 85, warn: 4,               // it calms down again below this, or squawks after this many seconds
  squawk: 14, setOff: 17, noise: -15,            // stress for everybody else and for other birds, and what it costs you
  after: 50,                         // its own stress once it has let it all out
  caged: 1.1, covered: -4, coveredNeed: 1, roost: -0.5, shoulder: 0.5, // stress per second
  dogWorry: 3, dogWorryRange: 130,
  rushRange: 95, rush: 45,           // somebody running past, times how jumpy the bird is
  treatCalm: 28,
  song: -1.6, songRange: 200, songBelow: 45, // a content canary soothes whoever is near
};
const inCage = d => d.cage != null, roosting = d => d.roost != null;
const covered = d => inCage(d) && G.covers[d.cage];
const cagePet = c => G.dogs.find(d => d.cage === c.i);
const aloft = d => d.air || roosting(d);
const singing = d => d.id === 'canary' && present(d) && d.state !== 'waiting' && !d.air && !covered(d) && !d.need && d.warn <= 0 && d.stress < BIRD.songBelow;
function nearestCage(p) {
  return CAGES.filter(c => region(p) === c.room && Math.hypot(Math.max(0, Math.abs(p.x - c.x) - 14), p.y - c.floor.y) < BIRD.cageReach)
    .sort((a, b) => dist(p, a) - dist(p, b))[0] || null;
}
const birdAbove = p => G.dogs.find(d => roosting(d) && region(d) === region(p) && dist(d, p) < BIRD.reach);

function ontoShoulder(p, d) {
  if (inCage(d)) G.covers[d.cage] = false; // the cover comes off to reach in
  Object.assign(d, { state: 'leashed', cage: null, roost: null, ride: null, mount: null, air: false, coax: 0, coaxer: null, grip: 0, goal: null, eat: 0, x: p.x, y: p.y });
  p.dog = d; p.trail = [];
}
function intoCage(p, c) {
  if (cagePet(c)) return say(c.x, c.y, 'Taken!');
  const d = p.dog; p.dog = null;
  Object.assign(d, { state: 'free', cage: c.i, goal: null, x: c.x, y: c.y });
  G.covers[c.i] = false;
}
// Off it goes, over walls and gates. The yard is only an option while its gate is open.
function takeOff(d, startled) {
  if (d.station) unseat(d);
  for (const p of G.players) if (p.dog === d) p.dog = null;
  if (inCage(d)) G.covers[d.cage] = false;
  const from = d.ride, mount = startled && from == null ? mountFor(d) : null;
  const free = PERCHES.filter(q => !G.dogs.some(o => o !== d && (o.roost === q.i || (o.air && o.to === q.i))) && dist(q, d) > 30);
  const outside = region(d) === GATE || (startled && DOORS[GATE].state === 'open' && Math.random() < BIRD.yardChance);
  const near = free.filter(q => (q.room === GATE) === outside);
  const spots = (near.length ? near : free).sort((a, b) => dist(a, d) - dist(b, d));
  const spot = spots[startled ? Math.floor(Math.random() * spots.length) : 0];
  Object.assign(d, { state: 'free', cage: null, roost: null, ride: null, mount: mount ? mount.i : null, coax: 0, coaxer: null, goal: null, eat: 0,
    air: !!(spot || mount), to: spot ? spot.i : null, dash: startled ? 1 : 0 });
  if (startled) { G.stats.flights++; say(d.x, d.y - 24, 'Flap flap!', '#ffdf6b'); }
}
// A bird's version of the zoomies: first a warning, then the noise.
function gettingLoud(d) {
  d.stress = 99;
  if (covered(d)) { d.stress = 90; return; }
  if (d.warn > 0) return;
  d.warn = BIRD.warn;
  say(d.x, d.y - 24, 'Ruffled feathers...', '#ffdf6b');
}
function squawk(d) {
  Object.assign(d, { warn: 0, squawk: 1.6, stress: BIRD.after });
  G.stats.squawks++; G.shake = 0.12;
  award(d, BIRD.noise, 'SQUAWK!');
  for (const o of G.dogs) {
    if (o === d || !present(o) || o.state === 'zoom' || covered(o)) continue;
    const add = (o.bird ? BIRD.setOff : BIRD.squawk) * (d.id === 'parrot' ? 1.5 : 1);
    o.stress = Math.min(99.9, o.stress + TUNE.stressGain * add * (o.calm ? 0.35 : 1));
  }
  if (!inCage(d) && !aloft(d)) takeOff(d, true);
}
function calmBird(d) {
  d.stress = Math.max(0, d.stress - BIRD.treatCalm); d.eat = 0.9;
  if (d.stress < BIRD.warnAt) d.warn = 0;
  say(d.x, d.y - 24, 'Chirp!', '#c8f7a6');
}
// Treat pressed. True when it was for a bird on your shoulder, in a cage or up on a perch, rather than one to throw.
function offerTreat(p) {
  const c = nearestCage(p), pet = c && cagePet(c), up = birdAbove(p);
  if (p.dog?.bird) calmBird(p.dog);
  else if (pet) {
    if (covered(pet)) { say(c.x, c.y, 'Take the cover off first'); return true; }
    calmBird(pet);
  } else if (up) {
    if (p.dog) { say(p.x, p.y - 20, 'One pet at a time'); return true; }
    if (catBelow(up)) return false; // so the treat is thrown instead, and the cat goes after it
    if (up.coaxer != null) return true;
    Object.assign(up, { coaxer: p.i, coax: 0, coaxAt: { x: p.x, y: p.y } });
    say(p.x, p.y - 30, 'Hold still...', '#c8f7a6');
  } else return false;
  p.treatCd = TUNE.treatCooldown * (G.perks.snacks ? 0.5 : 1);
  return true;
}
// Use at a cage: feed, or pull the cover over and off again. True when this press was about the cage.
function useCage(p) {
  const c = nearestCage(p), d = c && cagePet(c);
  if (!d) return false;
  if (p.item === 'bowl' && d.need === 'food') {
    if (covered(d)) say(c.x, c.y, 'Take the cover off first'); else feed(p, d);
    return true;
  }
  G.covers[c.i] = !G.covers[c.i];
  if (covered(d)) { d.warn = 0; say(c.x, c.y, 'Shhh...'); } else say(c.x, c.y, 'Hello!');
  return true;
}
function updateCoax(d, dt) {
  if (d.coaxer == null) return;
  const p = G.players[d.coaxer], stop = !p || p.stun > 0 || p.dog || dist(p, d.coaxAt) > 16;
  if (stop) { Object.assign(d, { coaxer: null, coax: 0 }); return p && say(p.x, p.y - 30, 'It got shy'); }
  if (p.dx || p.dy || catBelow(d)) return; // not with a cat waiting
  if ((d.coax += dt / (region(d) === GATE ? BIRD.yardCoax : BIRD.coax)) < 1) return;
  ontoShoulder(p, d); calmBird(d);
}
function updateFlight(d, dt) {
  const t = d.mount != null && G.dogs[d.mount];
  if (t && (t.state !== 'free' || (region(t) === GATE) !== (region(d) === GATE))) return takeOff(d); // its turtle has gone
  const q = t || PERCHES[d.to], k = dist(d, q), s = (d.dash ? BIRD.startled : BIRD.fly) * dt;
  if (k > s) { d.x += (q.x - d.x) / k * s; d.y += (q.y - d.y) / k * s; return; }
  Object.assign(d, { air: false, roost: t ? null : q.i, ride: t ? t.i : null, mount: null, dash: 0, x: q.x, y: q.y });
  if (t) say(d.x, d.y - 24, 'All aboard', '#c8f7a6');
}
function updateBird(d, dt) {
  d.squawk = Math.max(0, d.squawk - dt);
  if (d.state !== 'station') d.eat = Math.max(0, d.eat - dt);
  if (d.warn > 0) {
    if (d.stress < BIRD.warnAt) d.warn = 0;
    else if ((d.warn -= dt) <= 0) squawk(d);
  }
  if (d.state === 'station') { updateStation(d, dt); return updateStress(d, dt); }
  if (d.air) updateFlight(d, dt);
  else if (roosting(d)) updateCoax(d, dt);
  else if (riding(d)) updateRide(d);
  const p = d.state === 'leashed' && G.players.find(q => q.dog === d);
  if (p) {
    d.grip = p.run && (p.dx || p.dy) ? d.grip + dt : 0;
    if (d.grip > BIRD.grip) takeOff(d, true);
  }
  updateNeeds(d, dt);
  updateStress(d, dt);
  sendHome(d);
}
// The usual stress per second for a bird that is not on a table.
function birdRate(d) {
  if (covered(d)) return d.need ? BIRD.coveredNeed : BIRD.covered;
  if (d.need) return TUNE.stressNeed;
  if (inCage(d)) return d.id === 'canary' ? -1 : BIRD.caged;
  if (riding(d)) return MIX.ride;
  return d.state === 'leashed' ? BIRD.shoulder : aloft(d) ? BIRD.roost : TUNE.stressLoose;
}
// Added to that, wherever it is.
function birdStress(d) {
  if (covered(d) || d.air) return 0;
  const here = region(d), rush = d.state !== 'leashed' && G.players.some(p => p.run && (p.dx || p.dy) && p.stun <= 0 && region(p) === here && dist(p, d) < BIRD.rushRange);
  const dog = d.state !== 'station' && G.dogs.some(o => isDog(o) && present(o) && o.state !== 'station' && region(o) === here && dist(o, d) < BIRD.dogWorryRange);
  return (rush ? BIRD.rush * d.jumpy : 0) + (dog ? BIRD.dogWorry : 0) + (d.state !== 'station' && catNear(d) ? MIX.catWorry : 0);
}

function birdStatus(d) {
  if (d.warn > 0) return inCage(d) ? 'Squawk coming! Cover it' : 'Squawk coming! Treat it';
  if (d.air) return 'Flying off!';
  if (roosting(d) && catBelow(d)) return 'Cat below! Move it first';
  if (roosting(d)) return d.coaxer != null ? 'Coming down. Hold still' : region(d) === GATE ? 'Up in the yard' : 'Up high! Offer a treat';
  if (covered(d)) return d.need ? 'Hungry under there' : 'Napping under cover';
  if (d.need || d.wanted || nextStep(d)) return;
  if (riding(d)) return 'Riding a turtle';
  if (d.state === 'waiting') return 'Needs a cage';
  if (singing(d)) return 'Singing';
  if (d.state === 'leashed') return 'Riding along';
  if (d.stress >= TUNE.wiggleAt) return 'Getting ruffled';
}
function birdLabel(d) {
  if (roosting(d)) return 'TREAT';
  return !inCage(d) && !d.station && !d.wanted && !nextStep(d) ? 'CAGE' : null;
}
function birdHint(p) {
  const c = nearestCage(p), d = c && cagePet(c), up = birdAbove(p);
  if (p.dog?.bird && c && !d && !nextStep(p.dog)) return ['leash', 'Into the cage'];
  if (d) {
    if (covered(d)) return ['use', 'Take the cover off'];
    if (p.item === 'bowl' && d.need === 'food') return ['use', 'Feed'];
    if (d.warn > 0) return ['use', 'Cover the cage'];
    if (!p.dog && (d.wanted || nextStep(d))) return ['leash', 'Onto your shoulder'];
    return ['use', 'Cover the cage'];
  }
  if (p.dog?.bird) return p.dog.warn > 0 ? ['treat', 'Calm it with a treat'] : null;
  if (p.dog) return null;
  if (up && catBelow(up)) return ['treat', 'Move the cat first'];
  if (up) return up.coaxer === p.i ? null : ['treat', 'Offer a treat, hold still'];
  return G.dogs.some(b => b.bird && ['free', 'waiting'].includes(b.state) && !aloft(b) && !inCage(b) && region(b) === region(p) && dist(b, p) < 50)
    ? ['leash', 'Onto your shoulder'] : null;
}
