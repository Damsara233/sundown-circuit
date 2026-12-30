const GFX = (() => {
'use strict';
let T, G, renderer, scene, camera, U, maxAniso = 4;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (v, m) => ((v % m) + m) % m;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const HALF = 7;
const Q = {
  low:    { scale:.75, dpr:1,    shadow:1024, ssao:8,  refl:.35, trees:.55, grass:.35, parts:.45 },
  medium: { scale:.9,  dpr:1.25, shadow:1536, ssao:10, refl:.45, trees:.8,  grass:.65, parts:.75 },
  high:   { scale:1,   dpr:1.5,  shadow:2048, ssao:16, refl:.5,  trees:1,   grass:1,   parts:1 }
};
let quality = 'high', gradeName = 'golden';
const fx = { pbr:true, atmos:true, noise:true, normal:true, rough:true, ao:true, hdri:true, soft:true, reflect:true, sss:true, particles:true, blur:true, grade:true, flash:true };
const materials = [];
const tex = {};

/* ---------- JS noise ---------- */
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct) {
  let s = 0, a = .5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f + i * 17.3, y * f + i * 9.1); f *= 2.03; a *= .5; }
  return s;
}
let seed = 11;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

/* ---------- full-screen passes ---------- */
let fsScene, fsCam, fsMesh;
function initPass() {
  fsScene = new T.Scene(); fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  g.setAttribute('uv', new T.Float32BufferAttribute([0,0, 2,0, 0,2], 2));
  fsMesh = new T.Mesh(g); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
}
function pass(mat, target) { fsMesh.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); }
function fsMat(frag, uniforms, extra) {
  return new T.ShaderMaterial(Object.assign({
    vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader:'varying vec2 vUv;\n' + frag, uniforms, depthTest:false, depthWrite:false
  }, extra || {}));
}

/* ---------- procedural textures, baked on the GPU ---------- */
const NOISE = `
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float pnoise(vec2 uv, vec2 n){ vec2 p = uv*n, i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f);
  return mix(mix(hash(mod(i,n)), hash(mod(i+vec2(1.0,0.0),n)), u.x), mix(hash(mod(i+vec2(0.0,1.0),n)), hash(mod(i+vec2(1.0,1.0),n)), u.x), u.y); }
float pfbm(vec2 uv, float n){ float s = 0.0, a = 0.5; for(int i=0;i<5;i++){ s += a*pnoise(uv + float(i)*0.137, vec2(n)); n *= 2.0; a *= 0.5; } return s; }
float worley(vec2 uv, float n){ vec2 p = uv*n, i = floor(p), f = fract(p); float m = 1.5;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(float(x),float(y)), c = mod(i+g, n); vec2 o = vec2(hash(c), hash(c+19.19)); m = min(m, length(g+o-f)); }
  return m; }
`;
function bake(size, main, clampEdge) {
  const wrap = clampEdge ? T.ClampToEdgeWrapping : T.RepeatWrapping;
  const rt = new T.WebGLRenderTarget(size, size, { wrapS:wrap, wrapT:wrap, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, generateMipmaps:true, depthBuffer:false });
  rt.texture.anisotropy = maxAniso;
  const m = fsMat(NOISE + main, {});
  pass(m, rt); m.dispose();
  return rt.texture;
}
const bakeNormal = (size, height, k) => bake(size, height + `
void main(){ float e = 1.0/${size}.0;
  float hx = H(vUv+vec2(e,0.0)) - H(vUv-vec2(e,0.0)), hy = H(vUv+vec2(0.0,e)) - H(vUv-vec2(0.0,e));
  gl_FragColor = vec4(normalize(vec3(-hx*${k.toFixed(5)}/(2.0*e), -hy*${k.toFixed(5)}/(2.0*e), 1.0))*0.5+0.5, 1.0); }`);
// ORM textures: red = ambient occlusion, green = roughness
const bakeORM = (height, rough, vary) => bake(512, height + `
void main(){ float h = H(vUv); gl_FragColor = vec4(0.5+0.5*smoothstep(0.2,0.75,h), clamp(${rough.toFixed(2)}+(pfbm(vUv,4.0)-0.5)*${vary.toFixed(2)},0.0,1.0), 0.0, 1.0); }`);

