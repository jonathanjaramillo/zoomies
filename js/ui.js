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
  return d.calm ? 'Calm for the day' : 'Content';
}
function drawHud() {
  document.body.classList.toggle('in-menu', mode === 'menu');
  if (ticketsFor !== G) buildTickets();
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
const startButtons = '<button data-n="1">1 player</button><button data-n="2">2 players</button>';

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
const isOpen = (n, i) => LEVELS[i].open || i === 0 || LEVELS[i].wing !== LEVELS[i - 1].wing || best(n, i - 1).stars > 0;
const starRow = (n, extra = '') => `<span class="stars ${extra}" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
// The menu backdrop: three dogs posing in the closed yard.
function attract() {
  newGame(1, 1); mode = 'menu';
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
    ${startButtons}<button data-online class="online-btn">Online co-op</button><button data-guide>How to play</button></div>`;
  overlay.hidden = false;
}
function showLevels(n) {
  if (mode !== 'menu') attract();
  playerCount = netCoop.isOnline ? 2 : n;
  const wings = [...new Set(LEVELS.map(l => l.wing))];
  const switcher = netCoop.isOnline
    ? `<div class="net-pill">Online · P1 Host <button data-disconnect class="mini">Disconnect</button></div>`
    : `<div class="switch" role="group" aria-label="Players">${[1, 2].map(k => `<button data-n="${k}" aria-pressed="${k === playerCount}">${k} player${k > 1 ? 's' : ''}</button>`).join('')}</div>`;
  panel.innerHTML = `<div class="levels">
    <div class="levels-top"><h1>Pick a shift</h1>${switcher}</div>
    <div class="wings">${wings.map(wing => `<section data-wing="${wing}"><h2>${wing}</h2>${LEVELS.map((l, i) => {
      if (l.wing !== wing) return '';
      const open = isOpen(playerCount, i), b = best(playerCount, i), cfg = playerCount === 1 ? l.one : l.two;
      return `<button class="level" data-level="${i}" ${open ? '' : 'disabled'}><b class="num">${i + 1}</b>
        <span class="info"><b>${l.name}${l.open ? " ⚡" : ""}</b><small>${open ? `${cfg.dogs.length} dogs${b.score ? ` · best ${b.score}` : ''}` : 'Earn a star above'}</small></span>${open ? starRow(b.stars) : '<span class="lock" aria-hidden="true"></span>'}</button>`;
    }).join('')}</section>`).join('')}</div>
    <button class="plain" data-back>Back</button></div>`;
  overlay.hidden = false;
}
function showOnlineLobby() {
  if (mode !== 'menu') attract();
  panel.innerHTML = `<div class="online-lobby">
    <p class="wing">Peer-to-Peer · No server required</p>
    <h1>Online Co-op</h1>
    <p>Play 2-player co-op over the internet with an invite code, or test instantly across two browser tabs.</p>
    <div class="online-box">
      <h3>Quick 2-Tab Test (Same Browser)</h3>
      <div class="online-row">
        <button data-tab-host>Host (This Browser)</button>
        <button data-tab-join class="second">Join (This Browser)</button>
      </div>
    </div>
    <div class="online-box">
      <h3>Play Over the Internet (WebRTC)</h3>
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
    <p>You can use <b>WASD + Q/E/F</b>, <b>Arrows + ,/./ /</b>, or a <b>Gamepad</b>.</p>
    <button data-disconnect class="second">Disconnect</button>
  </div>`;
  overlay.hidden = false;
}
function syncClientOverlay() {
  if (netCoop.role !== 'client' || !netCoop.isOnline) return;
  if (mode === 'play') { overlay.hidden = true; return; }
  if (mode === 'menu') return showClientWaiting();
  if (mode === 'ready') {
    const l = LEVELS[levelIndex], c = G.cfg, tip = t => t.replace(/\{(\w+)\}/g, (_, k) => keyFor(1, k));
    panel.innerHTML = `<p class="wing">${l.wing} · Level ${levelIndex + 1} · Online Co-op (P2)</p><h1>${l.name}</h1><p>${l.blurb}</p>
      <ul>${l.tips.map(t => `<li>${tip(t)}</li>`).join('')}</ul>
      <p class="net-status">Waiting for Host to start the shift...</p>
      <button data-disconnect class="second">Disconnect</button>`;
    overlay.hidden = false;
  } else if (mode === 'paused') {
    panel.innerHTML = '<h1>Paused</h1><p>Press P or Resume to carry on.</p><button data-resume>Resume</button><button data-disconnect class="second">Disconnect</button>';
    overlay.hidden = false;
  } else if (mode === 'over') {
    const { missed, bonus, total, stars } = tally(), s = G.stats;
    panel.innerHTML = `<p class="wing">Level ${levelIndex + 1} · ${LEVELS[levelIndex].name} · Online Co-op</p>
      <h1>${missed ? 'Shift over' : 'Everyone went home'}</h1>${starRow(stars, 'big')}
      <p>Final score: <b>${total}</b></p>
      <ul><li>Dogs sent home: ${s.home} of ${G.dogs.length}${missed ? ` (-${missed * 50})` : ''}</li>${bonus ? `<li>Time bonus: +${bonus}</li>` : ''}
      ${s.triage ? `<li>ER triage bonuses: ${s.triage} (+${TUNE.triageBonus * s.triage})</li>` : ''}
      ${s.mopped ? `<li>Puddles mopped: ${s.mopped}</li>` : ''}
      <li>Zoomies: ${s.zoomies}${s.caught ? `, caught ${s.caught}` : ''}${s.yardBurns ? `, burned off in the yard ${s.yardBurns}` : ''}</li><li>Escapes: ${s.escapes}</li></ul>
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
    if (info.role === 'host') showLevels(2);
    else if (info.role === 'client') showClientWaiting();
  } else if (info.status === 'disconnected') {
    mode = 'menu';
    panel.innerHTML = `<h1>Disconnected</h1><p>${info.msg || 'Your co-op partner left the session.'}</p><button data-back>Back to menu</button>`;
    overlay.hidden = false;
  }
});
const keyFor = (n, k) => { const cap = i => `<kbd>${PROMPT_KEYS[i][k]}</kbd>`; return n === 1 ? cap(0) : `${cap(0)}/${cap(1)}`; };
function showIntro(n, i) {
  newGame(n, i); mode = 'ready';
  if (netCoop.isOnline && netCoop.role === 'host') netCoop.pushSnapshot(true);
  const l = LEVELS[i], c = G.cfg, tip = t => t.replace(/\{(\w+)\}/g, (_, k) => keyFor(n, k));
  panel.innerHTML = `<p class="wing">${l.wing} · Level ${i + 1} · ${n} player${n > 1 ? 's' : ''}</p><h1>${l.name}</h1><p>${l.blurb}</p>
    <ul>${l.tips.map(t => `<li>${tip(t)}</li>`).join('')}</ul>
    ${l.callTime ? '<p class="callTip"><b>★ Priority calls</b> · Finish the highlighted task in time for 20 points and −10 stress for every dog outside zoomies. No penalty for skipping.</p>' : ''}
    <p class="goals">${c.stars.map((g, k) => `<span>${starRow(k + 1)}${g}</span>`).join('')}</p>
    <button data-start>Start shift</button><button data-levels class="second">Levels</button>`;
  overlay.hidden = false;
}
function guide() {
  panel.innerHTML = `<h1>How to play</h1>
    <p><b>P1</b> WASD · Q leash · E use · F treat<br><b>P2</b> Arrows · , leash · . use · / treat<br><b>Gamepads</b> Stick/D-pad · X leash · A use · B treat · Start pause</p>
    <ul>
      <li><b>Leash</b> a dog to lead it. Press leash again to let go, or to pop it into a tub or onto a table.</li>
      <li><b>Hold use</b> to latch a gate, scrub, trim or examine. The dryer and x-ray run by themselves.</li>
      <li><b>Boarding:</b> latch dogs in kennels, bring FOOD, and walk them to the yard to PLAY.</li>
      <li><b>Grooming, Vet &amp; ER:</b> follow each ticket. Grab the mop to clear puddles, pass supplies over the ER counter, and use cones to quiet barking dogs.</li>
      <li>A full stress bar means <b>zoomies</b>, and they spread. Throw a treat, then leash the dog while it eats, or have two players corner it.</li>
      <li><b>HOME:</b> bring the dog to the front door. Send everyone home early for a time bonus.</li>
    </ul><button data-back>Back</button>`;
  overlay.hidden = false;
}
function endGame() {
  mode = 'over'; releaseAll();
  const { missed, bonus, total, stars } = tally(), s = G.stats, i = levelIndex, n = playerCount;
  const newBest = record(n, i, total, stars), next = i + 1 < LEVELS.length && isOpen(n, i + 1);
  const goal = G.cfg.stars[stars], care = G.dogs.some(d => d.plan.length);
  G.score = total;
  panel.innerHTML = `<p class="wing">Level ${i + 1} · ${LEVELS[i].name}</p>
    <h1>${missed ? 'Shift over' : 'Everyone went home'}</h1>${starRow(stars, 'big')}
    <p>Final score: <b>${total}</b>${newBest ? ' <b class="best">New best!</b>' : ''}${goal ? `<br>${goal - total} more for ${stars + 1} star${stars ? 's' : ''}` : ''}</p>
    <ul><li>Dogs sent home: ${s.home} of ${G.dogs.length}${missed ? ` (-${missed * 50})` : ''}</li>${bonus ? `<li>Time bonus: +${bonus}</li>` : ''}
    ${G.level.callTime ? `<li>Priority calls completed: ${s.calls} (+${20*s.calls})</li>` : ''}
    ${s.triage ? `<li>ER triage bonuses: ${s.triage} (+${TUNE.triageBonus * s.triage})</li>` : ''}
    ${s.mopped ? `<li>Puddles mopped: ${s.mopped}</li>` : ''}
    ${care ? `<li>Grooming and vet steps done: ${s.steps}</li>` : ''}<li>Zoomies: ${s.zoomies}${s.caught ? `, caught ${s.caught}` : ''}${s.yardBurns ? `, burned off in the yard ${s.yardBurns}` : ''}</li><li>Escapes: ${s.escapes}</li></ul>
    ${next ? `<button data-level="${i + 1}">Next level</button>` : ''}<button data-level="${i}" class="${next ? 'second' : ''}">Play again</button><button data-levels class="second">Levels</button>`;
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
  if (b.hasAttribute('data-guide')) return guide();
  if (b.hasAttribute('data-online')) return showOnlineLobby();
  if (b.hasAttribute('data-disconnect')) { netCoop.disconnect(true); return showMenu(); }
  if (b.hasAttribute('data-tab-host')) { try { netCoop.hostLocalTab(null); } catch (err) { document.getElementById('netStatus').textContent = err.message; } return; }
  if (b.hasAttribute('data-tab-join')) { try { netCoop.joinLocalTab(null); } catch (err) { document.getElementById('netStatus').textContent = err.message; } return; }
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
    if (t) { t.select(); navigator.clipboard?.writeText(t.value).catch(() => {}); b.textContent = 'Copied!'; }
    return;
  }
  if (b.hasAttribute('data-back')) return showMenu();
  if (b.dataset.level) return showIntro(playerCount, +b.dataset.level);
  if (b.hasAttribute('data-levels')) return showLevels(playerCount);
  if (b.hasAttribute('data-start')) {
    mode = 'play'; held.clear(); overlay.hidden = true;
    if (netCoop.isOnline && netCoop.role === 'host') netCoop.pushSnapshot(true);
    return;
  }
  if (b.dataset.n) showLevels(+b.dataset.n); else togglePause();
});

/* ---------- Input ---------- */
const KEYS = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', use: 'KeyE', leash: 'KeyQ', treat: 'KeyF' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', use: 'Period', leash: 'Comma', treat: 'Slash' },
];
const held = new Set();
const padPrev = [{}, {}];
function readMoves() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  G.players.forEach((p, i) => {
    if (netCoop.isOnline && netCoop.role === 'host' && i === 1) {
      p.dx = netCoop.remoteMove.dx; p.dy = netCoop.remoteMove.dy; return;
    }
    const k = KEYS[i];
    let dx = held.has(k.right) - held.has(k.left), dy = held.has(k.down) - held.has(k.up);
    if (dx || dy) padActive[i] = false;
    const gp = pads[i];
    if (gp && !dx && !dy) {
      const ax = Math.abs(gp.axes[0] || 0) > 0.22 ? gp.axes[0] : 0;
      const ay = Math.abs(gp.axes[1] || 0) > 0.22 ? gp.axes[1] : 0;
      const dpx = (gp.buttons[15]?.pressed ? 1 : 0) - (gp.buttons[14]?.pressed ? 1 : 0);
      const dpy = (gp.buttons[13]?.pressed ? 1 : 0) - (gp.buttons[12]?.pressed ? 1 : 0);
      dx = dpx || ax; dy = dpy || ay;
      if (dx || dy) padActive[i] = true;
    }
    p.dx = dx; p.dy = dy;
  });
}
function readClientMove() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  let dx = (held.has(KEYS[0].right) || held.has(KEYS[1].right) ? 1 : 0) - (held.has(KEYS[0].left) || held.has(KEYS[1].left) ? 1 : 0);
  let dy = (held.has(KEYS[0].down) || held.has(KEYS[1].down) ? 1 : 0) - (held.has(KEYS[0].up) || held.has(KEYS[1].up) ? 1 : 0);
  if (dx || dy) padActive[0] = false;
  const gp = pads[0];
  if (gp && !dx && !dy) {
    const ax = Math.abs(gp.axes[0] || 0) > 0.22 ? gp.axes[0] : 0;
    const ay = Math.abs(gp.axes[1] || 0) > 0.22 ? gp.axes[1] : 0;
    const dpx = (gp.buttons[15]?.pressed ? 1 : 0) - (gp.buttons[14]?.pressed ? 1 : 0);
    const dpy = (gp.buttons[13]?.pressed ? 1 : 0) - (gp.buttons[12]?.pressed ? 1 : 0);
    dx = dpx || ax; dy = dpy || ay;
    if (dx || dy) padActive[0] = true;
  }
  netCoop.sendMove(dx, dy);
}
function pollGamepads() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  const limit = netCoop.isOnline ? 1 : playerCount;
  pads.slice(0, limit).forEach((gp, i) => {
    const prev = padPrev[i], btn = idx => !!gp.buttons[idx]?.pressed;
    const use = btn(0), treat = btn(1), leash = btn(2), start = btn(9);
    if (start && !prev.start && (mode === 'play' || mode === 'paused')) togglePause();
    if (mode === 'play' && G?.players[i]) {
      if (use || treat || leash) padActive[i] = true;
      if (netCoop.isOnline && netCoop.role === 'client') {
        if (use && !prev.use) netCoop.sendEvent('useDown');
        if (!use && prev.use) netCoop.sendEvent('useUp');
        if (leash && !prev.leash) netCoop.sendEvent('leash');
        if (treat && !prev.treat) netCoop.sendEvent('treat');
      } else {
        const p = G.players[i];
        if (use && !prev.use) pressUse(p);
        if (!use && prev.use) releaseUse(p);
        if (leash && !prev.leash) pressLeash(p);
        if (treat && !prev.treat) pressTreat(p);
      }
    }
    prev.use = use; prev.treat = treat; prev.leash = leash; prev.start = start;
  });
}
function releaseAll() { held.clear(); if (G) for (const p of G.players) { p.hold = null; p.work = null; p.dx = p.dy = 0; } }
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target?.matches('textarea, input')) return;
  if (e.code === 'KeyP' && !e.repeat) return togglePause();
  if (mode !== 'play') return;
  if (netCoop.isOnline && netCoop.role === 'client') {
    for (const k of KEYS) {
      if (!Object.values(k).includes(e.code)) continue;
      e.preventDefault();
      if (e.repeat) return;
      padActive[0] = false;
      held.add(e.code);
      if (e.code === k.use) netCoop.sendEvent('useDown');
      if (e.code === k.leash) netCoop.sendEvent('leash');
      if (e.code === k.treat) netCoop.sendEvent('treat');
      return;
    }
    return;
  }
  const activeCount = netCoop.isOnline && netCoop.role === 'host' ? 1 : playerCount;
  KEYS.slice(0, activeCount).forEach((k, i) => {
    if (!Object.values(k).includes(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    padActive[i] = false;
    held.add(e.code);
    const p = G.players[i];
    if (e.code === k.use) pressUse(p);
    if (e.code === k.leash) pressLeash(p);
    if (e.code === k.treat) pressTreat(p);
  });
});
addEventListener('keyup', e => {
  held.delete(e.code);
  if (mode !== 'play') return;
  if (netCoop.isOnline && netCoop.role === 'client') {
    if (KEYS.some(k => e.code === k.use)) netCoop.sendEvent('useUp');
    return;
  }
  const activeCount = netCoop.isOnline && netCoop.role === 'host' ? 1 : playerCount;
  KEYS.slice(0, activeCount).forEach((k, i) => { if (e.code === k.use) releaseUse(G.players[i]); });
});
addEventListener('blur', () => { if (!netCoop.isOnline) togglePause(true); });

/* ---------- Main loop: fixed 60 Hz steps ---------- */
const STEP = 1 / 60;
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame); // booked first, so one bad frame can never freeze the game
  const dt = (now - last) / 1000;
  acc = Math.min(acc + dt, 0.1); last = now;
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