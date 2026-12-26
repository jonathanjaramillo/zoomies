'use strict';

/* ---------- HUD and menus ---------- */
const hud = document.getElementById('hud'), overlay = document.getElementById('overlay'), panel = document.getElementById('panel');
hud.innerHTML = '<div id="tickets"></div><div id="score" class="badge"></div><div id="clock" class="badge"></div><div id="netBadge" hidden></div>';
const clockEl = document.getElementById('clock'), scoreEl = document.getElementById('score'), ticketsEl = document.getElementById('tickets'), netBadge = document.getElementById('netBadge');
let ticketsFor = null, tickets = [], bars = [], statuses = [], chips = [];
function buildTickets() {
  ticketsFor = G;
  ticketsEl.className = G.dogs.length > 4 ? 'many' : '';
  ticketsEl.innerHTML = G.dogs.map(d => `<div class="ticket" data-dog="${d.id}"><div class="who"><b class="name">${d.name}</b> <span class="trait">${d.breed}</span>${d.urgent ? '<span class="er-tag">ER!</span>' : ''}</div>` +
    (d.plan.length ? `<div class="steps">${d.plan.map(k => `<span>${STEPS[k].label}</span>`).join('')}</div>` : `<div class="trait">${d.trait}</div>`) +
    '<div class="bar"><i></i></div><div class="status"></div><div class="priority"></div></div>').join('');
  tickets = [...ticketsEl.children];
  bars = tickets.map(t => t.querySelector('.bar i')); statuses = tickets.map(t => t.querySelector('.status')); chips = tickets.map(t => [...t.querySelectorAll('.steps span')]);
}

function statusOf(d) {
  if (d.state === 'away') return `Arrives in ${Math.ceil(d.arriveAt-G.t)}s`;
  if (d.state === 'home') return 'Went home';
  if (d.state === 'zoom') return 'ZOOMIES!';
  const cat = d.cat && catStatus(d);
  if (cat) return cat;
  const ham = d.ham && hamStatus(d);
  if (ham) return ham;
  const turtle = d.shell && turtleStatus(d);
  if (turtle) return turtle;
  const bird = d.bird && birdStatus(d);
  if (bird) return bird;
  if (d.resist > 0) return 'Stubborn! Treat or wait';
  if (d.dig > 0) return 'Digging! Leash now';
  if (d.state === 'free' && d.outside >= (G.perks.fence ? 18 : 10)) return 'Bring inside!';
  if (d.diagnosis) return d.diagnosis + ' → Surgery';
  if (d.wanted) return d.state === 'station' ? 'All done! Owner is here' : 'Owner waiting at front door';
  const key = nextStep(d);
  if (d.state === 'station') {
    if (key === 'med' && d.station.kind === 'exam') return `Needs ${d.med === 'pill' ? '' : 'a '}${ITEMS[d.med]}`;
    if (key === 'cone' && d.station.kind === 'exam') return 'Needs a cone';
    if (key && STEPS[key].at === d.station.kind) return STEPS[key].auto ? (key === 'dry' ? 'Drying...' : 'Scanning...') : d.prog ? 'Hold still...' : 'Ready for you';
    return key ? `Done here. Next: ${STEPS[key].label}` : 'All done!'; // the owner is on the way
  }
  if (d.state === 'waiting') return key ? `Here for: ${STEPS[key].label}` : 'Needs a kennel';
  if (d.need) return d.need === 'food' ? 'Hungry' : 'Wants the yard';
  if (d.stress >= TUNE.bowAt) return 'Play bow! About to launch';
  if (d.stress >= TUNE.wiggleAt) return 'Wiggling';
  if (d.state === 'free' && region(d) === 'hall') return 'Loose in the hallway';
  if (key) return d.wet ? 'Dripping wet!' : `Next: ${STEPS[key].label}`;
  return d.calm ? 'Calmer after play' : 'Content';
}
function drawHud() {
  document.body.classList.toggle('in-menu', mode === 'menu');
  if (ticketsFor !== G || G.dogs.some((d,i) => chips[i].length !== d.plan.length)) buildTickets();
  const left = Math.max(0, Math.ceil(G.seconds - G.t));
  clockEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  clockEl.classList.toggle('late', left <= 30);
  scoreEl.textContent = `Score ${G.score}`;
  netBadge.hidden = !netCoop.isOnline;
  if (netCoop.isOnline) {
    const tag = netCoop.role === 'host' ? 'Online · P1 Host' : 'Online · P2';
    const ms = netCoop.pingMs != null ? ` (${netCoop.pingMs}ms)` : '';
    netBadge.textContent = tag + ms;
  }
  G.dogs.forEach((d, i) => {
    bars[i].style.width = `${d.stress}%`; bars[i].style.background = stressColor(d.stress);
    statuses[i].textContent = statusOf(d);
    tickets[i].className = `ticket ${d.state === 'zoom' ? 'alarm' : d.wanted && d.state !== 'home' ? 'wanted' : ''} ${d.state === 'away' ? 'idle' : d.state === 'home' ? 'gone' : ''}`;
    const call = G.call?.dog === d ? G.call : null;
    const flag = tickets[i].lastElementChild;
    const message = call ? `★ ${call.label} · ${Math.ceil(call.until-G.t)}s` : '';
    if (flag.textContent !== message) flag.textContent = message;
    tickets[i].classList.toggle('called', !!call);
    chips[i].forEach((c, k) => { c.className = k < d.step ? 'did' : k === d.step ? 'now' : ''; });
  });
}

