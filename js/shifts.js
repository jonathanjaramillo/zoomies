'use strict';
const UPGRADES = {
  snacks: 'Treat pouch · half cooldown',
  calm: 'Calming vest · 18% less stress gain',
  dryer: 'Turbo dryer · 6s → 3.75s',
  fence: 'Play fence · 8s longer outside'
};
const MODIFIERS = { standard: 'Standard', storm: 'Thunderstorm', squirrels: 'Squirrel season', stubborn: 'Stubborn pack' };
let shiftChoice = 'standard';

function shuffled(items, random = Math.random) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; --i) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Only the roster uses this seed. Both screens must build the same models
// and tickets before the first frame, independently of rendering randomness.
function shiftRoster(slots, seed) {
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const roster = slots.map(slot => ({...slot, plan: slot.plan.slice()}));
  const coats = new Map();
  const patients = new Map();
  // Only dogs and turtles take baths, and so on. Everybody can see the doctor.
  const never = b => b.cat || b.bird ? ['bath','dry','heat'] : b.ham ? ['bath','dry','heat','trim'] : b.shell ? ['dry','trim'] : ['heat'];
  const suits = (id,plan) => !plan.some(k => never(BREEDS[id]).includes(k));
  function add(pool, key, slot) {
    if (!pool.has(key)) pool.set(key, []);
    pool.get(key).push(slot);
  }
  for (const slot of roster) {
    // Danes take longer to lead and operate on. Preserve their workload.
    if (slot.id === 'dane') continue;
    add(patients, (BREEDS[slot.id].cat ? 'cat ' : BREEDS[slot.id].ham ? 'ham ' : BREEDS[slot.id].shell ? 'shell ' : BREEDS[slot.id].bird ? 'bird ' : '') + (slot.plan.length ? 'care' : 'boarding'), slot);
  }
  for (const group of patients.values()) {
    const ids = shuffled(group.map(s => s.id), random);
    group.forEach((slot,i) => slot.id = ids[i]);
  }
  // Swap complete tickets in nearby arrival slots. Leave the opening lesson,
  // ER scans, boarders and direct operations in their authored time slots.
  const duration = p => p.reduce((t,k) => t + (STEPS[k].hand || STEPS[k].auto || 3),0);
  const pool = shuffled(roster.slice(1).filter(s => s.id !== 'dane' && s.plan.length &&
    !s.plan.includes('surgery') && !(s.urgent && s.plan.includes('xray'))), random);
  while (pool.length > 1) {
    const a = pool.pop();
    const j = pool.findIndex(b => !!a.urgent === !!b.urgent && Math.abs(a.at-b.at) <= 40 &&
      Math.abs(a.plan.length-b.plan.length) <= 1 &&
      Math.abs(duration(a.plan)-duration(b.plan)) <= 5 && a.plan.join() !== b.plan.join() && suits(a.id,b.plan) && suits(b.id,a.plan));
    if (j < 0) continue;
    const [b] = pool.splice(j,1);
    if (random() < .5) [a.plan,b.plan] = [b.plan,a.plan];
  }
  for (const slot of roster) {
    if (!coats.has(slot.id)) coats.set(slot.id, shuffled([0,1],random));
    slot.alt = coats.get(slot.id).pop();
  }
  return roster;
}

// Keep the outdoor introduction, then vary the order without long streaks.
function boardingRequest(d) {
  if (!d.played) return 'play';
  if (!d.requests?.length) d.requests = shuffled(d.id === 'corgi'
    ? ['food','food','food','play'] : ['food','food','play','play']);
  return d.requests.pop();
}

