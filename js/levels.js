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
  er: { sign: 'EMERGENCY ER', awning: '#c93434', binX: 345, mop: { x: 565, y: 212 }, passThrough: { x: 202, y: 415 },
    rooms: [{ x: 0, w: 205, top: true, kind: 'wash' }, { x: 205, w: 215, top: true, kind: 'exam' }, { x: 420, w: 200, top: true, kind: 'xray' },
      { x: 0, w: 245, top: false, kind: 'pharmacy' }, { x: 245, w: 185, top: false, kind: 'kennel' }, { x: 430, w: 190, top: false, kind: 'surgery' }],
    stations: [['tub', 56], ['dryer', 150], ['exam', 262], ['exam', 366], ['xray', 520], ['surgery', 525, 541]],
    supplies: [['pill', 38], ['shot', 92], ['wrap', 146], ['cone', 200]] },
};

/* ---------- Player avatars ---------- */
const AVATARS = [
  { id: 'maya',  name: 'Maya',  shirt: '#ff5a5a', skin: '#f3c6a0', hair: '#7b3f22', style: 'bun' },
  { id: 'devon', name: 'Devon', shirt: '#28b8ae', skin: '#a86f47', hair: '#2f221c', style: 'cap' },
  { id: 'sam',   name: 'Sam',   shirt: '#3f8fb5', skin: '#e5b28a', hair: '#e6be63', style: 'beanie' },
  { id: 'zoe',   name: 'Zoe',   shirt: '#8a6cc4', skin: '#7a4b32', hair: '#1f1918', style: 'curly' },
  { id: 'leo',   name: 'Leo',   shirt: '#e8a832', skin: '#d9a47c', hair: '#3d281c', style: 'headband' },
  { id: 'nora',  name: 'Nora',  shirt: '#49a87a', skin: '#f7d4bc', hair: '#c85a32', style: 'bob' },
  { id: 'kai',   name: 'Kai',   shirt: '#d95b84', skin: '#cfa07a', hair: '#2e3b5c', style: 'cap' },
  { id: 'alex',  name: 'Alex',  shirt: '#5c6898', skin: '#663d28', hair: '#d8dce2', style: 'beanie' },
];