function bakeAll() {
  const asphaltH = 'float H(vec2 uv){ return (1.0-worley(uv, 70.0))*0.55 + pfbm(uv, 8.0)*0.45; }';
  tex.asphaltN = bakeNormal(512, asphaltH, .011);
  tex.asphaltORM = bakeORM(asphaltH, .76, .7);
  tex.asphalt = bake(512, `void main(){ float g = worley(vUv, 90.0); float v = 0.6 + pfbm(vUv, 6.0)*0.45 + (g<0.3 ? 0.3*hash(floor(vUv*90.0)) : 0.0); v *= 0.85 + 0.3*pnoise(vUv, vec2(256.0)); gl_FragColor = vec4(vec3(clamp(v,0.0,1.0)),1.0); }`);
  const groundH = 'float H(vec2 uv){ return pfbm(uv, 10.0)*0.6 + pnoise(uv, vec2(90.0))*0.4; }';
  tex.groundN = bakeNormal(512, groundH, .022);
  tex.groundORM = bakeORM(groundH, .93, .2);
  tex.ground = bake(512, `void main(){ float v = 0.4 + 0.75*pfbm(vUv, 24.0) + 0.35*(pnoise(vUv, vec2(160.0))-0.5); vec3 c = mix(vec3(v), vec3(v*1.12, v, v*0.7), pfbm(vUv+0.5, 6.0)); gl_FragColor = vec4(clamp(c,0.0,1.0),1.0); }`);
  const rockH = 'float H(vec2 uv){ float r = abs(pfbm(uv,5.0)-0.5)*2.0; return (1.0-r)*0.65 + (1.0-worley(uv,9.0))*0.35 + pnoise(uv,vec2(64.0))*0.1; }';
  tex.rockN = bakeNormal(512, rockH, .045);
  tex.rockORM = bakeORM(rockH, .86, .3);
  tex.rock = bake(512, rockH + `void main(){ float v = 0.45 + 0.5*H(vUv) + 0.09*sin(vUv.y*50.27 + pfbm(vUv,4.0)*12.0); gl_FragColor = vec4(vec3(clamp(v,0.0,1.0)),1.0); }`);
  const barkH = 'float H(vec2 uv){ return pnoise(uv, vec2(24.0,3.0))*0.6 + pnoise(uv, vec2(48.0,12.0))*0.4; }';
  tex.barkN = bakeNormal(256, barkH, .05);
  tex.bark = bake(256, barkH + 'void main(){ gl_FragColor = vec4(vec3(0.35+0.75*H(vUv)),1.0); }');
  tex.waterN = bakeNormal(256, 'float H(vec2 uv){ return pfbm(uv, 6.0); }', .07);
  tex.flakesN = bake(256, 'void main(){ vec2 c = floor(vUv*256.0); gl_FragColor = vec4(normalize(vec3((hash(c)-0.5)*0.5, (hash(c+7.7)-0.5)*0.5, 1.0))*0.5+0.5, 1.0); }');
  tex.paintORM = bake(256, 'void main(){ gl_FragColor = vec4(1.0, clamp(0.22 + pfbm(vUv, 5.0)*0.36, 0.0, 1.0), 0.0, 1.0); }');
  tex.macro = bake(256, 'void main(){ gl_FragColor = vec4(vec3(clamp((pfbm(vUv, 8.0)-0.5)*1.5+0.5, 0.0, 1.0)),1.0); }');
  tex.puff = bake(128, 'void main(){ float r = length(vUv-0.5)*2.0; float a = clamp(1.0 - r + (pfbm(vUv, 4.0)-0.5)*1.2, 0.0, 1.0) * step(r, 1.0); gl_FragColor = vec4(vec3(pow(a,1.3)),1.0); }', true);
}

