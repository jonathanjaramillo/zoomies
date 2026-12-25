'use strict';
// All clips are embedded, so opening index.html directly works without a server.
const gameSound = (() => {
  const controls = document.querySelector('#soundControls');
  const sliders = [...controls.querySelectorAll('input')];
  const tracks = {}, buses = {}, loops = new Map(), last = new Map();
  let context, music, previous, state, lastScore, lastCall;
  let dogs, players, doors, mailRang;
  const muted = () => document.hidden || mode === 'paused';
  function volume() {
    for (const input of sliders) {
      input.nextElementSibling.value = input.value + '%';
      const gain = buses[input.name]?.gain;
      if (gain) gain.setTargetAtTime(muted() ? 0 : (+input.value / 100)**1.5, context.currentTime, .025);
    }
  }
  for (const input of sliders) {
    const key = 'zoomies-volume-' + input.name;
    try { input.value = localStorage.getItem(key) ?? input.value; } catch {}
    input.oninput = () => {
      try { localStorage.setItem(key,input.value); } catch {}
      volume();
    };
    input.onchange = () => { if (input.name === 'fx') effect('ding',.5); };
  }
  volume();
  document.addEventListener('visibilitychange',volume);
  document.addEventListener('pointerdown',e => {
    if (!controls.contains(e.target)) controls.open = false;
  });
  document.addEventListener('keydown',e => {
    if (e.key === 'Escape') { controls.open = false; controls.querySelector('summary').focus(); }
  });
  // Browser audio must start inside a user gesture.
  function unlock() {
    if (!window.AudioContext) return;
    if (!context) {
      context = new AudioContext();
      for (const key of ['music','fx']) {
        buses[key] = context.createGain();
        buses[key].gain.value = 0;
        buses[key].connect(context.destination);
      }
      volume();
      for (const [name,data] of Object.entries(gameClips)) {
        const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
        context.decodeAudioData(bytes.buffer).then(buffer => tracks[name] = buffer)
          .catch(() => console.warn('Could not decode',name));
      }
    }
    if (!tracks.squeak) {
      // Two quick, high chirps for the hamsters.
      const rate = context.sampleRate, b = context.createBuffer(1, Math.floor(.24 * rate), rate), out = b.getChannelData(0);
      let turn = 0;
      for (let i = 0; i < out.length; i++) {
        const k = (i / out.length * 2) % 1;
        turn += (1900 + 900 * Math.sin(Math.PI * k)) / rate;
        out[i] = (Math.sin(2 * Math.PI * turn) + .3 * Math.sin(4 * Math.PI * turn)) * .3 * Math.sin(Math.PI * k) ** 2;
      }
      tracks.squeak = b;
    }
    if (!tracks.squawk) {
      // Bird voices, both short. A rough, falling squawk and a soft three-note tweet.
      const rate = context.sampleRate, voice = (seconds, fn) => {
        const b = context.createBuffer(1, Math.floor(seconds * rate), rate), out = b.getChannelData(0);
        let turn = 0;
        for (let i = 0; i < out.length; i++) { const [hz, loud, rough] = fn(i / out.length); turn += hz / rate; const s = Math.sin(2 * Math.PI * turn); out[i] = loud * (s * (1 - rough) + rough * Math.sign(s) * (.6 + .4 * Math.sin(2 * Math.PI * 70 * i / rate))) * .35; }
        return b;
      };
      tracks.squawk = voice(.34, k => [1150 - 480 * k + 160 * Math.sin(k * 9), Math.sin(Math.PI * Math.min(1, k * 1.05)) ** .7, .4]);
      tracks.tweet = voice(.42, k => { const n = (k * 3) % 1; return [2500 + 500 * Math.floor(k * 3) - 500 * n, Math.sin(Math.PI * n) ** 2 * .7, 0]; });
    }
    if (!tracks.clop) {
      // A hollow little knock for a turtle popping into its shell.
      const rate = context.sampleRate, b = context.createBuffer(1, Math.floor(.16 * rate), rate), out = b.getChannelData(0);
      for (let i = 0; i < out.length; i++) { const t = i / rate; out[i] = (Math.sin(2 * Math.PI * 210 * t) + .5 * Math.sin(2 * Math.PI * 515 * t)) * .5 * Math.exp(-t * 34); }
      tracks.clop = b;
    }
    if (!tracks.meow) {
      // Two cat voices made here rather than recorded: a sliding "mee-ow", and a breathy hiss.
      const rate = context.sampleRate, make = (seconds, fn) => {
        const b = context.createBuffer(1, Math.floor(seconds * rate), rate), out = b.getChannelData(0);
        for (let i = 0; i < out.length; i++) out[i] = fn(i / rate, i / out.length);
        return b;
      };
      let phase = 0, prev = 0;
      tracks.meow = make(.55, (t, k) => {
        phase += (430 + 330 * Math.sin(Math.PI * Math.min(1, k * 1.25)) - 90 * k) / rate;
        let v = 0; const open = Math.sin(Math.PI * k);
        for (let h = 1; h <= 7; h++) v += Math.sin(2 * Math.PI * phase * h) / (h * (h > 2 ? 1.6 - open * .8 : 1));
        return v * .34 * Math.min(1, k * 9) * Math.pow(1 - k, .7);
      });
      tracks.hiss = make(.5, (t, k) => { const n = Math.random() * 2 - 1, v = n - prev; prev = n; return v * .42 * Math.min(1, k * 14) * (1 - k); });
    }
    if (context.state === 'suspended') context.resume().catch(()=>{});
  }
  for (const event of ['pointerdown','keydown','click']) addEventListener(event,unlock,{capture:true});

  function play(name,bus,level,loop=false,rate=1) {
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = tracks[name];
    source.loop = loop;
    source.playbackRate.value = rate;
    gain.gain.value = level;
    source.connect(gain).connect(buses[bus]);
    source.start();
    return {name,source,stop() {
      gain.gain.setTargetAtTime(0,context.currentTime,.03);
      source.stop(context.currentTime+.15);
    }};
  }
  function effect(name,level=.5,rate=1,delay=.18) {
    if (!tracks[name] || muted() || context.currentTime - (last.get(name) ?? -10) < delay) return;
    last.set(name,context.currentTime);
    play(name,'fx',level,false,rate);
  }
  function loop(name,on,level) {
    if (on && tracks[name] && !loops.has(name)) loops.set(name,play(name,'fx',level,true));
    if (!on && loops.has(name)) { loops.get(name).stop(); loops.delete(name); }
  }
  function tick() {
    controls.hidden = mode === 'play';
    if (!context) return;
    if (mode !== previous) {
      previous = mode;
      volume();
      if (mode === 'play') controls.open = false;
    }
    if (mode === 'paused') return;
    const song = mode === 'over' ? 'win' : mode === 'play' ? 'score' : 'theme';
    if (music?.name !== song && tracks[song]) {
      music?.stop();
      music = play(song,'music',.82,song !== 'win');
    }
    if (state !== G) {
      state = G;
      dogs = G.dogs.map(()=>({}));
      players = G.players.map(()=>({}));
      doors = DOORS.map(d=>d.state);
      lastScore = 0; lastCall = null; mailRang = false;
      last.clear();
    }
    if (mode !== 'play') {
      for (const name of loops.keys()) loop(name,false);
      return;
    }
    const rush = G.seconds-G.t <= 30;
    if (music?.name === 'score') {
      const rate = music.source.playbackRate;
      const target = rush ? 1.22 : G.dogs.some(d=>d.state==='zoom') ? 1.1 : 1;
      if (music.target !== target) {
        rate.setTargetAtTime(target,context.currentTime,.45);
        music.target = target;
      }
    }
    if (G.mailman?.rang && !mailRang) effect('alert',.42,1.15,.5);
    mailRang = !!G.mailman?.rang;
    if (G.call && G.call !== lastCall) effect('ding',.36);
    lastCall = G.call;
    if (G.score > lastScore) effect('reward',.49);
    lastScore = G.score;
    DOORS.forEach((d,i) => {
      if (d.state !== doors[i]) effect(d.state==='latched'?'latch':d.state==='open'?'open':'close');
      doors[i] = d.state;
    });
    G.players.forEach((p,i) => {
      const old = players[i];
      if (p.dog !== old.dog && (p.dog || old.dog)) effect('clip',.3);
      if (p.treatCd > (old.cd || 0)) effect('toss');
      if (p.stun > (old.stun || 0)) effect(p.slip ? 'skid' : 'bonk',.65);
      Object.assign(old,{dog:p.dog,cd:p.treatCd,stun:p.stun});
    });
    let walking = false, running = false;
    G.dogs.forEach((d,i) => {
      const old = dogs[i];
      if (present(d)) {
        const voice = { golden: ['beagle', .88], chihuahua: ['terrier', 1.38], dane: ['husky', .72], dachshund: ['beagle', 1.24], shepherd: ['husky', .84] }[d.id] || [d.id, 1];
        if ((d.state==='waiting' && old.state!=='waiting') || d.barkIn > old.bark)
          effect(voice[0],.32,voice[1]*(d.look===d.id?1:1.1),1);
        if (d.cat) {
          const tone = { tabby: 1, siamese: 1.22, tuxedo: .86 }[d.id];
          if ((d.state==='waiting' && old.state!=='waiting') || (d.need && !old.need) || (d.flee > 0 && !(old.flee > 0))) effect('meow',.3,tone * (d.flee > 0 ? 1.35 : 1),.6);
          if (d.stress>=CAT.hissAt && old.stress<CAT.hissAt) effect('hiss',.4,1,.6);
        }
        if (d.ham && ((d.state==='waiting' && old.state!=='waiting') || (d.need && !old.need) || (d.dash > 0 && !(old.dash > 0)) || (d.pause > 0 && !(old.pause > 0))))
          effect('squeak',d.dash > 0 ? .34 : .2,{ syrian: 1, dwarf: 1.25, teddy: .86 }[d.id],.4);
        if (d.shell && ((d.state==='waiting' && old.state!=='waiting') || (d.hide > 0 && !(old.hide > 0)))) effect('clop',.5);
        if (d.bird) {
          const pitch = { parrot: .74, cockatiel: 1, canary: 1.25 }[d.id];
          if (d.squawk > (old.squawk || 0)) effect('squawk',.3,pitch,1);
          else if ((d.state==='waiting' && old.state!=='waiting') || (d.need && !old.need) || (d.warn > 0 && !(old.warn > 0)) || (singing(d) && !old.singing)) effect('tweet',.2,pitch,2);
        }
        if (d.eat > (old.eat || 0)) effect('crunch',.46);
        if (d.state==='zoom' && old.state!=='zoom') effect('skid',.38);
        if (d.stress>=TUNE.bowAt && old.stress<TUNE.bowAt) effect('alert',.28,.92,1);
        if (isDog(d) && d.stress>=TUNE.wiggleAt && d.stress<TUNE.bowAt && old.stress<TUNE.wiggleAt)
          effect('whine',.48,{husky:.82,beagle:.95,corgi:.89,poodle:1.1,terrier:1.24,golden:.86,chihuahua:1.38,dane:.7,dachshund:1.22,shepherd:.8}[d.id]||1,2);
        if (d.state!=='station' && !(!isDog(d) && d.state==='leashed') && !(d.ham && !(d.dash > 0)) && !d.shell && !d.bird && Math.hypot(d.x-old.x,d.y-old.y)>.35) {
          walking = true;
          running ||= d.state==='zoom';
          old.until = G.t+.11;
        }
        walking ||= old.until > G.t;
      }
      Object.assign(old,{x:d.x,y:d.y,state:d.state,stress:d.stress,bark:d.barkIn,eat:d.eat,need:d.need,flee:d.flee,dash:d.dash,pause:d.pause,hide:d.hide,warn:d.warn,squawk:d.squawk,singing:singing(d)});
    });
    loop('paws',walking,.16);
    if (walking && loops.has('paws')) loops.get('paws').source.playbackRate.value = running ? 1.55 : 1;
    for (const key of ['bath','trim','dry']) {
      const busy = G.dogs.some(d=>d.station?.kind===STEPS[key].at && nextStep(d)===key &&
        (key==='dry' || G.players.some(p=>p.work===d.station)));
      loop(key==='bath'?'wash':key==='dry'?'dryer':'trim',busy,key === 'dry' ? .11 : .23);
    }
  }
  return {tick};
})();
