
/* ---------- cars ---------- */
function loft(st, shape) {
  // st: stations along z; shape(station) returns a ring of [x,y]; each lengthwise strip is smooth, strips meet in creases
  const rings = st.map(s => shape(s).map(([x, y]) => [x, y, s[0]])), n = rings[0].length;
  const parts = [];
  const make = (pos, ix) => {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 1).map(v => v * .9), 2));
    g.setIndex(ix); g.computeVertexNormals(); parts.push([g, null]);
  };
  for (let k = 0; k < n; k++) {
    const pos = [], ix = [];
    rings.forEach((r, j) => { pos.push(...r[k], ...r[(k + 1) % n]); if (j < rings.length - 1) { const a = j*2, b = a+1, d = a+2, c = a+3; ix.push(a, c, b, a, d, c); } });
    make(pos, ix);
  }
  for (const [r, rear] of [[rings[0], true], [rings[rings.length - 1], false]]) {
    const pos = r.flat(), ix = [];
    for (let k = 1; k < n - 1; k++) rear ? ix.push(0, k, k+1) : ix.push(0, k+1, k);
    make(pos, ix);
  }
  return merge(parts);
}
let carShared, contactTex;
const carGeos = [];
/* every body is lofted from stations: [z, half width, bottom, shoulder, top, top half width] */
const bodyRing = ([, w, yb, ys, yt, wt]) => [[-wt, yt], [wt, yt], [w, ys], [w, yb + .12], [w*.86, yb], [-w*.86, yb], [-w, yb + .12], [-w, ys]];
const cabRing = ([, w, yb, ys, yt, wt]) => [[-wt, yt], [wt, yt], [w*.86, ys], [w, yb], [-w, yb], [-w*.86, ys]];
const slabRing = ([, w, yb, , yt]) => [[-w, yt], [w, yt], [w, yb], [-w, yb]];
const pair = (fn, x) => [fn(-x), fn(x)];
const STYLES = [
  { // Falcon GT
    body:[[-2.15,.9,.34,.64,.76,.72], [-1.9,1.0,.24,.72,.85,.8], [-1.25,1.03,.2,.74,.87,.76], [-.55,.93,.18,.66,.78,.74], [.35,.92,.18,.64,.75,.72], [1.1,.99,.19,.66,.75,.66], [1.65,.96,.21,.56,.64,.6], [2.05,.85,.23,.44,.5,.5], [2.24,.62,.27,.37,.41,.38]],
    cab:[[-1.2,.72,.72,.82,.86,.5], [-.65,.75,.72,.98,1.17,.5], [.05,.73,.7,.98,1.19,.52], [.55,.7,.68,.88,1.03,.5], [1.1,.63,.64,.7,.75,.45]],
    roof:[[-.66,.5,1.15,0,1.195], [.04,.52,1.17,0,1.215], [.3,.5,1.11,0,1.15]],
    extra:() => [boxAt(1.94, .055, .4, 0, 1.13, -2.0, .07), ...pair(x => boxAt(.05, .24, .48, x, 1.12, -2.0), .99)],
    trim:() => pair(x => boxAt(.08, .34, .14, x, .96, -1.96), .55),
    axle:[1.36, -1.36], track:.93, tyre:1, tail:[.66, -2.16, .56], nose:[.43, 2.2], plate:[.52, -2.235] },
  { // Arrow V12: a low wedge
    body:[[-2.2,.94,.3,.62,.74,.78], [-1.8,1.08,.2,.7,.82,.84], [-1.1,1.1,.17,.66,.78,.8], [-.3,.96,.16,.56,.66,.74], [.7,.98,.16,.54,.6,.66], [1.4,1.04,.17,.5,.54,.6], [2.0,.95,.18,.34,.38,.56], [2.4,.7,.2,.25,.27,.4]],
    cab:[[-1.3,.68,.66,.72,.76,.44], [-.6,.74,.62,.82,1.02,.44], [.1,.72,.6,.82,1.03,.46], [.8,.66,.55,.68,.82,.42], [1.45,.56,.5,.54,.57,.38]],
    roof:[[-.62,.44,1.0,0,1.045], [.1,.46,1.01,0,1.06], [.35,.44,.96,0,.99]],
    extra:() => [boxAt(2.04, .05, .28, 0, .9, -2.1, .12), ...pair(x => boxAt(.1, .14, .3, x, .82, -2.08), .8), ...pair(x => boxAt(.07, .3, 1.0, x, .74, -.75, -.08), 1.04)],
    trim:() => pair(x => boxAt(.5, .2, .1, x, .46, -2.2), .6),
    axle:[1.45, -1.36], track:.98, tyre:1, tail:[.6, -2.22, .72], nose:[.3, 2.36], plate:[.45, -2.28] },
  { // Brute 8: long bonnet, square tail
    body:[[-2.2,.98,.34,.82,.9,.9], [-1.5,1.06,.24,.84,.94,.9], [-.8,1.0,.22,.82,.9,.86], [.2,.98,.22,.8,.88,.86], [1.3,1.0,.22,.8,.88,.84], [2.15,.98,.26,.72,.82,.82], [2.3,.92,.34,.62,.72,.76]],
    cab:[[-1.55,.8,.85,.92,.96,.6], [-1.15,.82,.86,1.1,1.33,.62], [-.3,.82,.86,1.12,1.36,.64], [.25,.8,.84,.96,1.06,.6], [.55,.76,.82,.86,.9,.56]],
    roof:[[-1.16,.62,1.31,0,1.365], [-.3,.64,1.34,0,1.385], [-.02,.62,1.24,0,1.29]],
    extra:() => [boxAt(.62, .17, .9, 0, .95, 1.05), boxAt(1.9, .09, .22, 0, .99, -2.14, .2)],
    trim:() => [boxAt(.5, .1, .06, 0, 1.0, 1.52), boxAt(1.7, .26, .06, 0, .55, 2.31), ...pair(x => boxAt(.16, .012, 1.5, x, .9, 1.05), .55)],
    axle:[1.45, -1.4], track:.96, tyre:1.08, tail:[.74, -2.21, .66], nose:[.66, 2.31], plate:[.55, -2.27] },
  { // Wasp R: short rally hatch
    body:[[-1.78,.9,.4,.82,.92,.8], [-1.45,.98,.3,.86,.98,.84], [-.6,.94,.27,.82,.92,.8], [.5,.94,.27,.8,.9,.78], [1.3,.98,.28,.74,.82,.7], [1.82,.86,.32,.56,.62,.6]],
    cab:[[-1.72,.8,.92,1.0,1.06,.56], [-1.45,.82,.92,1.2,1.46,.6], [-.4,.82,.9,1.22,1.52,.64], [.25,.8,.88,1.12,1.34,.6], [.9,.74,.84,.9,.94,.54]],
    roof:[[-1.45,.6,1.44,0,1.5], [-.4,.64,1.5,0,1.55], [.05,.6,1.42,0,1.47]],
    extra:() => [boxAt(1.4, .06, .36, 0, 1.54, -1.55, -.08), boxAt(.42, .12, .5, 0, 1.6, -.35)],
    trim:() => [...pair(x => boxAt(.07, .14, .1, x, 1.46, -1.55), .5), ...pair(x => boxAt(.36, .34, .03, x, .24, -1.74), .82), boxAt(1.2, .16, .06, 0, .52, 1.86)],
    axle:[1.18, -1.15], track:.92, tyre:1.02, tail:[.74, -1.8, .34], nose:[.58, 1.84], plate:[.6, -1.82] },
  { // Dart F: open wheels and two wings
    body:[[-1.95,.3,.24,.5,.58,.2], [-1.4,.5,.18,.62,.74,.28], [-.5,.72,.16,.5,.6,.34], [.35,.66,.16,.46,.54,.3], [1.2,.3,.18,.42,.5,.2], [2.0,.18,.2,.34,.4,.12], [2.4,.1,.22,.3,.33,.07]],
    cab:[[-.75,.22,.6,.72,.78,.14], [-.45,.26,.6,.82,.96,.18], [-.15,.24,.58,.76,.86,.16], [.1,.18,.55,.62,.66,.1]],
    roof:[[-1.5,.14,.7,0,.96], [-.9,.17,.66,0,1.04], [-.7,.14,.66,0,.9]],
    extra:() => [boxAt(1.5, .07, .46, 0, .98, -2.0, .14), boxAt(1.5, .05, .24, 0, .78, -2.14, .2), ...pair(x => boxAt(.06, .5, .6, x, .8, -2.02), .77),
      boxAt(2.0, .05, .4, 0, .2, 2.25, -.06), ...pair(x => boxAt(.06, .2, .5, x, .28, 2.25), 1.0)],
    trim:() => [boxAt(.1, .4, .3, 0, .68, -1.95), ...pair(x => boxAt(.6, .05, .07, x, .42, 1.45), .55), ...pair(x => boxAt(.6, .05, .07, x, .42, -1.35), .6), boxAt(1.3, .05, 2.3, 0, .15, -.3)],
    axle:[1.45, -1.35], track:.98, tyre:1.04, tail:[.5, -1.98, .08], nose:[.33, 2.38], plate:[.42, -1.985] }
];
function buildCarGeometry(i) {
  if (carGeos[i]) return carGeos[i];
  const S = STYLES[i];
  const paint = merge([[loft(S.body, bodyRing), null], [loft(S.roof, slabRing), null], ...S.extra(), ...pair(x => boxAt(.2, .12, .16, x, S.cab[0][2] + .1, .62), i === 4 ? .42 : 1.02)]);
  const front = S.body[S.body.length - 1], rear = S.body[0];
  const trim = [boxAt(front[1] * 2.6, .07, .36, 0, .22, front[0] - .1), boxAt(rear[1] * 1.9, .18, .3, 0, .28, rear[0] + .07), ...S.trim()];
  if (i !== 4) trim.push(...pair(x => boxAt(.1, .14, 2.0, x, .25, 0), S.track));
  for (let x = -.6; x <= .61; x += .3) trim.push(boxAt(.04, .15, .4, x * Math.min(1, rear[1]), .2, rear[0] + .09));
  for (const x of [-.45, .45]) trim.push([new T.CylinderGeometry(.1, .1, .16, 12), mtx(x * (i === 4 ? .3 : 1), .42, rear[0] - .05, Math.PI / 2)]);
  const tire = new T.LatheGeometry([[.24,-.18], [.34,-.19], [.385,-.13], [.385,.13], [.34,.19], [.24,.18]].map(p => new T.Vector2(...p)), 28);
  tire.rotateZ(-Math.PI / 2);
  const rimParts = [[new T.CylinderGeometry(.245, .245, .3, 20, 1, true), mtx(0, 0, 0, 0, 0, Math.PI/2)], [new T.CylinderGeometry(.07, .07, .4, 10), mtx(0, 0, 0, 0, 0, Math.PI/2)]];
  const spokes = [5, 10, 5, 7, 6][i];
  for (let k = 0; k < spokes; k++) for (const x of [-.15, .15]) { const a = k / spokes * 6.283; rimParts.push(boxAt(.05, .2, spokes > 7 ? .032 : .06, x, Math.cos(a) * .13, Math.sin(a) * .13, a)); }
  const [ty, tz, tx] = S.tail, [hy, hz] = S.nose, hx = i === 4 ? .08 : .5;
  return carGeos[i] = {
    style:S, paint, glass:loft(S.cab, cabRing), trim:merge(trim),
    tail:merge(pair(x => boxAt(i === 4 ? .1 : .5, .09, .05, x, ty, tz), tx)),
    head:merge(pair(x => boxAt(i === 4 ? .08 : .3, .07, .08, x, hy, hz), hx)),
    tire:merge([[tire, null]]), rim:merge(rimParts), plate:new T.PlaneGeometry(.5, .24)
  };
}
function buildCarShared() {
  contactTex = canvasTex(64, 128, g => { const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(.55, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.scale(1, 2); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const weave = canvasTex(64, 64, g => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = ((x + y) >> 1) % 2 ? '#c8c8c8' : '#4a4a4a'; g.fillRect(x * 8, y * 8, 8, 8); } }, true);
  const keep = { transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.SrcAlphaFactor, blendDst:T.OneMinusSrcAlphaFactor, blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneFactor };
  carShared = {
    glass:std({ color:lin(.012,.02,.035), roughness:.04, metalness:.9, envMapIntensity:1.5 }, { key:'glass', car:true }),
    trim:std({ color:lin(.04,.042,.05), map:weave, roughness:.34, metalness:.45 }, { key:'trim', car:true }),   // carbon fibre
    tire:std({ color:lin(.012,.012,.014), roughness:.88, normalMap:tex.asphaltN }, { key:'tire', car:true }),     // rubber
    rim:std({ color:lin(.6,.61,.64), roughness:.26, metalness:1, normalMap:tex.flakesN, normalScale:new T.Vector2(.1,.1) }, { key:'rim', car:true }),
    shadow:new T.MeshBasicMaterial(Object.assign({ map:contactTex, opacity:.9 }, keep))
  };
}
/* paint finishes: [metalness, roughness texture or value, clearcoat] */
const FINISH = { '#14161d':[.25, .62, .12], '#e9edf4':[.15, .3, 1], '#ff5fa2':[.7, .24, 1] };
function makeCar(style, color, num) {
  const geo = buildCarGeometry(style), S = geo.style;
  const group = new T.Group(), body = new T.Group(); group.add(body); group.rotation.order = 'YXZ';
  const fin = FINISH[color] || [.5, null, 1];
  const paint = std(Object.assign({ color:srgb(color), metalness:fin[0], roughness:fin[1] === null ? 1 : fin[1], normalMap:tex.flakesN, normalScale:new T.Vector2(.16,.16), clearcoat:fin[2], clearcoatRoughness:.06, envMapIntensity:1.15 },
    fin[1] === null ? { roughnessMap:tex.paintORM } : {}), { key:'paint' + (fin[1] === null ? '' : 'm'), physical:true, car:true, flat:.38 });
  const plate = std({ map:canvasTex(128, 64, c => { c.fillStyle = '#f4f1e6'; c.fillRect(0,0,128,64); c.fillStyle = '#161922'; c.font = '800 54px "Barlow Condensed","Arial Narrow",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(num, 64, 35); }), roughness:.4 }, { key:'plate', car:true });
  const tail = new T.MeshBasicMaterial({ color:lin(1.2,.03,.02), transparent:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.ZeroFactor, blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneFactor });
  const head = tail.clone(); head.color.setRGB(.8, .8, .75);
  const add = (g, mat, parent, cast) => { const m = new T.Mesh(g, mat); m.castShadow = !!cast; m.receiveShadow = !!cast; parent.add(m); return m; };
  add(geo.paint, paint, body, true); add(geo.glass, carShared.glass, body, true); add(geo.trim, carShared.trim, body, true);
  add(geo.tail, tail, body); add(geo.head, head, body);
  const pl = add(geo.plate, plate, body); pl.position.set(0, S.plate[0], S.plate[1]); pl.rotation.y = Math.PI;
  const wheels = [];
  for (const z of S.axle) for (const x of [S.track, -S.track]) {
    const pivot = new T.Group(), spin = new T.Group(); pivot.position.set(x, .385 * S.tyre, z); pivot.add(spin); group.add(pivot);
    spin.scale.set(z < 0 ? 1.12 : 1, S.tyre, S.tyre);
    add(geo.tire, carShared.tire, spin, true); add(geo.rim, carShared.rim, spin, true);
    wheels.push({ pivot, spin, front:z > 0, y:pivot.position.y });
  }
  const sh = new T.Mesh(new T.PlaneGeometry(2.9, 5.4), carShared.shadow); sh.rotation.x = -Math.PI / 2; sh.position.y = .025; sh.renderOrder = 1; group.add(sh);
  hidden.push(sh);
  scene.add(group);
  return { pipe:[.45 * (style === 4 ? .3 : 1), S.body[0][0] - .14], group, body, wheels, shadow:sh, tail, head, mats:[paint, plate], roll:0, rear:-S.axle[1], side:S.track };
}
/* ---------- thrusters: HDR nozzles and flames that the bloom pass picks up ---------- */
let thrustKit = null;
function thrusterKit() {
  if (thrustKit) return thrustKit;
  // additive colour that leaves alpha alone, because alpha marks the car for motion blur
  const add = { transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor, blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneFactor };
  const flame = (near, far, radius) => {
    const g = new T.LatheGeometry([[.085,0], [.125,.16], [.11,.38], [.07,.64], [.03,.86], [0,1]].map(([r, z]) => new T.Vector2(r * radius, z)), 18);
    g.rotateX(-Math.PI / 2);
    const m = new T.ShaderMaterial(Object.assign({ side:T.DoubleSide, uniforms:{ uNear:{ value:new T.Color().setRGB(...near) }, uFar:{ value:new T.Color().setRGB(...far) }, uPower:{ value:0 }, uTime:U.uTime },
      vertexShader:`varying float vT, vFace; uniform float uTime, uPower;
        void main(){ vT = -position.z; vec3 p = position; p.xy *= 1.0 + 0.16*sin(vT*26.0 - uTime*55.0)*vT;
          vec4 mv = modelViewMatrix*vec4(p, 1.0); vFace = abs(dot(normalize(normalMatrix*normal), normalize(-mv.xyz)));
          gl_Position = projectionMatrix*mv; }`,
      fragmentShader:`uniform vec3 uNear, uFar; uniform float uPower, uTime; varying float vT, vFace;
        void main(){ float fade = pow(clamp(1.0 - vT, 0.0, 1.0), 1.4), diamonds = 0.8 + 0.35*sin(vT*24.0 - uTime*40.0);
          gl_FragColor = vec4(mix(uNear, uFar, smoothstep(0.05, 0.6, vT))*fade*diamonds*(0.35 + 0.65*vFace)*uPower, 1.0); }` }, add));
    return { g, m };
  };
  const haloTex = canvasTex(64, 64, c => { const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(.6, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); });
  return thrustKit = {
    outer:flame([.7, 1.5, 4.2], [3.4, .8, .12], 1.15), core:flame([3.5, 4.8, 7.5], [.6, 1.6, 6], .55),
    nozzle:new T.RingGeometry(.045, .105, 20).rotateY(Math.PI), rim:new T.MeshBasicMaterial(Object.assign({ color:0 }, add)),
    halo:new T.SpriteMaterial(Object.assign({ map:haloTex, color:0 }, add))
  };
}
function addThrusters(car) {
  const k = thrusterKit(), [x, z] = car.pipe;
  car.thrust = [-x, x].map(px => {
    const g = new T.Group(); g.position.set(px, .42, z); car.body.add(g);
    const nozzle = new T.Mesh(k.nozzle, k.rim), outer = new T.Mesh(k.outer.g, k.outer.m), core = new T.Mesh(k.core.g, k.core.m), halo = new T.Sprite(k.halo);
    halo.position.z = -.14; outer.visible = core.visible = halo.visible = false;
    g.add(nozzle, outer, core, halo);
    return { outer, core, halo };
  });
  car.power = 0;
}
function fireThrusters(car, p, dt, racing) {
  const k = thrusterKit(), want = !racing ? 0 : p.boosting ? 1 : p.kick > 0 ? .7 : 0;
  car.power += (want - car.power) * Math.min(1, dt * (want > car.power ? 16 : 7));
  const on = car.power > .02, flick = G.reduced ? 1 : .88 + .24 * R_(), pw = car.power * flick;
  for (const t of car.thrust) {
    t.outer.visible = t.core.visible = t.halo.visible = on;
    t.outer.scale.set(1, 1, .35 + 1.15 * pw); t.core.scale.set(1, 1, .2 + .7 * pw);
    t.halo.scale.setScalar(.22 + .36 * pw);
  }
  k.outer.m.uniforms.uPower.value = k.core.m.uniforms.uPower.value = pw;
  k.halo.color.setRGB(.35 * pw, .6 * pw, 1.5 * pw);
  // a dull ember on the throttle, white hot on boost
  const ember = racing && p.throttle ? .5 : .08;
  k.rim.color.setRGB(ember + 3 * pw, ember * .22 + 3.4 * pw, ember * .05 + 6.5 * pw);
}
function removeCar(car) {
  scene.remove(car.group);
  hidden.splice(hidden.indexOf(car.shadow), 1);
  car.shadow.geometry.dispose(); car.tail.dispose(); car.head.dispose();
  for (const m of car.mats) { materials.splice(materials.indexOf(m), 1); if (m.map) m.map.dispose(); m.dispose(); }
}

/* ---------- skid marks: a ring of quads laid under the rear tyres ---------- */
const SKIDS = 1400;
let skid;
function buildSkids() {
  const pos = new Float32Array(SKIDS * 12), ix = [];
  for (let i = 0; i < SKIDS; i++) { const k = i * 4; ix.push(k, k+1, k+2, k+1, k+3, k+2); }
  const g = new T.BufferGeometry(), a = new T.BufferAttribute(pos, 3); a.setUsage(T.DynamicDrawUsage);
  g.setAttribute('position', a); g.setIndex(ix);
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ color:0x050506, transparent:true, opacity:.42, depthWrite:false, side:T.DoubleSide, polygonOffset:true, polygonOffsetFactor:-4,
    blending:T.CustomBlending, blendSrc:T.SrcAlphaFactor, blendDst:T.OneMinusSrcAlphaFactor, blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneFactor }));
  m.frustumCulled = false; m.renderOrder = 1; scene.add(m); hidden.push(m);
  skid = { pos, a, g, n:0, last:[null, null] };
}
function layRubber(car, on) {
  for (let w = 0; w < 2; w++) {
    if (!on) { skid.last[w] = null; continue; }
    const c = local(car, w ? car.side : -car.side, .015, -car.rear), prev = skid.last[w];
    if (prev && Math.hypot(c.x - prev.x, c.z - prev.z) < .5) continue;
    const dx = prev ? c.x - prev.x : 0, dz = prev ? c.z - prev.z : 0, l = Math.hypot(dx, dz);
    if (prev && l < 8) {
      const nx = -dz / l * .17, nz = dx / l * .17, k = (skid.n++ % SKIDS) * 12;
      skid.pos.set([prev.x - nx, .015, prev.z - nz, prev.x + nx, .015, prev.z + nz, c.x - nx, .015, c.z - nz, c.x + nx, .015, c.z + nz], k);
      skid.a.needsUpdate = true;
    }
    skid.last[w] = c;
  }
}
function clearSkids() { skid.pos.fill(0); skid.a.needsUpdate = true; skid.n = 0; skid.last = [null, null]; }

/* ---------- particles ---------- */
let soft, glow;
function particleSystem(max, additive) {
  const base = new T.PlaneGeometry(1, 1), g = new T.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const attr = (name, n) => { const a = new T.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const aPos = attr('aPos', 3), aCol = attr('aCol', 4), aPar = attr('aPar', 3), aVel = attr('aVel', 3);
  const mat = new T.ShaderMaterial({
    uniforms:{ uTex:{ value:tex.puff } },
    vertexShader:`attribute vec3 aPos, aPar, aVel; attribute vec4 aCol; varying vec2 vUv; varying vec4 vCol; varying float vY;
      void main(){ vUv = uv; vCol = aCol; vec4 mv = viewMatrix*vec4(aPos,1.0); vec2 c = position.xy;
        if (aPar.z > 0.0) { vec2 d = (viewMatrix*vec4(aVel,0.0)).xy; d = normalize(d + vec2(1e-5)); mv.xy += d*c.x*aPar.x*aPar.z + vec2(-d.y,d.x)*c.y*aPar.x; }
        else { float s = sin(aPar.y), k = cos(aPar.y); mv.xy += mat2(k,s,-s,k)*c*aPar.x; }
        vY = aPos.y + position.y*aPar.x;
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader:`uniform sampler2D uTex; varying vec2 vUv; varying vec4 vCol; varying float vY;
      void main(){ float a = ${additive ? 'smoothstep(1.0, 0.1, length(vUv-0.5)*2.0)' : 'texture2D(uTex, vUv).r'};
        gl_FragColor = vec4(vCol.rgb, a*vCol.a*smoothstep(-0.05, 0.45, vY)); }`,
    transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.SrcAlphaFactor, blendDst:additive ? T.OneFactor : T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneFactor
  });
  const m = new T.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); hidden.push(m); g.instanceCount = 0;
  const list = [];
  return {
    mesh:m, list,
    emit(p) { if (list.length < max * Q[quality].parts) list.push(Object.assign({ t:0, rot:Math.random() * 6.28, grow:0, drag:0, grav:0, stretch:0 }, p)); },
    update(dt) {
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i]; p.t += dt;
        if (p.t >= p.life) continue;
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k; p.vz *= k; p.vy = p.vy * k + p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt;
        list[n] = p;
        const u = p.t / p.life, a = p.a * Math.min(1, u * 8) * (1 - u);
        aPos.array.set([p.x, p.y, p.z], n * 3); aCol.array.set([p.r, p.g, p.b, a], n * 4);
        aPar.array.set([p.size, p.rot, p.stretch], n * 3); aVel.array.set([p.vx, p.vy, p.vz], n * 3);
        n++;
      }
      list.length = n; g.instanceCount = n;
      for (const a of [aPos, aCol, aPar, aVel]) { a.updateRange.count = Math.max(1, n) * a.itemSize; a.needsUpdate = true; }
    },
    clear() { list.length = 0; g.instanceCount = 0; }
  };
}
const R_ = Math.random;
function puff(sys, o, v, spread, extra) {
  sys.emit(Object.assign({ x:o.x + (R_() - .5) * .3, y:o.y, z:o.z + (R_() - .5) * .3,
    vx:v.x + (R_() - .5) * spread, vy:v.y + R_() * spread * .5, vz:v.z + (R_() - .5) * spread }, extra));
}
let acc = {};
function due(key, rate, dt) { acc[key] = (acc[key] || 0) + rate * dt; const n = Math.floor(acc[key]); acc[key] -= n; return Math.min(n, 12); }

/* ---------- sky and time of day ---------- */
const THEMES = {
  sundown:{ keys:[
  { zenith:[.07,.22,.68], horizon:[.46,.67,.95], sun:[1,.93,.82], sunI:2.9, elev:46, cloud:[1.05,1.07,1.12], shade:[.5,.57,.72], ground:[.13,.15,.1], fog:[.42,.6,.82], fogD:.0012, exposure:.98, stars:0, air:17 },
  { zenith:[.09,.18,.5], horizon:[1.05,.56,.27], sun:[1,.62,.3], sunI:3.1, elev:15, cloud:[1.3,.78,.5], shade:[.42,.27,.4], ground:[.12,.085,.055], fog:[.72,.43,.31], fogD:.0014, exposure:1.02, stars:0, air:15 },
  { zenith:[.022,.028,.12], horizon:[.82,.22,.15], sun:[1,.32,.11], sunI:1.9, elev:4.5, cloud:[.8,.24,.3], shade:[.1,.055,.16], ground:[.035,.028,.045], fog:[.2,.085,.15], fogD:.0016, exposure:1.4, stars:1, air:11 } ] },
  desert:{ keys:[
  { zenith:[.08,.24,.62], horizon:[.8,.68,.5], sun:[1,.9,.7], sunI:3.2, elev:38, cloud:[1.1,1.0,.9], shade:[.6,.55,.55], ground:[.3,.2,.1], fog:[.78,.6,.42], fogD:.0011, exposure:.9, stars:0, air:16 },
  { zenith:[.1,.16,.42], horizon:[1.15,.5,.2], sun:[1,.55,.22], sunI:3.1, elev:14, cloud:[1.35,.7,.4], shade:[.45,.25,.32], ground:[.22,.11,.05], fog:[.8,.4,.22], fogD:.0012, exposure:1.0, stars:0, air:15 },
  { zenith:[.03,.025,.11], horizon:[.9,.2,.1], sun:[1,.28,.08], sunI:1.9, elev:5, cloud:[.85,.22,.22], shade:[.12,.05,.14], ground:[.06,.03,.03], fog:[.28,.09,.11], fogD:.0014, exposure:1.35, stars:1, air:11 } ] },
  snow:{ keys:[
  { zenith:[.12,.3,.66], horizon:[.62,.74,.9], sun:[.95,.96,1], sunI:2.3, elev:24, cloud:[1.0,1.04,1.12], shade:[.45,.52,.68], ground:[.5,.55,.65], fog:[.6,.7,.84], fogD:.0022, exposure:.82, stars:0, air:13 },
  { zenith:[.1,.2,.5], horizon:[.85,.66,.66], sun:[1,.74,.6], sunI:2.4, elev:12, cloud:[1.1,.84,.82], shade:[.34,.32,.52], ground:[.34,.3,.4], fog:[.6,.52,.64], fogD:.0022, exposure:.9, stars:0, air:12 },
  { zenith:[.02,.04,.16], horizon:[.62,.26,.34], sun:[1,.45,.36], sunI:1.5, elev:5, cloud:[.62,.28,.4], shade:[.08,.07,.2], ground:[.1,.1,.18], fog:[.16,.13,.27], fogD:.0022, exposure:1.25, stars:1, air:9 } ] },
  night:{ keys:[0, 1, 2].map(() => ({ zenith:[.006,.01,.038], horizon:[.07,.075,.17], sun:[.55,.66,1], sunI:.75, elev:34, cloud:[.1,.11,.2], shade:[.025,.03,.07], ground:[.016,.018,.03], fog:[.045,.05,.11], fogD:.0017, exposure:1.55, stars:1, air:.25 })) }
};
const sky = {};
let sun, hemi, skyMesh, envScene, pmrem, envRT, envT = -9, tod = .45, sunDir;
const SKY_FS = `
uniform vec3 uSunDir, uZenith, uHorizon, uSun, uCloud, uShade, uGround;
uniform float uDisc, uNoise, uTime, uStars, uHdri, uAtmos, uAir, uOver, uFlash;
varying vec3 vDir;
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
float fbm6(vec2 p){ float s = 0.0, a = 0.5; mat2 m = mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<6;i++){ s += a*n2(p); p = m*p; a *= 0.5; } return s; }
/* single scattering: Rayleigh (air molecules) plus Mie (haze), with the usual air-mass approximation */
vec3 scatter(vec3 d, vec3 s){
  const vec3 bR = vec3(0.049, 0.114, 0.270); const float bM = 0.028;
  float mv = 1.0/(max(d.y, 0.0) + 0.15*pow(max(93.885 - degrees(acos(clamp(d.y, -0.05, 1.0))), 1.0), -1.253));
  float ms = 1.0/(max(s.y, 0.0) + 0.15*pow(max(93.885 - degrees(acos(clamp(s.y, -0.05, 1.0))), 1.0), -1.253));
  float mu = dot(d, s), g = 0.76;
  float pR = 0.0597*(1.0 + mu*mu);
  float pM = 0.0796*(1.0 - g*g)/pow(1.0 + g*g - 2.0*g*mu, 1.5);
  vec3 ext = bR + bM;
  vec3 light = exp(-ext*ms*0.7);
  return light*(bR*pR + bM*pM)/ext*(1.0 - exp(-ext*mv));
}
void main(){
  vec3 d = normalize(vDir); float h = d.y, sd = max(dot(d, uSunDir), 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(clamp(h,0.0,1.0), 0.48));
  if (uAtmos > 0.5 && uHdri > 0.5) col = mix(col, scatter(d, uSunDir)*uAir + uZenith*0.3, clamp(uAir/8.0, 0.0, 0.88));
  if (uHdri > 0.5) {
    col += uSun*(pow(sd,6.0)*0.2 + pow(sd,60.0)*0.55)*(1.0 - clamp(h*1.4,0.0,1.0)*0.5);
    float c = 0.0;
    if (h > 0.0 && uNoise > 0.5) {
      vec2 uv = d.xz/(h+0.13)*1.15 + vec2(uTime*0.005, 0.0);
      float base = fbm6(uv + fbm6(uv*0.6)*0.7);
      c = smoothstep(0.5, 0.82, base)*smoothstep(0.012, 0.16, h);
      float lit = clamp((base - fbm6(uv + uSunDir.xz*0.12 + fbm6(uv*0.6)*0.7))*3.5 + 0.55, 0.0, 1.0);
      vec3 cc = mix(uShade, uCloud, lit) + uSun*pow(sd,9.0)*0.8;
      col = mix(col, cc, c*0.92);
    }
    col += uSun*smoothstep(0.99945, 0.99975, dot(d, uSunDir))*30.0*uDisc*(1.0 - c*0.92);
    if (uStars > 0.0 && h > 0.05) { vec3 g = floor(d*300.0); float s = step(0.9984, fract(sin(dot(g, vec3(12.9898,78.233,37.719)))*43758.5453)); col += vec3(s*1.4)*uStars*smoothstep(0.08,0.45,h)*(1.0-c); }
  }
  if (uOver > 0.0) {
    // a lid of moving rain cloud
    vec2 q = d.xz/(abs(h)+0.18)*0.9 + vec2(uTime*0.02, uTime*0.008);
    float m = fbm6(q + fbm6(q*0.7));
    float lum = dot(uHorizon, vec3(0.3, 0.5, 0.2));
    vec3 grey = vec3(0.8, 0.87, 1.0)*(lum*0.55 + 0.012)*mix(1.35, 0.35, smoothstep(0.25, 0.75, m));
    grey = mix(grey, vec3(0.8, 0.87, 1.0)*(lum*0.6 + 0.02), 1.0 - smoothstep(0.0, 0.14, h));
    col = mix(col, grey, uOver);
    col += vec3(0.75, 0.82, 1.0)*uFlash*(0.25 + 1.6*smoothstep(0.35, 0.8, m));
  }
  col = mix(col, uGround, smoothstep(0.0, -0.1, h));
  gl_FragColor = vec4(col, 1.0);
}`;
function buildSky() {
  const u = { uSunDir:{ value:new T.Vector3(0,1,0) }, uZenith:{ value:new T.Color() }, uHorizon:{ value:new T.Color() }, uSun:{ value:new T.Color() }, uCloud:{ value:new T.Color() },
    uShade:{ value:new T.Color() }, uGround:{ value:new T.Color() }, uDisc:{ value:1 }, uStars:{ value:0 }, uHdri:{ value:1 }, uAtmos:U.uAtmos, uAir:{ value:16 }, uNoise:U.uNoise, uTime:U.uTime, uOver:{ value:0 }, uFlash:{ value:0 } };
  const vs = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  sky.u = u;
  const mat = new T.ShaderMaterial({ uniforms:u, vertexShader:vs, fragmentShader:SKY_FS, side:T.BackSide, depthWrite:false });
  skyMesh = new T.Mesh(new T.SphereGeometry(2200, 32, 20), mat); skyMesh.renderOrder = 100; skyMesh.frustumCulled = false; scene.add(skyMesh);
  // the same sky without the sun disc is captured into an HDR environment map for lighting
  sky.envU = Object.assign({}, u, { uDisc:{ value:0 }, uStars:{ value:0 }, uFlash:{ value:0 } });
  envScene = new T.Scene();
  envScene.add(new T.Mesh(new T.SphereGeometry(40, 32, 20), new T.ShaderMaterial({ uniforms:sky.envU, vertexShader:vs, fragmentShader:SKY_FS, side:T.BackSide, depthWrite:false })));
  pmrem = new T.PMREMGenerator(renderer);
  sun = new T.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  const c = sun.shadow.camera; c.left = c.bottom = -55; c.right = c.top = 55; c.near = 1; c.far = 320;
  sun.shadow.bias = -.00016; sun.shadow.normalBias = .06;
  scene.add(sun, sun.target);
  hemi = new T.HemisphereLight(0xffffff, 0xffffff, 0); scene.add(hemi);
  scene.fog = new T.FogExp2(0x000000, .0013);
  sunDir = new T.Vector3();
}
function setDaylight(t, force) {
  tod = t = clamp(t, 0, 1);
  const KEYS = THEMES[G.theme].keys, a = t < .5 ? KEYS[0] : KEYS[1], b = t < .5 ? KEYS[1] : KEYS[2], k = t < .5 ? t * 2 : t * 2 - 1;
  const mix = key => Array.isArray(a[key]) ? a[key].map((v, i) => lerp(v, b[key][i], k)) : lerp(a[key], b[key], k);
  const u = sky.u, el = mix('elev') * Math.PI / 180, az = -.62 + t * .3;
  u.uAir.value = mix('air');
  U.uSunCol.value.setRGB(...mix('sun')).multiplyScalar(G.theme === 'night' ? .08 : 1);
  sunDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  u.uSunDir.value.copy(sunDir); U.uSunW.value.copy(sunDir);
  for (const [name, key] of [['uZenith','zenith'], ['uHorizon','horizon'], ['uSun','sun'], ['uCloud','cloud'], ['uShade','shade'], ['uGround','ground']]) u[name].value.setRGB(...mix(key));
  if (!fx.hdri) { u.uZenith.value.setRGB(.2,.36,.6); u.uHorizon.value.setRGB(.55,.66,.78); u.uGround.value.setRGB(.12,.12,.12); }
  u.uStars.value = smooth(.7, 1, t); u.uHdri.value = fx.hdri ? 1 : 0;
  sun.color.setRGB(...mix('sun')); sun.intensity = mix('sunI');
  hemi.color.setRGB(.55, .66, .85); hemi.groundColor.setRGB(.22, .2, .16); hemi.intensity = fx.hdri ? 0 : lerp(1, .6, t) * (G.theme === 'night' ? .5 : 1);
  const fog = fx.hdri ? mix('fog') : [.5,.6,.72];
  scene.fog.color.setRGB(...fog); scene.fog.density = mix('fogD');
  sky.exposure = mix('exposure');
  // rain: cloud covers the sun, shadows go soft and the air turns grey and thick
  const wet = wetness();
  u.uOver.value = wet ? (wet > 1 ? 1 : .9) : 0;
  sky.sunI = sun.intensity * (wet > 1 ? .22 : wet ? .4 : 1); sun.intensity = sky.sunI;
  sky.hemiI = hemi.intensity + (wet && !fx.hdri ? .2 : 0); hemi.intensity = sky.hemiI;
  if (wet) {
    const c = scene.fog.color, g = (c.r * .3 + c.g * .5 + c.b * .2) * (wet > 1 ? .45 : .7);
    c.setRGB(g * .85, g * .92, g * 1.08);
    scene.fog.density *= wet > 1 ? 1.9 : 1.55;
  }
  if (fx.hdri && (force || Math.abs(t - envT) > .05)) {
    envT = t;
    const rt = pmrem.fromScene(envScene, 0, .1, 100);
    scene.environment = rt.texture;
    if (envRT) envRT.dispose();
    envRT = rt;
  }
}

/* ---------- rain, lightning and thunder ---------- */
const RAIN_DROPS = { low:1200, medium:2600, high:4800 };
let rain = null, bolt = null, flash = 0, flashAt = 4, strikeAge = 9;
// 0 dry, 1 rain, 2 storm. The mountain track keeps its snow.
const wetness = () => G.theme === 'snow' ? 0 : G.weather === 'storm' ? 2 : G.weather === 'rain' ? 1 : 0;
function buildRain() {
  lastCam = new T.Vector3(); camVel = new T.Vector3();
  const max = RAIN_DROPS.high, g = new T.InstancedBufferGeometry(), seed = new Float32Array(max * 3);
  g.index = new T.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1);
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('aSeed', new T.InstancedBufferAttribute(seed, 3));
  const u = { uCam:{ value:new T.Vector3() }, uFall:{ value:new T.Vector3(2, -22, 1) }, uStreak:{ value:new T.Vector3() }, uTime:U.uTime, uAlpha:{ value:.3 }, uFlash:sky.u.uFlash };
  const mat = new T.ShaderMaterial({ uniforms:u, transparent:true, depthWrite:false,
    vertexShader:`attribute vec3 aSeed; uniform vec3 uCam, uFall, uStreak; uniform float uTime; varying float vA;
      void main(){ vec3 box = vec3(44.0, 22.0, 44.0);
        vec3 p = mod(aSeed*box + uFall*uTime*(0.85 + 0.3*aSeed.x) - uCam, box) - box*0.5 + uCam;
        vec3 q = p - uStreak*position.y;
        vec3 side = normalize(cross(uStreak, q - cameraPosition) + vec3(1e-5));
        q += side*position.x*0.011;
        float d = distance(p, cameraPosition);
        vA = smoothstep(1.5, 5.0, d)*(1.0 - smoothstep(15.0, 24.0, d))*(1.0 - 0.6*position.y);
        gl_Position = projectionMatrix*viewMatrix*vec4(q, 1.0); }`,
    fragmentShader:`uniform float uAlpha, uFlash; varying float vA; void main(){ gl_FragColor = vec4(vec3(0.62, 0.72, 0.9)*(1.0 + uFlash*3.0), vA*uAlpha); }` });
  rain = new T.Mesh(g, mat); rain.frustumCulled = false; rain.renderOrder = 3; rain.visible = false; scene.add(rain); hidden.push(rain);
  bolt = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color:new T.Color(14, 16, 24), fog:false, side:T.DoubleSide }));
  bolt.frustumCulled = false; bolt.visible = false; scene.add(bolt);
}
// a jagged fork from the cloud to the horizon, somewhere ahead of the camera
function strike() {
  const dir = new T.Vector3(); camera.getWorldDirection(dir);
  const az = Math.atan2(dir.z, dir.x) + (Math.random() - .5) * 1.1, r = 900;
  const x0 = camera.position.x + Math.cos(az) * r, z0 = camera.position.z + Math.sin(az) * r, rx = -Math.sin(az), rz = Math.cos(az);
  const pts = [], tri = (ax, ay, bx, by, w) => pts.push(
    x0 + rx * (ax - w), ay, z0 + rz * (ax - w), x0 + rx * (ax + w), ay, z0 + rz * (ax + w), x0 + rx * (bx - w * .8), by, z0 + rz * (bx - w * .8),
    x0 + rx * (ax + w), ay, z0 + rz * (ax + w), x0 + rx * (bx + w * .8), by, z0 + rz * (bx + w * .8), x0 + rx * (bx - w * .8), by, z0 + rz * (bx - w * .8));
  let x = 0, y = 390, w = 2.4;
  while (y > 0) {
    const nx = x + (Math.random() - .5) * 60, ny = y - 22 - Math.random() * 26;
    tri(x, y, nx, ny, w);
    if (Math.random() < .28) { let fx0 = nx, fy = ny, side = Math.random() < .5 ? -1 : 1; for (let i = 0; i < 3; i++) { const bx = fx0 + side * (14 + Math.random() * 26), by = fy - 12 - Math.random() * 20; tri(fx0, fy, bx, by, w * .35); fx0 = bx; fy = by; } }
    x = nx; y = ny; w *= .93;
  }
  bolt.geometry.dispose(); bolt.geometry = new T.BufferGeometry();
  bolt.geometry.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
}
let lastCam, camVel;
function weather(view, dt, tun) {
  const wet = wetness(), live = view.state !== 'paused';
  U.uRain.value = wet ? 1 : 0;
  rain.visible = wet > 0 && tun < .5;
  if (rain.visible) {
    const u = rain.material.uniforms;
    // streaks lean with the car's speed, as rain does through a windscreen
    if (live && dt > 0) { const v = camera.position.clone().sub(lastCam).divideScalar(dt); if (v.length() > 130) v.set(0, 0, 0); camVel.lerp(v, Math.min(1, dt * 6)); }
    u.uCam.value.copy(camera.position);
    u.uStreak.value.copy(u.uFall.value).sub(camVel).multiplyScalar(.032);
    u.uAlpha.value = (wet > 1 ? .5 : .38) * (1 - tun * 2);
    rain.geometry.instanceCount = Math.round(RAIN_DROPS[quality] * (wet > 1 ? 1 : .65));
  }
  lastCam.copy(camera.position);
  if (wet > 1 && live) {
    flashAt -= dt;
    if (flashAt <= 0) {
      flashAt = 5 + Math.random() * 9; strikeAge = 0;
      const near = Math.random();
      if (fx.flash) strike();
      if (G.thunder) G.thunder(.3 + (1 - near) * 2.2, .35 + near * .5);
    }
  }
  if (live) strikeAge += dt;
  // two quick pulses, then dark again
  flash = wet > 1 && fx.flash ? (strikeAge < .09 ? 1 : strikeAge < .16 ? .15 : strikeAge < .5 ? .75 * (1 - (strikeAge - .16) / .34) : 0) : 0;
  sky.u.uFlash.value = flash * .55;
  bolt.visible = flash > .3 && tun < .5;
  hemi.intensity = sky.hemiI + flash * 1.7 * (1 - tun);
}

/* ---------- post-processing ---------- */
let rtScene, rtRefl, rtAO, rtAO2, rtBloom = [], rtLDR, post = {}, mirrorCam, sizeKey = '';
const GRADES = {
  golden:{ lift:[0,.004,.014], gain:[1.07,1,.92], shadow:[-.008,.006,.022], high:[.03,.012,-.022], sat:1.12, contrast:1.07, vig:.34, grain:.012 },
  teal:{ lift:[-.008,.01,.02], gain:[1.12,.99,.86], shadow:[-.03,.018,.05], high:[.06,.018,-.05], sat:1.14, contrast:1.12, vig:.42, grain:.016 },
  film:{ lift:[.045,.038,.034], gain:[1.01,.98,.92], shadow:[.01,.008,.012], high:[.02,.008,-.02], sat:.74, contrast:.95, vig:.5, grain:.055 },
  noir:{ lift:[0,0,0], gain:[1.04,1.04,1.04], shadow:[0,0,0], high:[0,0,0], sat:0, contrast:1.3, vig:.6, grain:.06 }
};
function buildPost() {
  const hf = { type:T.HalfFloatType, depthBuffer:false };
  const v2 = () => ({ value:new T.Vector2() });
  post.ssao = fsMat(`uniform sampler2D tDepth; uniform mat4 uProj, uInvProj; uniform vec2 uTexel; uniform int uSamples;
    vec3 viewAt(vec2 uv){ vec4 p = uInvProj*vec4(uv*2.0-1.0, texture2D(tDepth, uv).r*2.0-1.0, 1.0); return p.xyz/p.w; }
    void main(){
      if (texture2D(tDepth, vUv).r >= 0.99999) { gl_FragColor = vec4(1.0); return; }
      vec3 p = viewAt(vUv);
      if (-p.z > 90.0) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
      vec3 l = viewAt(vUv-vec2(uTexel.x,0.0)), r = viewAt(vUv+vec2(uTexel.x,0.0)), b = viewAt(vUv-vec2(0.0,uTexel.y)), t = viewAt(vUv+vec2(0.0,uTexel.y));
      vec3 n = normalize(cross(abs(l.z-p.z) < abs(r.z-p.z) ? p-l : r-p, abs(b.z-p.z) < abs(t.z-p.z) ? p-b : t-p));
      float rot = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715))))*6.2831853;
      vec3 tg = normalize(cross(abs(n.z) < 0.9 ? vec3(0,0,1) : vec3(1,0,0), n)), bt = cross(n, tg);
      float occ = 0.0, radius = 1.1;
      for (int i=0;i<uSamples;i++){
        float f = (float(i)+0.5)/float(uSamples), a = float(i)*2.39996323 + rot, rr = sqrt(f);
        vec3 s = p + (tg*cos(a)*rr + bt*sin(a)*rr + n*sqrt(1.0-f*0.9))*radius*mix(0.25, 1.0, f*f);
        vec4 c = uProj*vec4(s,1.0); vec2 q = c.xy/c.w*0.5+0.5;
        if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) continue;
        float z = viewAt(q).z;
        occ += step(s.z + 0.05, z)*smoothstep(0.0, 1.0, radius/max(abs(p.z-z), 0.001));
      }
      float ao = clamp(1.0 - occ/float(uSamples)*1.35, 0.0, 1.0);
      gl_FragColor = vec4(mix(ao, 1.0, smoothstep(45.0, 90.0, -p.z)), -p.z/90.0, 0.0, 1.0);
    }`, { tDepth:{ value:null }, uProj:{ value:new T.Matrix4() }, uInvProj:{ value:new T.Matrix4() }, uTexel:v2(), uSamples:{ value:12 } });
  post.blurAO = fsMat(`uniform sampler2D tAO; uniform vec2 uTexel;
    void main(){ float z = texture2D(tAO, vUv).g, s = 0.0, w = 0.0;
      for(int x=-2;x<2;x++) for(int y=-2;y<2;y++){ vec2 a = texture2D(tAO, vUv + (vec2(float(x),float(y))+0.5)*uTexel).rg; float k = max(0.0, 1.0-abs(a.g-z)*45.0)+0.001; s += a.r*k; w += k; }
      gl_FragColor = vec4(s/w, z, 0.0, 1.0); }`, { tAO:{ value:null }, uTexel:v2() });
  post.down = fsMat(`uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThresh;
    void main(){ vec3 c = (texture2D(tSrc, vUv+uTexel*vec2(-1,-1)).rgb + texture2D(tSrc, vUv+uTexel*vec2(1,-1)).rgb + texture2D(tSrc, vUv+uTexel*vec2(-1,1)).rgb + texture2D(tSrc, vUv+uTexel*vec2(1,1)).rgb)*0.25;
      if (uThresh > 0.0) { float br = max(c.r, max(c.g, c.b)); c *= max(br - uThresh, 0.0)/max(br, 0.0001); c = min(c, vec3(12.0)); }
      gl_FragColor = vec4(c, 1.0); }`, { tSrc:{ value:null }, uTexel:v2(), uThresh:{ value:0 } });
  post.up = fsMat(`uniform sampler2D tSrc; uniform vec2 uTexel;
    void main(){ vec3 c = (texture2D(tSrc, vUv+uTexel*vec2(-1,0)).rgb + texture2D(tSrc, vUv+uTexel*vec2(1,0)).rgb + texture2D(tSrc, vUv+uTexel*vec2(0,1)).rgb + texture2D(tSrc, vUv+uTexel*vec2(0,-1)).rgb)*0.25;
      gl_FragColor = vec4(c*0.8, 1.0); }`, { tSrc:{ value:null }, uTexel:v2() }, { blending:T.AdditiveBlending, transparent:true });
  post.comp = fsMat(`uniform sampler2D tScene, tDepth, tAO, tBloom; uniform mat4 uInvVP, uPrevVP;
    uniform float uBlur, uAO, uBloom, uExposure, uTime, uGrade, uSat, uContrast, uVig, uGrain; uniform vec3 uLift, uGain, uShadow, uHigh;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
    void main(){
      vec4 c = texture2D(tScene, vUv); vec3 col = c.rgb; bool car = c.a < 0.75;
      if (uBlur > 0.0 && !car) {
        vec4 ndc = vec4(vUv*2.0-1.0, texture2D(tDepth, vUv).r*2.0-1.0, 1.0);
        vec4 w = uInvVP*ndc; w /= w.w; vec4 pp = uPrevVP*w;
        vec2 vel = (ndc.xy - pp.xy/pp.w)*0.5*uBlur; float len = length(vel);
        if (len > 0.05) vel *= 0.05/len;
        if (len > 0.0015) {
          float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))) - 0.5, ws = 1.0;
          for (int i=0;i<12;i++){ vec4 s = texture2D(tScene, vUv + vel*((float(i)+0.5+j)/12.0 - 0.5)); float k = step(0.75, s.a); col += s.rgb*k; ws += k; }
          col /= ws;
        }
      }
      float ao = texture2D(tAO, vUv).r, lum = dot(col, vec3(0.2126,0.7152,0.0722));
      col *= mix(1.0, ao, uAO*(car ? 0.55 : 1.0)*(1.0 - clamp(lum*0.35, 0.0, 0.6)));
      col += texture2D(tBloom, vUv).rgb*uBloom;
      col = aces(col*uExposure*0.82);
      if (uGrade > 0.5) {
        float l = dot(col, vec3(0.2126,0.7152,0.0722));
        col = col*uGain + uLift*(1.0-col) + uShadow*(1.0-smoothstep(0.0,0.4,l)) + uHigh*smoothstep(0.25,0.9,l);
        col = mix(vec3(dot(col, vec3(0.2126,0.7152,0.0722))), col, uSat);
      }
      col = clamp(col, 0.0, 1.0);
      col = mix(col*12.92, 1.055*pow(col, vec3(1.0/2.4)) - 0.055, step(0.0031308, col));
      if (uGrade > 0.5) {
        col = clamp((col-0.5)*uContrast + 0.5, 0.0, 1.0);
        vec2 q = vUv - 0.5; col *= 1.0 - uVig*smoothstep(0.12, 0.62, dot(q,q)*1.6);
        col += (fract(sin(dot(vUv*vec2(1973.0,927.0) + fract(uTime), vec2(12.9898,78.233)))*43758.5453) - 0.5)*uGrain;
      }
      gl_FragColor = vec4(col, dot(col, vec3(0.299,0.587,0.114)));
    }`, { tScene:{ value:null }, tDepth:{ value:null }, tAO:{ value:null }, tBloom:{ value:null }, uInvVP:{ value:new T.Matrix4() }, uPrevVP:{ value:new T.Matrix4() },
      uBlur:{ value:0 }, uAO:{ value:1 }, uBloom:{ value:.3 }, uExposure:{ value:1 }, uTime:U.uTime, uGrade:{ value:1 }, uSat:{ value:1 }, uContrast:{ value:1 }, uVig:{ value:.3 }, uGrain:{ value:0 },
      uLift:{ value:new T.Vector3() }, uGain:{ value:new T.Vector3() }, uShadow:{ value:new T.Vector3() }, uHigh:{ value:new T.Vector3() } });
  post.fxaa = fsMat(`uniform sampler2D tSrc; uniform vec2 uTexel;
    void main(){ vec4 m = texture2D(tSrc, vUv); float lm = m.a;
      float a = texture2D(tSrc, vUv+vec2(-1,-1)*uTexel).a, b = texture2D(tSrc, vUv+vec2(1,-1)*uTexel).a, c = texture2D(tSrc, vUv+vec2(-1,1)*uTexel).a, d = texture2D(tSrc, vUv+vec2(1,1)*uTexel).a;
      float lo = min(lm, min(min(a,b), min(c,d))), hi = max(lm, max(max(a,b), max(c,d)));
      if (hi - lo < max(0.04, hi*0.12)) { gl_FragColor = vec4(m.rgb, 1.0); return; }
      vec2 dir = vec2(-((a+b)-(c+d)), (a+c)-(b+d));
      dir = clamp(dir/(min(abs(dir.x), abs(dir.y)) + max((a+b+c+d)*0.03125, 0.0078)), -8.0, 8.0)*uTexel;
      vec3 x = 0.5*(texture2D(tSrc, vUv - dir/6.0).rgb + texture2D(tSrc, vUv + dir/6.0).rgb);
      vec3 y = x*0.5 + 0.25*(texture2D(tSrc, vUv - dir*0.5).rgb + texture2D(tSrc, vUv + dir*0.5).rgb);
      float ly = dot(y, vec3(0.299,0.587,0.114));
      gl_FragColor = vec4(ly < lo || ly > hi ? x : y, 1.0); }`, { tSrc:{ value:null }, uTexel:v2() });
  rtScene = new T.WebGLRenderTarget(4, 4, { type:T.HalfFloatType, depthTexture:new T.DepthTexture(4, 4) });
  rtRefl = new T.WebGLRenderTarget(4, 4, { type:T.HalfFloatType, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  rtAO = new T.WebGLRenderTarget(4, 4, { depthBuffer:false }); rtAO2 = rtAO.clone();
  for (let i = 0; i < 4; i++) rtBloom.push(new T.WebGLRenderTarget(4, 4, hf));
  rtLDR = new T.WebGLRenderTarget(4, 4, { depthBuffer:false });
  U.uReflTex.value = rtRefl.texture;
  mirrorCam = new T.PerspectiveCamera();
}

/* planar reflection: render the world from a camera mirrored in the road plane */
const PLANE = -.02;
let mv = null;
function renderReflection() {
  if (!mv) mv = { n:new T.Vector3(0,1,0), p:new T.Vector3(0,PLANE,0), cam:new T.Vector3(), view:new T.Vector3(), look:new T.Vector3(), target:new T.Vector3(), rot:new T.Matrix4(), plane:new T.Plane(), clip:new T.Vector4(), q:new T.Vector4() };
  const { n, p, cam, view, look, target, rot, plane, clip, q } = mv;
  camera.updateMatrixWorld();
  cam.setFromMatrixPosition(camera.matrixWorld);
  view.subVectors(p, cam).reflect(n).negate().add(p);
  rot.extractRotation(camera.matrixWorld);
  look.set(0, 0, -1).applyMatrix4(rot).add(cam);
  target.subVectors(p, look).reflect(n).negate().add(p);
  mirrorCam.position.copy(view);
  mirrorCam.up.set(0, 1, 0).applyMatrix4(rot).reflect(n);
  mirrorCam.lookAt(target);
  mirrorCam.far = camera.far; mirrorCam.updateMatrixWorld();
  mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
  mirrorCam.matrixWorldInverse.copy(mirrorCam.matrixWorld).invert();
  U.uReflMatrix.value.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
  // oblique near plane so nothing below the road is drawn
  plane.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(mirrorCam.matrixWorldInverse);
  clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const e = mirrorCam.projectionMatrix.elements;
  q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  clip.multiplyScalar(2 / clip.dot(q));
  e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
  mirrorCam.projectionMatrixInverse.copy(mirrorCam.projectionMatrix).invert();
  const vis = hidden.map(m => m.visible), grass = sparse.filter(m => m.userData.thin === 'grass'), gv = grass.map(m => m.visible);
  hidden.forEach(m => m.visible = false); grass.forEach(m => m.visible = false);
  skyMesh.position.copy(view);
  renderer.setRenderTarget(rtRefl); renderer.render(scene, mirrorCam);
  hidden.forEach((m, i) => m.visible = vis[i]); grass.forEach((m, i) => m.visible = gv[i]);
}

/* ---------- size, quality and toggles ---------- */
let cssW = 800, cssH = 500, W = 800, H = 500, dyn = 1, shake = 0;
function resize(w, h) {
  cssW = Math.max(200, w); cssH = Math.max(200, h);
  if (!renderer) return;
  const q = Q[quality];
  let s = Math.min(window.devicePixelRatio || 1, q.dpr) * q.scale * dyn;
  s *= Math.min(1, Math.sqrt(2.6e6 / (cssW * cssH * s * s)));
  W = Math.max(64, Math.round(cssW * s)); H = Math.max(64, Math.round(cssH * s));
  const key = [W, H, quality].join();
  if (key === sizeKey) return;
  sizeKey = key;
  renderer.setSize(W, H, false);
  rtScene.setSize(W, H); rtLDR.setSize(W, H);
  const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
  rtAO.setSize(hw, hh); rtAO2.setSize(hw, hh);
  rtRefl.setSize(Math.ceil(W * q.refl), Math.ceil(H * q.refl));
  rtBloom.forEach((rt, i) => rt.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
  camera.aspect = cssW / cssH; camera.updateProjectionMatrix();
}
function applyQuality() {
  const q = Q[quality];
  sun.shadow.mapSize.set(q.shadow, q.shadow);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  for (const m of sparse) m.count = Math.round(m.userData.full * q[m.userData.thin]);
  dyn = 1; sizeKey = ''; resize(cssW, cssH);
}
function applyFx() {
  U.uPbr.value = fx.pbr ? 1 : 0; U.uAtmos.value = fx.atmos ? 1 : 0; U.uNoise.value = fx.noise ? 1 : 0; U.uRough.value = fx.rough ? 1 : 0; U.uSSS.value = fx.sss ? 1 : 0;
  for (const m of materials) {
    const d = m.userData;
    m.normalScale.copy(d.ns).multiplyScalar(fx.normal ? 1 : 0);
    if (m.clearcoatNormalScale) m.clearcoatNormalScale.set(fx.normal ? 1 : 0, fx.normal ? 1 : 0);
    m.aoMapIntensity = fx.ao ? d.ao : 0;
    m.envMapIntensity = fx.hdri ? d.env * (fx.pbr ? 1 : .35) : 0;
    if (d.cc !== undefined) m.clearcoat = fx.pbr ? d.cc : 0;
  }
  sun.shadow.radius = fx.soft ? 1 : 0;
  if (soft && !fx.particles) { soft.clear(); glow.clear(); }
  setDaylight(tod, true);
}

/* ---------- camera ---------- */
let camYaw = 0, camLat = 0, orbit = 2.55, finishT = 0, camMode = '';
const tmpA = {}, tmpB = {}, tmpC = {};
function setCamera(view, dt) {
  const { state, race } = view, p = race.p, aspect = cssW / cssH;
  const base = clamp(2 * Math.atan(Math.tan(36 * Math.PI / 180) / aspect) * 180 / Math.PI, 48, 76);
  let mode = state === 'menu' ? 'menu' : p.done && view.results ? 'finish' : 'chase';
  if (mode === 'finish' && tunnelAmt(mod(Math.floor(p.dist / SEG), N)) > 0) mode = 'chase';
  const cut = mode !== camMode; camMode = mode;
  let fov = base;
  if (mode === 'chase') {
    // follow the way the car is travelling (not where its nose points)
    const goal = p.course || 0;
    camYaw = cut ? goal : camYaw + Math.atan2(Math.sin(goal - camYaw), Math.cos(goal - camYaw)) * (1 - Math.exp(-dt * (p.speed > G.maxs * .03 ? 3.2 : .6)));
    camLat = cut ? p.x * HALF : lerp(camLat, p.x * HALF, 1 - Math.exp(-dt * 8));
    const tall = aspect < .9 ? 1 : 0, o = at(p.dist, 0, tmpA), l = at(p.dist + 7 / M, 0, tmpB);
    const cx = o.x - o.tz * camLat, cz = o.z + o.tx * camLat;
    const back = Math.atan2(o.tz, o.tx) + camYaw, ahead = Math.atan2(l.tz, l.tx) + camYaw, r = 6.9 + tall * .6;
    camera.position.set(cx - Math.cos(back) * r, 2.5 + tall * .7, cz - Math.sin(back) * r);
    // keep the camera out of the grandstands when the car is right up against them
    const lat = camLat - r * Math.sin(camYaw), limit = 1.3 * HALF;
    if (Math.abs(lat) > limit) {
      const at0 = Math.floor((p.dist - r * Math.cos(camYaw) / M) / SEG);
      let wall = false;
      for (let k = -14; k <= 14 && !wall; k++) wall = G.segs[mod(at0 + k, N)].sprites.some(s => s.kind === 'stand' && Math.sign(s.offset) === Math.sign(lat));
      if (wall) { const fix = Math.sign(lat) * limit - lat; camera.position.x -= o.tz * fix; camera.position.z += o.tx * fix; }
    }
    camera.lookAt(cx + Math.cos(ahead) * 9, .75 + tall * .2, cz + Math.sin(ahead) * 9);
    const sp = p.speed / G.maxs;
    fov += sp * 7 + (p.boosting ? 7 : 0);
  } else {
    // slow orbit: the grid in the menu, your own car after the flag
    if (cut) finishT = 0;
    finishT += dt;
    const focus = at(mode === 'menu' ? p.dist + 2.2 / M : p.dist, p.x, tmpA), h = Math.atan2(focus.tz, focus.tx);
    const a = h + (mode === 'menu' ? orbit + Math.sin(finishT * .12) * .55 : Math.PI + finishT * .22);
    const r = mode === 'menu' ? 8.2 : 7.6;
    camera.position.set(focus.x + Math.cos(a) * r, mode === 'menu' ? 1.75 : 2.1, focus.z + Math.sin(a) * r);
    camera.lookAt(focus.x, .8, focus.z);
    fov -= 6;
  }
  camera.fov = cut ? fov : lerp(camera.fov, fov, 1 - Math.exp(-dt * 6));
  if (mode === 'menu' && aspect > 1.1) camera.setViewOffset(cssW, cssH, -cssW * .17, 0, cssW, cssH); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  // tilt steering: the view leans a little against the phone, so the horizon feels steady in your hands
  if (view.lean && state !== 'menu' && state !== 'paused' && !G.reduced) camera.rotateZ(-clamp(view.lean * .0045, -.11, .11));
  if (shake > 0 && !G.reduced) { camera.position.x += (Math.random() - .5) * shake * .5; camera.position.y += (Math.random() - .5) * shake * .3; }
  camera.updateMatrixWorld();
  return cut;
}

/* ---------- per-frame world update ---------- */
let playerCar, rivalCars = [], time = 0, lastBoost = false;
const prevVP = () => post.comp.uniforms.uPrevVP.value;
function placeCar(car, d, x, steer, speed, dt, sus, yaw) {
  const f = at(d, x, tmpC);
  car.group.position.set(f.x, 0, f.z);
  car.group.rotation.y = Math.atan2(f.tx, f.tz) - (yaw || 0);
  // the physics runs the springs; here the body and each wheel simply show the result
  car.body.position.y = sus.h; car.body.rotation.x = sus.pitch; car.body.rotation.z = sus.roll;
  const spin = speed * M * dt / .385;
  car.wheels.forEach((w, i) => {
    w.spin.rotation.x = (w.spin.rotation.x + spin) % 6.2832; w.pivot.position.y = w.y + sus.w[i];
    if (w.front) w.pivot.rotation.y = -steer;
  });
  const inTun = tunnelAmt(mod(Math.floor(d / SEG), N));
  if (fx.hdri) for (const m of car.mats) m.envMapIntensity = m.userData.env * lerp(1, .18, inTun) * (fx.pbr ? 1 : .35);
  car.group.updateMatrixWorld();
  return f;
}
const local = (car, x, y, z) => new T.Vector3(x, y, z).applyMatrix4(car.group.matrixWorld);
function wheelSpray(car, key, d, x, speed, dt, fwd, near) {
  const v = speed * M, wet = wetAt(d, x), back = (k, up) => ({ x:fwd.tx * v * k, y:up, z:fwd.tz * v * k });
  if (wet > .5 && speed > G.maxs * .2 && fx.reflect !== undefined) {
    const n = due(key + 'w', (near ? 55 : 22) * Math.min(1, speed / G.maxs), dt);
    for (let i = 0; i < n; i++) {
      const o = local(car, (i % 2 ? 1 : -1) * .93, .25, -1.85);
      puff(soft, o, back(.55, 1.2), 2.2, { life:.55, size:.5, grow:4.5, drag:2.2, a:.2, r:.55, g:.62, b:.7 });
      puff(glow, o, back(.7, 2.5), 3.5, { life:.4, size:.035, stretch:4, grav:-11, a:.6, r:.7, g:.85, b:1 });
    }
  }
}
function emit(view, dt, fwd) {
  const { state, race } = view, p = race.p, sp = p.speed / G.maxs, v = p.speed * M, car = playerCar;
  const back = (k, up) => ({ x:fwd.tx * v * k, y:up, z:fwd.tz * v * k });
  const dim = G.theme === 'night' ? .25 : lerp(1, .45, smooth(.3, 1, tod));
  const dust = G.theme === 'snow' ? [.8,.85,.95] : G.theme === 'desert' ? [.62,.4,.18] : [.42,.3,.15];
  const tyre = G.theme === 'snow' ? [.86,.9,1] : [.7,.7,.74];
  const wheel = i => local(car, (i % 2 ? 1 : -1) * .93, .15, -1.7);
  const smoke = (n, col, alpha, size) => { for (let i = 0; i < n; i++) puff(soft, wheel(i), back(.4, .7), 1.6, { life:.9 + R_() * .4, size, grow:2.6, drag:1.8, a:alpha, r:col[0]*dim, g:col[1]*dim, b:col[2]*dim }); };
  if (state === 'menu') {
    const n = due('idle', 7, dt);
    for (let i = 0; i < n; i++) puff(soft, local(car, (i % 2 ? 1 : -1) * .45, .42, -2.35), { x:-fwd.tx, y:.25, z:-fwd.tz }, .3, { life:1.4, size:.2, grow:.7, drag:1, a:.2, r:.5*dim, g:.5*dim, b:.55*dim });
  } else if (state !== 'paused') {
    const off = Math.abs(p.x) > 1.08;
    if (off && sp > .12) smoke(due('dust', 60 * sp, dt), dust, .5, .7);
    else if (p.drift) {
      smoke(due('drift', 80, dt), tyre, .34, .6);
      // sparks change colour as the drift builds up a bigger kick
      if (p.driftT > .6) for (let i = due('spark', 40, dt); i > 0; i--) puff(glow, wheel(i), back(.8, 1.6), 3, { life:.25, size:.04, stretch:4, grav:-10, a:1, r:p.driftT > 1.5 ? 9 : 1, g:p.driftT > 1.5 ? 3 : 4, b:p.driftT > 1.5 ? .8 : 10 });
    }
    else if (p.braking && sp > .3) smoke(due('brake', 55, dt), [.6,.6,.62], .34, .55);
    else if (state === 'countdown' && p.throttle) smoke(due('rev', 30, dt), [.6,.6,.62], .28, .4);
    if (sp < .25) for (let i = due('pipe', p.throttle ? 16 : 6, dt); i > 0; i--) puff(soft, local(car, (i % 2 ? 1 : -1) * .45, .42, -2.35), back(.3, .3), .5, { life:1, size:.18, grow:.9, drag:1.5, a:.22, r:.45*dim, g:.45*dim, b:.5*dim });
    if (p.boosting) for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) {
      const o = local(car, i ? car.pipe[0] : -car.pipe[0], .42, car.pipe[1] - R_() * .15);
      puff(glow, o, back(.93 - k * .02, 0), .25, { life:.05 + R_() * .05, size:.17 - k * .04, grow:-1, a:.4, r:k ? 2.6 : .5, g:k ? 1 - k * .2 : 1, b:k ? .2 : 3 });
    }
    if (p.boosting && !lastBoost) for (let i = 0; i < 16; i++) puff(glow, local(car, (i % 2 ? 1 : -1) * car.pipe[0], .42, car.pipe[1]), back(.6, 1), 5, { life:.35, size:.05, stretch:5, grav:-6, a:1, r:8, g:4, b:1 });
    lastBoost = p.boosting;
    wheelSpray(car, 'p', p.dist, p.x, p.speed, dt, fwd, true);
    if (wetness() && sp > .15 && !off && tunnelAmt(mod(Math.floor(p.dist / SEG), N)) < .5) smoke(due('rain', 70 * Math.min(1, sp * 1.4), dt), [.62,.68,.8], .2, .55);
  }
  // collisions and scrapes
  for (const e of G.events.splice(0)) {
    if (e.type === 'kick') for (let i = 0; i < 30; i++) puff(glow, local(car, (i % 2 ? .5 : -.5), .45, -2.3), back(.55, 1), 5, { life:.4, size:.06, stretch:5, grav:-4, a:1, r:e.big ? 9 : 1.5, g:e.big ? 4 : 4, b:e.big ? 1 : 10 });
    if (e.type !== 'crash') continue;
    shake = e.shake;
    for (let i = 0; i < 46; i++) puff(glow, local(car, (R_() - .5) * 1.8, .5, (R_() - .3) * 3), back(.75, 3), 11, { life:.3 + R_() * .5, size:.045, stretch:5, grav:-14, drag:1, a:1, r:9, g:5, b:1.4 });
    for (let i = 0; i < 10; i++) puff(soft, local(car, 0, .5, 1), back(.3, 1), 4, { life:.8, size:.8, grow:2, drag:2, a:.35, r:.4*dim, g:.34*dim, b:.28*dim });
  }
  // ambient life: falling leaves in the woods, fireflies as the sun goes down
  const zone = G.segs[mod(Math.floor(p.dist / SEG), N)].zone;
  const around = (ahead, spread, y) => { const o = at(p.dist + (4 + R_() * ahead) / M, (R_() - .5) * spread, tmpB); return { x:o.x, y:.4 + R_() * y, z:o.z }; };
  if (state !== 'paused') {
    if (zone === 'forest') for (let i = due('leaf', 26, dt); i > 0; i--) puff(soft, around(55, 3.4, 5), { x:.6, y:-.9, z:.3 }, 1.4, { life:3.5, size:.14, a:1, r:(.25 + R_() * .35)*dim, g:(.2 + R_() * .2)*dim, b:.03*dim });
    if (G.theme === 'snow' && zone !== 'tunnel') for (let i = due('snow', 130, dt); i > 0; i--) puff(glow, around(45, 5, 7), { x:.7, y:-2.2, z:.4 }, 1.2, { life:2.8, size:.055, a:.7, r:.9, g:.95, b:1.1 });
    if (G.theme === 'sundown' && tod > .55 && zone !== 'tunnel') for (let i = due('fly', 22 * smooth(.55, .9, tod), dt); i > 0; i--) puff(glow, around(60, 5, 2.2), { x:0, y:0, z:0 }, .9, { life:2.6, size:.07, a:.9, r:4, g:3, b:.7 });
  }
}
function update(view, dt) {
  const { state, race } = view, p = race.p;
  time += dt; U.uTime.value = time;
  shake = Math.max(0, shake - dt * 1.6);
  setDaylight(state === 'menu' ? .44 : p.done ? Math.max(.93, p.dist / (3 * TRACK)) : p.dist / (3 * TRACK));
  const night = G.theme === 'night';
  const sp = p.speed / G.maxs, paused = state === 'paused', mdt = paused ? 0 : dt;
  const fwd = Object.assign({}, placeCar(playerCar, p.dist, p.x, p.delta || 0, p.wheelSpeed === undefined ? p.speed : p.wheelSpeed / M, mdt, p.sus, p.yaw));
  if (!paused) layRubber(playerCar, state === 'racing' && (!!p.drift || (p.braking && sp > .45)));
  const tun = tunnelAmt(mod(Math.floor(p.dist / SEG), N));
  playerCar.tail.color.setRGB(p.braking ? 9 : 1.3, p.braking ? .35 : .03, .02);
  const lights = night || tod > .62 || tun > .3;
  fireThrusters(playerCar, p, mdt, state === 'racing' || state === 'countdown' || state === 'finished');
  playerCar.head.color.setRGB(lights ? 4 : .8, lights ? 3.7 : .8, lights ? 2.9 : .75);
  race.rivals.forEach((r, i) => {
    const c = rivalCars[i], gap = mod(r.dist - p.dist + TRACK / 2, TRACK) - TRACK / 2;
    c.group.visible = Math.abs(gap) * M < 520;
    if (!c.group.visible) return;
    const f = placeCar(c, r.dist, r.x, r.steer * .12, r.speed, mdt, r.sus, r.yaw);
    c.head.color.setRGB(lights ? 3.5 : .8, lights ? 3.2 : .8, lights ? 2.5 : .75);
    c.tail.color.setRGB(1.3, .03, .02);
    if (fx.particles && !paused && state !== 'menu' && Math.abs(gap) * M < 70) {
      wheelSpray(c, 'r' + i, r.dist, r.x, r.speed, dt, f, false);
      if (wetness() && r.speed > G.maxs * .15) for (let k = due('wet' + i, 26, dt); k > 0; k--) puff(soft, local(c, k % 2 ? .9 : -.9, .2, -2), { x:f.tx * r.speed * M * .5, y:.8, z:f.tz * r.speed * M * .5 }, 1.5, { life:.7, size:.6, grow:2.4, drag:1.8, a:.16, r:.55, g:.6, b:.72 });
    }
  });
  if (beacon) beacon.color.setRGB(1 + tod * 9, .8 + tod * 6, .3 + tod * 2);
  if (fx.particles) { if (!paused) emit(view, dt, fwd); soft.update(paused ? 0 : dt); glow.update(paused ? 0 : dt); }
  else G.events.splice(0);
}

/* ---------- draw ---------- */
let lastVPok = false;
function draw(view, dt) {
  update(view, dt);
  const cut = setCamera(view, dt), q = Q[quality];
  weather(view, dt, tunnelAmt(mod(Math.floor(view.race.p.dist / SEG), N)));
  // keep the shadow map centred just ahead of the camera, snapped to its texels
  const fwd = new T.Vector3(); camera.getWorldDirection(fwd);
  const focus = camera.position.clone().addScaledVector(fwd, 30); focus.y = 0;
  const L = sunDir.clone(); if (L.y < .16) { L.y = .16; L.normalize(); }
  const rx = new T.Vector3(0, 1, 0).cross(L).normalize(), ry = L.clone().cross(rx), texel = 110 / q.shadow;
  const a = Math.round(focus.dot(rx) / texel) * texel, b = Math.round(focus.dot(ry) / texel) * texel, c = focus.dot(L);
  focus.set(0, 0, 0).addScaledVector(rx, a).addScaledVector(ry, b).addScaledVector(L, c);
  sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(L, 160); sun.target.updateMatrixWorld();
  renderer.shadowMap.needsUpdate = true;

  U.uRefl.value = fx.reflect ? 1 : 0;
  if (fx.reflect) renderReflection();
  skyMesh.position.copy(camera.position);
  renderer.setRenderTarget(rtScene); renderer.render(scene, camera);

  const hw = rtAO.width, hh = rtAO.height;
  if (fx.ao) {
    const s = post.ssao.uniforms;
    s.tDepth.value = rtScene.depthTexture; s.uProj.value.copy(camera.projectionMatrix); s.uInvProj.value.copy(camera.projectionMatrixInverse);
    s.uTexel.value.set(1 / hw, 1 / hh); s.uSamples.value = q.ssao;
    pass(post.ssao, rtAO);
    post.blurAO.uniforms.tAO.value = rtAO.texture; post.blurAO.uniforms.uTexel.value.set(1 / hw, 1 / hh);
    pass(post.blurAO, rtAO2);
  }
  // bloom for the sun, lamps and brake lights
  let src = rtScene;
  rtBloom.forEach((rt, i) => {
    const u = post.down.uniforms; u.tSrc.value = src.texture; u.uTexel.value.set(.5 / rt.width, .5 / rt.height); u.uThresh.value = i ? 0 : 1.25;
    pass(post.down, rt); src = rt;
  });
  renderer.autoClear = false;
  for (let i = rtBloom.length - 1; i > 0; i--) {
    const u = post.up.uniforms; u.tSrc.value = rtBloom[i].texture; u.uTexel.value.set(1 / rtBloom[i].width, 1 / rtBloom[i].height);
    pass(post.up, rtBloom[i - 1]);
  }
  renderer.autoClear = true;

  const u = post.comp.uniforms, g = GRADES[gradeName];
  const vp = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  u.tScene.value = rtScene.texture; u.tDepth.value = rtScene.depthTexture; u.tAO.value = rtAO2.texture; u.tBloom.value = rtBloom[0].texture;
  u.uInvVP.value.copy(vp).invert();
  // shutter length is measured in time, so blur does not depend on the frame rate
  u.uBlur.value = fx.blur && lastVPok && !cut && dt > 0 && view.state !== 'paused' && view.state !== 'menu' ? .65 * clamp((1 / 60) / dt, .12, 1.6) : 0;
  u.uAO.value = fx.ao ? .9 : 0; u.uBloom.value = (G.theme === 'night' ? .5 : .22) + .04 * playerCar.power; u.uExposure.value = fx.hdri ? sky.exposure : 1.05; u.uGrade.value = fx.grade ? 1 : 0;
  u.uLift.value.set(...g.lift); u.uGain.value.set(...g.gain); u.uShadow.value.set(...g.shadow); u.uHigh.value.set(...g.high);
  u.uSat.value = g.sat; u.uContrast.value = g.contrast; u.uVig.value = g.vig; u.uGrain.value = G.reduced ? 0 : g.grain;
  pass(post.comp, rtLDR);
  u.uPrevVP.value.copy(vp); lastVPok = true;
  post.fxaa.uniforms.tSrc.value = rtLDR.texture; post.fxaa.uniforms.uTexel.value.set(1 / W, 1 / H);
  pass(post.fxaa, null);
}

/* dynamic resolution: trade pixels for frame rate */
let slow = 0, frames = 0, total = 0;
function adapt(dt) {
  if (dt <= 0 || dt > .5) return;
  total += dt; frames++;
  if (total < 1.5) return;
  const avg = total / frames; total = frames = 0;
  const next = avg > 1 / 40 ? Math.max(.55, dyn * .85) : avg < 1 / 57 ? Math.min(1, dyn * 1.08) : dyn;
  if (next !== dyn) { dyn = next; resize(cssW, cssH); }
}

/* ---------- start-up ---------- */
const pause = () => new Promise(r => setTimeout(r, 30));
const shared = new Set();
let world = null, worldMats = 0;
function clearWorld() {
  if (!world) return;
  scene.remove(world);
  world.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.dispose(); if (o.isInstancedMesh) o.dispose();
    if (o.customDepthMaterial) o.customDepthMaterial.dispose();
    const m = o.material; if (!m) return;
    const i = materials.indexOf(m); if (i >= 0) materials.splice(i, 1);
    if (m.map && !shared.has(m.map)) m.map.dispose();
    m.dispose();
  });
  hidden.splice(0, hidden.length, ...hidden.filter(m => !m.userData.world));
  sparse.length = 0; beacon = null; world = null;
  if (tex.wet) tex.wet.dispose();
}
async function buildWorld(progress) {
  const step = async (label, frac, fn) => { progress(label, frac); await pause(); fn(); };
  ({ N, SEG, TRACK, M } = G); SEGM = SEG * M; LEN = TRACK * M;
  clearWorld(); seed = 11;
  world = new T.Group(); scene.add(world);
  U.uSnow.value = G.theme === 'snow' ? 1 : 0; U.uNight.value = G.theme === 'night' ? 1 : 0;
  let ext;
  await step('Laying out the circuit', .25, () => { ext = buildTrack(); buildField(ext); buildLake(); buildWet(); });
  await step('Raising the terrain', .4, () => buildTerrain(ext));
  await step('Paving the road', .55, () => { buildRoad(); buildWater(); buildTunnel(); });
  await step('Planting the scenery', .7, () => buildScenery());
}
function finishWorld() {
  for (const m of materials) if (m.clearcoat && m.userData.cc === undefined) m.userData.cc = m.clearcoat;
  envT = -9; applyQuality(); applyFx(); api.reset();
}
async function init(game, progress) {
  T = window.THREE; G = game;
  renderer = new T.WebGLRenderer({ canvas:G.canvas, antialias:false, powerPreference:'high-performance' });
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL 2 is not available');
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.debug.checkShaderErrors = true;
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(60, 1.6, .4, 4600);
  U = { uNoise:{ value:1 }, uRough:{ value:1 }, uSSS:{ value:1 }, uRefl:{ value:1 }, uTime:{ value:0 }, uReflTex:{ value:null }, uReflMatrix:{ value:new T.Matrix4() },
    uPbr:{ value:1 }, uAtmos:{ value:1 }, uSnow:{ value:0 }, uNight:{ value:0 }, uRain:{ value:0 }, uSunW:{ value:new T.Vector3(0,1,0) }, uSunCol:{ value:new T.Color() } };
  patchShadows(); initPass();
  progress('Generating textures from noise', .1); await pause();
  bakeAll(); foliageTextures(); buildPost();
  for (const t of Object.values(tex)) shared.add(t);
  await buildWorld(progress);
  progress('Rolling out the cars', .82); await pause();
  buildCarShared();
  playerCar = makeCar(G.carIdx, G.paintColor, 7);
  addThrusters(playerCar);
  rivalCars = G.rivals.map(([, color, num], i) => makeCar(G.cars[i], color, num));
  soft = particleSystem(900, false); glow = particleSystem(900, true); buildSkids();
  progress('Lighting the sky', .92); await pause();
  buildSky(); buildRain(); finishWorld();
}
async function setTrack(game, progress) {
  Object.assign(G, game);
  await buildWorld(progress);
  finishWorld();
}
function setCar(style, color) {
  if (!playerCar) return;
  removeCar(playerCar);
  playerCar = makeCar(style, color, 7);
  addThrusters(playerCar);
  finishWorld();
}

const api = {
  init, setTrack, setCar, draw, resize, adapt, at:(d, x) => at(d, x), wetAt:(d, x) => wetAt(d, x),
  setWeather(w) { G.weather = w; envT = -9; },
  strikeNow() { flashAt = 0; },
  fx, setFx(name, on) { fx[name] = on; if (renderer && sun) applyFx(); },
  get quality() { return quality; }, setQuality(q) { quality = q; if (renderer && sun) applyQuality(); },
  get grade() { return gradeName; }, setGrade(g) { if (GRADES[g]) gradeName = g; },
  reset() { if (!soft) return; soft.clear(); glow.clear(); clearSkids(); camMode = ''; lastVPok = false; acc = {}; shake = 0; },
  info:() => ({ W, H, dyn, calls:renderer.info.render.calls })
};
return api;
})();