function prepareShift(index) {
  G.perks = {...progress[playerCount].upgrades};
  G.level = {...G.level, rain: G.level.rain || shiftChoice === 'storm'};
  G.events = { thunder: 0, nextThunder: G.level.rain ? 16 : Infinity,
    squirrel: 0, nextSquirrel: index || shiftChoice === 'squirrels' ? 24 : Infinity, holes: [] };
  // Exactly one extra operation in each ER roster, even with multiple scans.
  const objectPatient = G.level.wing === 'Emergency'
    ? shuffled(G.dogs.filter(d => (isDog(d) || d.cat) && d.plan.includes('xray')))[0] : null;
  for (const d of G.dogs) {
    d.boarding = !d.plan.length;
    d.stubborn = isDog(d) && (shiftChoice === 'stubborn' || d.id === 'corgi' || d.id === 'dane');
    d.nextStop = d.arriveAt + 3;
    d.outside = d.dig = d.resist = d.splash = 0;
    if (d === objectPatient) {
      d.object = ['Sock', 'Rubber duck', 'Toy car'][Math.floor(rand(0,3))];
    }
  }
}
function dogSnapshot({plan, outside, dig, resist, splash, diagnosis, stubborn, perch, flee, tank, climb, dash, pause, hide, cage, roost, air, coax, coaxer, warn, squawk, ride, prey}) {
  return {plan, outside, dig, resist, splash, diagnosis, stubborn, perch, flee, tank, climb, dash, pause, hide, cage, roost, air, coax, coaxer, warn, squawk, ride, prey};
}
function treatmentResult(d, key) {
  if (key === 'xray' && d.object) {
    d.diagnosis = d.object;
    d.plan.splice(d.step, 0, 'surgery');
    return d.object + ' found!';
  }
  if (key === 'surgery' && d.object) {
    const result = d.object + ' removed!';
    d.object = d.diagnosis = null;
    return result;
  }
}
function squirrelPosition() {
  return {x: 790 + 110*Math.sin(G.t*2), y: 300 + 145*Math.sin(G.t)};
}
const THUNDER_SECONDS = 5;
function updateEvents() {
  const e = G.events;
  e.holes = e.holes.filter(h => h.until > G.t);
  if (G.t >= e.nextThunder) {
    e.thunder = G.t + THUNDER_SECONDS;
    e.nextThunder = G.t + rand(23,34);
    say(790, 165, 'THUNDER!', '#ffdf6b');
    for (const d of G.dogs) if (present(d) && d.state !== 'zoom')
      d.stress = Math.min(100, d.stress + TUNE.stressGain * (d.calm ? 5 : 18) * (G.perks.calm ? .82 : 1));
  }
  if (G.t >= e.nextSquirrel) {
    e.squirrel = G.t + 7;
    e.nextSquirrel = G.t + (shiftChoice === 'squirrels' ? 18 : 48);
    say(740, 280, 'SQUIRREL!', '#ffdf6b');
    for (const d of G.dogs) if (d.state === 'free' && reachable(region(d), GATE))
      d.stress = Math.min(100, d.stress + TUNE.stressGain * 18);
  }
}
function soak(d) {
  d.airDry = 0;
  d.wet = true;
  d.shakeIn = 3;
}
function updateMischief(d, dt) {
  if (d.airDry && G.t >= d.airDry && nextStep(d) !== 'dry') d.wet = false;
  if (d.resist > 0) d.resist = d.state === 'leashed' ? Math.max(0,d.resist-dt) : 0;
  if (region(d) !== GATE || d.state === 'zoom') d.outside = d.dig = 0;
  else {
    d.outside += dt;
    const limit = G.perks.fence ? 23 : 15;
    if (d.outside >= limit - 5 && d.outside - dt < limit - 5) say(d.x,d.y,'Bring me in!');
    if (d.state !== 'free') d.dig = 0;
    else if (d.dig > 0) {
      if ((d.dig -= dt) <= 0) {
        G.events.holes.push({x:d.x,y:d.y,until:G.t+25});
        d.outside = d.dig = 0;
        award(d,-15,'Dug a hole!');
      }
    } else if (d.outside >= limit) {
      if (Math.random() < .5) launch(d);
      else { d.dig = 4; say(d.x,d.y,'Digging! Leash me!'); }
    }
  }
  if (!d.wet || d.state === 'station' || !(d.shakeIn > 0)) return;
  if ((d.shakeIn -= dt) > 0) return;
  d.splash = G.t + .65;
  say(d.x,d.y,'SHAKE!', '#80efff');
  for (const o of G.dogs) {
    if (o === d || !isDog(o) || !present(o) || region(o) !== region(d) || dist(d,o)>106 || o.wet) continue;
    o.shakeIn = 0;
    o.wet = true; // Secondary splashes never cause an endless chain.
    o.airDry = G.t + 10;
    if (!o.wanted && o.plan.slice(0,o.step).includes('dry') && !o.redry) {
      o.redry = true;
      o.plan.push('dry');
      o.pickupAt = Infinity;
    }
  }
  if (region(d) !== GATE) for (const side of [-1,1])
    G.puddles.push({x:d.x+side*24,y:d.y,life:8,r:15});
}
function drawShiftEffects() {
  ctx.save();
  for (const d of G.dogs) if (present(d) && (d.dig>0 || d.resist>0)) {
    const [x,y]=screen(d.x,d.y,0);
    meter(x,y+14,44,d.dig>0 ? d.dig/4 : d.resist/2.4,d.dig>0 ? '#e4694f' : '#f2b441');
  }
  ctx.restore();
}

function availableStars(n) {
  return LEVELS.reduce((sum,_,i) => sum + best(n,i).stars,0) - Object.keys(progress[n].upgrades || {}).length;
}
function shiftOptions(n,l) {
  const balance = availableStars(n);
  return `<div class="setup">
    <label>Shift modifier <select id="modifier">${Object.entries(MODIFIERS).map(([id,label]) =>
      `<option value="${id}" ${shiftChoice===id?'selected':''}>${label}</option>`).join('')}</select></label>
    <small>Play for 3s. Bring dogs in before ${G.perks.fence?23:15}s or they may dig or zoom. Treat stubborn dogs to get moving. Close the gate during squirrel sightings. Wet dogs splash nearby pups. Thunder raises stress.</small>
    ${l.layout==='er'?'<small>Check X-rays for swallowed objects. Take surgical patients to the bottom-right room and hold Use to operate.</small>':''}
    <details><summary>Clinic upgrades · ★ ${balance} available</summary>
    <small>Spend a star from your best ratings on each permanent upgrade. Your ratings stay intact.</small>
    <div class="perks">${Object.entries(UPGRADES).map(([id,label]) => {
      const owned = G.perks[id];
      return `<button data-buy="${id}" ${owned||balance<1?'disabled':''}>${owned?'✓':'★ 1'} ${label}</button>`;
    }).join('')}</div></details></div>`;
}
