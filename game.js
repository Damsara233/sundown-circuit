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
const pad = { gas:false, brake:false, boost:false, drift:false };
// the on-screen steering wheel: drag it round like a real one, let go and it swings back
const wheel = { steer:0, angle:0, finger:null, at:0 }, WHEEL_LOCK = 100;   // degrees of turn each way
let touchMode = false;

/* ---------- tilt steering (phone gyroscope): turn the phone like a steering wheel ---------- */
const tilt = { on:false, steer:0, angle:0, raw:0, seen:false };
const TILT_FULL = { low:40, normal:28, high:18 };           // degrees of turn for full lock
let tiltSense = 'normal';
const canTilt = () => !!window.DeviceOrientationEvent && (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches);
function onTilt(e) {
  if (e.beta === null || e.gamma === null) return;
  const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
  // which way is down, in the phone's own axes, then how far that leans along the screen's width
  const downX = Math.cos(b) * Math.sin(g), downY = -Math.sin(b);
  const turned = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0);
  const a = ((turned % 360) + 360) % 360;
  const across = a === 90 ? -downY : a === 270 ? downY : a === 180 ? -downX : downX;
  tilt.raw = Math.asin(clamp(across, -1, 1)) * 180 / Math.PI;
  tilt.seen = true;
}
function readTilt(dt) {
  if (!tilt.on || !tilt.seen) { tilt.steer = tilt.angle = 0; return; }
  tilt.angle += (tilt.raw - tilt.angle) * (1 - Math.exp(-dt * 18));          // smooths out hand shake
  const mag = clamp((Math.abs(tilt.angle) - 2.5) / (TILT_FULL[tiltSense] - 2.5), 0, 1);
  tilt.steer = Math.sign(tilt.angle) * Math.pow(mag, 1.25);
}
function showTilt() {
  $('tiltSet').hidden = !canTilt();
  $('tilt_' + (tilt.on ? tiltSense : 'off')).checked = true;
  stage.classList.toggle('is-tilt', tilt.on);
  $('tiltHint').textContent = tilt.on ? 'Turn the phone like a steering wheel. Keep screen rotation locked.' : '';
}
// iPhones only hand over motion data after asking, and only from a tap
async function setTilt(value, save) {
  let on = value !== 'off' && canTilt();
  if (on) {
    tiltSense = value;
    const ask = window.DeviceOrientationEvent.requestPermission;
    if (ask) { try { on = (await ask.call(window.DeviceOrientationEvent)) === 'granted'; } catch (e) { on = false; } }
  }
  tilt.on = on; tilt.steer = tilt.angle = 0;
  removeEventListener('deviceorientation', onTilt);
  if (on) addEventListener('deviceorientation', onTilt);
  if (save) store('sundown.tilt', on ? tiltSense : 'off');
  showTilt();
  if (value !== 'off' && !on) $('tiltHint').textContent = 'Motion access was not allowed, so tilt is off.';
}

/* ---------- weather ---------- */
const WEATHERS = ['clear', 'rain', 'storm'];
let weather = 'clear';
const rainy = () => track.theme !== 'snow' && weather !== 'clear';
// how much of its dry grip the road still gives
const roadGrip = zone => !rainy() || zone === 'tunnel' ? 1 : weather === 'storm' ? .83 : .88;
function showWeather() {
  const snow = track.theme === 'snow';
  for (const w of WEATHERS) { const el = $('wx_' + w); el.checked = w === weather; el.disabled = snow; }
  $('weatherHint').textContent = snow ? 'Frost Peak always has snow.' : weather === 'clear' ? '' : 'Wet road: brake a little earlier.';
}
function pickWeather(w) {
  if (!WEATHERS.includes(w)) return;
  weather = w; store('sundown.weather', w); GFX.setWeather(w); showWeather();
}

