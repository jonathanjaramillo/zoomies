'use strict';
/* ---------- Online Co-op (Host-authoritative WebRTC P2P) ---------- */
const netCoop = (() => {
  const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
  let role = 'off', status = 'idle', transport = null;
  let pc = null, dc = null, onStatus = null;
  let gameId = 0, clientGameId = -1, snapAcc = 0, pingAcc = 0, pingMs = null;
  let remoteMove = { dx: 0, dy: 0, run: false }, lastSentMove = { dx: 0, dy: 0, run: false, at: 0 }, remoteAvatar = null;

  function notify(msg) { if (onStatus) onStatus({ role, status, transport, pingMs, msg }); }

  /* Compact base64url + optional deflate-raw compression for WebRTC SDP invite codes */
  async function encodeSDP(desc) {
    const raw = new TextEncoder().encode(JSON.stringify({ t: desc.type, s: desc.sdp }));
    if (typeof CompressionStream === 'function') {
      const cs = new CompressionStream('deflate-raw');
      const w = cs.writable.getWriter(); w.write(raw); w.close();
      const buf = new Uint8Array(await new Response(cs.readable).arrayBuffer());
      return 'Z1:' + btoa(String.fromCharCode(...buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    return 'Z0:' + btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  async function decodeSDP(code) {
    const clean = code.trim().replace(/\s+/g, '');
    const prefix = clean.slice(0, 3), body = clean.slice(3).replace(/-/g, '+').replace(/_/g, '/');
    const pad = body + '='.repeat((4 - body.length % 4) % 4);
    const bytes = Uint8Array.from(atob(pad), c => c.charCodeAt(0));
    let text;
    if (prefix === 'Z1:' && typeof DecompressionStream === 'function') {
      const ds = new DecompressionStream('deflate-raw');
      const w = ds.writable.getWriter(); w.write(bytes); w.close();
      text = await new Response(ds.readable).text();
    } else if (prefix === 'Z0:') {
      text = new TextDecoder().decode(bytes);
    } else throw new Error('Invalid invite code');
    const obj = JSON.parse(text);
    return { type: obj.t, sdp: obj.s };
  }
  function waitIce(conn) {
    return new Promise(resolve => {
      if (conn.iceGatheringState === 'complete') return resolve();
      const done = () => { conn.removeEventListener('icegatheringstatechange', check); clearTimeout(timer); resolve(); };
      const check = () => { if (conn.iceGatheringState === 'complete') done(); };
      conn.addEventListener('icegatheringstatechange', check);
      const timer = setTimeout(done, 2500);
    });
  }

  function send(msg) {
    if (status !== 'connected') return;
    if (dc && dc.readyState === 'open') dc.send(JSON.stringify(msg));
  }

  function wireChannel(ch) {
    dc = ch;
    dc.onopen = () => {
      status = 'connected'; notify('Connected!');
      if (role === 'host') pushSnapshot(true);
      if (role === 'client' && typeof chosenAvatar === 'number') send({ t: 'av', av: chosenAvatar });
    };
    dc.onclose = () => { if (status === 'connected') { status = 'disconnected'; notify('Partner disconnected'); } };
    dc.onmessage = e => { try { handleMessage(JSON.parse(e.data)); } catch {} };
  }

  /* ---------- WebRTC P2P (across the internet) ---------- */
  async function hostWebRTC(cb) {
    disconnect(true);
    role = 'host'; status = 'waiting'; transport = 'webrtc'; if (cb) onStatus = cb;
    pc = new RTCPeerConnection(ICE);
    wireChannel(pc.createDataChannel('zoomies', { ordered: true }));
    pc.onconnectionstatechange = () => {
      if (pc && ['failed', 'disconnected', 'closed'].includes(pc.connectionState) && status === 'connected') {
        status = 'disconnected'; notify('Connection lost');
      }
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIce(pc);
    const code = await encodeSDP(pc.localDescription);
    notify('Share this invite code with Player 2');
    return code;
  }
  async function acceptAnswer(code) {
    if (!pc || role !== 'host') throw new Error('Not hosting');
    const ans = await decodeSDP(code);
    await pc.setRemoteDescription(ans);
    notify('Connecting...');
  }
  async function joinWebRTC(inviteCode, cb) {
    disconnect(true);
    role = 'client'; status = 'waiting'; transport = 'webrtc'; if (cb) onStatus = cb;
    pc = new RTCPeerConnection(ICE);
    pc.ondatachannel = e => wireChannel(e.channel);
    pc.onconnectionstatechange = () => {
      if (pc && ['failed', 'disconnected', 'closed'].includes(pc.connectionState) && status === 'connected') {
        status = 'disconnected'; notify('Connection lost');
      }
    };
    const offer = await decodeSDP(inviteCode);
    await pc.setRemoteDescription(offer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitIce(pc);
    const reply = await encodeSDP(pc.localDescription);
    notify('Send this reply code back to the Host');
    return reply;
  }

  function disconnect(silent = false) {
    if (dc) { try { dc.close(); } catch {} }
    if (pc) { try { pc.close(); } catch {} }
    pc = null; dc = null;
    role = 'off'; status = 'idle'; transport = null; pingMs = null;
    remoteMove = { dx: 0, dy: 0, run: false }; remoteAvatar = null; clientGameId = -1;
    if (!silent) notify('Disconnected');
  }

  /* ---------- State Snapshot Pack / Apply ---------- */
  function packState() {
    if (!G) return null;
    return {
      t: 'snap', gid: gameId, seed: G.rosterSeed, m: mode, li: levelIndex,
      rain: !!G.level.rain, perks:G.perks, events: G.events, gt: G.t, sc: G.score, sh: G.shake, sec: G.seconds,
      doors: DOORS.map(d => [d.state, d.push]),
      players: G.players.map(p => ({
        x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10,
        dx: p.dx, dy: p.dy, fx: p.face.x, fy: p.face.y,
        it: p.item, dg: p.dog ? p.dog.i : -1,
        hl: p.hold ? [p.hold.door.id, p.hold.t] : null,
        wk: p.work ? p.work.i : -1, st: p.stun, sl: p.slip ? 1 : 0, rn: p.run ? 1 : 0, cd: p.treatCd, av: p.avatar ?? 0,
      })),
      dogs: G.dogs.map(d => ({
        x: Math.round(d.x * 10) / 10, y: Math.round(d.y * 10) / 10,
        extra: dogSnapshot(d), s: d.state, stp: d.step, pr: d.prog, md: d.med,
        qn: d.station ? d.station.i : -1, w: d.wet ? 1 : 0,
        u: d.urgent ? 1 : 0, tu: d.triageUntil, cn: d.coned ? 1 : 0,
        str: Math.round(d.stress * 10) / 10, nd: d.need, wn: d.wanted ? 1 : 0,
        bk: d.barkIn, ea: d.eat, cm: d.calm ? 1 : 0,
      })),
      tr: G.treats.map(t => [Math.round(t.x), Math.round(t.y), t.fly, t.life]),
      pd: G.puddles.map(p => [Math.round(p.x), Math.round(p.y), p.life, p.r]),
      fl: G.floats.map(f => [f.id, Math.round(f.x), Math.round(f.y), f.text, f.color, f.t]),
      ct: G.counters.map(c => c.kind),
      ld: G.lids, cv: G.covers, pt: G.passThrough ? G.passThrough.item : undefined,
      mm: G.mailman ? [G.mailman.active ? 1 : 0, G.mailman.x, Math.round(G.mailman.y), G.mailman.rang ? 1 : 0] : null,
      cl: G.call ? [G.call.dog.i, G.call.job, G.call.label, G.call.until] : null,
      stats: G.stats,
    };
  }

  function applyState(s) {
    if (s.gid !== clientGameId || !G || G.players.length < 2 || levelIndex !== s.li) {
      clientGameId = s.gid;
      newGame(2, s.li, true, s.seed);
    }
    const prevMode = mode;
    mode = s.m;
    G.level.rain = s.rain; G.perks = s.perks; G.events = s.events; G.t = s.gt; G.score = s.sc; G.shake = s.sh; G.seconds = s.sec;
    s.doors.forEach(([st, pu], i) => { if (DOORS[i]) { DOORS[i].state = st; DOORS[i].push = pu; } });
    for (const q of STATIONS) q.dog = null;
    s.dogs.forEach((sd, i) => {
      const d = G.dogs[i]; if (!d) return;
      Object.assign(d, sd.extra); d.x = sd.x; d.y = sd.y; d.state = sd.s; d.step = sd.stp; d.prog = sd.pr; d.med = sd.md;
      d.station = sd.qn >= 0 ? STATIONS[sd.qn] : null;
      if (d.station) d.station.dog = d;
      d.wet = !!sd.w; d.urgent = !!sd.u; d.triageUntil = sd.tu; d.coned = !!sd.cn;
      d.stress = sd.str; d.need = sd.nd; d.wanted = !!sd.wn; d.barkIn = sd.bk; d.eat = sd.ea; d.calm = !!sd.cm;
    });
    s.players.forEach((sp, i) => {
      const p = G.players[i]; if (!p) return;
      p.x = sp.x; p.y = sp.y; p.dx = sp.dx; p.dy = sp.dy; p.face.x = sp.fx; p.face.y = sp.fy;
      p.item = sp.it; p.dog = sp.dg >= 0 ? G.dogs[sp.dg] : null;
      p.hold = sp.hl ? { door: DOORS[sp.hl[0]], t: sp.hl[1], tapOpens: false } : null;
      p.work = sp.wk >= 0 ? STATIONS[sp.wk] : null;
      p.stun = sp.st; p.slip = !!sp.sl; p.run = !!sp.rn; p.treatCd = sp.cd; p.avatar = sp.av ?? i;
    });
    G.treats = s.tr.map(([x, y, fly, life]) => ({ x, y, fly, life }));
    G.puddles = s.pd.map(([x, y, life, r]) => ({ x, y, life, r }));
    G.floats = s.fl.map(([id, x, y, text, color, t]) => ({ id, x, y, text, color, t }));
    s.ct.forEach((kind, i) => { if (G.counters[i]) G.counters[i].kind = kind; });
    if (s.ld) G.lids = s.ld;
    if (s.cv) G.covers = s.cv;
    if (G.passThrough && s.pt !== undefined) G.passThrough.item = s.pt;
    if (G.mailman && s.mm) { G.mailman.active = !!s.mm[0]; G.mailman.x = s.mm[1]; G.mailman.y = s.mm[2]; G.mailman.rang = !!s.mm[3]; }
    G.call = s.cl ? { dog: G.dogs[s.cl[0]], job: s.cl[1], label: s.cl[2], until: s.cl[3] } : null;
    G.stats = s.stats;
    if (prevMode !== mode && typeof syncClientOverlay === 'function') syncClientOverlay();
  }

  function handleMessage(msg) {
    if (msg.t === 'ping') { send({ t: 'pong', ts: msg.ts }); return; }
    if (msg.t === 'pong') { pingMs = Math.max(1, Math.round(performance.now() - msg.ts)); notify(); return; }
    if (role === 'host') {
      if (msg.t === 'av' && Number.isInteger(msg.av) && msg.av >= 0 && msg.av < AVATARS.length) {
        remoteAvatar = msg.av;
        if (G && G.players[1]) { G.players[1].avatar = msg.av; pushSnapshot(true); }
      }
      if (msg.t === 'in') { remoteMove.dx = msg.dx; remoteMove.dy = msg.dy; remoteMove.run = !!msg.run; }
      if (msg.t === 'ev' && G) {
        if (msg.ev === 'pause' && (mode === 'play' || mode === 'paused')) { togglePause(); pushSnapshot(true); return; }
        if (mode !== 'play' || !G.players[1]) return;
        const p2 = G.players[1];
        if (msg.ev === 'useDown') pressUse(p2);
        if (msg.ev === 'useUp') releaseUse(p2);
        if (msg.ev === 'leash') pressLeash(p2);
        if (msg.ev === 'treat') pressTreat(p2);
      }
    } else if (role === 'client') {
      if (msg.t === 'snap') applyState(msg);
    }
  }

  function pushSnapshot(force = false) {
    if (role !== 'host' || status !== 'connected' || !G) return;
    if (!force && snapAcc < 1 / 30) return;
    snapAcc = 0;
    const snap = packState();
    if (snap) send(snap);
  }

  function tick(dt) {
    if (status !== 'connected') return;
    if (role === 'host') {
      snapAcc += dt;
      pushSnapshot(false);
      pingAcc += dt;
      if (pingAcc >= 2) { pingAcc = 0; send({ t: 'ping', ts: performance.now() }); }
    }
  }

  function sendMove(dx, dy, run) {
    if (role !== 'client' || status !== 'connected') return;
    const now = performance.now();
    if (dx === lastSentMove.dx && dy === lastSentMove.dy && run === lastSentMove.run && now - lastSentMove.at < 120) return;
    lastSentMove = { dx, dy, run, at: now };
    send({ t: 'in', dx, dy, run });
  }
  function sendEvent(ev) {
    if (role !== 'client' || status !== 'connected') return;
    send({ t: 'ev', ev });
  }
  function sendAvatar(av) {
    if (role === 'client' && status === 'connected') send({ t: 'av', av });
  }
  function onNewGame() { if (role === 'host') { gameId++; pushSnapshot(true); } }

  return {
    get role() { return role; },
    get status() { return status; },
    get transport() { return transport; },
    get pingMs() { return pingMs; },
    get remoteMove() { return remoteMove; },
    get remoteAvatar() { return remoteAvatar; },
    get isOnline() { return role !== 'off' && status === 'connected'; },
    hostWebRTC, acceptAnswer, joinWebRTC,
    disconnect, tick, pushSnapshot, sendMove, sendEvent, sendAvatar, onNewGame,
    setOnStatus: cb => { onStatus = cb; },
  };
})();
