'use strict';

/* ---------- HUD and menus ---------- */
const hud = document.getElementById('hud'), overlay = document.getElementById('overlay'), panel = document.getElementById('panel');
const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${d}</svg>`;
const ICONS = {
  food: svg('<ellipse cx="12" cy="10" rx="8" ry="4.5" fill="#7f4a25"/><path d="M2 11h20l-3 8H5z" fill="#3f6d9e"/>'),
  play: svg('<circle cx="12" cy="12" r="9" fill="#d9566b"/><path d="M4 8c6 1 10 6 9 13" stroke="#fff" stroke-width="2.5" fill="none"/>'),
  home: svg('<path d="M12 2 1 12h3v9h16v-9h3z" fill="#a8713f"/><path d="M9.5 21v-7h5v7z" fill="#fffaf0"/>'),
  leash: svg('<circle cx="8" cy="8" r="5" fill="none" stroke="#3f6d9e" stroke-width="3"/><path d="M12 12c5 1 1 7 9 8" fill="none" stroke="#3f6d9e" stroke-width="3" stroke-linecap="round"/>'),
  zoom: svg('<path d="M14 1 4 14h7l-2 9 11-14h-7z" fill="#ef4b4b"/>'),
  ok: svg('<path d="M12 21C-3 11 5 1 12 7c7-6 15 4 0 14z" fill="#e0637c"/>'),
  away: svg('<circle cx="12" cy="12" r="9" fill="none" stroke="#8a7a66" stroke-width="3"/><path d="M12 7v5l4 2" fill="none" stroke="#8a7a66" stroke-width="3" stroke-linecap="round"/>'),
};
hud.innerHTML = '<div id="tickets">' + BREEDS.map((b, i) =>
  `<div class="ticket"><div class="bar"><i></i></div>
   <div class="who"><img src="${DOG_FACES[i]}" alt=""><div><b class="name">${b.name}</b><div class="trait">${b.trait}</div></div></div>
   <div class="tab"><span class="icon"></span><span class="status"></span></div></div>`).join('') +
  `</div><div id="banners"><div class="banner" id="score"></div><div class="banner" id="clock"></div></div>
   <div id="faces">${PLAYER_FACES.map((f, i) => `<div class="face p${i + 1}"><img src="${f}" alt=""><b>P${i + 1}</b></div>`).join('')}</div>`;
const faces = [...hud.querySelectorAll('.face')], icons = [...hud.querySelectorAll('.icon')];
const clockEl = document.getElementById('clock'), scoreEl = document.getElementById('score');
const bars = [...hud.querySelectorAll('.bar i')], statuses = [...hud.querySelectorAll('.status')], tickets = [...hud.querySelectorAll('.ticket')];

function statusOf(d) {
  if (d.state === 'away') return 'Not here yet';
  if (d.state === 'home') return 'Went home';
  if (d.state === 'zoom') return 'ZOOMIES!';
  if (d.wanted) return 'Owner is here';
  if (d.state === 'waiting') return 'Needs a kennel';
  if (d.need) return d.need === 'food' ? 'Hungry' : 'Wants the yard';
  if (d.stress >= TUNE.bowAt) return 'About to launch!';
  if (d.stress >= TUNE.wiggleAt) return 'Wiggling';
  if (d.state === 'free' && region(d) === 'hall') return 'Loose in the hallway';
  return d.calm ? 'Calm for the day' : 'Content';
}
function iconOf(d) {
  if (d.state === 'away') return 'away';
  if (d.state === 'home') return 'ok';
  if (d.state === 'zoom' || (!d.need && !d.wanted && d.stress >= TUNE.wiggleAt)) return 'zoom';
  if (d.wanted) return 'home';
  if (d.state === 'waiting' || (!d.need && d.state === 'free' && region(d) === 'hall')) return 'leash';
  return d.need || 'ok';
}
function drawHud() {
  faces[1].hidden = G.players.length < 2;
  document.body.classList.toggle('in-menu', mode === 'menu');
  const left = Math.max(0, Math.ceil(TUNE.shiftSeconds - G.t));
  clockEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  clockEl.classList.toggle('late', left <= 30);
  scoreEl.textContent = `Score: ${G.score}`;
  G.dogs.forEach((d, i) => {
    bars[i].style.width = `${d.stress}%`; bars[i].style.background = stressColor(d.stress);
    statuses[i].textContent = statusOf(d);
    const icon = iconOf(d);
    if (icons[i].dataset.kind !== icon) { icons[i].dataset.kind = icon; icons[i].innerHTML = ICONS[icon]; }
    tickets[i].className = `ticket ${d.state === 'zoom' ? 'alarm' : d.wanted && d.state !== 'home' ? 'wanted' : ''} ${d.state === 'away' || d.state === 'home' ? 'idle' : ''}`;
  });
}
const startButtons = '<button data-n="1">1 player</button><button data-n="2">2 players</button>';
// The menu backdrop: three dogs playing in the closed yard.
function attract() {
  newGame(1); mode = 'menu';
  DOORS[GATE].state = 'closed';
  G.dogs.forEach((d, i) => Object.assign(d, { state: 'free', x: 720 + i * 80, y: 180 + i * 110, stress: 0 }));
}
function showMenu() {
  attract();
  panel.innerHTML = `<h1>Zoomies ER</h1>
    <p>Three dogs, one shift. Keep them calm until their owners come back.</p>
    <ul>
      <li>Leash each dog at the front door, walk it into a kennel, then unleash it.</li>
      <li>Step out and <b>hold</b> use to close and latch. An unlatched door won't stay shut.</li>
      <li><b>FOOD:</b> grab a bowl from the bin and use it at the kennel door. <b>PLAY:</b> walk the dog to the yard.</li>
      <li>A full stress bar means zoomies, and they spread. Throw a treat, then leash the dog while it eats, or have two players corner it.</li>
      <li>Zoomies burned off in the yard leave that dog calm for the day.</li>
      <li><b>HOME:</b> bring the dog back to the front door.</li>
    </ul>${startButtons}`;
  overlay.hidden = false;
}
function endGame() {
  mode = 'over';
  const missed = G.dogs.filter(d => d.state !== 'home').length, s = G.stats;
  G.score -= missed * 50;
  panel.innerHTML = `<h1>${missed ? 'Shift over' : 'Everyone went home'}</h1>
    <p>Final score: <b>${G.score}</b>${missed ? ` (${missed} not picked up, -${missed * 50})` : ''}</p>
    <ul><li>Dogs sent home: ${s.home} of 3</li><li>Escapes: ${s.escapes}</li><li>Zoomies: ${s.zoomies}</li>
    <li>Most dogs zooming at once: ${s.bestChain}</li><li>Caught mid-zoom: ${s.caught}</li>
    <li>Burned off in the yard: ${s.yardBurns}</li></ul>${startButtons}`;
  overlay.hidden = false;
}
function togglePause(force) {
  if (mode === 'play') {
    mode = 'paused'; releaseAll();
    panel.innerHTML = '<h1>Paused</h1><p>Press P to carry on.</p><button data-resume>Resume</button>';
    overlay.hidden = false;
  } else if (mode === 'paused' && !force) { mode = 'play'; overlay.hidden = true; }
}
panel.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  b.blur();
  if (b.dataset.n) newGame(+b.dataset.n); else togglePause();
});

/* ---------- Input ---------- */
const KEYS = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', use: 'KeyE', leash: 'KeyQ', treat: 'KeyF' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', use: 'Period', leash: 'Comma', treat: 'Slash' },
];
const held = new Set();
function readMoves() {
  G.players.forEach((p, i) => {
    const k = KEYS[i];
    p.dx = held.has(k.right) - held.has(k.left); p.dy = held.has(k.down) - held.has(k.up);
  });
}
function releaseAll() { held.clear(); if (G) for (const p of G.players) { p.hold = null; p.dx = p.dy = 0; } }
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyP' && !e.repeat) return togglePause();
  if (mode !== 'play') return;
  KEYS.slice(0, playerCount).forEach((k, i) => {
    if (!Object.values(k).includes(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    const p = G.players[i];
    if (e.code === k.use) pressUse(p);
    if (e.code === k.leash) pressLeash(p);
    if (e.code === k.treat) pressTreat(p);
  });
});
addEventListener('keyup', e => {
  held.delete(e.code);
  if (mode === 'play') KEYS.slice(0, playerCount).forEach((k, i) => { if (e.code === k.use) releaseUse(G.players[i]); });
});
addEventListener('blur', () => togglePause(true));

/* ---------- Main loop: fixed 60 Hz steps ---------- */
const STEP = 1 / 60;
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = (now - last) / 1000;
  acc = Math.min(acc + dt, 0.1); last = now;
  while (acc >= STEP) {
    acc -= STEP;
    if (mode === 'play') { readMoves(); update(STEP); }
    else if (mode === 'menu') for (const d of G.dogs) updateFree(d, STEP);
  }
  draw(dt); drawHud();
  requestAnimationFrame(frame);
}
showMenu();
requestAnimationFrame(frame);