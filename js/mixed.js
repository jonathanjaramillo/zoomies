'use strict';
/* ---------- Animals affecting each other ----------
   Only matters when a level has more than one of these kinds. Dogs' effects live with each animal.
   - cats stalk birds and hamsters. A bird will not come down, or settle, with a cat waiting for it
   - a loose hamster winds cats up, and gets chased
   - a turtle in the way of a dashing hamster stops it, like a player would
   - a startled bird may land on a turtle and ride along. Both stay calm, and it is low enough to pick up */
const MIX = {
  stalkRange: 260, stalkSpeed: 105, pounceSpeed: 135,
  pounce: 26,                       // this close, a cat makes a hamster dash
  below: 80, catWorry: 3.5, catWorryRange: 170,
  hamster: 2, hamsterRange: 150,    // stress per second a loose hamster gives a cat
  block: 40,                        // how close a dashing hamster gets to a turtle before it freezes
  mountRange: 380, mountChance: 0.55, ride: -2,
};
const riding = d => d.ride != null;
const riderOf = t => G.dogs.find(d => d.ride === t.i);
const hunting = d => d.cat && d.state === 'free' && !onShelf(d) && !(d.flee > 0) && d.eat <= 0 && d.stress < CAT.hissAt;

// Somewhere on the floor beside a perch, a cage or a hamster.
function underPrey(o) {
  if (inCage(o)) return CAGES[o.cage].floor;
  if (!roosting(o)) return o;
  return { x: clamp(o.x, 34, 926), y: region(o) !== 'hall' ? clamp(o.y, 40, 560) : o.y < 300 ? 222 : 378 };
}
// What a calm cat would go after. They stay inside, so nothing in the yard.
function stalked(d) {
  let best = null, bd = MIX.stalkRange;
  for (const o of G.dogs) {
    if (!(looseHam(o) || (o.bird && ((inCage(o) && !covered(o)) || roosting(o))))) continue;
    const r = region(o);
    if (r === GATE || !reachable(region(d), r)) continue;
    const k = dist(d, underPrey(o)) * (o.ham ? 0.6 : 1); // hamsters are more fun
    if (k < bd) { bd = k; best = o; }
  }
  return best;
}
// Returns true while the cat is busy with it.
function stalk(d, dt) {
  const o = stalked(d);
  d.prey = o ? o.i : null;
  if (!o) return false;
  const spot = underPrey(o);
  if (dist(d, spot) > (o.ham ? 6 : 16)) walk(d, spot, o.ham ? MIX.pounceSpeed : MIX.stalkSpeed, dt);
  d.goal = null;
  return true;
}
const catBelow = d => G.dogs.some(c => hunting(c) && region(c) === region(d) && dist(c, underPrey(d)) < MIX.below);
const catNear = d => G.dogs.some(c => c.cat && present(c) && c.state !== 'station' && region(c) === region(d) && dist(c, d) < MIX.catWorryRange);
const hamsterNear = d => G.dogs.some(o => looseHam(o) && region(o) === region(d) && dist(o, d) < MIX.hamsterRange);
const turtleWall = (d, hx, hy) => G.dogs.find(o => o.shell && o.state === 'free' && region(o) === region(d) &&
  dist(o, d) < MIX.block && (o.x - d.x) * hx + (o.y - d.y) * hy > 0);
// A turtle a bird could land on. No dice are rolled when there is none.
function mountFor(d) {
  const outside = region(d) === GATE;
  const t = G.dogs.filter(o => o.shell && o.state === 'free' && !hiding(o) && !riderOf(o) && !G.dogs.some(b => b.air && b.mount === o.i) &&
    (region(o) === GATE) === outside && dist(o, d) < MIX.mountRange).sort((a, b) => dist(a, d) - dist(b, d))[0];
  return t && Math.random() < MIX.mountChance ? t : null;
}
function updateRide(d) {
  const t = G.dogs[d.ride];
  if (t.state !== 'free') return takeOff(d); // somebody picked its turtle up
  d.x = t.x; d.y = t.y;
}
