
/* ---------- track: the same curve data as the minimap, laid out in metres ---------- */
let N, SEG, TRACK, M, SEGM, LEN;
let PX, PZ, TX, TZ;
function buildTrack() {
  const segs = G.segs, k = G.K;
  PX = new Float64Array(N + 1); PZ = new Float64Array(N + 1); TX = new Float64Array(N + 1); TZ = new Float64Array(N + 1);
  let h = 0;
  for (let i = 0; i < N; i++) { h += segs[i].curve * k; PX[i+1] = PX[i] + Math.cos(h) * SEGM; PZ[i+1] = PZ[i] + Math.sin(h) * SEGM; }
  const ex = PX[N], ez = PZ[N];
  for (let i = 0; i <= N; i++) { PX[i] -= ex * i / N; PZ[i] -= ez * i / N; }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, PX[i]); x1 = Math.max(x1, PX[i]); z0 = Math.min(z0, PZ[i]); z1 = Math.max(z1, PZ[i]); }
  for (let i = 0; i <= N; i++) { PX[i] -= (x0 + x1) / 2; PZ[i] -= (z0 + z1) / 2; }
  for (let i = 0; i <= N; i++) {
    const a = mod(i - 1, N), b = mod(i + 1, N), dx = PX[b] - PX[a], dz = PZ[b] - PZ[a], l = Math.hypot(dx, dz);
    TX[i] = dx / l; TZ[i] = dz / l;
  }
  return { hx:(x1 - x0) / 2, hz:(z1 - z0) / 2 };
}
/* d in game units, x in road half-widths (positive = right of the direction of travel) */
function at(d, x, o) {
  o = o || {};
  const f = d / SEG, fl = Math.floor(f), t = f - fl, i = mod(fl, N);
  const tx = lerp(TX[i], TX[i+1], t), tz = lerp(TZ[i], TZ[i+1], t), l = Math.hypot(tx, tz);
  o.tx = tx / l; o.tz = tz / l;
  o.x = lerp(PX[i], PX[i+1], t) - o.tz * x * HALF;
  o.z = lerp(PZ[i], PZ[i+1], t) + o.tx * x * HALF;
  return o;
}

/* nearest road point for any spot on the ground */
let DF;
function buildField(ext) {
  const cell = 4, x0 = -ext.hx - 470, z0 = -ext.hz - 470;
  const nx = Math.ceil((2 * ext.hx + 940) / cell), nz = Math.ceil((2 * ext.hz + 940) / cell);
  const idx = new Int32Array(nx * nz).fill(-1), dist = new Float32Array(nx * nz).fill(1e18);
  const d2 = (c, r, i) => { const dx = x0 + (c + .5) * cell - PX[i], dz = z0 + (r + .5) * cell - PZ[i]; return dx*dx + dz*dz; };
  for (let i = 0; i < N; i++) {
    const c = Math.floor((PX[i] - x0) / cell), r = Math.floor((PZ[i] - z0) / cell), k = r * nx + c, v = d2(c, r, i);
    if (v < dist[k]) { dist[k] = v; idx[k] = i; }
  }
  const relax = (c, r, dc, dr) => {
    const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= nx || rr >= nz) return;
    const i = idx[rr * nx + cc]; if (i < 0) return;
    const k = r * nx + c, v = d2(c, r, i); if (v < dist[k]) { dist[k] = v; idx[k] = i; }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let r = 0; r < nz; r++) for (let c = 0; c < nx; c++) { relax(c,r,-1,0); relax(c,r,0,-1); relax(c,r,-1,-1); relax(c,r,1,-1); }
    for (let r = nz - 1; r >= 0; r--) for (let c = nx - 1; c >= 0; c--) { relax(c,r,1,0); relax(c,r,0,1); relax(c,r,1,1); relax(c,r,-1,1); }
  }
  DF = { cell, x0, z0, nx, nz, idx };
}
function roadInfo(x, z) {
  const c = clamp(Math.floor((x - DF.x0) / DF.cell), 0, DF.nx - 1), r = clamp(Math.floor((z - DF.z0) / DF.cell), 0, DF.nz - 1);
  const base = DF.idx[r * DF.nx + c];
  let best = 1e18, bi = base;
  for (let k = -4; k <= 4; k++) { const i = mod(base + k, N), dx = x - PX[i], dz = z - PZ[i], v = dx*dx + dz*dz; if (v < best) { best = v; bi = i; } }
  const side = (x - PX[bi]) * -TZ[bi] + (z - PZ[bi]) * TX[bi];
  return { d:Math.sqrt(best), i:bi, side:side < 0 ? -1 : 1 };
}

/* a lake inside the circuit, beside the coast road */
let lake;
function buildLake() {
  if (!G.segs.some(s => s.zone === 'coast')) { lake = { cx:1e6, cz:1e6, ax:1, az:0, a:1, b:1, none:true }; return; }
  let x = 0, z = 0, rx = 0, rz = 0, n = 0, first = -1, last = 0;
  for (let i = 0; i < N; i++) if (G.segs[i].zone === 'coast') { if (first < 0) first = i; last = i; x += PX[i]; z += PZ[i]; rx += -TZ[i]; rz += TX[i]; n++; }
  const rl = Math.hypot(rx, rz), cl = Math.hypot(PX[last] - PX[first], PZ[last] - PZ[first]);
  const px = x / n, pz = z / n, side = G.trackId === 'sundown' || roadInfo(px + rx / rl * 82, pz + rz / rl * 82).d > roadInfo(px - rx / rl * 82, pz - rz / rl * 82).d ? 1 : -1;
  lake = { cx:px + rx / rl * 82 * side, cz:pz + rz / rl * 82 * side, ax:(PX[last] - PX[first]) / cl, az:(PZ[last] - PZ[first]) / cl, a:185, b:82 };
}
function lakeAt(x, z) {
  const dx = x - lake.cx, dz = z - lake.cz, u = dx * lake.ax + dz * lake.az, v = -dx * lake.az + dz * lake.ax;
  const r = Math.hypot(u / lake.a, v / lake.b) + (fbm(x / 40, z / 40, 3) - .45) * .35;
  return 1 - smooth(.8, 1.02, r);
}