/* ---------- canvas textures ---------- */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = maxAniso;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
/* cut-out textures: fill transparent texels with leaf colour so mipmaps don't darken the edges */
function cutout(w, h, fill, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const src = g.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4, a = src[s + 3];
    for (let k = 0; k < 3; k++) data[d + k] = a > 40 ? src[s + k] : fill[k];
    data[d + 3] = a;
  }
  const t = new T.DataTexture(data, w, h, T.RGBAFormat);
  t.encoding = T.sRGBEncoding; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = maxAniso; t.needsUpdate = true;
  return t;
}
function leafShape(g, x, y, len, rot, col) {
  g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, len, len * .48, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(225,255,160,.35)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-len, 0); g.lineTo(len, 0); g.stroke(); g.restore();
}
function foliageTextures() {
  tex.leaf = cutout(256, 256, [62, 118, 40], (g, s) => {
    for (let i = 0; i < 210; i++) {
      const a = rnd() * 7, d = Math.sqrt(rnd()) * s * .41;
      leafShape(g, s/2 + Math.cos(a) * d, s/2 + Math.sin(a) * d, s * (.045 + rnd() * .04), rnd() * 7, `hsl(${80 + rnd()*40},${48 + rnd()*22}%,${22 + rnd()*24}%)`);
    }
  });
  tex.needle = cutout(256, 256, [30, 82, 50], (g, s) => {
    g.lineCap = 'round';
    for (let i = 0; i < 620; i++) {
      const t = rnd(), y = s * (.98 - t * .95), spread = s * .47 * (1 - t * .85);
      const x = s/2 + (rnd() * 2 - 1) * spread;
      g.strokeStyle = `hsl(${120 + rnd()*40},${38 + rnd()*20}%,${16 + rnd()*20}%)`; g.lineWidth = 3.4;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x - s/2) * .14 + (rnd() - .5) * 8, y + 9 + rnd() * 12); g.stroke();
    }
  });
  tex.frond = cutout(256, 512, [58, 122, 46], (g, w, h) => {
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const t = i / 46, y = h * (.96 - t * .93), len = w * .47 * Math.sin(.35 + t * 2.6);
      for (const d of [-1, 1]) {
        g.strokeStyle = `hsl(${88 + rnd()*30},${50 + rnd()*15}%,${24 + rnd()*18}%)`; g.lineWidth = 8;
        g.beginPath(); g.moveTo(w/2, y); g.quadraticCurveTo(w/2 + d * len * .6, y - 8, w/2 + d * len, y - 30 - rnd() * 14); g.stroke();
      }
    }
    g.strokeStyle = '#7a8a3a'; g.lineWidth = 7; g.beginPath(); g.moveTo(w/2, h); g.lineTo(w/2, h * .04); g.stroke();
  });
  tex.grass = cutout(128, 128, [96, 140, 48], (g, s) => {
    for (let i = 0; i < 26; i++) {
      const x = s * (.12 + rnd() * .76), top = s * (.06 + rnd() * .5), lean = (rnd() - .5) * s * .4;
      g.fillStyle = `hsl(${70 + rnd()*35},${48 + rnd()*20}%,${30 + rnd()*22}%)`;
      g.beginPath(); g.moveTo(x - 3.5, s); g.quadraticCurveTo(x, (s + top) / 2, x + lean, top); g.quadraticCurveTo(x + 4, (s + top) / 2, x + 3.5, s); g.fill();
    }
  });
}

