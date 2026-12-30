/* ---------- tracks and cars ---------- */
const TRACKS = [
  { id:'sundown', name:'Sundown', blurb:'Meadows, forest, coast and a tunnel. Midday to sunset.', theme:'sundown' },
  { id:'dune', name:'Dune Run', blurb:'Flat-out desert speedway: two huge straights and wide hairpins.', theme:'desert', length:3400, pace:.975,
    pts:[[0,0],[200,0],[400,0],[600,0],[800,0],[900,20],[940,80],[900,145],[800,160],[650,160],[540,205],[430,265],[310,255],[200,190],[80,170],[-120,170],[-320,175],[-480,190],[-560,150],[-580,80],[-540,20],[-450,0],[-300,0],[-150,0]],
    zones:[[0,'desert'],[.36,'rock'],[.6,'desert']] },
  { id:'frost', name:'Frost Peak', blurb:'Mountain switchbacks, hairpin after hairpin. Icy patches slide.', theme:'snow', length:2800, pace:.935,
    pts:[[0,0],[110,0],[230,0],[310,40],[300,110],[230,135],[60,125],[0,165],[10,230],[80,255],[250,245],[320,285],[310,355],[240,380],[60,370],[0,410],[10,475],[80,500],[260,500],[370,490],[430,420],[410,300],[470,200],[450,80],[470,-20],[420,-90],[300,-100],[140,-85],[-40,-100],[-160,-70],[-170,-20],[-100,0]],
    zones:[[0,'snow'],[.7,'tunnel'],[.77,'snow']] },
  { id:'neon', name:'Midnight Bay', blurb:'Night city streets with square corners and a waterfront chicane.', theme:'night', length:3000, pace:.945,
    pts:[[0,0],[140,0],[260,0],[300,12],[312,52],[312,150],[324,190],[364,202],[470,202],[508,214],[520,254],[520,380],[508,420],[468,432],[360,432],[320,412],[280,378],[230,378],[190,412],[150,432],[20,432],[-20,420],[-32,380],[-32,300],[-44,262],[-84,250],[-180,250],[-218,238],[-230,198],[-230,52],[-218,12],[-180,0],[-90,0]],
    zones:[[0,'city'],[.2,'coast'],[.45,'city'],[.66,'tunnel'],[.73,'city']] }
];
/* stats: top speed, acceleration, grip, drift angle; then braking (m/s^2), rear grip vs front, how slowly it rotates */
const CARS = [
  { id:'falcon', name:'Falcon GT', blurb:'Balanced all-rounder', top:1,    acc:1,    grip:1,    drift:1, brake:34, rear:1.07, inertia:1.7 },
  { id:'arrow',  name:'Arrow V12', blurb:'Fastest, less grip',   top:1.06, acc:.94,  grip:.9,   drift:.92, brake:32, rear:1.09, inertia:2.0 },
  { id:'brute',  name:'Brute 8',   blurb:'Big power, big slides',top:1.02, acc:1.1,  grip:.86,  drift:1.25, brake:29, rear:1.03, inertia:2.2 },
  { id:'wasp',   name:'Wasp R',    blurb:'Quick off the line',   top:.965, acc:1.16, grip:1.06, drift:1.18, brake:36, rear:1.05, inertia:1.4 },
  { id:'dart',   name:'Dart F',    blurb:'Glued to the road',    top:1.025,acc:1.04, grip:1.24, drift:.7, brake:42, rear:1.08, inertia:1.25 }
];
const PAINTS = ['#ffcc2f','#e8463a','#2f74e6','#2ea860','#e9edf4','#8e5cf2','#14161d','#ff5fa2'];

/* closed Catmull-Rom path, resampled to equal steps; returns heading change per step */
function pathCurves(pts, length, step) {
  const n = pts.length, dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < 60; k++) {
      const t = k / 60, t2 = t * t, t3 = t2 * t;
      dense.push([0, 1].map(j => .5 * (2*p1[j] + (p2[j]-p0[j])*t + (2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2 + (3*p1[j]-p0[j]-3*p2[j]+p3[j])*t3)));
    }
  }
  const acc = [0];
  for (let i = 1; i <= dense.length; i++) { const a = dense[i - 1], b = dense[i % dense.length]; acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = acc[dense.length], N = Math.round(length / step), out = [];
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i / N * total; while (acc[j + 1] < s) j++;
    const a = dense[j % dense.length], b = dense[(j + 1) % dense.length], t = (s - acc[j]) / (acc[j + 1] - acc[j] || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  const head = out.map((p, i) => { const q = out[(i + 1) % N]; return Math.atan2(q[1] - p[1], q[0] - p[0]); });
  let turn = head.map((h, i) => { let d = h - head[(i + N - 1) % N]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; });
  for (let pass = 0; pass < 3; pass++) turn = turn.map((_, i) => { let s = 0; for (let k = -6; k <= 6; k++) s += turn[(i + k + N) % N]; return s / 13; });
  return { turn, pts:out, scale:length / total };
}
