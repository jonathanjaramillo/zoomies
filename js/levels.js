'use strict';
/* ---------- Floor plans ----------
   Every building is 620 wide with a hallway from y 185 to 415 and the yard on the right.
   Rooms sit above (top) or below the hallway. Stations are where dogs get groomed or treated. */
const kennel = (x, top) => ({ x, w: 205, top, kind: 'kennel' });
const LAYOUTS = {
  boarding: { sign: 'BOARDING', awning: '#d2553f', binX: 205,
    rooms: [kennel(0, true), kennel(205, true), kennel(410, true), kennel(0, false), kennel(205, false), kennel(410, false)],
    stations: [], supplies: [] },
  salon: { sign: 'GROOMING', awning: '#8a6cc4', binX: 310,
    rooms: [{ x: 0, w: 310, top: true, kind: 'wash' }, { x: 310, w: 310, top: true, kind: 'salon' }, kennel(0, false), kennel(205, false), kennel(410, false)],
    stations: [['tub', 78], ['tub', 232], ['dryer', 386], ['trim', 544]], supplies: [] },
  vet: { sign: 'VET OFFICE', awning: '#3f8fb5', binX: 345,
    rooms: [{ x: 0, w: 380, top: true, kind: 'exam' }, { x: 380, w: 240, top: true, kind: 'xray' }, { x: 0, w: 205, top: false, kind: 'pharmacy' }, kennel(205, false), kennel(410, false)],
    stations: [['exam', 95], ['exam', 285], ['xray', 500]], supplies: [['pill', 42], ['shot', 102], ['wrap', 162]] },
  full: { sign: 'OPEN ALL NIGHT', awning: '#d2553f', binX: 345,
    rooms: [{ x: 0, w: 345, top: true, kind: 'salon' }, { x: 345, w: 275, top: true, kind: 'exam' }, { x: 0, w: 205, top: false, kind: 'pharmacy' }, kennel(205, false), kennel(410, false)],
    stations: [['tub', 62], ['dryer', 172], ['trim', 282], ['exam', 414], ['xray', 550]], supplies: [['pill', 42], ['shot', 102], ['wrap', 162]] },
};

/* ---------- Dogs ---------- */
const BREEDS = {
  husky:   { breed: 'Husky',   names: ['Biscuit', 'Maple'],  trait: 'Picks latches if upset', excite: 1 },
  beagle:  { breed: 'Beagle',  names: ['Waffles', 'Olive'],  trait: 'Barks at neighbors',     excite: 1 },
  terrier: { breed: 'Terrier', names: ['Pixel', 'Domino'],   trait: 'Catches zoomies easily', excite: 1.4 },
  poodle:  { breed: 'Poodle',  names: ['Duchess', 'Truffle'], trait: 'Hates being wet',       excite: 1 },
  corgi:   { breed: 'Corgi',   names: ['Nugget', 'Pretzel'], trait: 'Always hungry',          excite: 1.1 },
};

/* ---------- Grooming and vet steps ----------
   hand: a player holds "use" for this many seconds. auto: the machine does it alone. */
const STEPS = {
  bath: { at: 'tub',   label: 'Bath',    verb: 'wash',    hand: 3.2, points: 30, done: 'Squeaky clean' },
  dry:  { at: 'dryer', label: 'Dry',     auto: 6,         points: 20, done: 'Dry' },
  trim: { at: 'trim',  label: 'Trim',    verb: 'trim',    hand: 3.2, points: 35, done: 'Looking sharp' },
  exam: { at: 'exam',  label: 'Checkup', verb: 'examine', hand: 2.6, points: 25, done: 'Checked' },
  xray: { at: 'xray',  label: 'X-ray',   auto: 5,         points: 25, done: 'X-ray clear' },
  med:  { at: 'exam',  label: 'Medicine', points: 45, done: 'All better' },
};
const ITEMS = { bowl: 'food bowl', pill: 'pills', shot: 'shot', wrap: 'bandage' };

/* ---------- Levels ----------
   Each level is set up twice. `one` is for a solo player and `two` is for a pair:
   dogs, seconds, stress (how fast dogs wind up), work (how fast you work), and scores for 1, 2 and 3 stars. */