/* ---------- game controller (Gamepad API, standard layout: Xbox, PlayStation and most others) ---------- */
const stick = { steer:0, gas:0, brake:0, boost:false, drift:false };
let padHeld = [], padSeen = false;
function gamepad() {
  try {
    const list = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter(g => g && g.connected);
    return list.find(g => g.mapping === 'standard') || list[0] || null;
  } catch (e) { return null; }                               // some embedded pages are not allowed to read controllers
}
function pollPad() {
  const gp = gamepad();
  if (!gp) { Object.assign(stick, { steer:0, gas:0, brake:0, boost:false, drift:false }); padHeld = []; return; }
  const val = i => gp.buttons[i] ? gp.buttons[i].value : 0;
  const held = gp.buttons.map(b => b.pressed || b.value > .5);
  const hit = i => held[i] && !padHeld[i];
  // left stick with a dead zone and a gentle curve, so small movements are precise; the d-pad also steers
  const ax = gp.axes[0] || 0, mag = clamp((Math.abs(ax) - .12) / .83, 0, 1);
  stick.steer = held[14] ? -1 : held[15] ? 1 : Math.sign(ax) * Math.pow(mag, 1.4);
  const dead = v => v < .05 ? 0 : clamp((v - .05) / .9, 0, 1);
  stick.gas = dead(val(7)); stick.brake = dead(val(6));       // right and left triggers
  stick.drift = !!(held[0] || held[4]);                       // A / cross, or LB
  stick.boost = !!(held[2] || held[5]);                       // X / square, or RB
  const busyWith = stick.gas || stick.brake || mag || held.some(Boolean);
  if (busyWith && touchMode) setTouch(false);
  if (!padSeen && busyWith) { padSeen = true; toast('Controller ready', 1.4); }
  if (!fxOpen && ready && !busy) {
    if (state === 'menu') {
      if (hit(0) || hit(9)) startFull();
      else if (hit(14)) pickCar(carIdx - 1);
      else if (hit(15)) pickCar(carIdx + 1);
      else if ((hit(12) || hit(13)) && track.theme !== 'snow') pickWeather(WEATHERS[mod(WEATHERS.indexOf(weather) + (hit(13) ? 1 : -1), 3)]);
    } else if (state === 'paused') {
      if (hit(0) || hit(9)) resume(); else if (hit(1)) quit();
    } else if (state === 'finished' && race.endShown) {
      if (hit(0) || hit(9)) startFull(); else if (hit(1)) quit();
    } else if (hit(9)) pause();
  }
  padHeld = held;
}
function rumble(strength) {
  const gp = gamepad(), motor = gp && gp.vibrationActuator;
  if (motor && motor.playEffect) motor.playEffect('dual-rumble', { duration:180, strongMagnitude:clamp(strength, 0, 1), weakMagnitude:clamp(strength * .6, 0, 1) }).catch(() => {});
}
function store(key, val) {
  try { if (val === undefined) return JSON.parse(localStorage.getItem(key)); localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  return null;
}
muted = !!store('sundown.muted');

function newRace() {
  const d = DIFF[diff];
  const rivals = RIVALS.map(([name, color, num], i) => ({
    name, paint:paint(color, num), dist:gridDist(i), x:gridX(i), lane:[-.55,.5,.05,-.3,.3,-.6,.6][i],
    skill:lerp(d.hi, d.lo, i / 6), speed:0, steer:0, yaw:0, finished:0, pct:0, ax:0, ay:0, sus:newSusp()
  }));
  return { t:0, rivals, lapStart:0, lap:1, laps:[], pos:8, cd:0, hold:.45 + Math.random() * .7, lit:0, done:0, shake:0, hitCool:0, endShown:false,
    p:{ dist:gridDist(7), x:gridX(7), speed:0, steer:0, boost:.5, slip:false, boosting:false, braking:false, throttle:0, spin:0, yaw:0, drift:0, driftT:0, ice:false, course:0, yawRate:0, slipA:0, spun:0, wrong:0, vy:0, thr:0, brk:0, ax:0, ay:0, delta:0, kick:0, stuck:0, mix:0, settle:0, recover:0, wheelSpeed:0, sus:newSusp() } };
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
    const rh = ac.createBiquadFilter(); rh.type = 'highpass'; rh.frequency.value = 900;
    const rl = ac.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 7000;
    const rg = ac.createGain(); rg.gain.value = 0; ns.connect(rh); rh.connect(rl); rl.connect(rg); rg.connect(out);
    snd = { out, o1, o2, lp, eg, nf, ng, buf, sf, sg, rg };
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
// a sharp crack, then a long low roll
function thunder(delay, vol) {
  if (!snd || state === 'paused') return;
  const t = ac.currentTime + delay;
  for (const [freq, gain, length, rate] of [[1400, vol * .5, .35, 1], [170, vol, 2.8, .55], [90, vol * .8, 3.6, .35]]) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = snd.buf; s.loop = true; s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(gain, t + (length > 1 ? .25 : .02)); g.gain.exponentialRampToValueAtTime(.001, t + length);
    s.connect(f); f.connect(g); g.connect(snd.out); s.start(t); s.stop(t + length + .1);
  }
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
function releaseAll() { wheel.finger = null; wheel.angle = wheel.steer = 0; drawWheel(); for (const k in keys) keys[k] = false; for (const k in pad) pad[k] = false; document.querySelectorAll('.tbtn.on').forEach(b => b.classList.remove('on')); }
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
const bestKey = () => 'sundown.best.' + trackId + (trackId === 'sundown' ? '' : '2') + (rainy() ? '.wet' : '') + '.' + diff;   // new layouts start with fresh records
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
  R.p.recover = .7;
  if (R.hitCool > 0) return;
  R.hitCool = .35; R.shake = shake; thud(vol); rumble(shake * 1.6);
  events.push({ type:'crash', shake }); if (events.length > 12) events.shift();
}
function endDrift(reward) {
  const p = race.p;
  if (reward && p.driftT > .6) {
    const big = p.driftT > 1.5;
    p.kick = big ? 1.1 : .6; p.boost = Math.min(1, p.boost + (big ? .22 : .1));
    events.push({ type:'kick', big }); toast(big ? 'Super drift!' : 'Drift boost', .9);
    tone(big ? 1180 : 880, .16, 'triangle', .18);
  }
  p.drift = 0; p.driftT = 0; p.spun = 0;
}
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

/* ---------- vehicle physics ----------
   Two-axle tyre model in metres and seconds. The car has a heading (yaw), a forward speed, a sideways
   speed (vy) and a yaw rate. Each axle makes a sideways force from its own slip angle and load.
   Positive is to the right. Drifting adds a counter-steer helper so a keyboard can hold a slide. */
const WB_F = 1.35, WB_R = 1.35, WB = WB_F + WB_R, CG_H = .45, VTOP = 290 / 3.6, HALF = 7;
const PEAK = .11, POWER = 560, LAUNCH = 15, ROLL_DRAG = .6;
const gripAt = v => 30 + .0035 * v * v;                       // m/s^2 the tyres hold, downforce included
// force builds to a peak at the tyre's best slip angle, then eases off as the tyre slides
function tyre(alpha) {
  const t = alpha / PEAK, a = Math.abs(t);
  if (a <= 1) return t * (1.5 - .5 * t * t);
  const k = clamp((a - 1) / 2.5, 0, 1);
  return Math.sign(t) * (1 - .16 * k * k * (3 - 2 * k));
}
const dragFor = C => (POWER * C.acc / (VTOP * C.top) - ROLL_DRAG) / Math.pow(VTOP * C.top, 2);
const engineAt = (C, v) => Math.min(LAUNCH * C.acc, POWER * C.acc / Math.max(v, 1));
const approach = (v, to, step) => v + clamp(to - v, -step, step);

/* ---------- suspension: a sprung body on four spring-damper corners, shared by every car ----------
   h = heave (up), pitch (+ nose down), roll (+ right side down). Wheel order: front left, front right, rear left, rear right. */
const WHEEL_X = [-.9, .9, -.9, .9], WHEEL_Z = [WB_F, WB_F, -WB_R, -WB_R];
const SPRING = 49, BUMP = 3.8, REBOUND = 5.6, ANTIROLL = 170, TRAVEL = .08;
// height of the ground above the road surface, metres: flat asphalt, ridged kerbs, uneven grass
function groundAt(s, x) {
  const a = Math.abs(x) / HALF;
  if (a < 1) return 0;
  if (a < 1.14) return .028 * Math.abs(Math.sin(s * 2.4));
  return Math.max(0, .022 + .022 * Math.sin(s * .9 + x * 2.1) * Math.sin(s * .37 - x * 1.3) + .012 * Math.sin(s * 1.9 + x * 3.1));
}
const newSusp = () => ({ h:0, vh:0, pitch:0, vp:0, roll:0, vr:0, w:[0, 0, 0, 0], c:[0, 0, 0, 0], rough:0 });
function suspend(q, dt, ax, ay, dist, x, yaw) {
  const s = dist * M, cos = Math.cos(yaw), sin = Math.sin(yaw);
  let F = 0, Mp = -ax * CG_H, Mr = -ay * CG_H, rough = 0;
  for (let i = 0; i < 4; i++) {
    const at = s + WHEEL_Z[i] * cos - WHEEL_X[i] * sin, side = x * HALF + WHEEL_X[i] * cos + WHEEL_Z[i] * sin;
    q.w[i] += (groundAt(at, side) - q.w[i]) * (1 - Math.exp(-dt * 45));          // the tyre takes the sharp edge off
    const comp = q.w[i] - (q.h - q.pitch * WHEEL_Z[i] - q.roll * WHEEL_X[i]);
    const rate = clamp((comp - q.c[i]) / dt, -1.5, 1.5); q.c[i] = comp;
    let f = SPRING * comp + (rate > 0 ? BUMP : REBOUND) * rate;
    if (Math.abs(comp) > TRAVEL) f += (comp - Math.sign(comp) * TRAVEL) * SPRING * 5;   // bump stops
    F += f; Mp -= f * WHEEL_Z[i]; Mr -= f * WHEEL_X[i]; rough += Math.abs(rate);
  }
  Mr -= ANTIROLL * q.roll + 6 * q.vr;
  q.vh += F * dt; q.h += q.vh * dt;
  q.vp += Mp / 1.7 * dt; q.pitch += q.vp * dt;
  q.vr += Mr / .75 * dt; q.roll += q.vr * dt;
  q.rough += (rough / 4 - q.rough) * (1 - Math.exp(-dt * 10));
}

function updatePlayer(dt, auto) {
  const R = race, p = R.p, seg = segAt(p.dist), C = CARS[carIdx];
  let steerIn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  // keys and touch are all or nothing; a controller stick and triggers give every step in between
  if (!steerIn) steerIn = stick.steer || wheel.steer || tilt.steer;
  // one thumb cannot hold the gas pedal and Drift together, so Drift keeps the gas on
  let gasAmt = keys.gas || pad.gas || pad.drift ? 1 : stick.gas, brkAmt = keys.brake || pad.brake ? 1 : stick.brake;
  let gas = gasAmt > 0, brake = brkAmt > .08, boost = keys.boost || pad.boost || stick.boost, slide = keys.drift || pad.drift || stick.drift;
  if (auto) { steerIn = 0; slide = false; boost = false; brake = false; gas = false; }

  p.ice = track.theme === 'snow' && GFX.wetAt(p.dist, p.x) > .45;
  const off = Math.abs(p.x) > 1.08;
  let vx = p.speed * M, vy = p.vy, r = p.yawRate, slipA = wrapA(p.yaw - p.course);
  const pace = Math.abs(vx);
  const surface = (p.ice ? .6 : 1) * (off ? .65 : 1) * roadGrip(seg.zone);
  const G = gripAt(pace) * C.grip * surface;
  const bend = seg.curve * K0 / (SEG * M);                 // road curvature, radians per metre

  // steering wheel: winds on slower the faster you go, centres quickly, counter-steers quickest
  const wind = !steerIn ? 9 : p.steer * steerIn < 0 ? 12 : 7.5 - 4 * clamp(pace / 60, 0, 1);
  p.steer = approach(p.steer, steerIn, wind * dt);
  // full lock at speed is just past the angle where the front tyres work best
  let lock = Math.min(.6, WB * G / Math.max(pace * pace, 1) + PEAK * (1.06 - .1 * clamp(pace / 80, 0, 1)));
  if (!p.drift && p.steer * slipA < 0) lock = Math.max(lock, Math.min(.6, Math.abs(slipA) + PEAK * .6));   // counter-steer can follow a slide
  const delta = p.steer * lock;

  // pedals come in progressively
  const wantBoost = boost && !brake && p.boost > .01 && vx > VTOP * .2;
  const throttleTo = brake ? 0 : wantBoost ? 1 : gasAmt;
  p.thr = approach(p.thr, throttleTo, dt * (throttleTo > p.thr ? 4 : 9));
  p.brk = approach(p.brk, brake ? brkAmt : 0, dt * (brake && brkAmt > p.brk ? 4.5 : 10));
  p.boosting = wantBoost; p.braking = brake && vx > .5; p.throttle = brake ? 0 : (gas || wantBoost) ? 1 : 0;
  p.kick = Math.max(0, p.kick - dt);

  if (!p.drift && !auto && !off && Math.abs(steerIn) > .2 && slide && (vx > 11 || (gas && vx > -1))) {
    p.drift = Math.sign(steerIn); p.driftT = 0; p.spun = 0; p.mix = 0;
    vx = Math.hypot(vx, vy) * (vx < 0 ? -1 : 1);
  }

  // forces along the car
  const cd = dragFor(C);
  let drive = p.thr * engineAt(C, pace) * (.82 + .18 * clamp(pace / 9, 0, 1));      // eases off the line
  if (p.boosting) drive += 11;
  if (p.kick > 0 && !brake) drive += 8;
  const engineBrake = 3.4 * C.acc * (1 - p.thr) * clamp(pace / 14, 0, 1);
  const drag = Math.sign(vx) * engineBrake + cd * vx * pace * (p.boosting || p.kick > 0 ? .72 : 1) + Math.sign(vx) * Math.min(pace * 4, ROLL_DRAG + (off && pace > 24 ? 14 : 0));
  const ax0 = vx;
  let sdot, xdot;

  if (auto) {                                              // after the flag the car drives itself home
    vx = approach(vx, VTOP * .45, 12 * dt); vy = 0; r = 0; slipA = 0;
    p.yaw = wrapA(p.yaw) * Math.exp(-dt * 3); p.course = p.yaw; p.x += (-p.x * 1.2) * dt;
    sdot = vx; xdot = 0; p.drift = 0;
  } else if (p.drift) {
    let V = vx;                                            // while sliding, vx holds the speed along the line of travel
    const handbrake = slide && brake, donut = V < 17 && slide && gas, free = handbrake || donut;
    const into = p.steer * p.drift, held = slide || into > .25;
    const beta = slipA * p.drift;                          // how far the nose points inside the line
    let aLat;                                              // what bends the line of travel, toward the drift side
    if (free) {
      aLat = Math.abs(slipA) < 1.9 ? Math.sin(slipA) * G * .7 : 0;
      r += (p.steer * 4.2 - r) * (1 - Math.exp(-dt * 5.5));
    } else {
      p.mix = Math.min(1, p.mix + dt * 3.5);                // weight takes a moment to swing over
      const slideLat = p.drift * G * clamp(.48 + .34 * into + .22 * Math.sin(beta), .08, .95);
      aLat = lerp(clamp(p.ay, -G, G), slideLat, p.mix);
      const angle = held ? clamp(.36 + .32 * into + .16 * (p.thr - .6), 0, .9) * (.72 + .28 * C.drift) * clamp(1.16 - V / 260, .84, 1.08) : 0;
      const want = aLat / Math.max(V, 12) + (p.drift * angle - slipA) * 3.8 * (.35 + .65 * p.mix);
      r += (want - r) * (1 - Math.exp(-dt * 9 / C.inertia));
      if (p.mix < .7 && slide && V > 11) r += p.drift * (.8 + .5 * C.drift) * 3.2 * dt;   // the handbrake breaks the rear loose
      if (slide && into < -.85 && Math.abs(slipA) < .15) { p.drift = -p.drift; r += p.drift * 1.1; }   // flick it the other way
    }
    // sliding tyres scrub speed off; the engine only helps as far as the car points where it is going
    V += (drive * Math.max(0, Math.cos(slipA)) * .9 - (2 + 13 * Math.pow(Math.sin(slipA), 2)) * clamp(V / 30, 0, 1)
      - (brake ? (handbrake ? 14 : C.brake * .6) : slide ? 3 : 0) - drag) * dt;
    if (brake) V = Math.max(0, V);
    V = Math.max(V, -2);
    const courseRate = aLat / Math.max(Math.abs(V), 17);
    sdot = V * Math.cos(p.course); xdot = V * Math.sin(p.course);
    p.yaw += (r - bend * sdot) * dt;
    p.course += (courseRate - bend * sdot) * dt;
    const before = slipA; slipA = wrapA(p.yaw - p.course);
    p.spun += wrapA(slipA - before);
    if (Math.abs(p.spun) >= Math.PI * 1.9) {
      p.spun = 0; p.boost = Math.min(1, p.boost + .3); toast('360!', 1.1); tone(1320, .2, 'triangle', .2);
      events.push({ type:'kick', big:true });
    }
    vx = V; vy = -V * Math.sin(slipA);
    if (!free) { p.driftT += dt; p.boost = Math.min(1, p.boost + dt * .09 * C.drift * Math.min(1, Math.abs(slipA) * 2)); }
    const caught = !slide && into < .3 && Math.abs(slipA) < .11;
    if ((Math.abs(V) < 4 && !donut) || caught) {
      vx = V * Math.cos(slipA);
      if (Math.abs(V) < 4) { vy = 0; slipA = 0; p.course = p.yaw; }
      endDrift(caught); p.settle = .35;                      // tyres take up load again gradually
    }
    if (off && p.drift) p.driftT = 0;
  } else {
    // weight moves forward under braking and back under power
    const shift = clamp(p.ax * CG_H / (WB * 60), -.1, .08);
    const loadF = WB_R / WB - shift, loadR = WB_F / WB + shift;
    const braking = p.brk * C.brake * (p.ice ? .55 : 1) * (off ? .8 : 1) * (.5 + .5 * roadGrip(seg.zone));
    const useF = Math.sqrt(1 - Math.pow(clamp(braking * .5 / G, 0, .8), 2));
    const useB = Math.sqrt(1 - Math.pow(clamp(braking * .25 / G, 0, .5), 2));
    const useD = Math.sqrt(1 - Math.pow(clamp(drive * .45 / G, 0, .7), 2));
    const hand = slide ? .45 : 1;                           // handbrake held in a straight line
    const u = Math.max(pace, 4);
    const af = Math.atan2(vy + WB_F * r, u) - delta * (vx < 0 ? -1 : 1);
    const ar = Math.atan2(vy - WB_R * r, u);
    // cornering moves load onto the outside tyres, which give back less than the inside ones lose
    const across = Math.min(.45, Math.abs(p.ay) * CG_H / (1.8 * 35));
    const uneven = 1 - Math.min(.14, p.sus.rough * .3);      // a tyre bouncing over bumps grips less
    p.settle = Math.max(0, p.settle - dt);
    const take = (1 - p.settle * 1.2) * uneven;
    const capF = G * loadF * useF * (1 - .2 * across * across) * take;
    let capR = G * loadR * C.rear * useB * useD * (1 - .12 * across * across) * take;
    capR = Math.max(capR, capF * 1.04) * hand;              // the rear stays planted under braking unless the handbrake is on
    const Ff = -capF * tyre(af), Fr = -capR * tyre(ar);
    let rdot = (WB_F * Ff * Math.cos(delta) - WB_R * Fr) / C.inertia;
    // stability: never let the car rotate much faster than its tyres could turn it
    const rMax = G / u * 1.2 + (slide ? 1 : 0);
    if (Math.abs(r) > rMax) rdot -= (r - Math.sign(r) * rMax) * 8;
    r += rdot * dt;
    if (p.recover > 0 && !steerIn) r *= Math.exp(-dt * 3);   // settle down after a knock
    vy += (Ff * Math.cos(delta) + Fr - vx * r) * dt;
    // at walking pace (and in reverse) the car simply follows its wheels
    const roll = vx < 0 ? 1 : 1 - clamp((pace - 3) / 8, 0, 1);
    if (roll > 0) {
      const k = 1 - Math.exp(-dt * 20 * roll), rk = vx * Math.tan(delta) / WB;
      r += (rk - r) * k; vy += (rk * WB_R * .3 - vy) * k;
    }

    // brake first; keep holding it once stopped and the car backs up
    if (brake && vx <= .4) vx = gas ? 0 : Math.max(-16, vx - 7 * dt);
    else if (vx < -.4 && gas) vx = Math.min(0, vx + 22 * dt);
    else {
      let next = vx + (drive - drag - Math.abs(Ff * Math.sin(delta)) * .6 + vy * r * .5 - (slide ? 6 : 0)) * dt;
      if (braking > 0 && vx > 0) next = Math.max(0, next - braking * dt);
      vx = next;
    }
    sdot = vx * Math.cos(p.yaw) - vy * Math.sin(p.yaw);
    xdot = vx * Math.sin(p.yaw) + vy * Math.cos(p.yaw);
    p.yaw += (r - bend * sdot) * dt;
    slipA = -Math.atan2(vy, Math.max(Math.abs(vx), 2)) * (vx < 0 ? 0 : 1);
    p.course = p.yaw - slipA;
  }
  p.yaw = wrapA(p.yaw); p.course = wrapA(p.course); p.slipA = slipA;
  vx = clamp(vx, -16, VTOP * 1.3); r = clamp(r, -4.5, 4.5);
  p.ax = lerp(p.ax, clamp((vx - ax0) / dt, -45, 30), 1 - Math.exp(-dt * 9));
  p.ay = clamp(vx * r, -55, 55);
  p.speed = vx / M; p.vy = vy; p.yawRate = r;
  // front wheels blend between where the driver points them and the counter-steer a slide needs
  p.delta = p.drift ? lerp(delta, clamp(-slipA * .85 + p.steer * .12, -.6, .6), p.mix) : approach(p.delta, delta, dt * 5);
  p.recover = Math.max(0, p.recover - dt);
  p.wheelSpeed = slide && brake ? 0 : vx * (p.drift ? Math.max(.3, Math.cos(slipA)) : 1);

  p.x += xdot / HALF * dt;
  p.dist += sdot / M * dt;

  /* barriers: a hit costs speed once; sliding along them only scrapes a little off */
  const edge = (seg.zone === 'tunnel' ? 1.17 : 2.55);
  const reach = (Math.abs(Math.cos(p.yaw)) * 1.02 + Math.abs(Math.sin(p.yaw)) * 2.15) / HALF;
  if (Math.abs(p.x) + reach > edge) {
    const side = Math.sign(p.x), into = Math.max(0, xdot * side);
    p.x = side * (edge - reach);
    if (into > 0) {
      const hit = into > 4;
      const along = sdot - Math.sign(sdot) * Math.min(Math.abs(sdot), hit ? into * .45 : 5 * dt);
      setVelocity(p, along, hit ? -side * into * .2 : 0);
      if (hit) p.yawRate *= .4;
      if (into > 9) { crash(clamp(into / 40, .2, .8), clamp(into / 60, .1, .5)); endDrift(false); }
    }
    const lined = Math.cos(p.yaw) >= 0 ? 0 : Math.PI;       // the barrier swings the body parallel
    if (Math.sin(p.yaw) * side * (vx < 0 ? -1 : 1) > 0) p.yaw = wrapA(p.yaw - wrapA(p.yaw - lined) * Math.min(1, dt * (7 + into * .3)));
  }
  p.wrong = !auto && Math.cos(p.course) < -.3 && p.speed > MAXS * .08 ? p.wrong + dt : 0;
  if (p.wrong > .8) { toast('Wrong way', .5); p.wrong = .5; }

  p.slip = p.speed > MAXS * .45 && R.rivals.some(o => { const d = wrapGap(o.dist, p.dist); return d > CARLEN && d < SEG * 22 && Math.abs(o.x - p.x) < CARW * .8; });
  if (p.slip && p.thr > .5) p.speed += 2.5 / M * dt;
  if (p.boosting) p.boost -= dt * .3; else p.boost += dt * (p.slip ? .2 : .04);
  p.boost = clamp(p.boost, 0, 1);
  p.spin = mod(p.spin + p.speed * dt * .02, 660);

  collideRivals(p);
  collideScenery(p);
  suspend(p.sus, dt, p.ax, p.ay, p.dist, p.x, p.yaw);

  // wedged off the road: after a moment, set the car back on the track
  p.stuck = !auto && (gas || brake) && Math.abs(p.x) > 1.02 && Math.abs(p.speed) * M < 5 ? p.stuck + dt : 0;
  if (p.stuck > 2.5) { Object.assign(p, { x:Math.sign(p.x) * .6, yaw:0, course:0, yawRate:0, vy:0, speed:0, slipA:0, drift:0, stuck:0 }); toast('Back on track', 1.2); }
}

/* velocity along the road and across it, in m/s */
function velocityOf(p) {
  const V = p.drift ? p.speed * M : Math.hypot(p.speed * M, p.vy) * (p.speed < 0 ? -1 : 1);
  return [V * Math.cos(p.course), V * Math.sin(p.course)];
}
function setVelocity(p, along, across) {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  let vx = along * c + across * s;                          // into the car's own axes
  const vy = -along * s + across * c;
  if (p.drift) {
    const V = Math.hypot(along, across);
    p.speed = V / M; if (V > .1) p.course = Math.atan2(across, along);
    p.slipA = wrapA(p.yaw - p.course); p.vy = -V * Math.sin(p.slipA);
  } else {
    p.speed = vx / M; p.vy = vy;
    p.slipA = vx > 0 ? -Math.atan2(vy, Math.max(vx, 2)) : 0; p.course = wrapA(p.yaw - p.slipA);
  }
}

/* car against car: both are pushed apart and trade momentum */
function collideRivals(p) {
  for (const r of race.rivals) {
    let ds = wrapGap(r.dist, p.dist) * M, dx = (r.x - p.x) * HALF;
    const turned = Math.abs(Math.sin(p.yaw));
    const overS = 4.3 - Math.abs(ds), overX = 2.04 + turned * 1.6 - Math.abs(dx);
    if (overS <= 0 || overX <= 0) continue;
    let [along, across] = velocityOf(p);
    const rAlong = r.speed * M, rAcross = r.kx || 0;
    if (overX / 2.04 < overS / 4.3) {                       // door to door
      const n = dx === 0 ? 1 : Math.sign(dx), close = (across - rAcross) * n;
      p.x -= n * overX * .5 / HALF; r.x = clamp(r.x + n * overX * .5 / HALF, -.95, .95);
      if (close > 0) {
        const j = close * .65;
        across -= n * j; r.kx = rAcross + n * j;
        along *= 1 - Math.min(.03, close * .004);
        setVelocity(p, along, across);
        p.yawRate += clamp(n * (ds > 0 ? -1 : 1) * close * .06, -.5, .5);
        if (close > 3) crash(clamp(close / 20, .15, .5), clamp(close / 40, .08, .3));
      }
    } else {                                                // nose to tail
      const n = ds >= 0 ? 1 : -1, close = (along - rAlong) * n;
      p.dist -= n * overS * .7 / M; r.dist += n * overS * .3 / M;
      if (close > 0) {
        const j = close * .62;                              // equal weights, slightly springy
        along -= n * j; r.speed = Math.max(0, (rAlong + n * j) / M);
        setVelocity(p, along, across);
        p.yawRate += clamp(-n * dx * close * .012, -.4, .4);
        if (close > 4) { crash(clamp(close / 30, .2, .7), clamp(close / 45, .1, .4)); endDrift(false); }
      }
    }
  }
}

/* trees, rocks and stands are solid */
function collideScenery(p) {
  if (Math.abs(p.x) < 1.02 || segAt(p.dist).zone === 'tunnel') return;
  const at = Math.floor(p.dist / SEG);
  for (let k = -2; k <= 2; k++) {
    const i = mod(at + k, N);
    for (const s of segs[i].sprites) {
      const K = KINDS[s.kind], w = K.w / ROAD, mid = (s.offset < 0 ? s.offset - w / 2 : s.offset + w / 2) * HALF;
      const ds = ((at + k) * SEG - p.dist) * M, dx = mid - p.x * HALF;
      const overS = 2.7 - Math.abs(ds), overX = w * K.hit * HALF / 2 + 1.0 - Math.abs(dx);
      if (overS <= 0 || overX <= 0) continue;
      let [along, across] = velocityOf(p), hit;
      if (overX < Math.max(1, overS * 1.5)) {                // corner clip or side contact: glancing: slide off the side
        const n = Math.sign(dx) || 1; hit = Math.max(0, across * n);
        p.x -= n * overX / HALF;
        if (hit > 0) { across = -n * hit * .2; along *= 1 - Math.min(.3, hit * .02); }
      } else {                                              // head on
        const n = Math.sign(ds) || 1; hit = Math.max(0, along * n);
        p.dist -= n * overS / M;
        if (hit > 0) {                                      // the more squarely it hits, the more speed it loses
          const square = clamp((overX - .8) / 1.8, .4, 1);
          along = square < 1 ? along * (1 - square) : -n * hit * .15; across = across * .5 - (Math.sign(dx) || 1) * hit * .12 * (1 - square);
        }
      }
      if (hit > 0) { setVelocity(p, along, across); p.yawRate *= .4; }
      p.x -= Math.sign(mid) * .004;                         // ease back toward the road so the car never sticks
      if (hit > 6) { crash(clamp(hit / 30, .25, .85), clamp(hit / 40, .15, .6)); endDrift(false); }
    }
  }
}

function updateRivals(dt) {
  const R = race, p = R.p, d = DIFF[diff], all = [p, ...R.rivals];
  for (const r of R.rivals) {
    const ahead = segAt(r.dist + SEG * 18);
    const lead = r.dist - p.dist;
    let boost = 1;
    if (!p.done) { if (lead > SEG * 160) boost = d.ahead; else if (lead < -SEG * 110) boost = d.behind; }
    let top = MAXS * r.skill * (track.pace || 1) * boost;
    let target = r.lane + clamp(ahead.curve * .11, -.45, .45);
    for (const o of all) {
      if (o === r) continue;
      const gap = wrapGap(o.dist, r.dist);
      if (gap > 0 && gap < SEG * 17 && Math.abs(o.x - r.x) < CARW * 1.2 && r.speed > o.speed * .96) {
        target = o.x > .02 ? o.x - CARW * 1.55 : o.x + CARW * 1.55;
        if (gap < CARLEN * 1.3 && Math.abs(o.x - r.x) < CARW) top = Math.min(top, Math.max(0, o.speed) * .97);
      }
    }
    target = clamp(target, -.82, .82);
    // brake in time for whatever bend is coming
    const wetRoad = roadGrip(segAt(r.dist + SEG * 24).zone), k = Math.min(1.02, r.skill * r.skill * boost) * wetRoad;
    for (let n = 0; n <= 96; n += 6) {
      const c = Math.abs(segAt(r.dist + SEG * n).curve) * K0 / (SEG * M);
      const room = 1 - .0035 * k * (c ? 1 / c : 1e9);
      if (room <= 0) continue;
      const v2 = 30 * k / c / room + 2 * 28 * (.5 + .5 * wetRoad) * n * SEG * M;
      top = Math.min(top, Math.sqrt(v2) / M);
    }
    const v = r.speed * M;
    if (r.speed < top) r.speed = Math.min(top, r.speed + Math.min(LAUNCH, POWER / Math.max(v, 1)) * (.82 + r.skill * .18) / M * dt);
    else r.speed = Math.max(top, r.speed - 34 / M * dt);
    const move = clamp(target - r.x, -dt * .85, dt * .85);
    if (r.speed > MAXS * .05) r.x += move;
    r.kx = (r.kx || 0) * Math.exp(-dt * 4); r.x = clamp(r.x + r.kx / HALF * dt, -.95, .95);
    r.steer += (clamp(move / dt * .8 + segAt(r.dist).curve * .12, -1, 1) - r.steer) * Math.min(1, dt * 6);
    r.ay = clamp(Math.pow(r.speed * M, 2) * segAt(r.dist).curve * K0 / (SEG * M), -55, 55);
    r.yaw += (r.steer * .09 + (r.kx || 0) * .025 - r.yaw) * Math.min(1, dt * 5);
    r.dist += r.speed * dt;
    r.ax += (clamp((r.speed - (r.was === undefined ? r.speed : r.was)) * M / dt, -40, 20) - r.ax) * Math.min(1, dt * 9); r.was = r.speed;
    suspend(r.sus, dt, r.ax, r.ay, r.dist, r.x, r.yaw);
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
// physics always advances in steps of at most 1/120 s, so handling is the same at any frame rate
function update(dt) {
  const n = Math.max(1, Math.ceil(dt * 120 - .001));
  for (let i = 0; i < n; i++) step(dt / n);
}
function step(dt) {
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
    p.throttle = keys.gas || pad.gas || stick.gas > .1 ? 1 : 0;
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
for (const [id, k] of [['tGas','gas'],['tBrake','brake'],['tDrift','drift'],['tBoost','boost']]) {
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
    const done = stage.requestFullscreen();
    // with tilt steering, hold the screen still so it does not flip in the middle of a turn
    if (done) done.then(() => { if (tilt.on && screen.orientation && screen.orientation.lock) return screen.orientation.lock(screen.orientation.type); }).catch(() => {});
  }
  if (tilt.on && !tilt.seen) setTilt(tiltSense, false);    // a saved choice still needs the tap to allow it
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
  if (reduced) GFX.fx.blur = GFX.fx.flash = false;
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
  showWeather();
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
  initWheel();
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
  document.querySelectorAll('input[name="tilt"]').forEach(r => r.addEventListener('change', () => setTilt(r.value, true)));
  const savedTilt = store('sundown.tilt');
  if (TILT_FULL[savedTilt] && canTilt()) {
    if (window.DeviceOrientationEvent.requestPermission) { tilt.on = true; tiltSense = savedTilt; showTilt(); }
    else setTilt(savedTilt, false);
  } else showTilt();
  document.querySelectorAll('input[name="weather"]').forEach(r => r.addEventListener('change', () => pickWeather(r.value)));
  document.querySelectorAll('input[name="track"]').forEach(r => r.addEventListener('change', () => pickTrack(r.value)));
  showCar();
}
const world = () => ({ segs, N, SEG, TRACK, M, K:K0, trackId, theme:track.theme, name:track.name, weather });

/* ---------- boot ---------- */
let last = 0;
function draw(dt) {
  if (!ready) return;
  GFX.draw({ state, race:race || preview, results:!!(race && race.endShown), lean:tilt.angle }, dt);
}
function drawWheel() {
  const el = $('wheel'), mag = clamp((Math.abs(wheel.angle) - 4) / (WHEEL_LOCK - 4), 0, 1);
  wheel.steer = Math.sign(wheel.angle) * Math.pow(mag, 1.15);
  el.firstElementChild.style.transform = `rotate(${wheel.angle.toFixed(1)}deg)`;
  el.classList.toggle('on', wheel.finger !== null);
  el.setAttribute('aria-valuenow', Math.round(wheel.steer * 100));
}
function returnWheel(dt) {
  if (wheel.finger !== null || !wheel.angle) return;
  wheel.angle = Math.sign(wheel.angle) * Math.max(0, Math.abs(wheel.angle) - 520 * dt);
  drawWheel();
}
function initWheel() {
  const el = $('wheel');
  // the finger's direction from the hub, in degrees; near the hub a small slip would swing it wildly, so that is ignored
  const read = e => { const b = el.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2;
    return Math.hypot(dx, dy) < b.width * .14 ? null : Math.atan2(dy, dx) * 180 / Math.PI; };
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); if (wheel.finger !== null) return;
    wheel.finger = e.pointerId; wheel.at = read(e);
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    drawWheel();
  });
  el.addEventListener('pointermove', e => {
    if (e.pointerId !== wheel.finger) return;
    const now = read(e);
    if (now !== null && wheel.at !== null) wheel.angle = clamp(wheel.angle + mod(now - wheel.at + 180, 360) - 180, -WHEEL_LOCK, WHEEL_LOCK);
    wheel.at = now; drawWheel();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, e => { if (e.pointerId === wheel.finger) { wheel.finger = null; drawWheel(); } });
  el.addEventListener('contextmenu', e => e.preventDefault());
}
function frame(now) {
  returnWheel(clamp((now - last) / 1000 || 0, 0, .1));
  readTilt(clamp((now - last) / 1000 || 0, 0, .1));
  if (snd) snd.rg.gain.setTargetAtTime(rainy() && state !== 'paused' && !document.hidden ? (weather === 'storm' ? .2 : .12) : 0, ac.currentTime, .3);
  const dt = clamp((now - last) / 1000 || 0, 0, .1); last = now;
  pollPad();
  if (!manual) {
    if (dt > 0) update(dt);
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
  const savedWeather = store('sundown.weather');
  if (WEATHERS.includes(savedWeather)) weather = savedWeather;
  initGarage();
  if (matchMedia('(pointer: coarse)').matches) setTouch(true);
  preview = newRace();
  if (!window.THREE) return fail('The 3D library did not load. Check your connection and reload.');
  try {
    initLook();
    await (document.fonts ? Promise.race([document.fonts.load('italic 800 40px "Barlow Condensed"'), new Promise(r => setTimeout(r, 1500))]).catch(() => {}) : null);
    const size = () => GFX.resize(stage.clientWidth, stage.clientHeight);
    size();
    await GFX.init(Object.assign(world(), { canvas:cv, carIdx, paintColor, thunder, cars:RIVAL_CARS, maxs:MAXS, road:ROAD, kinds:KINDS, rivals:RIVALS, gridDist, gridX, events, reduced,
      art:{ drawBoard, drawChevron } }), (label, f) => { $('loadStep').textContent = label; $('loadBar').style.width = f * 100 + '%'; });
    size();
    new ResizeObserver(size).observe(stage);
  } catch (e) { console.error(e); return fail('This device or browser could not start WebGL 2 graphics.'); }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; $('loading').hidden = false; fail('The graphics driver stopped. Reload the page, or pick Low quality.'); });
  if (saved && saved.race && saved.race.p.sus) { race = Object.assign(newRace(), saved.race); state = 'paused'; before = saved.before || 'racing'; }
  ready = true; $('loading').hidden = true; show();
  requestAnimationFrame(frame);
}
if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({
  diff, track:trackId, before:state === 'paused' ? before : state,
  race:race && (state === 'racing' || state === 'countdown' || state === 'paused') ? race : null
}));
window.__sundown = { wheel, returnWheel, setTilt, readTilt, tilt, pickWeather, pollPad, get state() { return state; }, get race() { return race; }, get ready() { return ready; }, set manual(v) { manual = v; }, keys, start, update, draw, hud, pause, resume, quit, openFx, get segments() { return N; }, get trackLength() { return TRACK; }, bend:d => segAt(d).curve * K0 / (SEG * M), pickTrack, pickCar };
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot);
else boot((window.claude && window.claude.hot && window.claude.hot.data) || {});
})();