/* ---------- Progress: best score and stars per level, kept apart for one and two players ---------- */
const SAVE = 'zoomies-er-progress';
let progress = { 1: {}, 2: {} };
try { const p = JSON.parse(localStorage.getItem(SAVE)); if (p && p[1] && p[2]) progress = p; } catch { /* private window: play on without saving */ }
const best = (n, i) => progress[n][i] || { score: 0, stars: 0 };
function record(n, i, score, stars) {
  const b = best(n, i), record = score > b.score;
  progress[n][i] = { score: Math.max(score, b.score), stars: Math.max(stars, b.stars) };
  try { localStorage.setItem(SAVE, JSON.stringify(progress)); } catch { /* same */ }
  return record && b.score > 0;
}
// The first level of each wing is always open. The rest need a star on the one before.
const isOpen = (n, i) => LEVELS[i].open || LEVELS[i].wing !== LEVELS[levelBefore(i)]?.wing || best(n, levelBefore(i)).stars > 0;
const starRow = (n, extra = '') => `<span class="stars ${extra}" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
// The menu backdrop: three dogs posing in the closed yard.
function attract() {
  // The levels change, the welcoming party does not.
  const home = LEVELS[1], { one } = home;
  home.one = { ...one, dogs: [board('husky', 0), board('dachshund', 7), board('terrier', 15)] };
  newGame(1, 1); mode = 'menu';
  home.one = one;
  DOORS[GATE].state = 'closed';
  G.dogs.forEach((d, i) => Object.assign(d, { state: 'free', x: 754 + i * 46, y: [282, 305, 289][i], stress: 0 }));
}
function showMenu() {
  if (netCoop.role !== 'off') netCoop.disconnect(true);
  attract();
  panel.innerHTML = `<div class="cover">
    <div class="paws" aria-hidden="true"><svg viewBox="0 0 100 80" width="64" fill="currentColor"><ellipse cx="50" cy="57" rx="28" ry="21"/><ellipse cx="14" cy="33" rx="10" ry="14" transform="rotate(-28 14 33)"/><ellipse cx="36" cy="16" rx="10" ry="14"/><ellipse cx="64" cy="16" rx="10" ry="14"/><ellipse cx="86" cy="33" rx="10" ry="14" transform="rotate(28 86 33)"/></svg></div>
    <h1>Zoomies <em>ER</em></h1>
    <p>Board them. Bathe them. Patch them up.<br>Just don't let them get the zoomies!</p>
    <button data-solo>Play solo</button><button data-online class="online-btn">Online co-op</button><button data-guide>How to play</button></div>`;
  overlay.hidden = false;
}
function avatarSvg(a) {
  const top = a.style === 'bun' ? `<circle cx="24" cy="7" r="6" fill="${a.hair}"/>`
    : a.style === 'cap' ? `<path d="M11 19a13 11 0 0 1 26 0z" fill="${a.shirt}"/><rect x="14" y="16" width="22" height="4" rx="2" fill="${a.shirt}"/>`
    : a.style === 'beanie' ? `<path d="M11 20a13 12 0 0 1 26 0z" fill="${a.shirt}"/><rect x="10" y="17" width="28" height="4" rx="2" fill="#fffaf0"/><circle cx="24" cy="7" r="4.5" fill="#fffaf0"/>`
    : a.style === 'curly' ? `<circle cx="13" cy="14" r="6" fill="${a.hair}"/><circle cx="24" cy="10" r="7" fill="${a.hair}"/><circle cx="35" cy="14" r="6" fill="${a.hair}"/>`
    : a.style === 'bob' ? `<rect x="10" y="15" width="7" height="17" rx="3.5" fill="${a.hair}"/><rect x="31" y="15" width="7" height="17" rx="3.5" fill="${a.hair}"/>`
    : `<rect x="11" y="15" width="26" height="4.5" rx="2" fill="${a.shirt}"/><polygon points="18,15 21,7 24,15" fill="${a.hair}"/><polygon points="24,15 27,7 30,15" fill="${a.hair}"/>`;
  return `<svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true">
    <path d="M9 48c1-10 7-15 15-15s14 5 15 15z" fill="${a.shirt}"/>
    <circle cx="24" cy="23" r="12" fill="${a.hair}"/>
    ${top}
    <circle cx="24" cy="24" r="10" fill="${a.skin}"/>
    <circle cx="20.5" cy="23.5" r="1.4" fill="#2b2622"/><circle cx="27.5" cy="23.5" r="1.4" fill="#2b2622"/>
    <path d="M21 28q3 2.5 6 0" fill="none" stroke="#2b2622" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`;
}
function avatarPicker(label = 'Your avatar') {
  return `<div class="avatar-picker"><span class="avatar-title">${label}</span><div class="avatar-row">${AVATARS.map((a, i) =>
    `<button type="button" class="av-btn" data-avatar="${i}" aria-pressed="${i === chosenAvatar}">${avatarSvg(a)}<span>${a.name}</span></button>`
  ).join('')}</div></div>`;
}
function headcount(list) {
  const cats = list.filter(d => BREEDS[d.id].cat).length, hams = list.filter(d => BREEDS[d.id].ham).length, shells = list.filter(d => BREEDS[d.id].shell).length, birds = list.filter(d => BREEDS[d.id].bird).length, dogs = list.length - cats - hams - shells - birds;
  return [cats && `${cats} cat${cats > 1 ? 's' : ''}`, hams && `${hams} hamster${hams > 1 ? 's' : ''}`, shells && `${shells} turtle${shells > 1 ? 's' : ''}`, birds && `${birds} bird${birds > 1 ? 's' : ''}`, dogs && `${dogs} dog${dogs > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
}
const sentHome = () => G.dogs.some(d => !isDog(d)) ? 'Pets sent home' : 'Dogs sent home';
const hissLine = () => (G.stats.hisses ? `<li>Hisses and scratches: ${G.stats.hisses}</li>` : '') +
  (G.stats.dashes ? `<li>Hamster dashes: ${G.stats.dashes}, caught ${G.stats.scooped}</li>` : '') +
  (G.stats.hides ? `<li>Turtles hid: ${G.stats.hides} time${G.stats.hides > 1 ? 's' : ''}</li>` : '') +
  (G.stats.squawks || G.stats.flights ? `<li>Squawks: ${G.stats.squawks}, birds that flew off: ${G.stats.flights}</li>` : '');