const board = (id, at, alt = 0) => ({ id, at, alt, plan: [] });
const care = (id, at, plan, alt = 0) => ({ id, at, alt, plan: plan.split(' ') });
const LEVELS = [
  { wing: 'Boarding', name: 'First check-in', layout: 'boarding', blurb: 'A quiet shift to learn the ropes.',
    tips: ['Press {leash} by a dog to leash it, then walk it into a kennel and press {leash} again.', 'Step out, then <b>hold {use}</b> at the gate to latch it. A gate you only close will not stay shut.', 'Bring each dog back to the front door when its owner arrives.'],
    one: { seconds: 125, stress: 0.85, work: 1.15, dogs: [board('beagle', 0), board('corgi', 10)], pickups: [78, 92], stars: [250, 425, 575] },
    two: { seconds: 125, stress: 1, work: 1, dogs: [board('beagle', 0), board('corgi', 5), board('husky', 10)], pickups: [74, 82, 90], stars: [375, 650, 850] } },
  { wing: 'Boarding', name: 'Full house', layout: 'boarding', blurb: 'Three big personalities. One hallway.',
    tips: ['<b>FOOD:</b> take a bowl from the counter and press {use} at the glowing gate.', '<b>PLAY:</b> walk the dog to the yard. It also melts stress away.', 'A full stress bar means <b>zoomies</b>. Throw a treat with {treat}, then leash the dog while it eats.'],
    one: { seconds: 180, stress: 1, work: 1.15, dogs: [board('husky', 0), board('beagle', 7), board('terrier', 15)], pickups: [120, 133, 146], stars: [375, 650, 850] },
    two: { seconds: 180, stress: 1.15, work: 1, dogs: [board('husky', 0), board('beagle', 4), board('terrier', 9), board('corgi', 16)], pickups: [115, 125, 135, 145], stars: [525, 925, 1200] } },
  { wing: 'Boarding', name: 'Howl night', layout: 'boarding', blurb: 'More dogs than hands.',
    tips: ['Zoomies spread, so keep excited dogs away from calm ones.', 'A dog that burns off its zoomies in the yard stays calm all day.', 'Two players can corner a zooming dog without a treat.'],
    one: { seconds: 200, stress: 1, work: 1.15, dogs: [board('husky', 0), board('corgi', 8), board('terrier', 18), board('beagle', 30)], pickups: [125, 140, 153, 166], stars: [500, 850, 1125] },
    two: { seconds: 200, stress: 1.2, work: 1, dogs: [board('husky', 0), board('terrier', 4), board('beagle', 9), board('corgi', 16), board('husky', 24, 1), board('terrier', 34, 1)], pickups: [115, 126, 137, 148, 159, 168], stars: [775, 1325, 1725] } },
  { wing: 'Grooming', name: 'Bath day', layout: 'salon', blurb: 'Muddy paws in, clean paws out.',
    tips: ['Walk a muddy dog up to a tub and press {leash} to pop it in.', '<b>Hold {use}</b> to scrub. Two players scrub twice as fast.', 'Then the dryer, which runs by itself. Wet dogs drip, wind up fast and love to bolt.'],
    one: { seconds: 150, stress: 0.9, work: 1.15, dogs: [care('beagle', 0, 'bath dry'), care('corgi', 24, 'bath dry'), care('terrier', 52, 'bath dry')], stars: [350, 575, 775] },
    two: { seconds: 150, stress: 1.1, work: 1, dogs: [care('beagle', 0, 'bath dry'), care('corgi', 9, 'bath dry'), care('terrier', 24, 'bath dry'), care('husky', 40, 'bath dry'), care('poodle', 58, 'bath dry')], stars: [450, 775, 1050] } },
  { wing: 'Grooming', name: 'The full fluff', layout: 'salon', blurb: 'Wash, dry and style.',
    tips: ['After drying, take the dog to the grooming table and <b>hold {use}</b> to trim.', 'Dogs left on a table get nervous. Toss a treat to settle them.', 'Park waiting dogs in the kennels downstairs of the hallway.'],
    one: { seconds: 180, stress: 1, work: 1.15, dogs: [care('poodle', 0, 'bath dry trim'), care('terrier', 25, 'bath dry trim'), care('beagle', 55, 'bath dry'), care('husky', 80, 'trim')], stars: [475, 800, 1050] },
    two: { seconds: 180, stress: 1.15, work: 1, dogs: [care('poodle', 0, 'bath dry trim'), care('terrier', 8, 'bath dry trim'), care('husky', 24, 'bath dry trim'), care('beagle', 42, 'bath dry'), care('corgi', 60, 'bath dry trim'), care('poodle', 80, 'trim', 1)], stars: [675, 1150, 1525] } },
  { wing: 'Grooming', name: 'Muddy Monday', layout: 'salon', blurb: 'It rained all weekend.',
    tips: ['Some dogs are only boarding today. They still need food and play.', 'Shut the wash room gate before a wet dog finds the hallway.'],
    one: { seconds: 200, stress: 1.05, work: 1.15, dogs: [board('corgi', 0), care('husky', 8, 'bath dry trim'), care('poodle', 38, 'bath dry trim'), care('terrier', 70, 'bath dry')], pickups: [150], stars: [500, 850, 1125] },
    two: { seconds: 200, stress: 1.2, work: 1, dogs: [board('corgi', 0), care('husky', 5, 'bath dry trim'), care('poodle', 16, 'bath dry trim'), board('beagle', 28), care('terrier', 44, 'bath dry trim'), care('husky', 70, 'bath dry trim', 1)], pickups: [140, 155], stars: [750, 1300, 1725] } },
  { wing: 'Vet office', name: 'Checkups', layout: 'vet', blurb: 'The doctor will see you now.',
    tips: ['Press {leash} at an exam table to lift the dog on, then <b>hold {use}</b> to examine it.', 'The checkup shows which medicine it needs. Fetch it from the pharmacy across the hall.', 'Press {use} at the table to give it.'],
    one: { seconds: 130, stress: 1, work: 1.15, dogs: [care('corgi', 0, 'exam med'), care('beagle', 15, 'exam med'), care('poodle', 32, 'exam med')], stars: [375, 650, 875] },
    two: { seconds: 130, stress: 1.15, work: 1, dogs: [care('corgi', 0, 'exam med'), care('beagle', 5, 'exam med'), care('poodle', 14, 'exam med'), care('husky', 25, 'exam med'), care('terrier', 38, 'exam med')], stars: [575, 1000, 1325] } },
  { wing: 'Vet office', name: "Doctor's orders", layout: 'vet', blurb: 'Some patients need a closer look.',
    tips: ['The x-ray runs by itself, so use the time to fetch medicine or start another checkup.', 'After an x-ray, the dog goes back to an exam table for its medicine.'],
    one: { seconds: 190, stress: 1, work: 1.15, dogs: [care('husky', 0, 'exam xray med'), care('terrier', 26, 'exam med'), care('beagle', 56, 'exam xray med'), care('corgi', 88, 'exam med')], stars: [500, 875, 1150] },
    two: { seconds: 180, stress: 1.15, work: 1, dogs: [care('husky', 0, 'exam xray med'), care('terrier', 7, 'exam med'), care('beagle', 22, 'exam xray med'), care('corgi', 40, 'exam xray med'), care('poodle', 60, 'exam med'), care('beagle', 80, 'exam xray med', 1)], stars: [700, 1200, 1575] } },
  { wing: 'Vet office', name: 'Full moon', layout: 'full', blurb: 'Baths, bandages and boarding, all at once.',
    tips: ['Everything is open tonight. Check each ticket for what comes next.', 'There is one of each station, so keep dogs moving.'],
    one: { seconds: 230, stress: 1.05, work: 1.15, dogs: [care('poodle', 0, 'bath dry trim'), care('corgi', 20, 'exam xray med'), board('beagle', 42), care('terrier', 66, 'bath dry exam med'), care('husky', 105, 'exam med')], pickups: [175], stars: [650, 1100, 1450] },
    two: { seconds: 210, stress: 1.2, work: 1, dogs: [care('poodle', 0, 'bath dry trim'), care('corgi', 6, 'exam xray med'), board('beagle', 20), care('terrier', 32, 'bath dry exam med'), care('husky', 56, 'exam xray med'), care('poodle', 82, 'bath dry trim', 1)], pickups: [160], stars: [775, 1300, 1725] } },
];