/* ---------- terrain from procedural noise ---------- */
function heightAt(x, z, d) {
  let h = 0;
  if (d > 19) {
    h = smooth(19, 75, d) * (fbm(x / 62, z / 62, 4) * 10 - 3.2)
      + smooth(80, 290, d) * Math.pow(fbm(x / 230 + 7, z / 230 + 3, 4), 2) * 66
      + smooth(230, 480, d) * Math.pow(fbm(x / 300 + 31, z / 300 + 17, 5), 1.6) * 190;
    h = Math.max(h, -.4);
  }
  const lk = lakeAt(x, z);
  if (lk > 0 && d > 10) h = lerp(h, -2.8, lk * smooth(10, 18, d));
  return h - .07;
}
function groundY(x, z) { return heightAt(x, z, roadInfo(x, z).d); }
const ZONE_COL = { meadow:[.12,.27,.035], forest:[.055,.15,.028], coast:[.17,.27,.055], rock:[.29,.21,.11], tunnel:[.2,.18,.11], desert:[.46,.25,.09], snow:[.68,.74,.86], city:[.05,.075,.06] };
const LAND = {
  sundown:{ mid:[.075,.11,.055], high:[.21,.17,.14], tall:1 },
  desert:{ mid:[.36,.15,.065], high:[.42,.2,.11], tall:.75, rock:[.38,.17,.07], tunnel:[.36,.17,.08] },
  snow:{ mid:[.42,.47,.58], high:[.8,.84,.95], tall:1.2, tunnel:[.6,.66,.78] },
  night:{ mid:[.04,.06,.055], high:[.09,.09,.12], tall:.7, tunnel:[.06,.075,.06] }
};
function buildTerrain(ext) {
  const cell = 6, x0 = -ext.hx - 440, z0 = -ext.hz - 440;
  const nx = Math.ceil((2 * ext.hx + 880) / cell) + 1, nz = Math.ceil((2 * ext.hz + 880) / cell) + 1;
  const H = new Float32Array(nx * nz), col = new Float32Array(nx * nz * 3);
  for (let r = 0; r < nz; r++) for (let c = 0; c < nx; c++) {
    const x = x0 + c * cell, z = z0 + r * cell, info = roadInfo(x, z), h = heightAt(x, z, info.d), k = r * nx + c;
    H[k] = info.d > 19 && h > 8 ? h * LAND[G.theme].tall : h;
    const jit = Math.round((vnoise(x / 23, z / 23) - .5) * 46);
    const zone = G.segs[mod(info.i + jit, N)].zone;
    let rgb = (LAND[G.theme][zone] || ZONE_COL[zone]).slice();
    const mix = (to, t) => { for (let j = 0; j < 3; j++) rgb[j] = lerp(rgb[j], to[j], t); };
    if (lakeAt(x, z) > .02 && h < .25) mix([.55, .41, .19], smooth(.25, -.25, h));
    mix(LAND[G.theme].mid, smooth(12, 45, h) * .75);
    mix(LAND[G.theme].high, smooth(46, 80, h + (vnoise(x / 18, z / 18) - .5) * 22));
    col.set(rgb, k * 3);
  }
  const mat = std({ vertexColors:true, map:tex.ground, normalMap:tex.groundN, roughnessMap:tex.groundORM, aoMap:tex.groundORM, roughness:1, metalness:0, normalScale:new T.Vector2(.9, .9) }, {
    key:'terrain', flat:.92, uniforms:{ uMacro:{ value:tex.macro } }, fsHead:'uniform sampler2D uMacro;',
    map:`{ float n1 = texture2D(uMacro, vUv*0.11).r, n2 = texture2D(uMacro, vUv*0.017+0.37).r;
      vec3 v = vec3(0.45 + n1*1.15) * mix(vec3(0.8,0.95,0.85), vec3(1.4,1.12,0.7), n2);
      diffuseColor.rgb *= 1.35 * mix(vec3(0.85), mix(v, vec3(0.82 + n1*0.36), uSnow), uNoise); }`
  });
  const CH = 36;
  for (let r0 = 0; r0 < nz - 1; r0 += CH) for (let c0 = 0; c0 < nx - 1; c0 += CH) {
    const w = Math.min(CH, nx - 1 - c0) + 1, d = Math.min(CH, nz - 1 - r0) + 1;
    const pos = new Float32Array(w * d * 3), nor = new Float32Array(w * d * 3), uv = new Float32Array(w * d * 2), cc = new Float32Array(w * d * 3), ix = [];
    for (let r = 0; r < d; r++) for (let c = 0; c < w; c++) {
      const gc = c0 + c, gr = r0 + r, k = gr * nx + gc, j = r * w + c, x = x0 + gc * cell, z = z0 + gr * cell;
      pos.set([x, H[k], z], j * 3); uv.set([x / 6, z / 6], j * 2); cc.set(col.subarray(k * 3, k * 3 + 3), j * 3);
      const hx = H[gr * nx + Math.min(nx - 1, gc + 1)] - H[gr * nx + Math.max(0, gc - 1)];
      const hz = H[Math.min(nz - 1, gr + 1) * nx + gc] - H[Math.max(0, gr - 1) * nx + gc];
      const l = Math.hypot(hx, 2 * cell, hz); nor.set([-hx / l, 2 * cell / l, -hz / l], j * 3);
      if (r < d - 1 && c < w - 1) ix.push(j, j + w, j + 1, j + 1, j + w, j + w + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('uv2', new T.BufferAttribute(uv, 2)); g.setAttribute('color', new T.BufferAttribute(cc, 3)); g.setIndex(ix);
    const m = new T.Mesh(g, mat); m.receiveShadow = true; world.add(m);
  }
}

/* ---------- ribbons that follow the road ---------- */
const tunnelAmt = i => { let n = 0; for (let k = -3; k <= 3; k++) n += G.segs[mod(i + k, N)].zone === 'tunnel' ? 1 : 0; return n / 7; };
function ribbon(i0, i1, cols, pt, uvf) {
  const rows = i1 - i0 + 1, pos = [], uv = [], road = [], ix = [];
  for (let r = 0; r < rows; r++) {
    const i = i0 + r, k = mod(i, N), dist = i * SEGM, tun = tunnelAmt(k);
    for (let c = 0; c < cols; c++) {
      const [m, y] = pt(k, c);                    // metres right of centre, metres up
      pos.push(PX[k] - TZ[k] * m, y, PZ[k] + TX[k] * m);
      uv.push(...uvf(m, dist, c, y));
      road.push(m / HALF, dist, tun);
      if (r < rows - 1 && c < cols - 1) { const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1; ix.push(a, b, d, b, e, d); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('uv2', g.attributes.uv); g.setAttribute('aRoad', new T.Float32BufferAttribute(road, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}
function mesh(g, mat, cast, receive) { const m = new T.Mesh(g, mat); m.castShadow = !!cast; m.receiveShadow = receive !== false; m.userData.world = true; world.add(m); return m; }

/* wet patches, shared by the road shader and the spray particles */
const WW = 64, WH = 2048;
let wetData;
function buildWet() {
  wetData = new Uint8Array(WW * WH * 4);
  const spots = G.theme === 'desert' ? [] : [[-10, -.45, 26, 4], [30, .5, 20, 3.2], [95, -.1, 16, 4]];
  for (let i = 0; i < { sundown:34, desert:3, snow:24, night:52 }[G.theme]; i++) spots.push([rnd() * LEN, rnd() * 1.8 - .9, 8 + rnd() * 24, 1.6 + rnd() * 3.6]);
  for (const [s, x, len, w] of spots) {
    const r = Math.ceil(len / LEN * WH), row = Math.round(mod(s, LEN) / LEN * WH);
    for (let j = -r; j <= r; j++) for (let c = 0; c < WW; c++) {
      const lat = (c + .5) / WW * 2 - 1, q = Math.hypot(j * LEN / WH / len, (lat - x) * HALF / w);
      const v = clamp(1.35 - q * 1.15 + (vnoise(c / 5, (row + j) / 4) - .5) * .7, 0, 1) * 255;
      const k = (mod(row + j, WH) * WW + c) * 4;
      if (v > wetData[k]) wetData[k] = v;
    }
  }
  const t = new T.DataTexture(wetData, WW, WH, T.RGBAFormat);
  t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearFilter; t.needsUpdate = true;
  tex.wet = t;
}
function wetAt(d, x) {
  if (!fx.noise) return 0;
  const row = Math.floor(mod(d * M, LEN) / LEN * WH) % WH, c = clamp(Math.floor((x * .5 + .5) * WW), 0, WW - 1);
  return wetData[(row * WW + c) * 4] / 255;
}

const hidden = [];   // surfaces left out of the reflection pass
function buildRoad() {
  const grid = [];
  for (let s = 0; s < 8; s++) grid.push(new T.Vector2(G.gridX(s), (G.gridDist(s) + SEG) * M));
  const roadMat = std({ color:lin(.085, .086, .095), map:tex.asphalt, normalMap:tex.asphaltN, normalScale:new T.Vector2(.5, .5), roughnessMap:tex.asphaltORM, aoMap:tex.asphaltORM, roughness:1, metalness:0 }, {
    key:'road', flat:.75,
    uniforms:{ uRain:U.uRain, uWet:{ value:tex.wet }, uMacro:{ value:tex.macro }, uRipple:{ value:tex.waterN }, uGrid:{ value:grid }, uLen:{ value:LEN } },
    vsHead:'attribute vec3 aRoad; varying vec3 vRoad; uniform mat4 uReflMatrix; varying vec4 vRefl;',
    vsBody:'vRoad = aRoad; vRefl = uReflMatrix * vec4(vW, 1.0);',
    fsHead:'varying vec3 vRoad; varying vec4 vRefl; uniform sampler2D uWet, uMacro, uRipple, uReflTex; uniform vec2 uGrid[8]; uniform float uLen, uRain; float gWet = 0.0, gPaint = 0.0;',
    map:`{
      float lat = vRoad.x, dist = vRoad.y, lw = fwidth(lat);
      diffuseColor.rgb *= 1.0 - 0.28*uNoise*smoothstep(0.2, 0.0, abs(abs(lat)-0.45))*texture2D(uMacro, vec2(lat*0.7, dist*0.013)).r;
      float dash = (1.0 - smoothstep(0.012-lw, 0.012+lw, abs(abs(lat)-0.333))) * step(mod(dist, 10.0), 4.2);
      float edge = 1.0 - smoothstep(0.016-lw, 0.016+lw, abs(abs(lat)-0.935));
      gPaint = max(dash, edge);
      for (int i=0;i<8;i++){ float dd = mod(dist - uGrid[i].y + uLen*0.5, uLen) - uLen*0.5;
        gPaint = max(gPaint, step(abs(lat-uGrid[i].x), 0.2)*step(abs(dd-0.4), 0.2)); }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6)*(0.8+0.2*sampledDiffuseColor.r), gPaint);
      if (dist < 2.6 || dist > uLen - 0.02) diffuseColor.rgb = mix(vec3(0.012), vec3(0.7), mod(floor(lat*7.0)+floor(dist/1.3), 2.0));
      float wb = texture2D(uWet, vec2(lat*0.5+0.5, dist/uLen)).r;
      float wn = texture2D(uMacro, vec2(lat*1.9, dist*0.09)).r;
      gWet = smoothstep(0.4, 0.6, wb + (wn-0.5)*0.55) * uNoise * step(0.02, wb);
      // rain soaks the whole road, with deeper puddles where water collects; tunnels stay dry
      gWet = mix(gWet, max(gWet, 0.5 + 0.45*smoothstep(0.35, 0.75, wn + wb*0.5)), uRain*(1.0 - vRoad.z));
      diffuseColor.rgb *= mix(1.0, 0.4, gWet);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3,0.42,0.56), gWet*uSnow);   // ice patches
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6,0.66,0.76), uSnow*smoothstep(0.55,0.95,abs(lat))*wn);
    }`,
    rough:'roughnessFactor = mix(roughnessFactor, 0.42, gPaint*0.8); roughnessFactor = mix(roughnessFactor, mix(0.04, 0.14, uSnow), gWet);',
    normalMaps:'#include <normal_fragment_maps>\nnormal = normalize(mix(normal, geometryNormal, gWet*0.94));',
    final:`{
      vec3 V = normalize(cameraPosition - vW);
      float F = 0.02 + 0.98*pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
      vec2 dis = (texture2D(uRipple, vec2(vRoad.x*1.7, vRoad.y*0.16) + uTime*0.035).xy - 0.5) * (0.016 + 0.02*uRain);
      vec3 refl = textureLod(uReflTex, vRefl.xy/vRefl.w + dis, mix(3.5, 0.3, gWet)).rgb;
      float k = clamp(gWet*(F*1.5 + 0.2) + (1.0-gWet)*F*0.12*uRough, 0.0, 0.92) * uRefl * (1.0 - vRoad.z);
      outgoingLight = mix(outgoingLight, refl, k);
      outgoingLight += diffuseColor.rgb * vec3(1.0, 0.8, 0.5) * vRoad.z * (0.35 + 1.6*pow(0.5+0.5*cos(vRoad.y*0.58), 4.0));
      outgoingLight += (diffuseColor.rgb + 0.012) * vec3(1.0, 0.74, 0.46) * uNight * (1.0 - vRoad.z) * (0.35 + 3.2*pow(0.5+0.5*cos(vRoad.y*0.2), 5.0));
    }`
  });
  const kerbTex = canvasTex(16, 128, g => { g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, 16, 64); g.fillStyle = '#d33a30'; g.fillRect(0, 64, 16, 64); }, true);
  const kerbMat = std({ map:kerbTex, normalMap:tex.asphaltN, roughness:.55, metalness:0 }, { key:'kerb' });
  for (let i = 0; i < N; i += 90) {
    const e = Math.min(N, i + 90), lats = [-HALF, -2.33, 2.33, HALF];
    hidden.push(mesh(ribbon(i, e, 4, (k, c) => [lats[c], 0], (m, dist) => [m / 4, dist / 4]), roadMat));
    for (const s of [-1, 1]) {
      const pts = s > 0 ? [[HALF, .004], [HALF + .9, .07], [HALF + 1.15, -.08]] : [[-HALF - 1.15, -.08], [-HALF - .9, .07], [-HALF, .004]];
      mesh(ribbon(i, e, 3, (k, c) => pts[c], (m, dist, c) => [c / 2, dist / 5]), kerbMat);
    }
  }
}

function buildWater() {
  const g = new T.CircleGeometry(1, 72); g.rotateX(-Math.PI / 2);
  const mat = std({ color:lin(.006, .04, .05), roughness:.09, metalness:0, normalMap:tex.waterN, normalScale:new T.Vector2(1, 1) }, {
    key:'water',
    vsHead:'uniform mat4 uReflMatrix; varying vec4 vRefl;', vsBody:'vRefl = uReflMatrix * vec4(vW, 1.0);',
    fsHead:'varying vec4 vRefl; uniform sampler2D uReflTex; vec3 gWn = vec3(0.0,1.0,0.0);',
    normalMaps:`{ vec2 a = texture2D(normalMap, vW.xz*0.065 + vec2(uTime*0.013, uTime*0.008)).xy*2.0-1.0;
      vec2 b = texture2D(normalMap, vW.xz*0.19 - vec2(uTime*0.019, -uTime*0.012)).xy*2.0-1.0;
      gWn = normalize(vec3((a.x+b.x)*0.3*normalScale.x, 1.0, (a.y+b.y)*0.3*normalScale.x));
      normal = normalize((viewMatrix*vec4(gWn, 0.0)).xyz); }`,
    final:`{ vec3 V = normalize(cameraPosition - vW);
      float F = 0.02 + 0.98*pow(1.0 - clamp(dot(V, gWn), 0.0, 1.0), 5.0);
      vec3 refl = textureLod(uReflTex, vRefl.xy/vRefl.w + gWn.xz*0.045, 0.6).rgb;
      outgoingLight = mix(outgoingLight, refl, clamp(F + 0.38, 0.0, 1.0) * uRefl); }`
  });
  const m = mesh(g, mat);
  m.scale.set(lake.a * 1.25, 1, lake.b * 1.25); m.rotation.y = -Math.atan2(lake.az, lake.ax); m.position.set(lake.cx, -.6, lake.cz);
  hidden.push(m);
}

/* ---------- geometry helpers ---------- */
function merge(parts) {
  const pos = [], nor = [], uv = [];
  for (const [g, m] of parts) {
    const gg = g.index ? g.toNonIndexed() : g.clone();
    if (m) gg.applyMatrix4(m);
    const p = gg.attributes.position.array, n = gg.attributes.normal.array, u = gg.attributes.uv.array;
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
    for (let i = 0; i < u.length; i++) uv.push(u[i]);
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return out;
}
function mtx(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
}
const boxAt = (w, h, d, x, y, z, rx, ry, rz) => [new T.BoxGeometry(w, h, d), mtx(x, y, z, rx, ry, rz)];
/* textured cards: centre p, half-width vector u, half-height vector v, lighting normal n */
function cards(list) {
  const pos = [], nor = [], uv = [], ix = [];
  list.forEach((q, i) => {
    for (const [a, b] of [[-1,-1], [1,-1], [1,1], [-1,1]]) {
      pos.push(q.p[0] + q.u[0]*a + q.v[0]*b, q.p[1] + q.u[1]*a + q.v[1]*b, q.p[2] + q.u[2]*a + q.v[2]*b);
      nor.push(...q.n); uv.push((a + 1) / 2, (b + 1) / 2);
    }
    const k = i * 4; ix.push(k, k+1, k+2, k, k+2, k+3);
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  return g;
}

/* instances grouped by track sector so whole groups can be culled */
const sparse = [];   // thinned out on lower quality
function instanced(base, mat, items, o = {}) {
  const by = new Map();
  for (const it of items) { const k = it.sector || 0; if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
  const dummy = new T.Object3D(), out = [];
  for (const list of by.values()) {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    const g = new T.BufferGeometry(); if (base.index) g.setIndex(base.index);
    for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    const m = new T.InstancedMesh(g, mat, list.length), box = new T.Box3();
    list.forEach((it, j) => {
      dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(0, it.ry || 0, 0); dummy.scale.set(it.sx || 1, it.sy || 1, it.sz || 1); dummy.updateMatrix();
      m.setMatrixAt(j, dummy.matrix); if (it.color) m.setColorAt(j, it.color); box.expandByPoint(dummy.position);
    });
    const sphere = box.getBoundingSphere(new T.Sphere()); sphere.radius += o.radius || 12; g.boundingSphere = sphere;
    m.castShadow = !!o.cast; m.receiveShadow = o.receive !== false;
    if (o.depthMap) m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking, map:o.depthMap, alphaTest:.4, side:T.DoubleSide });
    if (o.thin) { m.userData.full = list.length; m.userData.thin = o.thin; sparse.push(m); }
    world.add(m); out.push(m);
  }
  return out;
}

function treeGeometry() {
  const geo = {};
  // broadleaf: cards on a ball, lit with ball-shaped normals
  const broad = [];
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.283, y = rnd() * 2 - 1, r = Math.sqrt(1 - y*y), rad = .55 + rnd() * .5;
    const dir = [Math.cos(a) * r, y, Math.sin(a) * r];
    const u = new T.Vector3(-dir[2], rnd() - .5, dir[0]).normalize(), v = new T.Vector3(...dir).cross(u).normalize();
    broad.push({ p:[dir[0]*1.9*rad, 4.25 + dir[1]*1.45*rad, dir[2]*1.9*rad], u:u.multiplyScalar(.95).toArray(), v:v.multiplyScalar(.95).toArray(),
      n:new T.Vector3(dir[0], dir[1] + .45, dir[2]).normalize().toArray() });
  }
  geo.broad = cards(broad);
  geo.broadTrunk = merge([[new T.CylinderGeometry(.2, .34, 3.6, 8), mtx(0, 1.8, 0)]]);
  const pine = [];
  for (let t = 0; t < 8; t++) {
    const y = 1.55 + t * .76, rad = 2.15 * (1 - t / 9.2), n = 6;
    for (let k = 0; k < n; k++) {
      const a = k / n * 6.283 + t * .9, c = Math.cos(a), s = Math.sin(a);
      pine.push({ p:[c*rad*.48, y, s*rad*.48], u:[-s*rad*.55, 0, c*rad*.55], v:[c*rad*.54, -rad*.22, s*rad*.54], n:new T.Vector3(c*.55, .85, s*.55).normalize().toArray() });
    }
  }
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI, c = Math.cos(a), s = Math.sin(a); pine.push({ p:[0, 7.25, 0], u:[c*.55, 0, s*.55], v:[0, .85, 0], n:[0, 1, 0] }); }
  geo.pine = cards(pine);
  geo.pineTrunk = merge([[new T.CylinderGeometry(.06, .26, 6.6, 7), mtx(0, 3.3, 0)]]);
  // palm: bent trunk and arching fronds
  const trunk = [];
  const bend = t => .95 * t * t;
  for (let i = 0; i < 9; i++) {
    const t = i / 9, h = 8.4 / 9;
    trunk.push([new T.CylinderGeometry(.2 - t*.07 - .01, .24 - t*.08, h * 1.04, 8), mtx((bend(t) + bend(t + 1/9)) / 2, t*8.4 + h/2, 0, 0, 0, -Math.atan((bend(t + 1/9) - bend(t)) / h))]);
  }
  geo.palmTrunk = merge(trunk);
  const fr = { pos:[], nor:[], uv:[], ix:[] };
  for (let f = 0; f < 11; f++) {
    const a = f / 11 * 6.283 + rnd() * .3, c = Math.cos(a), s = Math.sin(a), lift = .9 + rnd() * 1.6, len = 3.4 + rnd() * .8, base = fr.pos.length / 3;
    for (let j = 0; j <= 7; j++) {
      const t = j / 7, x = .95 + c * len * t, y = 8.4 + lift * t * 2 - 3 * t * t, z = s * len * t, w = .78 * Math.sin(.3 + t * 2.7);
      for (const side of [-1, 1]) { fr.pos.push(x - s * w * side, y - Math.abs(w) * .25, z + c * w * side); fr.nor.push(c * t * .5, 1, s * t * .5); fr.uv.push((side + 1) / 2, t); }
      if (j < 7) { const k = base + j * 2; fr.ix.push(k, k+1, k+2, k+1, k+3, k+2); }
    }
  }
  const pg = new T.BufferGeometry();
  pg.setAttribute('position', new T.Float32BufferAttribute(fr.pos, 3)); pg.setAttribute('normal', new T.Float32BufferAttribute(fr.nor, 3));
  pg.setAttribute('uv', new T.Float32BufferAttribute(fr.uv, 2)); pg.setIndex(fr.ix);
  geo.frond = pg;
  const bush = [];
  for (let i = 0; i < 12; i++) {
    const a = rnd() * 6.283, d = rnd() * .9, c = Math.cos(a), s = Math.sin(a);
    bush.push({ p:[c*d, .55 + rnd()*.55, s*d], u:[-s*.8, 0, c*.8], v:[c*.25, .75, s*.25], n:new T.Vector3(c*.5, 1, s*.5).normalize().toArray() });
  }
  geo.bush = cards(bush);
  const tuft = [];
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI + .2, c = Math.cos(a), s = Math.sin(a); tuft.push({ p:[0, .3, 0], u:[c*.55, 0, s*.55], v:[0, .32, 0], n:[0, 1, 0] }); }
  geo.tuft = cards(tuft);
  const rock = new T.IcosahedronGeometry(1, 3), p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .65 + .7 * fbm(x * 1.7 + 5 + z, y * 1.7 - z * .8, 4);
    p.setXYZ(i, x * k, Math.max(y * k, -.35), z * k);
  }
  rock.computeVertexNormals();
  geo.rock = rock;
  return geo;
}

function buildScenery() {
  const geo = treeGeometry();
  const leafOpts = { map:null, alphaTest:.4, side:T.DoubleSide, roughness:.72, metalness:0 };
  const leaf = (map, sss, wind, key, windY) => std(Object.assign({}, leafOpts, { map }), { key, sss, wind, windY, flatNormal:true, snow:.5 });
  const mats = {
    broad:leaf(tex.leaf, 1, .07, 'broad'), pine:leaf(tex.needle, .65, .05, 'pine'), frond:leaf(tex.frond, 1.15, .14, 'frond'),
    bush:leaf(tex.leaf, .8, .04, 'bush', '0.6'), grass:leaf(tex.grass, 1.1, .12, 'grass', '1.7'),
    trunk:std({ color:srgb('#8a6444'), map:tex.bark, normalMap:tex.barkN, roughness:.9 }, { key:'trunk' }),
    rock:std({ color:srgb('#9c8a74'), map:tex.rock, normalMap:tex.rockN, roughnessMap:tex.rockORM, aoMap:tex.rockORM, roughness:1 }, { key:'rock', flat:.85, snow:.45 })
  };
  geo.rock.setAttribute('uv2', geo.rock.attributes.uv);
  const L = { broad:[], pine:[], palm:[], bush:[], rock:[], cactus:[] };
  const tint = () => new T.Color().setHSL(.2 + rnd() * .14, .35, .62 + rnd() * .3);
  const item = (kind, x, z, i, scale, y) => L[kind].push({ x, z, y:y !== undefined ? y : groundY(x, z) - .05, ry:rnd() * 6.283, sx:scale, sy:scale * (.9 + rnd() * .22), sz:scale, color:tint(), sector:Math.floor(i / 130) });
  const signs = [], stands = [];
  const tmp = {};
  G.segs.forEach((s, i) => {
    for (const sp of s.sprites) {
      const K = G.kinds[sp.kind], w = K.w / G.road, mid = sp.offset < 0 ? sp.offset - w / 2 : sp.offset + w / 2;
      at(i * SEG, mid, tmp);
      const o = { x:tmp.x, z:tmp.z, tx:tmp.tx, tz:tmp.tz, i, kind:sp.kind, side:Math.sign(mid) };
      if (sp.kind === 'stand') stands.push(o);
      else if (sp.kind.startsWith('board') || sp.kind.startsWith('chev')) signs.push(o);
      else item(sp.kind === 'tree' ? 'broad' : sp.kind, tmp.x, tmp.z, i, sp.kind === 'rock' ? 1.7 : .9 + rnd() * .25);
    }
  });
  // extra planting away from the road
  let placed = 0;
  for (let tries = 0; tries < 16000 && placed < 1500; tries++) {
    const i = Math.floor(rnd() * N), side = rnd() < .5 ? -1 : 1, off = 19 + Math.pow(rnd(), 1.4) * 105;
    const x = PX[i] - TZ[i] * off * side, z = PZ[i] + TX[i] * off * side, info = roadInfo(x, z), zone = G.segs[i].zone;
    if (info.d < (zone === 'tunnel' ? 40 : 17) || lakeAt(x, z) > .03) continue;
    const clump = vnoise(x / 38, z / 38);
    let kind;
    if (zone === 'desert') { if (rnd() < .72) continue; kind = rnd() < .5 ? 'cactus' : 'rock'; }
    else if (zone === 'snow') { if (rnd() < .3) continue; kind = rnd() < .85 ? 'pine' : 'rock'; }
    else if (zone === 'city') { if (rnd() < .82) continue; kind = rnd() < .5 ? 'palm' : 'bush'; }
    else if (zone === 'forest' || zone === 'tunnel') kind = rnd() < .78 ? 'pine' : 'broad';
    else if (zone === 'coast') { if (rnd() < .5) continue; kind = rnd() < .45 ? 'palm' : rnd() < .6 ? 'broad' : 'bush'; }
    else if (zone === 'rock') { if (rnd() < .45) continue; kind = rnd() < .6 ? 'rock' : G.theme === 'desert' ? 'cactus' : 'pine'; }
    else { if (clump < .5) continue; kind = rnd() < .75 ? 'broad' : 'bush'; }
    item(kind, x, z, info.i, kind === 'rock' ? .7 + rnd() * 2 : .8 + rnd() * .55); placed++;
  }
  const trees = (list, trunkGeo, crownGeo, mat, map, radius) => {
    if (trunkGeo) instanced(trunkGeo, mats.trunk, list.map(o => Object.assign({}, o, { color:null })), { cast:true, radius, thin:'trees' });
    instanced(crownGeo, mat, list, { cast:true, depthMap:map, radius, thin:'trees' });
  };
  seed = 1234; const s1 = seed;
  // trunks and crowns must thin and shuffle together, so both use the same random order
  const pair = (list, trunkGeo, crownGeo, mat, map, radius) => {
    const keep = seed; instanced(trunkGeo, mats.trunk, list.map(o => Object.assign({}, o, { color:null })), { cast:true, radius, thin:'trees' });
    seed = keep; instanced(crownGeo, mat, list, { cast:true, depthMap:map, radius, thin:'trees' });
  };
  pair(L.broad, geo.broadTrunk, geo.broad, mats.broad, tex.leaf, 12);
  pair(L.pine, geo.pineTrunk, geo.pine, mats.pine, tex.needle, 14);
  pair(L.palm, geo.palmTrunk, geo.frond, mats.frond, tex.frond, 16);
  instanced(geo.bush, mats.bush, L.bush, { cast:true, depthMap:tex.leaf, thin:'trees' });
  instanced(geo.rock, mats.rock, L.rock.map(o => Object.assign(o, { color:null })), { cast:true });
  const arm = (x, y, h) => [[new T.CylinderGeometry(.19, .19, Math.abs(x), 9), mtx(x / 2, y, 0, 0, 0, Math.PI / 2)], [new T.CylinderGeometry(.18, .2, h, 9), mtx(x, y + h / 2, 0)], [new T.IcosahedronGeometry(.19, 1), mtx(x, y + h, 0)]];
  if (L.cactus.length) instanced(merge([[new T.CylinderGeometry(.3, .34, 4.2, 10), mtx(0, 2.1, 0)], [new T.IcosahedronGeometry(.3, 1), mtx(0, 4.2, 0)], ...arm(-.9, 1.8, 1.4), ...arm(.85, 2.5, 1.0)]),
    std({ color:lin(.05,.17,.06), normalMap:tex.barkN, roughness:.7 }, { key:'cactus' }), L.cactus, { cast:true });
  // distant pines on the hills: simple cones
  const far = [];
  for (let t = 0; t < 6000 && far.length < 1100; t++) {
    const i = Math.floor(rnd() * N), side = rnd() < .5 ? -1 : 1, off = 125 + rnd() * 190;
    const x = PX[i] - TZ[i] * off * side, z = PZ[i] + TX[i] * off * side, d = roadInfo(x, z).d, y = heightAt(x, z, d);
    if (d < 110 || y > 48 || G.theme === 'desert' || lakeAt(x, z) > 0 || vnoise(x / 70, z / 70) < .48) continue;
    const s = .7 + rnd() * .8; far.push({ x, z, y:y - .5, sx:s, sy:s, sz:s, sector:Math.floor(i / 300) });
  }
  const cone = merge([[new T.ConeGeometry(2.6, 8.5, 7), mtx(0, 5, 0)]]);
  instanced(cone, std({ color:lin(.022, .07, .026), roughness:.95 }, { key:'cone', snow:.5 }), far, { thin:'trees' });
  // grass along the verges
  const grass = [];
  for (let t = 0; t < 14000 && grass.length < 7000 && G.theme !== 'snow'; t++) {
    const i = Math.floor(rnd() * N), side = rnd() < .5 ? -1 : 1, off = 8.4 + Math.pow(rnd(), 1.7) * 12, zone = G.segs[i].zone;
    if (zone === 'tunnel' || (zone === 'rock' && rnd() < .7) || (zone === 'desert' && rnd() < .9) || (zone === 'city' && rnd() < .7)) continue;
    const x = PX[i] - TZ[i] * off * side, z = PZ[i] + TX[i] * off * side;
    if (lakeAt(x, z) > .05 || roadInfo(x, z).d < 8.2) continue;
    const s = .7 + rnd() * .8; grass.push({ x, z, y:-.09, ry:rnd() * 6.283, sx:s, sy:s * (.8 + rnd() * .5), sz:s, color:tint(), sector:Math.floor(i / 130) });
  }
  instanced(geo.tuft, mats.grass, grass, { thin:'grass', depthMap:tex.grass, radius:4 });
  buildSigns(signs); buildStands(stands); buildGantry(); buildLighthouse();
  if (G.theme === 'desert') buildMesas(); if (G.theme === 'night') buildCity();
}

const faceTraffic = o => Math.atan2(-o.tx, -o.tz);
function buildSigns(list) {
  const art = G.art;
  const boardArt = [['ZOOMFIZZ','SPARKLING LIME','#127a5c','#fff6c9'], ['TURBO TOAST','BREAKFAST AT FULL SPEED','#f07a2b','#22120a'],
    ['MANGO MOTORS','SINCE LAP ONE','#ffcc2f','#1a1f2c'], ['PIXEL OIL','SMOOTH SINCE 8-BIT','#1f2f68','#f7f3e8']]
    .map(a => std({ map:canvasTex(640, 390, art.drawBoard(...a)), roughness:.45 }, { key:'sign' }));
  const chev = [-1, 1].map(d => std({ map:canvasTex(208, 280, art.drawChevron(d)), transparent:false, alphaTest:.5, roughness:.5, emissive:lin(.04,.03,0) }, { key:'sign' }));
  const pole = std({ color:lin(.06,.07,.09), roughness:.4, metalness:.7 }, { key:'pole' });
  for (const o of list) {
    const g = new T.Group(); g.position.set(o.x, -.05, o.z);
    const board = o.kind.startsWith('board');
    g.rotation.y = faceTraffic(o) + (board ? o.side * .3 : 0);
    const add = (geo, mat) => { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    if (board) {
      // the sign art has its posts baked in, so only the panel is textured
      const geo = new T.PlaneGeometry(8, 3.3); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, .32 + uv.getY(i) * .68);
      add(geo, boardArt[+o.kind.slice(5)]).position.set(0, 3.5, .06);
      add(new T.BoxGeometry(8.1, 3.4, .08), pole).position.set(0, 3.5, 0);
      for (const x of [-3, 3]) add(new T.BoxGeometry(.22, 2, .22), pole).position.set(x, 1, 0);
    } else {
      const geo = new T.PlaneGeometry(1.8, 1.5); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, .36 + uv.getY(i) * .6);
      add(geo, chev[o.kind === 'chevR' ? 1 : 0]).position.set(0, 1.75, .06);
      add(new T.BoxGeometry(1.86, 1.56, .08), pole).position.set(0, 1.75, 0);
      add(new T.BoxGeometry(.16, 1.1, .16), pole).position.set(0, .5, 0);
    }
    world.add(g);
  }
}

function buildStands(list) {
  const concrete = std({ color:lin(.2,.21,.23), map:tex.rock, normalMap:tex.rockN, roughness:.85 }, { key:'concrete' });
  const red = std({ color:srgb('#d8453b'), roughness:.4, metalness:.2 }, { key:'roof' });
  const white = std({ color:lin(.7,.69,.65), roughness:.5 }, { key:'white' });
  const steps = [], posts = [], roof = [], torsos = [], heads = [];
  const shirts = ['#ffcc2f','#e8463a','#2f74e6','#f7f3e8','#2ea860','#f07a2b','#8e5cf2'].map(srgb);
  const skins = ['#e8b88f','#c68a5e','#8d5a38','#f1c9a5'].map(srgb);
  for (const o of list) {
    // local frame: x along the road, +z toward the road
    const toRoadX = o.tz * o.side, toRoadZ = -o.tx * o.side, ry = Math.atan2(toRoadX, toRoadZ);
    const base = mtx(o.x, -.05, o.z, 0, ry, 0);
    const put = (arr, g, m) => arr.push([g, new T.Matrix4().multiplyMatrices(base, m)]);
    for (let t = 0; t < 5; t++) put(steps, new T.BoxGeometry(14.6, .7 + t * .8, 1.25), mtx(0, (.7 + t * .8) / 2, 2.5 - t * 1.25));
    put(steps, new T.BoxGeometry(14.8, 6.2, .3), mtx(0, 3.1, -3.3));
    put(roof, new T.BoxGeometry(15.4, .18, 6.8), mtx(0, 7.2, -.3, .13, 0, 0));
    for (const x of [-7.2, -2.4, 2.4, 7.2]) { put(posts, new T.BoxGeometry(.18, 7.6, .18), mtx(x, 3.8, -3.1)); }
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let t = 0; t < 5; t++) for (let x = -6.8; x <= 6.8; x += .72) {
      if (rnd() < .2) continue;
      const lz = 2.5 - t * 1.25, lx = x + (rnd() - .5) * .2, y = .65 + t * .8 + rnd() * .08;
      const wx = o.x + lx * c + lz * s, wz = o.z - lx * s + lz * c, sector = Math.floor(o.i / 130);
      torsos.push({ x:wx, y:y + .3, z:wz, ry, color:shirts[Math.floor(rnd() * shirts.length)], sector });
      heads.push({ x:wx, y:y + .76, z:wz, ry, color:skins[Math.floor(rnd() * skins.length)], sector });
    }
  }
  for (const [parts, mat] of [[steps, concrete], [posts, white], [roof, red]]) if (parts.length) mesh(merge(parts), mat, true);
  const person = std({ roughness:.8 }, { key:'person' });
  instanced(merge([[new T.CylinderGeometry(.19, .25, .6, 7), null]]), person, torsos, { radius:3 });
  instanced(merge([[new T.IcosahedronGeometry(.16, 1), null]]), person, heads, { radius:3 });
}

function buildGantry() {
  const o = at(3 * SEG, 0), g = new T.Group();
  g.position.set(o.x, 0, o.z); g.rotation.y = faceTraffic(o);
  const steel = std({ color:lin(.05,.06,.09), roughness:.35, metalness:.8, normalMap:tex.flakesN, normalScale:new T.Vector2(.2,.2) }, { key:'steel' });
  const banner = std({ map:canvasTex(1024, 96, (c, w, h) => {
    c.fillStyle = '#151a27'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) { c.fillStyle = '#f4f1e6'; c.fillRect(j*32, i*32, 32, 32); c.fillRect(w - (j+1)*32, i*32, 32, 32); }
    c.fillStyle = '#ffcc2f'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'italic 800 70px "Barlow Condensed","Arial Narrow",sans-serif';
    c.fillText(G.name.toUpperCase(), w/2, h/2 + 3, w - 300);
  }), roughness:.5 }, { key:'sign' });
  const add = (geo, mat, x, y, z, ry) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); };
  for (const x of [-8.9, 8.9]) add(new T.BoxGeometry(.5, 7.4, .5), steel, x, 3.7, 0);
  add(new T.BoxGeometry(18.3, 1.75, .5), steel, 0, 6.6, 0);
  add(new T.PlaneGeometry(17.8, 1.65), banner, 0, 6.6, .26);
  add(new T.PlaneGeometry(17.8, 1.65), banner, 0, 6.6, -.26, Math.PI);
  world.add(g);
}