/* ---------- Dogs ---------- */
const BREEDS = {
  husky:   { breed: 'Husky',   names: ['Biscuit', 'Maple'],  trait: 'Picks latches if upset', excite: 1 },
  beagle:  { breed: 'Beagle',  names: ['Waffles', 'Olive'],  trait: 'Barks at neighbors',     excite: 1 },
  terrier: { breed: 'Terrier', names: ['Pixel', 'Domino'],   trait: 'Catches zoomies easily', excite: 1.4 },
  poodle:    { breed: 'Poodle',     names: ['Duchess', 'Truffle'], trait: 'Hates being wet',            excite: 1 },
  corgi:     { breed: 'Corgi',      names: ['Nugget', 'Pretzel'],  trait: 'Always hungry',              excite: 1.1 },
  golden:    { breed: 'Golden',     names: ['Sunny', 'Honey'],     trait: 'Calms nearby dogs',          excite: 0.85 },
  chihuahua: { breed: 'Chihuahua',  names: ['Bean', 'Pip'],        trait: 'Slips unlatched doors fast', excite: 1.25 },
  dane:      { breed: 'Great Dane', names: ['Moose', 'Atlas'],     trait: 'Heavy; 2 players work fast', excite: 0.9 },
  dachshund: { breed: 'Dachshund',  names: ['Frankie', 'Schnitzel'], trait: 'Squeezes out & snacks fast', excite: 1.15 },
  shepherd:  { breed: 'Shepherd',   names: ['Rex', 'Koda'],        trait: 'Watchdog; slows escapes',    excite: 0.9 },
  // Cats. nerve scales how much dogs and running upset them. Their rules are in cats.js.
  tabby:   { breed: 'Tabby',   names: ['Mango', 'Pickles'], trait: 'Runs to treats',       excite: 1, cat: true, nerve: 1 },
  siamese: { breed: 'Siamese', names: ['Mochi', 'Saffron'],     trait: 'Nervous around dogs',  excite: 1.05, cat: true, nerve: 1.4 },
  tuxedo:  { breed: 'Tuxedo',  names: ['Mittens', 'Figaro'],    trait: 'Brave around dogs',    excite: 0.9, cat: true, nerve: 0.5 },
  // Hamsters. Their rules are in hamsters.js.
  syrian:  { breed: 'Syrian',  names: ['Peanut', 'Toffee'],     trait: 'Climbs out quickly',   excite: 1, ham: true },
  dwarf:   { breed: 'Dwarf',   names: ['Button', 'Dot'],        trait: 'Tiny and very quick',  excite: 1.1, ham: true },
  teddy:   { breed: 'Teddy',   names: ['Gizmo', 'Noodle'],      trait: 'Easygoing',            excite: 0.7, ham: true },
  // Turtles. pace is how fast they walk, carried is your speed holding one, nerve is how easily they hide. Rules in turtles.js.
  slider:   { breed: 'Slider',     names: ['Zippy', 'Kiwi'],    trait: 'Fast, for a turtle', excite: 1, shell: true, pace: 1.4, carried: 0.65, nerve: 1 },
  box:      { breed: 'Box turtle', names: ['Acorn', 'Clover'],  trait: 'Very shy',           excite: 1, shell: true, pace: 1, carried: 0.65, nerve: 1.6 },
  tortoise: { breed: 'Tortoise',   names: ['Rocky', 'Gus'],   trait: 'Heavy and unbothered', excite: 0.8, shell: true, pace: 0.8, carried: 0.48, nerve: 0.6 },
  // Birds. jumpy is how much somebody running past upsets them. Rules in birds.js.
  parrot:    { breed: 'Parrot',    names: ['Rio', 'Mambo'],  trait: 'Rare, loud squawks', excite: 0.75, bird: true, jumpy: 0.3 },
  cockatiel: { breed: 'Cockatiel', names: ['Peep', 'Kazoo'], trait: 'Startles easily',        excite: 1.3, bird: true, jumpy: 1 },
  canary:    { breed: 'Canary',    names: ['Lemon', 'Clem'], trait: 'Its song calms others',  excite: 0.9, bird: true, jumpy: 0.6 },
};

/* ---------- Grooming and vet steps ----------
   hand: a player holds "use" for this many seconds. auto: the machine does it alone. */
const STEPS = {
  surgery: { at: 'surgery', label: 'Surgery', verb: 'operate', hand: 5, points: 65, done: 'Surgery complete' },
  bath: { at: 'tub',   label: 'Bath',    verb: 'wash',    hand: 3.2, points: 30, done: 'Squeaky clean' },
  dry:  { at: 'dryer', label: 'Dry',     auto: 6,         points: 20, done: 'Dry' },
  trim: { at: 'trim',  label: 'Trim',    verb: 'trim',    hand: 3.2, points: 35, done: 'Looking sharp' },
  exam: { at: 'exam',  label: 'Checkup', verb: 'examine', hand: 2.6, points: 25, done: 'Checked' },
  xray: { at: 'xray',  label: 'X-ray',   auto: 5,         points: 25, done: 'X-ray clear' },
  heat: { at: 'lamp',  label: 'Heat lamp', auto: 14,      points: 35, done: 'Toasty warm' },
  med:  { at: 'exam',  label: 'Medicine', points: 45, done: 'All better' },
  cone: { at: 'exam',  label: 'Cone',     points: 40, done: 'Coned!' },
};
const ITEMS = { bowl: 'food bowl', pill: 'pills', shot: 'shot', wrap: 'bandage', cone: 'cone', mop: 'mop' };

/* ---------- Levels ----------
   Each level is set up twice. `one` is for a solo player and `two` is for a pair:
   dogs, seconds, stress (how fast dogs wind up), work (how fast you work), and scores for 1, 2 and 3 stars. */
