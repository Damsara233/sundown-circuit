(() => {
"use strict";
const $ = id => document.getElementById(id);
const stage = $('stage'), cv = $('cv');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- constants ---------- */
const SEG = 200, ROAD = 2000, RUMBLE = 3, CAM_H = 1000;
const CAM_D = 1 / Math.tan(50 * Math.PI / 180), PLAYER_Z = CAM_H * CAM_D;
const DRAW = 230, LAPS = 3, MAXS = SEG * 60, CARW = 0.3, TUNNEL_H = 2300, FOGN = 24;
const KMH = 290 / MAXS, M = (290 / 3.6) / MAXS;
const CARLEN = SEG * 3.2;   // a 4.3 m car, in game units
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (v, m) => ((v % m) + m) % m;
const DIFF = [
  { name:'Rookie', lo:.58, hi:.72, ahead:.9, behind:1.02 },
  { name:'Pro',    lo:.80, hi:.93,  ahead:.965, behind:1.04 },
  { name:'Ace',    lo:.94, hi:1.055, ahead:.98, behind:1.05 }
];
const RIVALS = [['Nova','#e8463a',1],['Rook','#2f74e6',4],['Jinx','#8e5cf2',9],['Blitz','#f07a2b',12],['Comet','#e9edf4',23],['Zephyr','#14a9b6',31],['Moss','#2ea860',44]];

/* ---------- track ---------- */
const segs = [];
const lastY = () => segs.length ? segs[segs.length - 1].y2 : 0;
const ease = (a, b, p) => a + (b - a) * (.5 - Math.cos(p * Math.PI) / 2);
function road(enter, hold, leave, curve, hill, zone) {
  const startY = lastY(), endY = startY + hill * SEG, total = enter + hold + leave;
  for (let n = 0; n < total; n++) {
    const c = n < enter ? curve * Math.pow(n / enter, 2) : n < enter + hold ? curve : ease(curve, 0, (n - enter - hold) / leave);
    segs.push({ i:segs.length, curve:c, y1:lastY(), y2:ease(startY, endY, (n + 1) / total), zone, sprites:[],
      a:{z:0,sx:0,sy:0,sw:0,k:0}, b:{z:0,sx:0,sy:0,sw:0,k:0}, clip:0, grid:null, gantry:false });
  }
}
function buildClassic() {
road(20,60,20, 0, 0,'meadow');
road(40,80,40, 2.2, 0,'meadow');
road(20,30,20, 0, 18,'forest');
road(30,40,30, -3, 0,'forest');
road(30,40,30, 3, -18,'forest');
road(40,140,40, 2.6, 0,'coast');
road(30,80,30, 0, 14,'coast');
road(20,20,20, 0, -14,'coast');
road(40,60,40, 4.8, 0,'rock');
road(10,40,10, 0, 0,'rock');
road(10,130,10, -.8, 0,'tunnel');
road(30,60,30, -3, 22,'forest');
road(30,40,30, 0, -22,'forest');
road(40,70,40, 4, 10,'meadow');
road(20,30,20, -4, -10,'meadow');
road(20,30,20, 4, 0,'meadow');
road(40,80,40, 3, 0,'meadow');
road(20,60,20, 0, -lastY() / SEG,'meadow');
}
let N = 0, TRACK = 0, trackId = 'sundown', track = TRACKS[0], K0 = 1;
const segAt = d => segs[Math.floor(mod(d, TRACK) / SEG) % N];
const gridDist = slot => -SEG * 2 - slot * SEG * 4;
const gridX = slot => slot % 2 ? .45 : -.45;

/* ---------- scenery ---------- */
const KINDS = {
  cactus:{w:700,h:1800,hit:.35},
  palm:{w:1500,h:2800,hit:.2}, pine:{w:1100,h:2200,hit:.3}, tree:{w:1500,h:1800,hit:.25}, bush:{w:800,h:520,hit:.7},
  rock:{w:1100,h:700,hit:.8}, chevL:{w:520,h:700,hit:.9}, chevR:{w:520,h:700,hit:.9},
  board0:{w:2300,h:1400,hit:.9}, board1:{w:2300,h:1400,hit:.9}, board2:{w:2300,h:1400,hit:.9}, board3:{w:2300,h:1400,hit:.9},
  stand:{w:4200,h:2100,hit:.96}
};
function decorate() {
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const side = () => rnd() < .5 ? -1 : 1;
  const add = (i, kind, offset) => segs[mod(i, N)].sprites.push({ kind, offset });
  for (let i = -44; i < 72; i += 22) { add(i, 'stand', -1.45); add(i, 'stand', 1.45); }
  let board = 0;
  for (let i = 0; i < N; i++) {
    const s = segs[i], z = s.zone, startArea = i < 84 || i > N - 52;
    if (Math.abs(s.curve) >= 2.9 && i % 12 === 0 && z !== 'tunnel') add(i, s.curve > 0 ? 'chevR' : 'chevL', s.curve > 0 ? -1.22 : 1.22);
    if (startArea) continue;
    if ((z === 'desert' || z === 'city') && i % 190 === 95) { add(i, 'board' + (board % 4), (board % 2 ? -1 : 1) * 1.35); board++; }
    if (z === 'meadow') {
      if (i % 6 === 0) add(i, rnd() < .6 ? 'tree' : 'bush', side() * (1.6 + rnd() * 3));
      if (i % 110 === 55) { add(i, 'board' + (board % 4), (board % 2 ? -1 : 1) * 1.35); board++; }
    } else if (z === 'forest') {
      if (i % 3 === 0) add(i, 'pine', side() * (1.4 + rnd() * 3.2));
      if (i % 11 === 0) add(i, 'bush', side() * (1.2 + rnd()));
    } else if (z === 'coast') {
      if (i % 9 === 0) add(i, 'palm', -(1.25 + rnd() * .4));
      if (i % 5 === 0) add(i, rnd() < .5 ? 'bush' : 'tree', -(2.3 + rnd() * 3));
      if (i % 26 === 13) add(i, 'palm', 1.3 + rnd() * .3);
    } else if (z === 'rock') {
      if (i % 5 === 0) add(i, 'rock', side() * (1.4 + rnd() * 2.5));
      if (i % 13 === 0 && trackId === 'sundown') add(i, 'pine', side() * (2.6 + rnd() * 2));
    } else if (z === 'desert') {
      if (i % 9 === 0) add(i, rnd() < .65 ? 'cactus' : 'rock', side() * (1.5 + rnd() * 3));
    } else if (z === 'snow') {
      if (i % 4 === 0) add(i, 'pine', side() * (1.5 + rnd() * 3));
      if (i % 17 === 0) add(i, 'rock', side() * (1.5 + rnd() * 2));
    } else if (z === 'city') {
      if (i % 24 === 0) add(i, 'palm', side() * (1.6 + rnd()));
    }
  }
  for (let slot = 0; slot < 8; slot++) segAt(gridDist(slot) + SEG).grid = gridX(slot);
  segs[3].gantry = true;
}

/* lay out the chosen track: the same segment list drives physics, scenery and the map */
function loadTrack(id) {
  track = TRACKS.find(t => t.id === id) || TRACKS[0]; trackId = track.id;
  segs.length = 0; buildClassic();
  K0 = Math.PI * 2 / segs.reduce((a, s) => a + s.curve, 0);
  if (track.pts) {
    const step = SEG * M, path = pathCurves(track.pts, track.length, step);
    segs.length = 0;
    path.turn.forEach((turn, i) => {
      let zone = track.zones[0][1];
      for (const [from, z] of track.zones) if (i / path.turn.length >= from) zone = z;
      segs.push({ i, curve:turn / K0, y1:0, y2:0, zone, sprites:[], grid:null, gantry:false });
    });
  }
  N = segs.length; TRACK = N * SEG;
  decorate();
  buildMap();
}

/* ---------- sprite art ---------- */
const PX = .14;
function makeArt(kind, draw) {
  const c = document.createElement('canvas');
  c.width = Math.round(KINDS[kind].w * PX); c.height = Math.round(KINDS[kind].h * PX);
  draw(c.getContext('2d'), c.width, c.height);
  return c;
}
function poly(c, pts, fill) {
  c.fillStyle = fill; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath(); c.fill();
}
function disc(c, x, y, r, fill) { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
function drawChevron(dir) {
  return (c, w, h) => {
    c.fillStyle = '#4a4f59'; c.fillRect(w*.44, h*.55, w*.12, h*.45);
    c.fillStyle = '#14161d'; c.fillRect(0, h*.05, w, h*.58);
    for (let i = 0; i < 2; i++) {
      const x = w * (.14 + i * .38), a = w * .34;
      const p = [[x, h*.12], [x + a*.45, h*.12], [x + a, h*.34], [x + a*.45, h*.56], [x, h*.56], [x + a*.55, h*.34]];
      poly(c, dir > 0 ? p : p.map(([px, py]) => [w - px, py]), '#ffcc2f');
    }
  };
}
function drawBoard(title, sub, bg, fg) {
  return (c, w, h) => {
    c.fillStyle = '#3a3f4a'; c.fillRect(w*.12, h*.6, w*.05, h*.4); c.fillRect(w*.83, h*.6, w*.05, h*.4);
    c.fillStyle = '#f4f1e6'; c.fillRect(0, 0, w, h*.68);
    c.fillStyle = bg; c.fillRect(w*.025, h*.035, w*.95, h*.61);
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `italic 800 ${h*.25}px "Barlow Condensed","Arial Narrow",sans-serif`;
    c.fillText(title, w/2, h*.26, w*.88);
    c.font = `700 ${h*.11}px "Barlow Condensed","Arial Narrow",sans-serif`;
    c.fillText(sub, w/2, h*.5, w*.86);
  };
}
/* ---------- colours ---------- */
const paint = (body, num) => ({ body, num });
let carIdx = 0, paintColor = PAINTS[0], busy = false;
const RIVAL_CARS = [1, 2, 3, 4, 0, 2, 1];

/* ---------- state ---------- */
let state = 'menu', before = 'racing', diff = 1, race = null, preview = null, muted = false, clock = 0, ready = false, fxOpen = false, manual = false;
const events = [];
const keys = { left:false, right:false, gas:false, brake:false, boost:false, drift:false };
const pad = { left:false, right:false, brake:false, boost:false, drift:false };
let touchMode = false;
function store(key, val) {
  try { if (val === undefined) return JSON.parse(localStorage.getItem(key)); localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  return null;
}
muted = !!store('sundown.muted');

function newRace() {
  const d = DIFF[diff];
  const rivals = RIVALS.map(([name, color, num], i) => ({
    name, paint:paint(color, num), dist:gridDist(i), x:gridX(i), lane:[-.55,.5,.05,-.3,.3,-.6,.6][i],
    skill:lerp(d.hi, d.lo, i / 6), speed:0, steer:0, yaw:0, finished:0, pct:0
  }));
  return { t:0, rivals, lapStart:0, lap:1, laps:[], pos:8, cd:0, hold:.45 + Math.random() * .7, lit:0, done:0, shake:0, hitCool:0, endShown:false,
    p:{ dist:gridDist(7), x:gridX(7), speed:0, steer:0, boost:.5, slip:false, boosting:false, braking:false, throttle:0, spin:0, vx:0, yaw:0, drift:0, driftT:0, ice:false, course:0, yawRate:0, slipA:0, spun:0, wrong:0 } };
}

/* ---------- audio ---------- */
let ac = null, snd = null;
function audioInit() {
  try {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    const out = ac.createGain(); out.gain.value = muted ? 0 : .6; out.connect(ac.destination);
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), lp = ac.createBiquadFilter(), eg = ac.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; lp.type = 'lowpass'; lp.Q.value = 3; eg.gain.value = 0;
    o1.connect(lp); o2.connect(lp); lp.connect(eg); eg.connect(out); o1.start(); o2.start();
    const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const ns = ac.createBufferSource(); ns.buffer = buf; ns.loop = true;
    const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 500;
    const ng = ac.createGain(); ng.gain.value = 0; ns.connect(nf); nf.connect(ng); ng.connect(out); ns.start();
    const sf = ac.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1700; sf.Q.value = 7;
    const sg = ac.createGain(); sg.gain.value = 0; ns.connect(sf); sf.connect(sg); sg.connect(out);
    snd = { out, o1, o2, lp, eg, nf, ng, buf, sf, sg };
  } catch (e) { ac = null; snd = null; }
}
function engineSound(on, rev, throttle, rough, wind, squeal) {
  if (!snd) return;
  const t = ac.currentTime, f = 46 + rev * 118;
  snd.sg.gain.setTargetAtTime(on && squeal ? .3 : 0, t, .07);
  snd.sf.frequency.setTargetAtTime(1500 + rev * 600, t, .1);
  snd.o1.frequency.setTargetAtTime(f, t, .035); snd.o2.frequency.setTargetAtTime(f * .503, t, .035);
  snd.lp.frequency.setTargetAtTime(280 + rev * 900 + throttle * 450, t, .05);
  snd.eg.gain.setTargetAtTime(on ? .045 + throttle * .055 : 0, t, .08);
  snd.nf.frequency.setTargetAtTime(rough ? 130 : 800, t, .1);
  snd.ng.gain.setTargetAtTime(on ? (rough ? .4 : wind * .05) : 0, t, .08);
}
function tone(freq, dur, type, vol, delay) {
  if (!snd) return;
  const o = ac.createOscillator(), gn = ac.createGain(), t = ac.currentTime + (delay || 0);
  o.type = type || 'square'; o.frequency.value = freq;
  gn.gain.setValueAtTime(vol || .12, t); gn.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(gn); gn.connect(snd.out); o.start(t); o.stop(t + dur + .05);
}
function thud(vol) {
  if (!snd) return;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), gn = ac.createGain(), t = ac.currentTime;
  s.buffer = snd.buf; f.type = 'lowpass'; f.frequency.value = 420;
  gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(.001, t + .28);
  s.connect(f); f.connect(gn); gn.connect(snd.out); s.start(t); s.stop(t + .3);
}
function setMuted(m) {
  muted = m; store('sundown.muted', m);
  if (snd) snd.out.gain.setTargetAtTime(m ? 0 : .6, ac.currentTime, .02);
  $('bSound').setAttribute('aria-pressed', String(!m));
}

/* ---------- screens ---------- */
let toastTimer = 0;
function toast(msg, secs) {
  const el = $('toast'); el.textContent = msg; el.classList.add('show');
  toastTimer = secs || 1.4;
}
const fmt = t => { const c = Math.round(t * 100); return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2,'0')}.${String(c % 100).padStart(2,'0')}`; };
const ordinal = n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
function releaseAll() { for (const k in keys) keys[k] = false; for (const k in pad) pad[k] = false; document.querySelectorAll('.tbtn.on').forEach(b => b.classList.remove('on')); }
function show() {
  const racing = state === 'racing' || state === 'countdown' || state === 'paused' || state === 'finished';
  $('menu').hidden = state !== 'menu' || fxOpen || !ready;
  $('fxPanel').hidden = !fxOpen;
  $('paused').hidden = state !== 'paused' || fxOpen;
  $('result').hidden = !(state === 'finished' && race.endShown);
  $('hud').hidden = !racing || (state === 'finished' && race.endShown);
  $('touch').hidden = !(touchMode && (state === 'racing' || state === 'countdown'));
  $('lamps').hidden = !(state === 'countdown' || (state === 'racing' && race.t < .7));
  if (state === 'menu') showRecord();
}
const bestKey = () => 'sundown.best.' + trackId + '.' + diff;
const best = () => store(bestKey()) || (trackId === 'sundown' ? store('sundown.best.' + diff) : null);
function showRecord() {
  const r = best(), el = $('record');
  el.hidden = !(r && r.race);
  if (r && r.race) el.textContent = `Your best on ${track.name}, ${DIFF[diff].name}: ${fmt(r.race)} race, ${fmt(r.lap)} lap.`;
}
function start() {
  if (busy) return;
  audioInit(); releaseAll();
  race = newRace(); state = 'countdown'; fxOpen = false; events.length = 0; GFX.reset();
  $('toast').classList.remove('show'); toastTimer = 0;
  if (document.activeElement) document.activeElement.blur();
  show();
}
function pause() {
  if (state !== 'racing' && state !== 'countdown') return;
  before = state; state = 'paused'; releaseAll(); show();
  $('bResume').focus({ preventScroll:true });
}
function resume() {
  if (state !== 'paused') return;
  audioInit(); state = before; if (document.activeElement) document.activeElement.blur(); show();
}
function quit() { state = 'menu'; race = null; preview = newRace(); fxOpen = false; releaseAll(); GFX.reset(); show(); }

function setTouch(on) {
  if (touchMode === on) return;
  touchMode = on;
  stage.classList.toggle('is-touch', on);
  if (on) $('tl').appendChild($('speedBox')); else $('br').appendChild($('speedBox'));
  $('bl').hidden = on;
  show();
}

/* ---------- simulation ---------- */
const wrapGap = (a, b) => mod(a - b + TRACK / 2, TRACK) - TRACK / 2;
function position() {
  let pos = 1;
  for (const r of race.rivals) if (r.finished || r.dist > race.p.dist) pos++;
  return pos;
}
function crash(vol, shake) {
  const R = race;
  if (R.hitCool > 0) return;
  R.hitCool = .35; R.shake = shake; thud(vol);
  events.push({ type:'crash', shake }); if (events.length > 12) events.shift();
}
function endDrift(reward) {
  const p = race.p;
  if (reward && p.driftT > .6) {
    const big = p.driftT > 1.5;
    p.speed += MAXS * (big ? .09 : .045); p.boost = Math.min(1, p.boost + (big ? .22 : .1));
    events.push({ type:'kick', big }); toast(big ? 'Super drift!' : 'Drift boost', .9);
    tone(big ? 1180 : 880, .16, 'triangle', .18);
  }
  p.drift = 0; p.driftT = 0; p.spun = 0;
}
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
/* The car has its own heading (yaw) and its own direction of travel (course), both measured from the road.
   With grip the two stay together. When the rear lets go they separate, and the car can rotate all the way round. */
function updatePlayer(dt, auto) {
  const R = race, p = R.p, seg = segAt(p.dist), C = CARS[carIdx], sp = p.speed / MAXS;
  let steerIn = (keys.right || pad.right ? 1 : 0) - (keys.left || pad.left ? 1 : 0);
  let gas = keys.gas || touchMode, brake = keys.brake || pad.brake, boost = keys.boost || pad.boost, slide = keys.drift || pad.drift;
  if (auto) { steerIn = 0; gas = sp < .42; brake = sp > .55; boost = false; slide = false; }
  // the wheel winds on progressively, snaps back quickly, and counter-steers quicker still
  const wind = !steerIn ? 9 : p.steer * steerIn < 0 ? 12 : 6;
  p.steer += clamp(steerIn - p.steer, -dt * wind, dt * wind);
  p.ice = track.theme === 'snow' && GFX.wetAt(p.dist, p.x) > .45;
  const grip = C.grip * (p.ice ? .65 : 1), off = Math.abs(p.x) > 1.08;
  const V = p.speed * M;                                   // metres per second
  const bend = seg.curve * K0 / (SEG * M);                 // road curvature, radians per metre
  const turning = bend * V * Math.cos(p.course);           // how fast the road itself is turning under the car
  let slipA = wrapA(p.yaw - p.course);

  if (!p.drift && !auto && V > 3 && !off && steerIn !== 0 && slide) { p.drift = steerIn; p.driftT = 0; p.spun = 0; p.yawRate += steerIn * (.9 + .4 * C.drift); }
  if (!p.drift && !auto && slide && gas && V <= 3 && steerIn !== 0) { p.drift = steerIn; p.driftT = 0; p.spun = 0; }

  if (auto) {                                              // after the flag the car drives itself home
    p.yaw = wrapA(p.yaw) * Math.exp(-dt * 3); p.course = p.yaw; p.yawRate = 0;
    p.x += (-p.x * 1.2) * dt;
  } else if (p.drift) {
    const handbrake = slide && brake;                      // rear wheels locked: free to spin
    const donut = V < 17 && slide && gas;
    const free = handbrake || donut;
    // the tyres can only push so hard, and a sliding car's line bends by that push
    const tyre = Math.abs(slipA) < 1.9 ? Math.sin(slipA) * 80 * grip / Math.max(V, 24) : 0;
    if (free) {
      p.yawRate += (p.steer * 4.3 - p.yawRate) * (1 - Math.exp(-dt * 6));
    } else {
      // into the slide or more throttle swings the tail wider; counter-steer or lift off to catch it
      const into2 = p.steer * p.drift, held = slide || into2 > .25;
      const angle = held ? clamp(.34 + .36 * into2 + (p.throttle ? .14 : -.1), 0, .95) * (.75 + .25 * C.drift) : 0;
      const want = tyre + (p.drift * angle - slipA) * 4;
      p.yawRate += (want - p.yawRate) * (1 - Math.exp(-dt * 5));   // weight: the nose takes a moment to answer
      if (slide && into2 < -.85 && Math.abs(slipA) < .15) { p.drift = -p.drift; p.yawRate += p.drift * 1.1; }   // flick it the other way
    }
    p.yaw += (p.yawRate - turning) * dt;
    p.course += (tyre - turning) * dt;
    const before = slipA; slipA = wrapA(p.yaw - p.course);
    p.spun += wrapA(slipA - before);
    if (Math.abs(p.spun) >= Math.PI * 1.9) {
      p.spun = 0; p.boost = Math.min(1, p.boost + .3); toast('360!', 1.1); tone(1320, .2, 'triangle', .2);
      events.push({ type:'kick', big:true });
    }
    if (!free) { p.driftT += dt; p.boost = Math.min(1, p.boost + dt * .09 * C.drift * Math.min(1, Math.abs(slipA) * 2)); }
    if (V < 2 && !donut) { p.course = p.yaw; endDrift(false); }
    else if (!slide && p.steer * p.drift < .3 && Math.abs(slipA) < .14) endDrift(true);   // caught it: the tyres hook up again
    if (off && p.drift) p.driftT = 0;
  } else {
    const pace = Math.abs(V), dir = V < 0 ? -1 : 1;           // steering acts the other way in reverse
    const ease = (a, b) => { const t = clamp((pace - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    // full lock is limited by what the tyres can hold, so fast corners need the brakes
    const lock = Math.min(pace / 5.2, 78 * grip / Math.max(pace, 1));
    p.yawRate += (dir * p.steer * lock - p.yawRate) * (1 - Math.exp(-dt * 11 * grip));
    p.yaw += (p.yawRate - turning) * dt;
    p.course -= turning * dt;
    p.course += wrapA(p.yaw - p.course) * (1 - Math.exp(-dt * 7 * grip * grip));
    // on straights only, the car settles if you let go; bends are all yours
    const off0 = Math.abs(wrapA(p.yaw)) < Math.PI / 2 ? wrapA(p.yaw) : wrapA(p.yaw - Math.PI);
    if (!steerIn && Math.abs(off0) < .4 && Math.abs(bend) < .006) { const fix = off0 * Math.min(1, dt * 3) * Math.min(1, pace / 20); p.yaw -= fix; p.course -= fix; }
    slipA = wrapA(p.yaw - p.course);
  }
  p.yaw = wrapA(p.yaw); p.course = wrapA(p.course); p.slipA = slipA;

  p.boosting = boost && !brake && p.boost > .01 && p.speed > MAXS * .2;
  p.braking = brake;
  p.throttle = brake ? 0 : (gas || p.boosting) ? 1 : 0;
  const vmax = MAXS * C.top, top = p.boosting ? vmax * 1.18 : vmax;
  // the engine only pushes the car along its course as far as it is pointing that way
  const push = p.drift ? Math.cos(slipA) : 1;
  // brake first; keep holding it once stopped and the car backs up
  if (brake && p.drift) p.speed = Math.max(Math.min(p.speed, 0), p.speed - MAXS * (Math.abs(slipA) > 1 ? .6 : .28) * dt);
  else if (brake) p.speed = p.speed > 0 ? Math.max(0, p.speed - MAXS * 1.05 * dt) : Math.max(-MAXS * .2, p.speed - MAXS * .16 * dt);
  else if (p.boosting) p.speed = p.speed < top ? Math.min(top, p.speed + MAXS * .42 * push * dt) : p.speed - MAXS * .1 * dt;
  else if (gas) p.speed = p.speed <= vmax ? Math.min(vmax, p.speed + (MAXS * .27 * (1.3 - sp) * C.acc + MAXS * .012) * push * dt) : p.speed - MAXS * .09 * dt;
  else p.speed -= Math.sign(p.speed) * Math.min(Math.abs(p.speed), MAXS * .22 * dt);
  if (p.drift) p.speed -= MAXS * (.03 + .09 * Math.pow(Math.sin(slipA), 2)) * sp * 1.4 * dt;   // tyre scrub
  else p.speed -= MAXS * .05 * Math.max(0, Math.abs(p.steer) - .5) * sp * Math.abs(sp) * dt;
  if (off && p.speed > MAXS * .32) p.speed -= MAXS * .75 * dt;
  p.speed = clamp(p.speed, -MAXS * .2, MAXS * 1.3);

  p.x += p.speed * M * Math.sin(p.course) / 7 * dt;
  const limit = seg.zone === 'tunnel' ? 1.02 : 2.4;
  if (Math.abs(p.x) > limit) {
    p.x = Math.sign(p.x) * limit;
    p.course = Math.cos(p.course) >= 0 ? 0 : Math.PI;
    p.yaw -= wrapA(p.yaw - p.course) * Math.min(1, dt * 5);   // the barrier swings the nose back
    if (seg.zone === 'tunnel') { p.speed -= MAXS * .5 * dt; if (p.speed > MAXS * .45) crash(.25, .15); }
  }
  p.wrong = !auto && Math.cos(p.course) < -.3 && p.speed > MAXS * .08 ? p.wrong + dt : 0;
  if (p.wrong > .8) { toast('Wrong way', .5); p.wrong = .5; }

  p.slip = p.speed > MAXS * .45 && R.rivals.some(r => { const d = wrapGap(r.dist, p.dist); return d > CARLEN && d < SEG * 22 && Math.abs(r.x - p.x) < CARW * .8; });
  if (p.boosting) p.boost -= dt * .3; else p.boost += dt * (p.slip ? .2 : .04);
  p.boost = clamp(p.boost, 0, 1);
  p.spin = mod(p.spin + p.speed * dt * .02, 660);
  p.dist += p.speed * Math.cos(p.course) * dt;

  /* rival contact */
  for (const r of R.rivals) {
    const d = wrapGap(r.dist, p.dist), dx = p.x - r.x;
    if (Math.abs(dx) >= CARW * .92 || Math.abs(d) >= CARLEN) continue;
    const away = dx === 0 ? 1 : Math.sign(dx);
    if (d > CARLEN * .6 && p.speed > r.speed) {
      endDrift(false); p.speed = r.speed * .86; r.speed = Math.min(r.speed * 1.04, MAXS); p.dist -= CARLEN - d;
      p.x += away * .07; crash(.5, .3);
    } else {
      p.x += away * dt * 1.3; r.x = clamp(r.x - away * dt * 1.1, -.95, .95);
    }
  }
  /* scenery */
  if (Math.abs(p.x) > 1.05 && seg.zone !== 'tunnel') {
    for (let k = 0; k < 2; k++) for (const s of segAt(p.dist + k * SEG).sprites) {
      const K = KINDS[s.kind], w = K.w / ROAD;
      const mid = s.offset < 0 ? s.offset - w / 2 : s.offset + w / 2;
      if (Math.abs(p.x - mid) < (w * K.hit + CARW * .8) / 2) {
        if (p.speed > MAXS * .22) { crash(.8, .6); endDrift(false); p.speed = MAXS * .2; }
        p.x -= Math.sign(mid) * dt * 2.5;
      }
    }
  }
}
function updateRivals(dt) {
  const R = race, p = R.p, d = DIFF[diff], all = [p, ...R.rivals];
  for (const r of R.rivals) {
    const ahead = segAt(r.dist + SEG * 18);
    let top = MAXS * r.skill * (track.pace || 1) * (1 - Math.max(0, Math.abs(ahead.curve) - 1.5) * .025);
    const lead = r.dist - p.dist;
    if (!p.done) { if (lead > SEG * 160) top *= d.ahead; else if (lead < -SEG * 110) top *= d.behind; }
    let target = r.lane + clamp(ahead.curve * .11, -.45, .45);
    for (const o of all) {
      if (o === r) continue;
      const gap = wrapGap(o.dist, r.dist);
      if (gap > 0 && gap < SEG * 17 && Math.abs(o.x - r.x) < CARW * 1.2 && r.speed > o.speed * .96) {
        target = o.x > .02 ? o.x - CARW * 1.55 : o.x + CARW * 1.55;
        if (gap < CARLEN * 1.3 && Math.abs(o.x - r.x) < CARW) top = Math.min(top, o.speed * .97);
      }
    }
    target = clamp(target, -.82, .82);
    let tight = 0;
    for (let k = 4; k <= 44; k += 8) tight = Math.max(tight, Math.abs(segAt(r.dist + SEG * k).curve));
    if (tight) top = Math.min(top, Math.sqrt(60 * r.skill * r.skill * SEG * M / (tight * K0)) / M);
    if (r.speed < top) r.speed = Math.min(top, r.speed + MAXS * (.2 + r.skill * .06) * (1.3 - r.speed / MAXS) * dt);
    else r.speed = Math.max(top, r.speed - MAXS * .7 * dt);
    const move = clamp(target - r.x, -dt * .85, dt * .85);
    if (r.speed > MAXS * .05) r.x += move;
    r.steer += (clamp(move / dt * .8 + segAt(r.dist).curve * .12, -1, 1) - r.steer) * Math.min(1, dt * 6);
    const bend = segAt(r.dist).curve, kick = Math.abs(bend) > 2.6 && r.speed > MAXS * .5 ? Math.sign(bend) * Math.min(.34, (Math.abs(bend) - 2.6) * .13) : 0;
    r.yaw += (kick + r.steer * .09 - r.yaw) * Math.min(1, dt * 5);
    r.dist += r.speed * dt;
    if (!r.finished && r.dist >= LAPS * TRACK) r.finished = R.t;
  }
  // rivals never drive through one another
  for (let i = 0; i < R.rivals.length; i++) for (let j = i + 1; j < R.rivals.length; j++) {
    const a = R.rivals[i], b = R.rivals[j], dx = a.x - b.x;
    if (Math.abs(dx) < CARW * 1.05 && Math.abs(wrapGap(a.dist, b.dist)) < CARLEN) {
      const push = (dx < 0 ? -1 : 1) * dt * .7;
      a.x = clamp(a.x + push, -.9, .9); b.x = clamp(b.x - push, -.9, .9);
    }
  }
}
function finish() {
  const R = race, p = R.p;
  R.pos = position(); p.done = true; state = 'finished'; R.done = 0;
  releaseAll();
  const bestLap = Math.min(...R.laps), old = best() || {};
  const newRaceBest = !old.race || R.t < old.race;
  store(bestKey(), { race:newRaceBest ? R.t : old.race, lap:Math.min(bestLap, old.lap || Infinity) });
  R.finishTime = R.t; R.newBest = newRaceBest;
  toast(R.pos === 1 ? 'You win!' : `${ordinal(R.pos)} place`, 2);
  (R.pos <= 3 ? [523, 659, 784, 1047] : [392, 330, 294]).forEach((f, i) => tone(f, .35, 'triangle', .22, i * .13));
}
function showResults() {
  const R = race;
  const rows = R.rivals.map(r => ({ name:r.name, color:r.paint.body,
    time:r.finished || R.t + (LAPS * TRACK - r.dist) / (MAXS * r.skill * (track.pace || 1) * .96) }));
  rows.sort((a, b) => a.time - b.time);
  rows.splice(R.pos - 1, 0, { name:'You', color:paintColor, time:R.finishTime, you:true });
  const win = rows[0].time;
  $('rHead').textContent = R.pos === 1 ? 'You win!' : `You finished ${ordinal(R.pos)}`;
  $('rSub').textContent = `${track.name}, ${CARS[carIdx].name}, ${DIFF[diff].name} rivals. Race ${fmt(R.finishTime)}, best lap ${fmt(Math.min(...R.laps))}.${R.newBest ? ' New personal best.' : ''}`;
  const body = $('rTable'); body.textContent = '';
  rows.forEach((row, i) => {
    const tr = document.createElement('tr'); if (row.you) tr.className = 'you';
    const c1 = document.createElement('td'), c2 = document.createElement('td'), c3 = document.createElement('td'), chip = document.createElement('i');
    c1.textContent = i + 1; chip.style.background = row.color; if (row.you) chip.style.background = '#171204';
    c2.append(chip, row.name); c3.textContent = i === 0 ? fmt(row.time) : '+' + Math.max(0, row.time - win).toFixed(2);
    tr.append(c1, c2, c3); body.append(tr);
  });
  R.endShown = true; show();
  $('bAgain').focus({ preventScroll:true });
}
function update(dt) {
  clock += dt;
  if (toastTimer > 0 && state !== 'paused') { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('show'); }
  if (state === 'menu') return;
  if (state === 'paused') return;
  const R = race, p = R.p;
  R.shake = Math.max(0, R.shake - dt); R.hitCool = Math.max(0, R.hitCool - dt);
  if (state === 'countdown') {
    R.cd += dt;
    const lit = Math.min(5, Math.floor(R.cd / .55));
    if (lit > R.lit) { R.lit = lit; tone(440, .16, 'square', .1); }
    p.throttle = keys.gas ? 1 : 0;
    if (R.cd > .55 * 6 + R.hold) { state = 'racing'; toast('Go!', 1); tone(880, .5, 'square', .16); show(); }
    return;
  }
  R.t += dt;
  if (R.t >= .7 && !$('lamps').hidden) $('lamps').hidden = true;
  updatePlayer(dt, state === 'finished');
  updateRivals(dt);
  if (state === 'finished') {
    R.done += dt;
    if (R.done > 1.8 && !R.endShown) showResults();
    return;
  }
  if (p.dist >= R.lap * TRACK) {
    const lapTime = R.t - R.lapStart, prev = R.laps.length ? Math.min(...R.laps) : Infinity;
    R.laps.push(lapTime); R.lapStart = R.t; R.lap++;
    if (R.lap > LAPS) { R.lap = LAPS; finish(); return; }
    if (R.lap === LAPS) { toast('Final lap', 2); tone(660, .18); tone(880, .3, 'square', .12, .18); }
    else { toast(lapTime < prev && prev < Infinity ? `Best lap ${fmt(lapTime)}` : `Lap ${fmt(lapTime)}`, 2); tone(660, .2); }
  }
  const pos = position();
  if (pos < R.pos && R.t > 1) { const box = $('posBox'); box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop'); tone(990, .09, 'triangle', .16); }
  R.pos = pos;
}

/* ---------- map ---------- */
const mapEl = $('map'), mg = mapEl.getContext('2d');
const mapPts = [];
const mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = 300;
function buildMap() {
  let h = 0, x = 0, y = 0;
  mapPts.length = 0;
  for (const s of segs) { h += s.curve * K0; x += Math.cos(h); y += Math.sin(h); mapPts.push([x, y]); }
  const ex = x, ey = y;
  mapPts.forEach((pt, i) => { pt[0] -= ex * (i + 1) / N; pt[1] -= ey * (i + 1) / N; });
  const xs = mapPts.map(p => p[0]), ys = mapPts.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const sc = 250 / Math.max(maxX - minX, maxY - minY);
  mapPts.forEach(pt => { pt[0] = 150 + (pt[0] - (minX + maxX) / 2) * sc; pt[1] = 150 + (pt[1] - (minY + maxY) / 2) * sc; });
  const c = mapBase.getContext('2d');
  c.clearRect(0, 0, 300, 300);
  c.strokeStyle = 'rgba(247,243,232,.75)'; c.lineWidth = 9; c.lineJoin = 'round'; c.beginPath();
  mapPts.forEach(([px, py], i) => i ? c.lineTo(px, py) : c.moveTo(px, py));
  c.closePath(); c.stroke();
  c.fillStyle = '#ff5a4f'; c.fillRect(mapPts[0][0] - 5, mapPts[0][1] - 14, 10, 28);
}
function drawMap() {
  mg.clearRect(0, 0, 300, 300); mg.drawImage(mapBase, 0, 0);
  const dot = (d, col, r) => { const [x, y] = mapPts[Math.floor(mod(d, TRACK) / SEG) % N]; disc(mg, x, y, r + 3, '#0c1220'); disc(mg, x, y, r, col); };
  for (const r of race.rivals) dot(r.dist, r.paint.body, 7);
  dot(race.p.dist, paintColor, 11);
}

/* ---------- HUD ---------- */
const cache = {};
const text = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
const leds = Array.from($('leds').children), lamps = Array.from($('lamps').children);
const GEARS = [0, .17, .33, .49, .65, .81, 1.19];
function revs(speed) {
  const sp = speed / MAXS;
  let gear = 1; while (gear < 6 && sp >= GEARS[gear]) gear++;
  return { gear, rev:clamp((sp - GEARS[gear-1]) / (GEARS[gear] - GEARS[gear-1]), 0, 1) };
}
function hud() {
  if (!race) { engineSound(false, 0, 0, false, 0); return; }
  const R = race, p = R.p;
  let { gear, rev } = revs(Math.abs(p.speed));
  if (state === 'countdown') rev = p.throttle ? .7 + Math.sin(clock * 30) * .06 : .06;
  const running = state === 'racing' || state === 'countdown' || (state === 'finished' && !R.endShown);
  const revTone = gear === 1 || state === 'countdown' ? rev : .35 + rev * .65;
  engineSound(running, revTone, p.throttle, running && Math.abs(p.x) > 1.08 && p.speed > 500, p.speed / MAXS, running && state === 'racing' && !!p.drift);
  lamps.forEach((l, i) => l.classList.toggle('on', state === 'countdown' && i < R.lit && R.cd <= .55 * 5 + R.hold + .55));
  if ($('hud').hidden) return;
  text('hPos', String(state === 'countdown' ? 8 : R.pos));
  text('hLap', `${R.lap}/${LAPS}`);
  text('hTime', fmt(state === 'finished' ? R.finishTime : R.t - R.lapStart));
  text('hBest', R.laps.length ? fmt(Math.min(...R.laps)) : '-:--.--');
  text('hSpeed', String(Math.round(Math.abs(p.speed) * KMH)));
  text('hGear', p.speed < -50 ? 'R' : String(gear));
  const lit = p.speed > 100 || state === 'countdown' ? Math.round(2 + rev * 9) : 0;
  leds.forEach((l, i) => l.classList.toggle('on', i < lit));
  $('hBoost').style.width = (p.boost * 100).toFixed(1) + '%';
  $('tBoost').style.setProperty('--charge', p.boost.toFixed(3));
  $('boostBox').classList.toggle('slip', p.slip);
  text('hBoostLabel', p.drift ? (p.driftT > 1.5 ? 'Super drift' : p.driftT > .6 ? 'Drift ready' : 'Drifting') : p.slip ? 'Slipstream' : p.ice ? 'Ice' : 'Boost \u00b7 Space');
  let front = null, back = null;
  for (const r of R.rivals) {
    const d = r.dist - p.dist;
    if (d > 0) { if (!front || d < front.d) front = { d, r }; } else if (!back || -d < back.d) back = { d:-d, r };
  }
  const other = front || back;
  text('hGapLabel', front ? 'Ahead' : 'Behind');
  text('hGapName', other.r.name);
  text('hGapTime', (other.d / Math.max(p.speed, MAXS * .6)).toFixed(1) + ' s');
  drawMap();
}

/* ---------- input ---------- */
const KEYMAP = { ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right', ArrowUp:'gas', KeyW:'gas', ArrowDown:'brake', KeyS:'brake', Space:'boost', ShiftLeft:'drift', ShiftRight:'drift', KeyK:'drift' };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = KEYMAP[e.code];
  const driving = state === 'racing' || state === 'countdown';
  if (fxOpen) { if (e.code === 'Escape') { e.preventDefault(); openFx(false); } return; }
  if (k && driving) { e.preventDefault(); keys[k] = true; if (touchMode) setTouch(false); return; }
  if (e.repeat) { if (e.code === 'Space' || e.code === 'Enter') e.preventDefault(); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') { if (driving) pause(); else if (state === 'paused') resume(); e.preventDefault(); }
  else if (e.code === 'KeyM') setMuted(!muted);
  else if (e.code === 'KeyF' && !$('bFull').hidden) $('bFull').click();
  else if (e.code === 'KeyR' && (state === 'paused' || (state === 'finished' && race.endShown))) start();
  else if (e.code === 'Enter' && state === 'menu' && ready && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); start(); }
});
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); if (ac) ac.suspend(); } else if (ac) ac.resume(); });
for (const [id, k] of [['tLeft','left'],['tRight','right'],['tBrake','brake'],['tDrift','drift'],['tBoost','boost']]) {
  const el = $(id);
  const set = on => { pad[k] = on; el.classList.toggle('on', on); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (err) {} audioInit(); set(true); });
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(ev, () => set(false));
}
stage.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouch(true); }, true);

// Racing fills the whole screen. Browsers only allow this from a click or key press.
function startFull() {
  if (document.fullscreenEnabled && !document.fullscreenElement) {
    const done = stage.requestFullscreen(); if (done) done.catch(() => {});
  }
  start();
}
$('bStart').onclick = startFull;
$('bAgain').onclick = startFull;
$('bRestart').onclick = startFull;
$('bResume').onclick = resume;
$('bQuit').onclick = quit;
$('bMenu').onclick = quit;
$('bPause').onclick = () => state === 'paused' ? resume() : pause();
$('bSound').onclick = e => { setMuted(!muted); e.currentTarget.blur(); };
if (document.fullscreenEnabled) $('bFull').onclick = e => {
  e.currentTarget.blur();
  const done = document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen();
  if (done) done.catch(() => {});
}; else $('bFull').hidden = true;
document.querySelectorAll('input[name="diff"]').forEach(r => r.addEventListener('change', () => { diff = +r.value; store('sundown.diff', diff); showRecord(); }));

/* ---------- effects panel ---------- */
function openFx(on) {
  fxOpen = on; releaseAll(); show();
  if (on) $('fxDone').focus({ preventScroll:true });
}
function saveLook() { store('sundown.look', { fx:GFX.fx, grade:GFX.grade, quality:GFX.quality }); }
function initLook() {
  const saved = store('sundown.look') || {};
  const auto = matchMedia('(pointer: coarse)').matches ? 'medium' : 'high';
  GFX.setQuality(['low','medium','high'].includes(saved.quality) ? saved.quality : auto);
  if (saved.grade) GFX.setGrade(saved.grade);
  if (reduced) GFX.fx.blur = false;
  for (const k in GFX.fx) {
    if (saved.fx && typeof saved.fx[k] === 'boolean') GFX.fx[k] = saved.fx[k];
    const box = $('fx_' + k); box.checked = GFX.fx[k];
    box.addEventListener('change', () => { GFX.setFx(k, box.checked); saveLook(); });
  }
  for (const [name, set] of [['grade', v => GFX.setGrade(v)], ['quality', v => GFX.setQuality(v)]]) {
    $(name + '_' + GFX[name]).checked = true;
    document.querySelectorAll(`input[name="${name}"]`).forEach(r => r.addEventListener('change', () => { set(r.value); saveLook(); }));
  }
  $('bFx').onclick = $('bFx2').onclick = () => openFx(true);
  $('fxDone').onclick = () => openFx(false);
}

/* ---------- garage and track picker ---------- */
function showCar() {
  const C = CARS[carIdx];
  $('carName').textContent = C.name; $('carBlurb').textContent = C.blurb;
  const stat = (id, v, lo, hi) => { $(id).style.width = (20 + 80 * clamp((v - lo) / (hi - lo), 0, 1)).toFixed(0) + '%'; };
  stat('sTop', C.top, .96, 1.06); stat('sAcc', C.acc, .93, 1.16); stat('sGrip', C.grip, .86, 1.24); stat('sDrift', C.drift, .7, 1.25);
  $('trackBlurb').textContent = track.blurb;
}
function pickCar(i, color) {
  carIdx = mod(i, CARS.length); paintColor = color || paintColor;
  store('sundown.car', [carIdx, paintColor]);
  GFX.setCar(carIdx, paintColor); showCar();
}
async function pickTrack(id) {
  if (busy || id === trackId) return;
  busy = true; loadTrack(id); preview = newRace(); store('sundown.track', trackId);
  $('loading').hidden = false; $('menu').hidden = true;
  $('loading').querySelector('h2').textContent = 'Building ' + track.name;
  try {
    await GFX.setTrack(world(), (label, f) => { $('loadStep').textContent = label; $('loadBar').style.width = f * 100 + '%'; });
  } catch (e) { console.error(e); busy = false; return fail('That track could not be built. Reload the page.'); }
  busy = false; $('loading').hidden = true; showCar(); show();
  $('tr_' + trackId).focus({ preventScroll:true });
}
function initGarage() {
  const box = $('swatches');
  PAINTS.forEach((color, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.style.background = color;
    b.setAttribute('aria-label', 'Paint ' + (i + 1)); b.setAttribute('aria-pressed', String(color === paintColor));
    b.onclick = () => { for (const o of box.children) o.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-pressed', 'true'); pickCar(carIdx, color); };
    box.append(b);
  });
  $('carPrev').onclick = () => pickCar(carIdx - 1);
  $('carNext').onclick = () => pickCar(carIdx + 1);
  $('tr_' + trackId).checked = true;
  document.querySelectorAll('input[name="track"]').forEach(r => r.addEventListener('change', () => pickTrack(r.value)));
  showCar();
}
const world = () => ({ segs, N, SEG, TRACK, M, K:K0, trackId, theme:track.theme, name:track.name });

/* ---------- boot ---------- */
let last = 0;
function draw(dt) {
  if (!ready) return;
  GFX.draw({ state, race:race || preview, results:!!(race && race.endShown) }, dt);
}
function frame(now) {
  const dt = clamp((now - last) / 1000 || 0, 0, .1); last = now;
  if (!manual) {
    const steps = Math.max(1, Math.ceil(dt * 60 - .1));
    if (dt > 0) for (let i = 0; i < steps; i++) update(dt / steps);
    draw(dt); hud(); GFX.adapt(dt);
  }
  requestAnimationFrame(frame);
}
function fail(msg) { $('loadStep').textContent = msg; $('loadBar').parentNode.hidden = true; $('loading').querySelector('h2').textContent = 'Can\u2019t start 3D'; }
async function boot(saved) {
  const d = saved && saved.diff != null ? saved.diff : store('sundown.diff');
  if (d === 0 || d === 1 || d === 2) { diff = d; $('d' + d).checked = true; }
  setMuted(muted);
  const savedCar = store('sundown.car');
  if (savedCar && CARS[savedCar[0]] && PAINTS.includes(savedCar[1])) [carIdx, paintColor] = savedCar;
  loadTrack((saved && saved.track) || store('sundown.track') || 'sundown');
  initGarage();
  if (matchMedia('(pointer: coarse)').matches) setTouch(true);
  preview = newRace();
  if (!window.THREE) return fail('The 3D library did not load. Check your connection and reload.');
  try {
    initLook();
    await (document.fonts ? Promise.race([document.fonts.load('italic 800 40px "Barlow Condensed"'), new Promise(r => setTimeout(r, 1500))]).catch(() => {}) : null);
    const size = () => GFX.resize(stage.clientWidth, stage.clientHeight);
    size();
    await GFX.init(Object.assign(world(), { canvas:cv, carIdx, paintColor, cars:RIVAL_CARS, maxs:MAXS, road:ROAD, kinds:KINDS, rivals:RIVALS, gridDist, gridX, events, reduced,
      art:{ drawBoard, drawChevron } }), (label, f) => { $('loadStep').textContent = label; $('loadBar').style.width = f * 100 + '%'; });
    size();
    new ResizeObserver(size).observe(stage);
  } catch (e) { console.error(e); return fail('This device or browser could not start WebGL 2 graphics.'); }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; $('loading').hidden = false; fail('The graphics driver stopped. Reload the page, or pick Low quality.'); });
  if (saved && saved.race) { race = Object.assign(newRace(), saved.race); state = 'paused'; before = saved.before || 'racing'; }
  ready = true; $('loading').hidden = true; show();
  requestAnimationFrame(frame);
}
if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({
  diff, track:trackId, before:state === 'paused' ? before : state,
  race:race && (state === 'racing' || state === 'countdown' || state === 'paused') ? race : null
}));
window.__sundown = { get state() { return state; }, get race() { return race; }, get ready() { return ready; }, set manual(v) { manual = v; }, keys, start, update, draw, hud, pause, resume, quit, openFx, get segments() { return N; }, get trackLength() { return TRACK; }, bend:d => segAt(d).curve * K0 / (SEG * M), pickTrack, pickCar };
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot);
else boot((window.claude && window.claude.hot && window.claude.hot.data) || {});
})();