// Three treatment rooms share a two-lane hall. The regular pharmacy stays open.
LAYOUTS.relay = {
  sign: 'RUSH HOUR', awning: '#17867d', binX: 205,
  rooms: [{ x: 0, w: 205, top: true, kind: 'wash' },
    { x: 205, w: 205, top: true, kind: 'exam' },
    { x: 410, w: 205, top: true, kind: 'salon' },
    { x: 0, w: 205, top: false, kind: 'pharmacy' }, kennel(205, false), kennel(410, false)],
  stations: [['tub', 54], ['dryer', 151], ['exam', 256], ['xray', 357], ['trim', 512]],
  supplies: LAYOUTS.full.supplies, islands: [193, 468],
};
LEVELS.push({
  wing: 'Vet office', name: 'Rush hour', layout: 'relay', open: true,
  blurb: 'Two routes, three treatment rooms and a rush of walk-ins.',
  tips: ['The green lane gives you and your dog 40% extra speed. It switches sides when the counters restock.',
    'The two express counters change stock every 12 seconds. Tap {use} to grab an item. The regular counters always have supplies.'],
  one: { seconds: 195, stress: 1, work: 1.2, dogs: [
    care('poodle', 0, 'bath dry trim'), board('corgi', 9), care('terrier', 22, 'exam xray med'),
    care('beagle', 48, 'bath dry exam med'), care('husky', 78, 'exam med')], pickups: [142], stars: [650, 1100, 1475] },
  two: { seconds: 175, stress: 1.15, work: 1, dogs: [
    care('poodle', 0, 'bath dry trim'), care('terrier', 3, 'exam xray med'), board('corgi', 9),
    care('beagle', 21, 'bath dry exam med'), care('husky', 39, 'exam xray med'),
    care('poodle', 57, 'bath dry trim', 1)], pickups: [132], stars: [825, 1375, 1800] }
});
// Seconds allowed for an optional call. Keep the first shift of each wing quiet.
for (const [i, seconds] of [[1,21],[2,16],[4,21],[5,17],[7,20],[8,16],[9,14]]) LEVELS[i].callTime = seconds;