const board = (id, at, alt = 0) => ({ id, at, alt, plan: [] });
const care = (id, at, plan, alt = 0) => ({ id, at, alt, plan: plan.split(' ') });
const urgent = (id, at, plan, alt = 0) => ({ id, at, alt, plan: plan.split(' '), urgent: true });
const LEVELS = [
  { wing: 'Boarding', name: 'First check-in', layout: 'boarding', blurb: 'A quiet shift to learn the ropes.',
    tips: ['Press {leash} by a dog to leash it, then walk it into a kennel and press {leash} again.', 'Step out, then <b>hold {use}</b> at the gate to latch it. A gate you only close will not stay shut.', 'Bring each dog back to the front door when its owner arrives.'],
    one: { seconds: 125, stress: 0.85, work: 1.15, dogs: [board('beagle', 0), board('corgi', 10)], pickups: [78, 92], stars: [250, 425, 575] },
    two: { seconds: 125, stress: 1, work: 1, dogs: [board('beagle', 0), board('corgi', 5), board('husky', 10)], pickups: [74, 82, 90], stars: [375, 650, 850] } },
  { wing: 'Boarding', name: 'Full house', layout: 'boarding', blurb: 'Three big personalities. One hallway.',
    tips: ['<b>FOOD:</b> take a bowl from the counter and press {use} at the glowing gate.', '<b>PLAY:</b> walk the dog to the yard. It also melts stress away.', 'A full stress bar means <b>zoomies</b>. Throw a treat with {treat}, then leash the dog while it eats.'],
    one: { seconds: 180, stress: 1, work: 1.15, dogs: [board('husky', 0), board('dachshund', 7), board('terrier', 15)], pickups: [120, 133, 146], stars: [375, 650, 850] },
    two: { seconds: 180, stress: 1.15, work: 1, dogs: [board('husky', 0), board('dachshund', 4), board('shepherd', 9), board('corgi', 16)], pickups: [115, 125, 135, 145], stars: [525, 925, 1200] } },
  { wing: 'Boarding', name: 'Howl night', layout: 'boarding', night: true, blurb: 'More dogs than hands.',
    tips: ['Zoomies spread, so keep excited dogs away from calm ones.', 'Burning off zoomies slows stress gain. Bring dogs back inside before they get restless.', 'Two players can corner a zooming dog without a treat.'],
    one: { seconds: 200, stress: 1, work: 1.15, dogs: [board('husky', 0), board('corgi', 8), board('terrier', 18), board('beagle', 30)], pickups: [125, 140, 153, 166], stars: [500, 850, 1125] },
    two: { seconds: 200, stress: 1.2, work: 1, dogs: [board('husky', 0), board('terrier', 4), board('beagle', 9), board('corgi', 16), board('husky', 24, 1), board('terrier', 34, 1)], pickups: [115, 126, 137, 148, 159, 168], stars: [775, 1325, 1725] } },
  { wing: 'Grooming', name: 'Bath day', layout: 'salon', blurb: 'Muddy paws in, clean paws out.',
    tips: ['Walk a muddy dog up to a tub and press {leash} to pop it in.', '<b>Hold {use}</b> to scrub. Two players scrub twice as fast.', 'Then the dryer, which runs by itself. Wet dogs drip, wind up fast and love to bolt.'],
    one: { seconds: 150, stress: 0.9, work: 1.15, dogs: [care('beagle', 0, 'bath dry'), care('corgi', 24, 'bath dry'), care('terrier', 52, 'bath dry')], stars: [350, 575, 775] },
    two: { seconds: 150, stress: 1.1, work: 1, dogs: [care('beagle', 0, 'bath dry'), care('corgi', 9, 'bath dry'), care('terrier', 24, 'bath dry'), care('husky', 40, 'bath dry'), care('poodle', 58, 'bath dry')], stars: [450, 775, 1050] } },
  { wing: 'Grooming', name: 'The full fluff', layout: 'salon', blurb: 'Wash, dry and style.',
    tips: ['After drying, take the dog to the grooming table and <b>hold {use}</b> to trim.', 'Dogs left on a table get nervous. Toss a treat to settle them.', 'Park waiting dogs in the kennels downstairs of the hallway.'],
    one: { seconds: 180, stress: 1, work: 1.15, dogs: [care('poodle', 0, 'bath dry trim'), care('dachshund', 25, 'bath dry trim'), care('beagle', 55, 'bath dry'), care('shepherd', 80, 'trim')], stars: [475, 800, 1050] },
    two: { seconds: 180, stress: 1.15, work: 1, dogs: [care('poodle', 0, 'bath dry trim'), care('dachshund', 8, 'bath dry trim'), care('shepherd', 24, 'bath dry trim'), care('beagle', 42, 'bath dry'), care('corgi', 60, 'bath dry trim'), care('poodle', 80, 'trim', 1)], stars: [675, 1150, 1525] } },
  { wing: 'Grooming', name: 'Muddy Monday', layout: 'salon', rain: true, blurb: 'It rained all weekend.',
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
  { wing: 'Vet office', name: 'Full moon', layout: 'full', night: true, blurb: 'Baths, bandages and boarding, all at once.',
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
// Wing 4: Emergency ER
LEVELS.push(
  { wing: 'Emergency', name: 'Triage night', layout: 'er', callTime: 18,
    blurb: 'Urgent walk-ins, a pass-through pharmacy, and a mop.',
    tips: ['<b>ER!</b> patients start stressed and pay a <b>+60 Triage Bonus</b> if sent home quickly.',
      'Use the <b>pass-through counter</b> on the pharmacy wall to hand supplies into the hall without opening the door.',
      'Grab the <b>mop</b> by the yard gate to wipe up slippery puddles. <b>Cones</b> quiet barking dogs too!'],
    one: { seconds: 190, stress: 1.0, work: 1.15, dogs: [
      urgent('dachshund', 0, 'exam xray med'), care('golden', 16, 'bath dry'), urgent('shepherd', 36, 'surgery cone'),
      care('poodle', 62, 'bath dry exam med'), board('chihuahua', 88, 1)], pickups: [152], stars: [625, 1050, 1400] },
    two: { seconds: 180, stress: 1.15, work: 1, dogs: [
      urgent('dachshund', 0, 'exam med'), care('golden', 6, 'bath dry'), urgent('shepherd', 18, 'surgery cone'),
      care('poodle', 34, 'bath dry exam med'), urgent('terrier', 54, 'exam xray med'),
      board('golden', 72, 1)], pickups: [142], stars: [825, 1375, 1800] } },
  { wing: 'Emergency', name: 'Stormy shift', layout: 'er', rain: true, mailman: true, callTime: 16,
    blurb: 'Rainy yard, heavy patients, and a mailman on the beat.',
    tips: ['<b>Rain:</b> dogs get wet in the yard and track puddles indoors. Mop them up or run the dryer.',
      '<b>Mailman:</b> when the bell rings, loose dogs in the hallway get rattled — tuck them in a room!',
      '<b>Great Danes</b> are heavy on leash; two players team-work their stations twice as fast.'],
    one: { seconds: 205, stress: 1.0, work: 1.15, dogs: [
      care('dane', 0, 'exam xray med'), board('golden', 14), urgent('chihuahua', 30, 'exam cone'),
      care('poodle', 54, 'bath dry cone'), urgent('beagle', 84, 'exam med')], pickups: [158], stars: [650, 1100, 1450] },
    two: { seconds: 190, stress: 1.15, work: 1, dogs: [
      care('dane', 0, 'exam xray med'), urgent('chihuahua', 8, 'exam cone'), board('golden', 16),
      care('poodle', 30, 'bath dry cone'), urgent('dane', 50, 'exam med', 1),
      care('husky', 74, 'bath dry exam cone')], pickups: [145], stars: [850, 1425, 1875] } },
  { wing: 'Emergency', name: 'Code Zoomies', layout: 'er', mailman: true, open: true, callTime: 14,
    blurb: 'All hands on deck. Every breed, every crisis.',
    tips: ['<b>Golden Retrievers</b> calm nearby dogs — park one near a stressed neighbor.',
      'Put a <b>cone</b> on any barking Beagle (even if its ticket does not ask for one) to silence it.',
      'Keep the hallway clear when the mailman passes!'],
    one: { seconds: 220, stress: 1.05, work: 1.15, dogs: [
      urgent('dane', 0, 'exam xray cone'), care('dachshund', 16, 'bath dry exam med'), urgent('shepherd', 38, 'exam med'),
      care('golden', 60, 'bath dry'), urgent('husky', 86, 'exam xray med'), board('chihuahua', 108)], pickups: [176], stars: [775, 1300, 1700] },
    two: { seconds: 205, stress: 1.2, work: 1, dogs: [
      urgent('dane', 0, 'exam xray cone'), urgent('dachshund', 6, 'exam med'), care('shepherd', 14, 'bath dry'),
      urgent('beagle', 28, 'exam cone'), care('poodle', 46, 'bath dry exam med'),
      urgent('husky', 68, 'exam xray med'), care('golden', 92, 'exam cone', 1)], stars: [1000, 1650, 2150] } }
);
// Wing 5: Exotics. Cats so far. Shelves are [x, y]: against a back wall, in the hall, or in a lower room.
LAYOUTS.cattery = {
  sign: 'CATS & CO', awning: '#7a4fa3', binX: 310,
  rooms: [{ x: 0, w: 310, top: true, kind: 'exam' }, { x: 310, w: 310, top: true, kind: 'salon' },
    { x: 0, w: 205, top: false, kind: 'pharmacy' }, kennel(205, false), kennel(410, false)],
  stations: [['exam', 108], ['exam', 218], ['trim', 420]], supplies: LAYOUTS.vet.supplies,
  shelves: [[34, 34], [582, 34], [556, 208], [586, 560]],
};
LEVELS.push({ wing: 'Exotics', name: 'Cat people', layout: 'cattery', blurb: 'New patients. New rules. Mind the claws.',
  tips: ['Cats do not wear leashes. <b>Walk</b> up and press {leash} to <b>pick one up</b>. It fills your hands.',
    '<b>Running</b> at a cat, or bringing a dog close, makes it bolt. Any shut door keeps a cat in.',
    'Cat on a high shelf? Throw a treat with {treat}, <b>step away</b>, then pick it up while it eats.'],
  one: { seconds: 190, stress: 1, work: 1.15, dogs: [
    care('tabby', 0, 'exam med'), board('siamese', 20), board('beagle', 46), care('tuxedo', 76, 'exam trim')],
    pickups: [132, 146], stars: [450, 775, 1025] },
  two: { seconds: 180, stress: 1.15, work: 1, dogs: [
    care('tabby', 0, 'exam med'), board('siamese', 7), board('beagle', 20), care('tuxedo', 36, 'exam trim'),
    care('corgi', 56, 'exam med'), care('tabby', 76, 'trim', 1)], pickups: [126, 140], stars: [675, 1125, 1475] } });
// Tanks stand along the back wall of a top room, given by x.
LAYOUTS.burrow = {
  sign: 'POCKET PETS', awning: '#7a4fa3', binX: 310,
  rooms: [{ x: 0, w: 310, top: true, kind: 'exam' }, { x: 310, w: 310, top: true, kind: 'tanks' },
    { x: 0, w: 205, top: false, kind: 'pharmacy' }, kennel(205, false), kennel(410, false)],
  stations: [['exam', 88], ['exam', 218]], supplies: LAYOUTS.vet.supplies,
  tanks: [352, 430, 508, 580],
};
LEVELS.push({ wing: 'Exotics', name: 'Pocket pets', layout: 'burrow', open: true, blurb: 'Small patients. Smaller gaps under the gates.',
  tips: ['Press {leash} to <b>scoop up</b> a hamster. You can carry something else too, but you cannot run.',
    'Gates will not stop them. Pop them in a <b>tank</b>, then press {use} to put the <b>lid on</b>.',
    'One on the loose? <b>Stand in its way</b> or throw a treat with {treat}, then scoop it up.'],
  one: { seconds: 195, stress: 1, work: 1.15, dogs: [
    care('teddy', 0, 'exam med'), board('syrian', 14), board('terrier', 38), board('dwarf', 60), care('syrian', 88, 'exam med', 1)],
    pickups: [126, 138, 150], stars: [550, 925, 1225] },
  two: { seconds: 180, stress: 1.15, work: 1, dogs: [
    care('teddy', 0, 'exam med'), board('syrian', 5), board('terrier', 16), board('dwarf', 28), care('syrian', 44, 'exam med', 1),
    care('corgi', 64, 'exam med')], pickups: [116, 128, 140], stars: [700, 1175, 1550] } });
LAYOUTS.terrarium = {
  sign: 'SHELL STATION', awning: '#7a4fa3', binX: 310,
  rooms: [{ x: 0, w: 310, top: true, kind: 'exam' }, { x: 310, w: 310, top: true, kind: 'warm' },
    { x: 0, w: 205, top: false, kind: 'pharmacy' }, kennel(205, false), kennel(410, false)],
  stations: [['exam', 88], ['exam', 218], ['lamp', 390], ['lamp', 540]], supplies: LAYOUTS.vet.supplies,
};
LEVELS.push({ wing: 'Exotics', name: 'Slow and steady', layout: 'terrarium', open: true, blurb: 'Nobody here is in a hurry. Except you.',
  tips: ['Press {leash} to <b>carry</b> a turtle. It is slow and fills your hands. Or throw a treat with {treat} and it <b>walks there by itself</b>.',
    'The <b>heat lamp</b> is slow but needs nobody. Start it early and use the time.',
    '<b>Running</b> past a turtle, or a dog nearby, makes it <b>hide</b>, and work on it stops. Wait beside it or give a treat.'],
  one: { seconds: 205, stress: 1, work: 1.15, dogs: [
    care('slider', 0, 'heat'), care('box', 10, 'exam med'), board('corgi', 32), care('tortoise', 52, 'heat exam'), care('slider', 82, 'heat exam med', 1)],
    pickups: [140], stars: [550, 950, 1250] },
  two: { seconds: 190, stress: 1.15, work: 1, dogs: [
    care('slider', 0, 'heat'), care('box', 4, 'exam med'), board('corgi', 16), care('tortoise', 28, 'heat exam'), care('box', 46, 'heat exam med', 1),
    care('beagle', 62, 'exam med'), care('slider', 78, 'heat exam', 1)], pickups: [132], stars: [775, 1275, 1700] } });
// Cages stand along the back wall of a top room, given by x. Perches are poles against the walls, and the last two are in the yard.
LAYOUTS.aviary = {
  sign: 'THE BIRDHOUSE', awning: '#7a4fa3', binX: 310,
  rooms: [{ x: 0, w: 310, top: true, kind: 'exam' }, { x: 310, w: 310, top: true, kind: 'cages' },
    { x: 0, w: 205, top: false, kind: 'pharmacy' }, kennel(205, false), kennel(410, false)],
  stations: [['exam', 88], ['trim', 218]], supplies: LAYOUTS.vet.supplies,
  cages: [356, 432, 508, 580], perches: [[250, 199], [565, 199], [205, 401], [410, 401], [18, 140], [690, 20], [942, 330]],
};
LEVELS.push({ wing: 'Exotics', name: 'Bird song', layout: 'aviary', open: true, blurb: 'Everyone gets a say. Loudly.',
  tips: ['Press {leash} and a bird rides <b>on your shoulder</b>, with both hands free. <b>Run or slip</b> and it flies off.',
    'One up on a perch? Stand under it, press {treat} and <b>hold still</b>. Shut the yard gate or it may go outside.',
    'A squawk upsets <b>everybody</b>. Pop birds in a <b>cage</b> and press {use} to <b>cover</b> it. Uncover it to feed or treat it.'],
  one: { seconds: 200, stress: 1, work: 1.15, dogs: [
    care('cockatiel', 0, 'exam trim'), board('canary', 12), board('beagle', 32), board('parrot', 54), care('cockatiel', 84, 'exam med', 1)],
    pickups: [128, 140, 152], stars: [400, 700, 925] },
  two: { seconds: 185, stress: 1.15, work: 1, dogs: [
    care('cockatiel', 0, 'exam trim'), board('canary', 5), board('beagle', 16), board('parrot', 28), care('cockatiel', 44, 'exam med', 1),
    care('corgi', 62, 'exam med'), care('parrot', 80, 'trim', 1)], pickups: [116, 128, 140], stars: [575, 1000, 1325] } });
// Seconds allowed for an optional call. Keep the first shift of each wing quiet.
for (const [i, seconds] of [[1,21],[2,16],[4,21],[5,17],[7,20],[8,16],[9,14]]) LEVELS[i].callTime = seconds;