let beacon;
function buildLighthouse() {
  const x = lake.cx - lake.az * lake.b * .25 + lake.ax * 120, z = lake.cz + lake.ax * lake.b * .25 + lake.az * 120;
  if (lake.none || roadInfo(x, z).d < 24) return;
  const white = std({ color:lin(.75,.72,.64), roughness:.55, normalMap:tex.rockN, normalScale:new T.Vector2(.25,.25) }, { key:'lh' });
  const red = std({ color:srgb('#d8453b'), roughness:.5 }, { key:'lh2' });
  const add = (geo, mat, y) => { const m = mesh(geo, mat, true); m.position.set(x, y, z); return m; };
  add(new T.CylinderGeometry(5, 6.2, 3, 12), std({ color:lin(.16,.13,.1), normalMap:tex.rockN, roughness:.9 }, { key:'lh3' }), -.5);
  add(new T.CylinderGeometry(1.7, 2.6, 16, 18), white, 9);
  add(new T.CylinderGeometry(2.12, 2.32, 3, 18), red, 8);
  add(new T.CylinderGeometry(2.1, 2.1, .4, 18), red, 17.2);
  beacon = new T.MeshBasicMaterial({ color:lin(1, .8, .3) });
  add(new T.CylinderGeometry(1.1, 1.1, 1.6, 12), beacon, 18.2);
  add(new T.ConeGeometry(1.5, 1.3, 14), red, 19.6);
}

