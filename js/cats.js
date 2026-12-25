'use strict';
/* ---------- Cats ----------
   Cats share the ticket, needs and station code with dogs (they live in G.dogs with cat: true), but:
   - nobody leashes a cat. You pick it up, which fills your hands (p.dog is the cat in your arms)
   - running at one, or bringing a dog close, makes it bolt
   - an upset cat hisses, scratches and jumps onto a high shelf, where only a treat brings it down
   - any shut door holds a cat. It does not need latching */
const CAT = {
  startleRange: 95, startleStress: 12, // running toward a cat this close makes it bolt
  dogRange: 105, dogStress: 14,        // a dog this close does the same
  dogWorry: 5, dogWorryRange: 150,     // stress per second with a dog around
  chaseRange: 210, chaseSpeed: 150,    // loose dogs run after cats on the floor
  boltSpeed: 300, boltTime: 3, calmDown: 1.8,
  shelfStress: 55,                     // at least this upset, a bolting cat heads for a shelf
  hissAt: 75,                          // grab a cat this upset and it scratches you
  runCarry: 5, carry: 2,               // stress per second in your arms, running and not
  perchRest: -5, perchTime: 18,        // a calm cat gets bored up there after this long
  treatRange: 240, treatGap: 70,       // it only comes for a treat nobody is standing next to
  treatCalm: 25, eat: 2.8,
};
const onShelf = d => d.perch != null;
const armsFull = p => !!(p.dog?.cat || p.dog?.shell); // a cat or a turtle takes both hands