function showLevels() {
  if (mode !== 'menu') attract();
  playerCount = netCoop.isOnline ? 2 : 1;
  const wings = [...new Set(LEVELS.map(l => l.wing))];
  const switcher = netCoop.isOnline
    ? `<div class="net-pill">Online · P1 Host <button data-disconnect class="mini">Disconnect</button></div>`
    : '';
  panel.innerHTML = `<div class="levels">
    <div class="levels-top"><h1>Pick a shift</h1>${switcher}</div>
    ${avatarPicker()}
    <div class="wings">${wings.map(wing => `<section data-wing="${wing}"><h2>${wing}</h2>${LEVEL_ORDER.map(i => {
      const l = LEVELS[i];
      if (l.wing !== wing) return '';
      const open = isOpen(playerCount, i), b = best(playerCount, i), cfg = playerCount === 1 ? l.one : l.two;
      return `<button class="level" data-level="${i}" ${open ? '' : 'disabled'}><b class="num">${levelNumber(i)}</b>
        <span class="info"><b>${l.name}${l.open ? " ⚡" : ""}</b><small>${open ? `${headcount(cfg.dogs)}${b.score ? ` · best ${b.score}` : ''}` : 'Earn a star above'}</small></span>${open ? starRow(b.stars) : '<span class="lock" aria-hidden="true"></span>'}</button>`;
    }).join('')}</section>`).join('')}</div>
    <button class="plain" data-back>Back</button></div>`;
  overlay.hidden = false;
}
function showOnlineLobby() {
  if (mode !== 'menu') attract();
  panel.innerHTML = `<div class="online-lobby">
    <p class="wing">Two players, two computers</p>
    <h1>Online Co-op</h1>
    <p>Two players, each on their own computer. One hosts and sends an invite code, the other joins and sends a reply code back.</p>
    ${avatarPicker()}
    <div class="online-box">
      <div class="online-row">
        <button data-rtc-host>Host Online</button>
        <button data-rtc-join class="second">Join Online</button>
      </div>
      <div id="rtcArea"></div>
    </div>
    <p id="netStatus" class="net-status"></p>
    <button class="plain" data-back>Back</button>
  </div>`;
  overlay.hidden = false;
}
function showClientWaiting(msg = 'Waiting for Host to pick a shift...') {
  panel.innerHTML = `<div class="online-lobby">
    <p class="wing">Online Co-op · Player 2</p>
    <h1>Connected!</h1>
    <p>${msg}</p>
    ${avatarPicker('Pick your avatar')}
    <p>Move with <b>WASD</b> or the <b>arrows</b>, hold <b>Shift</b> to run, and use <b>Q E F</b> or <b>Z X C</b>. Gamepads work too.</p>
    <button data-disconnect class="second">Disconnect</button>
  </div>`;
  overlay.hidden = false;
}
function syncClientOverlay() {
  if (netCoop.role !== 'client' || !netCoop.isOnline) return;
  if (mode === 'play') { overlay.hidden = true; return; }
  if (mode === 'menu') return showClientWaiting();
  if (mode === 'ready') {
    const l = LEVELS[levelIndex], c = G.cfg, tip = t => t.replace(/\{(\w+)\}/g, (_, k) => keyFor(k));
    panel.innerHTML = `<p class="wing">${l.wing} · Level ${levelNumber(levelIndex)} · Online Co-op (P2)</p><h1>${l.name}</h1><p>${l.blurb}</p>
      <ul>${l.tips.map(t => `<li>${tip(t)}</li>`).join('')}</ul>
      <p class="net-status">Waiting for Host to start the shift...</p>
      <button data-disconnect class="second">Disconnect</button>`;
    overlay.hidden = false;
  } else if (mode === 'paused') {
    panel.innerHTML = '<h1>Paused</h1><p>Press P or Resume to carry on.</p><button data-resume>Resume</button><button data-disconnect class="second">Disconnect</button>';
    overlay.hidden = false;
  } else if (mode === 'over') {
    const { missed, bonus, total, stars } = tally(), s = G.stats;
    panel.innerHTML = `<p class="wing">Level ${levelNumber(levelIndex)} · ${LEVELS[levelIndex].name} · Online Co-op</p>
      <h1>${missed ? 'Shift over' : 'Everyone went home'}</h1>${starRow(stars, 'big')}
      <p>Final score: <b>${total}</b></p>
      <ul><li>${sentHome()}: ${s.home} of ${G.dogs.length}${missed ? ` (-${missed * 50})` : ''}</li>${bonus ? `<li>Time bonus: +${bonus}</li>` : ''}
      ${s.triage ? `<li>ER triage bonuses: ${s.triage} (+${TUNE.triageBonus * s.triage})</li>` : ''}
      ${s.mopped ? `<li>Puddles mopped: ${s.mopped}</li>` : ''}
      <li>Zoomies: ${s.zoomies}${s.caught ? `, caught ${s.caught}` : ''}${s.yardBurns ? `, burned off in the yard ${s.yardBurns}` : ''}</li><li>Escapes: ${s.escapes}</li>${hissLine()}</ul>
      <p class="net-status">Waiting for Host...</p><button data-disconnect class="second">Disconnect</button>`;
    overlay.hidden = false;
  }
}
let netStatusShown = '';
netCoop.setOnStatus(info => {
  const el = document.getElementById('netStatus');
  if (el && info.msg) el.textContent = info.msg;
  if (info.status === netStatusShown) return; // ping replies repeat "connected": only a change may switch screens
  netStatusShown = info.status;
  if (info.status === 'connected') {
    if (info.role === 'host') showLevels();
    else if (info.role === 'client') showClientWaiting();
  } else if (info.status === 'disconnected') {
    mode = 'menu';
    panel.innerHTML = `<h1>Disconnected</h1><p>${info.msg || 'Your co-op partner left the session.'}</p><button data-back>Back to menu</button>`;
    overlay.hidden = false;
  }
});
const keyFor = k => `<kbd>${(padActive ? PAD_KEYS : PROMPT_KEYS)[k]}</kbd>`;
function showIntro(n, i) {
  newGame(n, i); mode = 'ready';
  if (netCoop.isOnline && netCoop.role === 'host') netCoop.pushSnapshot(true);
  const l = LEVELS[i], c = G.cfg, tip = t => t.replace(/\{(\w+)\}/g, (_, k) => keyFor(k));
  panel.innerHTML = `<p class="wing">${l.wing} · Level ${levelNumber(i)} · ${n > 1 ? 'Online co-op' : 'Solo'}</p><h1>${l.name}</h1><p>${l.blurb}</p>
    <ul>${l.tips.map(t => `<li>${tip(t)}</li>`).join('')}</ul>
    ${l.callTime ? '<p class="callTip"><b>★ Priority calls</b> · Finish the highlighted task in time for 20 points and −10 stress for every animal outside zoomies. No penalty for skipping.</p>' : ''}
    ${shiftOptions(n,l)}
    <p class="goals">${c.stars.map((g, k) => `<span>${starRow(k + 1)}${g}</span>`).join('')}</p>
    <div class="actions"><button data-start>Start shift</button><button data-levels class="second">Levels</button></div>`;
  overlay.hidden = false;
}
function guide() {
  panel.innerHTML = `<h1>How to play</h1>
    <p><b>Move</b> WASD or arrows · <b>Run</b> hold Shift<br><b>Leash</b> Q or Z · <b>Use</b> E or X · <b>Treat</b> F or C · <b>Pause</b> P<br><b>Gamepad</b> Stick or D-pad · RB run · X leash · A use · B treat · Start pause</p>
    <ul>
      <li><b>Leash</b> a dog to lead it. Press leash again to let go, or to pop it into a tub or onto a table.</li>
      <li><b>Running</b> is faster, but you slip and drop what you are carrying if you hit a puddle, a dog or the other player.</li>
      <li><b>Hold use</b> to latch a gate, scrub, trim or examine. The dryer and x-ray run by themselves.</li>
      <li><b>Boarding:</b> latch dogs in kennels, bring FOOD, and walk them to the yard to PLAY.</li>
      <li><b>Grooming, Vet &amp; ER:</b> follow each ticket. Grab the mop to clear puddles, pass supplies over the ER counter, and use cones to quiet barking dogs.</li>
      <li>A full stress bar means <b>zoomies</b>, and they spread. Throw a treat, then leash the dog while it eats, or have two players corner it.</li>
      <li><b>Cats:</b> no leash. Walk up and pick them up. Running or a nearby dog makes them bolt. One on a high shelf comes down for a treat if you step away.</li>
      <li><b>Hamsters:</b> gates do not stop them. Scoop one up, put it in a tank and put the lid on. If one makes a dash, stand in its way or drop a treat.</li>
      <li><b>Turtles:</b> slow to carry, or throw treats and let them walk. No kennel needed, but do not trip over them. Rushing makes them hide, and nothing gets done until they come out.</li>
      <li><b>Birds:</b> they ride on your shoulder, so do not run. A loose one lands up high: stand under it, offer a treat and hold still. Put them in a cage, and pull the cover over if one is about to squawk.</li>
      <li><b>HOME:</b> bring the dog to the front door. Send everyone home early for a time bonus.</li>
    </ul><button data-back>Back</button>`;
  overlay.hidden = false;
}
function endGame() {
  mode = 'over'; releaseAll();
  const { missed, bonus, total, stars } = tally(), s = G.stats, i = levelIndex, n = playerCount;
  const newBest = record(n, i, total, stars), after = levelAfter(i), next = after !== undefined && isOpen(n, after);
  const goal = G.cfg.stars[stars], care = G.dogs.some(d => d.plan.length);
  G.score = total;
  panel.innerHTML = `<p class="wing">Level ${levelNumber(i)} · ${LEVELS[i].name}</p>
    <h1>${missed ? 'Shift over' : 'Everyone went home'}</h1>${starRow(stars, 'big')}
    <p>Final score: <b>${total}</b>${newBest ? ' <b class="best">New best!</b>' : ''}${goal ? `<br>${goal - total} more for ${stars + 1} star${stars ? 's' : ''}` : ''}</p>
    <ul><li>${sentHome()}: ${s.home} of ${G.dogs.length}${missed ? ` (-${missed * 50})` : ''}</li>${bonus ? `<li>Time bonus: +${bonus}</li>` : ''}
    ${G.level.callTime ? `<li>Priority calls completed: ${s.calls} (+${20*s.calls})</li>` : ''}
    ${s.triage ? `<li>ER triage bonuses: ${s.triage} (+${TUNE.triageBonus * s.triage})</li>` : ''}
    ${s.mopped ? `<li>Puddles mopped: ${s.mopped}</li>` : ''}
    ${s.slips ? `<li>Slips: ${s.slips}</li>` : ''}
    ${care ? `<li>Grooming and vet steps done: ${s.steps}</li>` : ''}<li>Zoomies: ${s.zoomies}${s.caught ? `, caught ${s.caught}` : ''}${s.yardBurns ? `, burned off in the yard ${s.yardBurns}` : ''}</li><li>Escapes: ${s.escapes}</li>${hissLine()}</ul>
    ${next ? `<button data-level="${after}">Next level</button>` : ''}<button data-level="${i}" class="${next ? 'second' : ''}">Play again</button><button data-levels class="second">Levels</button>`;
  overlay.hidden = false;
  if (netCoop.isOnline && netCoop.role === 'host') netCoop.pushSnapshot(true);
}
function togglePause(force) {
  if (netCoop.isOnline && netCoop.role === 'client') {
    if (!force && (mode === 'play' || mode === 'paused')) netCoop.sendEvent('pause');
    return;
  }
  if (mode === 'play') {
    mode = 'paused'; releaseAll();
    panel.innerHTML = '<h1>Paused</h1><p>Press P to carry on.</p><button data-resume>Resume</button><button data-level="' + levelIndex + '" class="second">Restart</button><button data-levels class="second">Levels</button>';
    overlay.hidden = false;
    if (netCoop.isOnline) netCoop.pushSnapshot(true);
  } else if (mode === 'paused' && !force) {
    mode = 'play'; overlay.hidden = true;
    if (netCoop.isOnline) netCoop.pushSnapshot(true);
  }
}
panel.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  b.blur();
  if (b.dataset.buy) {
    const id = b.dataset.buy;
    if (!UPGRADES[id] || G.perks[id] || availableStars(playerCount)<1) return;
    G.perks[id] = true;
    progress[playerCount].upgrades = {...G.perks};
    try { localStorage.setItem(SAVE,JSON.stringify(progress)); } catch {}
    shiftChoice = panel.querySelector('#modifier').value;
    panel.querySelector('.setup').outerHTML = shiftOptions(playerCount,G.level);
    panel.querySelector('.setup details').open = true;
    return;
  }
  if (b.dataset.avatar !== undefined) {
    chosenAvatar = +b.dataset.avatar;
    try { localStorage.setItem('zoomies-er-avatar', String(chosenAvatar)); } catch {}
    panel.querySelectorAll('[data-avatar]').forEach(el => el.setAttribute('aria-pressed', el === b ? 'true' : 'false'));
    if (netCoop.isOnline && netCoop.role === 'client') netCoop.sendAvatar(chosenAvatar);
    else if (G && G.players[0]) { G.players[0].avatar = chosenAvatar; if (netCoop.isOnline) netCoop.pushSnapshot(true); }
    return;
  }
  if (b.hasAttribute('data-guide')) return guide();
  if (b.hasAttribute('data-online')) return showOnlineLobby();
  if (b.hasAttribute('data-disconnect')) { netCoop.disconnect(true); return showMenu(); }
  if (b.hasAttribute('data-rtc-host')) {
    const area = document.getElementById('rtcArea'), st = document.getElementById('netStatus');
    st.textContent = 'Creating invite code...';
    try {
      const code = await netCoop.hostWebRTC(null);
      area.innerHTML = `<label class="net-label">1. Send this Invite Code to Player 2:<textarea id="inviteOut" readonly rows="2">${code}</textarea></label>
        <button data-copy="inviteOut" class="mini">Copy Invite Code</button>
        <label class="net-label">2. Paste Player 2's Reply Code here:<textarea id="answerIn" rows="2" placeholder="Paste reply code..."></textarea></label>
        <button data-rtc-accept>Connect</button>`;
    } catch (err) { st.textContent = 'Error: ' + err.message; }
    return;
  }
  if (b.hasAttribute('data-rtc-accept')) {
    const st = document.getElementById('netStatus'), val = document.getElementById('answerIn')?.value || '';
    try { await netCoop.acceptAnswer(val); } catch (err) { st.textContent = 'Could not connect: ' + err.message; }
    return;
  }
  if (b.hasAttribute('data-rtc-join')) {
    const area = document.getElementById('rtcArea');
    area.innerHTML = `<label class="net-label">1. Paste Host's Invite Code here:<textarea id="inviteIn" rows="2" placeholder="Paste invite code..."></textarea></label>
      <button data-rtc-reply>Generate Reply Code</button><div id="replyBox"></div>`;
    return;
  }
  if (b.hasAttribute('data-rtc-reply')) {
    const st = document.getElementById('netStatus'), val = document.getElementById('inviteIn')?.value || '';
    st.textContent = 'Creating reply code...';
    try {
      const reply = await netCoop.joinWebRTC(val, null);
      document.getElementById('replyBox').innerHTML = `<label class="net-label">2. Send this Reply Code back to the Host:<textarea id="replyOut" readonly rows="2">${reply}</textarea></label>
        <button data-copy="replyOut" class="mini">Copy Reply Code</button>`;
    } catch (err) { st.textContent = 'Invalid invite code: ' + err.message; }
    return;
  }
  if (b.dataset.copy) {
    const t = document.getElementById(b.dataset.copy);
    if (!t) return;
    t.select(); // the clipboard API is missing on plain http pages, such as a local network address
    const ok = navigator.clipboard ? await navigator.clipboard.writeText(t.value).then(() => true, () => false) : document.execCommand('copy');
    b.textContent = ok ? 'Copied!' : 'Press Cmd/Ctrl+C to copy';
    return;
  }
  if (b.hasAttribute('data-back')) return showMenu();
  if (b.dataset.level) return showIntro(playerCount, +b.dataset.level);
  if (b.hasAttribute('data-levels')) return showLevels();
  if (b.hasAttribute('data-start')) {
    shiftChoice = panel.querySelector('#modifier').value;
    newGame(playerCount,levelIndex,false,G.rosterSeed);
    if (netCoop.isOnline && netCoop.role === 'host') netCoop.pushSnapshot(true);
    return;
  }
  if (b.hasAttribute('data-solo')) showLevels(); else togglePause();
});