/* ---------- theme landmarks ---------- */
function buildMesas() {
  const mat = std({ color:lin(.36,.14,.06), map:tex.rock, normalMap:tex.rockN, roughness:.9 }, { key:'mesa' }), parts = [];
  for (let t = 0; t < 600 && parts.length < 26; t++) {
    const i = Math.floor(rnd() * N), side = rnd() < .5 ? -1 : 1, off = 130 + rnd() * 160, r = 14 + rnd() * 26;
    const x = PX[i] - TZ[i] * off * side, z = PZ[i] + TX[i] * off * side;
    if (roadInfo(x, z).d < r + 70) continue;
    const h = 22 + rnd() * 40;
    parts.push([new T.CylinderGeometry(r * .7, r, h, 9, 1), mtx(x, h / 2 - 3, z, 0, rnd() * 6)]);
  }
  if (parts.length) mesh(merge(parts), mat, false, false);
}
function buildCity() {
  // lamp posts down one side, spaced to match the pools of light on the road
  const pole = std({ color:lin(.05,.055,.07), roughness:.4, metalness:.8 }, { key:'pole' });
  const glowMat = new T.MeshBasicMaterial({ color:lin(9, 6.2, 3.2) }), poles = [], heads = [], gap = Math.PI * 2 / .2, tmp = {};
  for (let k = 0, m = 0; m < LEN - gap / 2; k++, m = k * gap) {
    const i = Math.floor(m / SEGM) % N; if (G.segs[i].zone === 'tunnel') continue;
    const side = k % 2 ? 1 : -1, o = at(m / M, side * 1.34, tmp), ry = Math.atan2(o.tx, o.tz);
    poles.push([new T.BoxGeometry(.18, 7.4, .18), mtx(o.x, 3.7, o.z)], [new T.BoxGeometry(2.4, .12, .12), mtx(o.x + o.tz * side * 1.1, 7.35, o.z - o.tx * side * 1.1, 0, ry, 0)]);
    heads.push([new T.BoxGeometry(.9, .16, .4), mtx(o.x + o.tz * side * 2.2, 7.25, o.z - o.tx * side * 2.2, 0, ry, 0)]);
  }
  mesh(merge(poles), pole, true); mesh(merge(heads), glowMat, false, false);
  // towers with lit windows
  const fronts = [['#ffd27a','#fff1cf'], ['#7ad7ff','#d8f4ff'], ['#ff7ab8','#ffd0e6']].map(cols => {
    const t = canvasTex(64, 128, g => { g.fillStyle = '#0a0d18'; g.fillRect(0, 0, 64, 128); for (let y = 4; y < 124; y += 8) for (let x = 4; x < 60; x += 8) if (rnd() < .34) { g.fillStyle = cols[rnd() < .7 ? 0 : 1]; g.fillRect(x, y, 4, 4); } });
    return new T.MeshBasicMaterial({ map:t, color:lin(2.4, 2.4, 2.4) });
  });
  const groups = [[], [], []];
  for (let t = 0, n = 0; t < 1400 && n < 110; t++) {
    const i = Math.floor(rnd() * N), side = rnd() < .5 ? -1 : 1, off = 32 + rnd() * 120, w = 9 + rnd() * 14, h = 14 + Math.pow(rnd(), 2) * 70;
    const x = PX[i] - TZ[i] * off * side, z = PZ[i] + TX[i] * off * side;
    if (G.segs[i].zone === 'tunnel' || roadInfo(x, z).d < w + 16 || lakeAt(x, z) > 0) continue;
    groups[n++ % 3].push([new T.BoxGeometry(w, h, w), mtx(x, h / 2 - 1, z, 0, Math.atan2(TX[i], TZ[i]))]);
  }
  groups.forEach((g, i) => { if (g.length) mesh(merge(g), fronts[i], false, false); });
}