/* ---------- soft shadows (percentage-closer soft shadows) ---------- */
const PCSS = `
float pcssRand(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 vogel(int i, int n, float phi){ float r = sqrt((float(i)+0.5)/float(n)); float t = float(i)*2.39996323 + phi; return r*vec2(cos(t), sin(t)); }
float pcss(sampler2D map, vec2 mapSize, vec4 c, float radius){
  float z = c.z;
  if (radius <= 0.0) return step(z, unpackRGBAToDepth(texture2D(map, c.xy)));
  int nb = mapSize.x > 1900.0 ? 14 : 8, nf = mapSize.x > 1900.0 ? 24 : 12;
  float phi = pcssRand(gl_FragCoord.xy)*6.2831853, search = 0.011, sum = 0.0, n = 0.0;
  for (int i=0;i<nb;i++){ float d = unpackRGBAToDepth(texture2D(map, c.xy + vogel(i, nb, phi)*search)); if (d < z){ sum += d; n += 1.0; } }
  if (n < 0.5) return 1.0;
  float pen = clamp((z - sum/n)*0.085, 1.4/mapSize.x, search*1.8);
  float lit = 0.0;
  for (int i=0;i<nf;i++) lit += step(z, unpackRGBAToDepth(texture2D(map, c.xy + vogel(i, nf, phi)*pen)));
  return lit/float(nf);
}
`;
function patchShadows() {
  let s = T.ShaderChunk.shadowmap_pars_fragment;
  if (s.includes('pcss(')) return;
  s = s.replace('float getShadow( sampler2D shadowMap', PCSS + '\nfloat getShadow( sampler2D shadowMap');
  s = s.replace(/if \( frustumTest \) \{(\s*)#if defined\( SHADOWMAP_TYPE_PCF \)/, 'if ( frustumTest ) {$1return pcss(shadowMap, shadowMapSize, shadowCoord, shadowRadius);$1#if defined( SHADOWMAP_TYPE_PCF )');
  T.ShaderChunk.shadowmap_pars_fragment = s;
}

/* ---------- material patching ---------- */
/* subsurface scattering: light coming through thin leaves toward the camera */
const SSS = `
#if NUM_DIR_LIGHTS > 0
{
  vec3 sL = directionalLights[0].direction;
  vec3 sV = normalize(vViewPosition);
  float sBack = pow(saturate(dot(sV, -sL)), 3.0);
  float sThru = saturate(dot(-normal, sL)*0.6 + 0.4);
  float sShade = 1.0;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    sShade = mix(0.35, 1.0, getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowBias, 0.0, vDirectionalShadowCoord[0]));
  #endif
  outgoingLight += diffuseColor.rgb * vec3(1.1, 1.05, 0.55) * directionalLights[0].color * (sBack*0.8 + sThru*0.1) * sShade * uSSS * uSSSk;
}
#endif`;
function std(params, o = {}) {
  const m = new (o.physical ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)(params);
  m.userData = { ns:m.normalScale.clone(), env:params.envMapIntensity !== undefined ? params.envMapIntensity : 1, ao:m.aoMapIntensity };
  const key = [o.key || 'std', o.sss ? 1 : 0, o.wind ? 1 : 0, o.car ? 1 : 0, o.physical ? 1 : 0].join('|');
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {}, { uFlat:{ value:o.flat !== undefined ? o.flat : .7 }, uSSSk:{ value:o.sss || 0 }, uWind:{ value:o.wind || 0 }, uSnowK:{ value:o.snow || 0 } });
    let vs = sh.vertexShader, fs = sh.fragmentShader;
    vs = vs.replace('#include <common>', '#include <common>\nvarying vec3 vW;\nuniform float uTime;\nuniform float uWind;\n' + (o.vsHead || ''));
    if (o.wind) vs = vs.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
        #endif
        float k = uWind * clamp(transformed.y * ${o.windY || '0.15'}, 0.0, 1.0);
        transformed.x += sin(uTime*1.9 + ip.x*0.31 + ip.z*0.17 + transformed.y*0.8) * k;
        transformed.z += cos(uTime*1.4 + ip.z*0.27 + transformed.x*0.9) * k * 0.6; }`);
    vs = vs.replace('#include <project_vertex>', `{ vec4 w4 = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        w4 = instanceMatrix * w4;
      #endif
      vW = (modelMatrix * w4).xyz; }
      #include <project_vertex>\n` + (o.vsBody || ''));
    fs = fs.replace('#include <common>', '#include <common>\nvarying vec3 vW;\nuniform float uNoise, uRough, uSSS, uSSSk, uFlat, uRefl, uTime, uPbr, uSnow, uSnowK, uAtmos, uNight;\nuniform vec3 uSunW, uSunCol;\n' + (o.fsHead || ''));
    if (m.roughnessMap) fs = fs.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(uFlat, roughness * texture2D(roughnessMap, vUv).g, uRough);\n' + (o.rough || ''));
    // snow settles on whatever faces up
    const frost = '\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62,0.7,0.82), uSnow*uSnowK);';
    fs = fs.replace('#include <map_fragment>', '#include <map_fragment>\n' + (o.map || '') + frost);
    // without physically based shading every surface is a plain matte colour
    fs = fs.replace('#include <lights_physical_fragment>', 'roughnessFactor = mix(0.95, roughnessFactor, uPbr); metalnessFactor *= uPbr;\n#include <lights_physical_fragment>');
    // aerial perspective: blue light is scattered out of long sight lines, warm light scatters in toward the sun
    fs = fs.replace('#include <fog_fragment>', `#ifdef USE_FOG
      { vec3 ray = vW - cameraPosition; float dist = length(ray);
        if (uAtmos > 0.5) {
          float thin = exp(-max(vW.y, 0.0)*0.006);
          vec3 T3 = exp(-vec3(0.5, 0.78, 1.25)*dist*fogDensity*thin);
          float mu = max(dot(ray/max(dist, 0.001), uSunW), 0.0);
          gl_FragColor.rgb = gl_FragColor.rgb*T3 + (fogColor + uSunCol*pow(mu, 7.0)*0.5)*(1.0 - T3);
        } else {
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-fogDensity*fogDensity*dist*dist));
        }
      }
    #endif`);
    if (o.normalMaps) fs = fs.replace('#include <normal_fragment_maps>', o.normalMaps);
    if (o.flatNormal) fs = fs.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    const tail = (o.sss ? SSS : '') + (o.final || '');
    // cars write alpha 0.5 so the motion blur pass can leave them sharp
    fs = fs.replace('#include <output_fragment>', tail + '\n#include <output_fragment>' + (o.car ? '\ngl_FragColor.a = 0.5;' : ''));
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  materials.push(m);
  return m;
}
const lin = (r, g, b) => new T.Color(r, g, b);
const srgb = hex => new T.Color(hex).convertSRGBToLinear();