/* ---------- Input ----------
   One person per screen. In online co-op the host plays player 1 and the guest plays player 2. */
const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'], leash: ['KeyQ', 'KeyZ'], use: ['KeyE', 'KeyX'], treat: ['KeyF', 'KeyC'],
};
const ACTION = Object.fromEntries(Object.entries(KEYS).flatMap(([action, codes]) => codes.map(code => [code, action])));
const held = new Set(), isHeld = action => KEYS[action].some(code => held.has(code));
const isGuest = () => netCoop.isOnline && netCoop.role === 'client';
const firstPad = () => (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(Boolean);
let padPrev = {};
function localMove() {
  let dx = isHeld('right') - isHeld('left'), dy = isHeld('down') - isHeld('up'), run = isHeld('run');
  if (dx || dy) padActive = false;
  const gp = firstPad();
  if (gp && !dx && !dy) {
    const on = i => !!gp.buttons[i]?.pressed, axis = i => Math.abs(gp.axes[i] || 0) > 0.22 ? gp.axes[i] : 0;
    dx = on(15) - on(14) || axis(0); dy = on(13) - on(12) || axis(1);
    if (dx || dy) padActive = true;
    run ||= on(5) || on(7);
  }
  return { dx, dy, run };
}
function readMoves() {
  Object.assign(G.players[0], localMove());
  if (G.players[1]) Object.assign(G.players[1], netCoop.isOnline ? netCoop.remoteMove : { dx: 0, dy: 0, run: false });
}
function readClientMove() { const m = localMove(); netCoop.sendMove(m.dx, m.dy, m.run); }
function press(action) {
  if (isGuest()) return netCoop.sendEvent(action === 'use' ? 'useDown' : action);
  ({ use: pressUse, leash: pressLeash, treat: pressTreat })[action](G.players[0]);
}
function letGoOfUse() { if (isGuest()) netCoop.sendEvent('useUp'); else releaseUse(G.players[0]); }
function pollGamepads() {
  const gp = firstPad();
  if (!gp) return;
  const btn = i => !!gp.buttons[i]?.pressed, now = { use: btn(0), treat: btn(1), leash: btn(2), start: btn(9) };
  if (now.start && !padPrev.start && (mode === 'play' || mode === 'paused')) togglePause();
  if (mode === 'play') {
    for (const action of ['use', 'leash', 'treat']) if (now[action] && !padPrev[action]) { padActive = true; press(action); }
    if (!now.use && padPrev.use) letGoOfUse();
  }
  padPrev = now;
}
function releaseAll() { held.clear(); if (G) for (const p of G.players) { p.hold = null; p.work = null; p.dx = p.dy = 0; p.run = false; } }
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target?.matches?.('textarea, input')) return;
  if (e.code === 'KeyP' && !e.repeat) return togglePause();
  const action = ACTION[e.code];
  if (mode !== 'play' || !action) return;
  e.preventDefault();
  if (e.repeat) return;
  const already = isHeld(action);
  padActive = false; held.add(e.code);
  if (!already && ['use', 'leash', 'treat'].includes(action)) press(action);
});
addEventListener('keyup', e => {
  const had = held.delete(e.code);
  if (had && mode === 'play' && ACTION[e.code] === 'use' && !isHeld('use')) letGoOfUse();
});
addEventListener('blur', () => {
  if (!netCoop.isOnline) return togglePause(true);
  if (isHeld('use') && mode === 'play') letGoOfUse();
  held.clear(); // the window will not hear these keys being let go
});

/* ---------- Main loop: fixed 60 Hz steps ---------- */
const STEP = 1 / 60;
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame); // booked first, so one bad frame can never freeze the game
  const dt = (now - last) / 1000, whole = Math.max(1, Math.round(dt / STEP)) * STEP;
  // Screens and browsers report 60 Hz frames slightly early or late. Count those as exact steps,
  // or now and then a frame gets no step and the next one gets two, which shows as a hitch.
  acc = Math.min(acc + (Math.abs(dt - whole) < 0.001 ? whole : dt), 0.1); last = now;
  pollGamepads();
  while (acc >= STEP) {
    acc -= STEP;
    if (mode === 'play') {
      if (netCoop.isOnline && netCoop.role === 'client') readClientMove();
      else { readMoves(); update(STEP); }
    }
  }
  netCoop.tick(dt);
  draw(dt); drawHud(); gameSound.tick();
}
showMenu();
requestAnimationFrame(frame);