/* ---------- tunnel and the hill over it ---------- */
function buildTunnel() {
  const ids = []; G.segs.forEach((s, i) => { if (s.zone === 'tunnel') ids.push(i); });
  if (!ids.length) return;
  const i0 = ids[0], i1 = ids[ids.length - 1];
  const inner = [[-8.3,-.1], [-8.3,3.9], [-6.6,5.6], [-3,6.5], [3,6.5], [6.6,5.6], [8.3,3.9], [8.3,-.1]];
  const wall = std({ color:lin(.11,.11,.125), map:tex.rock, normalMap:tex.rockN, roughnessMap:tex.rockORM, roughness:1, side:T.DoubleSide, envMapIntensity:.14 }, {
    key:'tunnel', flat:.85,
    final:`{ float d = vUv.y*4.0;
      float s = step(abs(vW.y-1.25), 0.16) * step(0.5, fract(d/8.0));
      outgoingLight += vec3(1.3, 0.8, 0.1)*s + diffuseColor.rgb*vec3(1.0,0.8,0.5)*(0.2 + 1.3*pow(0.5+0.5*cos(d*0.58),4.0))*smoothstep(0.0, 6.0, vW.y); }`
  });
  let arc = [0]; for (let c = 1; c < inner.length; c++) arc[c] = arc[c-1] + Math.hypot(inner[c][0] - inner[c-1][0], inner[c][1] - inner[c-1][1]);
  mesh(ribbon(i0, i1 + 1, inner.length, (k, c) => inner[c], (m, dist, c) => [arc[c] / 4, dist / 4]), wall, true);
  const lamp = new T.MeshBasicMaterial({ color:lin(7, 5.4, 2.8) }), lamps = [];
  for (let i = i0 + 3; i < i1; i += 6) {
    const k = mod(i, N), ry = Math.atan2(TX[k], TZ[k]);
    for (const m of [-3.1, 3.1]) lamps.push([new T.BoxGeometry(.45, .08, 2.6), mtx(PX[k] - TZ[k]*m, 6.42, PZ[k] + TX[k]*m, 0, ry, 0)]);
  }
  mesh(merge(lamps), lamp, false, false);
  const outer = [[-36,-1.5], [-28,6], [-19,11.5], [-9,14.5], [0,15.8], [9,14.5], [19,11.5], [28,6], [36,-1.5]];
  const bumpy = (k, c) => {
    const [m, y] = outer[c];
    if (c === 0 || c === outer.length - 1) return [m, y];
    return [m + (fbm(k * .07, c * 2.7, 3) - .45) * 7, y + (fbm(k * .09 + 40, c * 1.9, 3) - .45) * 6];
  };
  const hill = std({ color:srgb('#8f7a5c'), map:tex.rock, normalMap:tex.rockN, roughnessMap:tex.rockORM, aoMap:tex.rockORM, roughness:1, side:T.DoubleSide }, { key:'hill', flat:.9, snow:.75, uniforms:{ uMacro:{ value:tex.macro } }, fsHead:'uniform sampler2D uMacro;',
    map:'{ float moss = smoothstep(0.42, 0.66, texture2D(uMacro, vW.xz*0.018).r)*smoothstep(3.0, 9.0, vW.y)*uNoise; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045,0.11,0.02)*sampledDiffuseColor.r*1.6, moss); }' });
  mesh(ribbon(i0, i1 + 1, outer.length, bumpy, (m, dist, c, y) => [(m + y) / 9, dist / 9]), hill, true);
  const stone = std({ color:lin(.48,.42,.32), map:tex.rock, normalMap:tex.rockN, roughness:.8, side:T.DoubleSide }, { key:'stone' });
  const hazard = std({ map:canvasTex(512, 48, (c, w, h) => { c.fillStyle = '#171a22'; c.fillRect(0,0,w,h); c.fillStyle = '#ffcc2f'; for (let x = -48; x < w; x += 64) { c.beginPath(); c.moveTo(x, h); c.lineTo(x+32, h); c.lineTo(x+80, 0); c.lineTo(x+48, 0); c.fill(); } }), roughness:.5, side:T.DoubleSide }, { key:'sign' });
  for (const [i, out] of [[i0, -1], [i1 + 1, 1]]) {
    const k = mod(i, N), world = (m, y, f) => [PX[k] - TZ[k]*m + TX[k]*f*out, y, PZ[k] + TX[k]*m + TZ[k]*f*out];
    const contour = outer.map((_, c) => new T.Vector2(...bumpy(k, c))), hole = inner.map(p => new T.Vector2(...p));
    const all = contour.concat(hole), tris = T.ShapeUtils.triangulateShape(contour, [hole]);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(all.flatMap(p => world(p.x, p.y, 0)), 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(all.flatMap(p => [p.x / 9, p.y / 9]), 2)); g.setAttribute('uv2', g.attributes.uv);
    g.setIndex(tris.flat()); g.computeVertexNormals();
    mesh(g, hill, true);
    // stone arch
    const pos = [], uv = [], ix = [];
    inner.forEach(([m, y], c) => {
      const gm = m + Math.sign(m) * .9, gy = y < 0 ? y : y + .9;
      pos.push(...world(m, y, .35), ...world(gm, gy, .35)); uv.push(arc[c] / 3, 0, arc[c] / 3, .4);
      if (c < inner.length - 1) { const b = c * 2; ix.push(b, b+1, b+2, b+1, b+3, b+2); }
    });
    const a = new T.BufferGeometry();
    a.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); a.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); a.setIndex(ix); a.computeVertexNormals();
    mesh(a, stone, true);
    const sign = mesh(new T.PlaneGeometry(11, .9), hazard, false);
    sign.position.set(...world(0, 7.85, .42)); sign.rotation.y = Math.atan2(TX[k]*out, TZ[k]*out);
  }
}
