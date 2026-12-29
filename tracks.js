/* ---------- tracks and cars ---------- */
const TRACKS = [
  { id:'sundown', name:'Sundown', blurb:'Meadows, forest, coast and a tunnel. Midday to sunset.', theme:'sundown' },
  { id:'dune', name:'Dune Run', blurb:'Desert speedway with long straights and two hairpins.', theme:'desert', length:3100, pace:.975,
    pts:[[0,0],[170,0],[350,0],[600,20],[720,150],[650,300],[470,300],[380,420],[450,560],[350,650],[100,620],[-50,500],[-250,520],[-420,420],[-420,180],[-300,40],[-150,0]],
    zones:[[0,'desert'],[.36,'rock'],[.56,'desert']] },
  { id:'frost', name:'Frost Peak', blurb:'Tight snow bends. Icy patches slide, so drift early.', theme:'snow', length:3000, pace:.935,
    pts:[[0,0],[110,0],[220,0],[340,80],[300,200],[420,300],[560,340],[580,480],[440,560],[300,480],[160,500],[80,620],[-80,640],[-180,520],[-100,400],[-220,300],[-340,240],[-340,80],[-200,0],[-100,0]],
    zones:[[0,'snow'],[.4,'tunnel'],[.47,'snow']] },
  { id:'neon', name:'Midnight Bay', blurb:'Night street race beside the water, under the lamps.', theme:'night', length:3200, pace:.945,
    pts:[[0,0],[150,0],[300,0],[500,40],[560,180],[480,300],[520,450],[420,560],[180,580],[60,470],[-120,440],[-260,540],[-420,480],[-440,280],[-320,180],[-340,60],[-200,0],[-100,0]],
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