function freeShelf(d) {
  return SHELVES.filter(s => !G.dogs.some(o => o.perch === s.i) && reachable(region(d), s.room))
    .sort((a, b) => dist(d, a.floor) - dist(d, b.floor))[0] || null;
}
// Run from something: up onto a shelf if upset enough, or else to the far side of the room.
function flee(d, from, wantsShelf = d.stress >= CAT.shelfStress) {
  const shelf = wantsShelf ? freeShelf(d) : null;
  Object.assign(d, { state: 'free', eat: 0, settle: 0, flee: CAT.boltTime, leap: shelf ? shelf.i : null });
  if (shelf) { d.goal = shelf.floor; return; }
  const spots = Array.from({ length: 10 }, () => pointIn(region(d)));
  d.goal = spots.sort((a, b) => dist(b, from) - dist(a, from))[0];
}
function startle(d, from, stress) {
  if (d.state !== 'free' || onShelf(d) || d.flee > 0 || d.spook > 0) return;
  d.stress = Math.min(99, d.stress + stress * d.nerve);
  say(d.x, d.y - 20, 'Eek!', '#ffdf6b');
  flee(d, from);
}
// Out of someone's arms in a hurry.
function dropCat(p) {
  const d = p.dog;
  if (d.shell) { setTurtleDown(p); return tuckIn(d); }
  p.dog = null;
  flee(d, p);
}
// A cat's version of the zoomies.
function hissy(d) {
  if (onShelf(d)) { d.stress = 60; return; }
  if (d.station) unseat(d);
  const p = G.players.find(q => q.dog === d);
  if (p) {
    p.dog = null; p.stun = 0.7; p.slip = false; p.kx = p.ky = 0; p.hold = p.work = null;
    say(p.x, p.y - 44, 'Ouch! Scratched');
  }
  G.stats.hisses++;
  say(d.x, d.y - 24, 'HISSS!', '#ffb3a7');
  d.stress = 70;
  flee(d, p || { x: d.x, y: d.y }, true);
}
function pickUpCat(p, d) {
  if (p.item) return say(p.x, p.y - 20, 'Hands full!');
  if (d.flee > 0) return say(d.x, d.y - 20, 'Too quick! Let it stop');
  if (d.stress >= CAT.hissAt && d.eat <= 0) {
    p.stun = 0.7; p.slip = false; p.kx = p.ky = 0; p.hold = p.work = null;
    say(p.x, p.y - 44, 'Ouch! Treat it first');
    return hissy(d);
  }
  Object.assign(d, { state: 'leashed', goal: null, eat: 0, x: p.x, y: p.y });
  p.dog = d; p.trail = [];
}
function setCatDown(p) {
  const d = p.dog; p.dog = null;
  Object.assign(d, { state: 'free', settle: TUNE.settle, goal: null, spook: 0.6, x: p.x + p.face.x * 12, y: p.y + p.face.y * 12 });
  collide(d);
}
const dogNear = (d, range) => G.dogs.some(o => isDog(o) && present(o) && o.state !== 'station' && region(o) === region(d) && dist(o, d) < range);
// Added to the usual stress per second.
function catStress(d) {
  if (onShelf(d) || d.state === 'waiting') return 0;
  let rate = region(d) === GATE ? 3 : 0;
  const p = G.players.find(q => q.dog === d);
  if (p) rate += p.run && (p.dx || p.dy) ? CAT.runCarry : CAT.carry;
  if (dogNear(d, CAT.dogWorryRange)) rate += CAT.dogWorry * d.nerve;
  if (d.state !== 'station' && hamsterNear(d)) rate += MIX.hamster;
  return rate;
}
function catTreat(d) {
  const from = onShelf(d) ? SHELVES[d.perch].floor : d, range = CAT.treatRange * (d.id === 'tabby' ? 1.4 : 1);
  return G.treats.filter(t => t.fly <= 0 && dist(t, from) < range && reachable(region(from), region(t)) &&
    !G.players.some(p => dist(p, t) < CAT.treatGap)).sort((a, b) => dist(a, from) - dist(b, from))[0] || null;
}
function updateShelfCat(d, dt) {
  d.perchT += dt;
  const bored = d.perchT > CAT.perchTime && d.stress < 25 && !G.dogs.some(o => isDog(o) && o.state === 'free' && region(o) === region(d));
  if (!bored && !catTreat(d)) return;
  const { floor } = SHELVES[d.perch];
  Object.assign(d, { perch: null, x: floor.x, y: floor.y, goal: null, settle: 2, spook: 0.8 });
}
function updateFloorCat(d, dt) {
  const before = region(d);
  d.prey = null;
  d.spook = Math.max(0, d.spook - dt);
  if (d.flee > 0) {
    d.flee -= dt;
    if (!reachable(before, region(d.goal))) d.flee = 0; // someone shut the door on the way
    else {
      walk(d, d.goal, CAT.boltSpeed, dt); collide(d);
      if (dist(d, d.goal) < 7) {
        const s = SHELVES[d.leap];
        if (s && !G.dogs.some(o => o.perch === s.i)) { Object.assign(d, { perch: s.i, perchT: 0, flee: 0, leap: null, x: s.x, y: s.y }); }
        else d.flee = 0;
      }
    }
    if (d.flee <= 0 && !onShelf(d)) Object.assign(d, { flee: 0, leap: null, goal: null, spook: CAT.calmDown, settle: CAT.calmDown });
  } else if (d.eat > 0) d.eat -= dt;
  else {
    d.settle -= dt;
    const treat = catTreat(d);
    if (treat) {
      walk(d, treat, d.id === 'tabby' ? 150 : 110, dt);
      if (dist(d, treat) <= 16) {
        G.treats.splice(G.treats.indexOf(treat), 1);
        d.eat = CAT.eat; d.stress = Math.max(0, d.stress - CAT.treatCalm); say(d.x, d.y - 20, 'Purrr...', '#c8f7a6');
      }
    } else if (d.settle <= 0 && !(d.stress < CAT.hissAt && stalk(d, dt))) {
      d.goalT -= dt;
      // Cats stay inside: they slip out of open rooms into the hall, and come back in from the yard.
      const to = before !== 'hall' && DOORS[before].state === 'open' ? 'hall' : before;
      if (!d.goal || d.goalT <= 0 || region(d.goal) !== to) { d.goal = pointIn(to); d.goalT = rand(2.5, 5); }
      if (dist(d, d.goal) > 4) walk(d, d.goal, 60, dt);
    }
    collide(d);
  }
  if (before !== 'hall' && before !== GATE && region(d) === 'hall') { G.stats.escapes++; award(d, -15, 'Escaped'); }
}
function checkSpooks(d) {
  const here = region(d);
  for (const p of G.players) {
    const toward = (d.x - p.x) * p.face.x + (d.y - p.y) * p.face.y > 0;
    if (p.run && (p.dx || p.dy) && p.stun <= 0 && toward && region(p) === here && dist(p, d) < CAT.startleRange) return startle(d, p, CAT.startleStress);
  }
  const range = CAT.dogRange * Math.min(1, d.nerve);
  const o = G.dogs.find(q => isDog(q) && ['free', 'leashed', 'zoom'].includes(q.state) && region(q) === here && dist(q, d) < range);
  if (o) startle(d, o, CAT.dogStress);
}
function updateCat(d, dt) {
  if (d.state !== 'free' || onShelf(d)) d.prey = null;
  if (d.state === 'station') { updateStation(d, dt); return updateStress(d, dt); }
  if (d.state === 'free') {
    if (onShelf(d)) updateShelfCat(d, dt);
    else { updateFloorCat(d, dt); if (!onShelf(d)) checkSpooks(d); }
  }
  updateNeeds(d, dt);
  updateStress(d, dt);
  sendHome(d);
}
// The cat or hamster a loose dog would chase right now.
function petToChase(d) {
  let best = null, bd = CAT.chaseRange;
  for (const c of G.dogs) {
    if (isDog(c) || c.shell || c.bird || c.state !== 'free' || onShelf(c) || inTank(c) || !reachable(region(d), region(c))) continue;
    const k = dist(c, d);
    if (k < bd) { bd = k; best = c; }
  }
  return best;
}
function catStatus(d) {
  if (onShelf(d)) return 'Up high! Leave a treat';
  if (d.flee > 0) return 'Spooked!';
  if (d.state === 'free' && d.eat > 0) return 'Purring. Pick it up now';
  if (d.state !== 'station' && d.stress >= CAT.hissAt) return 'Hissing! Give a treat';
  if (d.state === 'free' && d.prey != null && !d.wanted && !d.need) return `Stalking ${G.dogs[d.prey].name}!`;
  if (d.state === 'waiting' && !nextStep(d)) return 'Needs a quiet room';
}
