import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './noise.js';
import { ROOF_MATS } from './deco.js';

// Napszakok (nap, hold, csillagok, esti fények) és évszakok (fű, lomb, hó, jég).
export const SEASONS = {
  tavasz: { name: 'Tavasz', ico: '🌸' }, nyar: { name: 'Nyár', ico: '☀️' }, osz: { name: 'Ősz', ico: '🍂' }, tel: { name: 'Tél', ico: '❄️' },
};
export const TOD_PRESETS = [
  { k: 'reggel', name: 'Reggel', ico: '🌅', h: 7.5, e: 0.2, am: true }, { k: 'nappal', name: 'Nappal', ico: '☀️', h: 12.5 },
  { k: 'este', name: 'Este', ico: '🌇', h: 18.45, e: 0.19 }, { k: 'ejjel', name: 'Éjszaka', ico: '🌙', h: 23.2 },
  { k: 'auto', name: 'Telik az idő', ico: '⏳', auto: true },
];
const SEASON_P = {
  tavasz: { A: 0.7, B: 0.0, tint: [0.9, 1.1, 0.78], aut: 0, spring: 1, bare: 0, snow: 0, ice: 0 },
  nyar: { A: 0.78, B: 0.08, tint: [1.3, 1.0, 0.7], aut: 0, spring: 0, bare: 0, snow: 0, ice: 0 },
  osz: { A: 0.68, B: -0.02, tint: [1.32, 0.98, 0.55], aut: 1, spring: 0, bare: 0, snow: 0, ice: 0 },
  tel: { A: 0.55, B: -0.06, tint: [1.05, 1.0, 0.9], aut: 0, spring: 0, bare: 1, snow: 1, ice: 1 },
};
// a napszak-gomb órája évszakonként: reggel és este mindig akkor, amikor a nap a naplementés magasságban jár
export function presetHour(k, season) {
  const t = TOD_PRESETS.find((x) => x.k === k); if (!t || t.auto) return 12.5; if (t.e === undefined) return t.h;
  const P = SEASON_P[season] || SEASON_P.nyar, th = Math.acos(clamp((t.e - P.B) / P.A, -1, 1)) * 24 / (Math.PI * 2);
  return t.am ? 13 - th : 13 + th;
}
const BASE_AZ = Math.atan2(0.55, 0.42);

// Festett (Firewatch-szerű) képi stílus palettái a nap magassága (sinE) szerint.
// ég: top/mid/hor; köd: fNear/fMid/fFar (közel → távol), sc: napfény szórása a ködben; fény: sun/sunI, hemi/hemiG/hemiI;
// sh/hi: árnyék és fény színezése; fd: köd távolsága; ex: expozíció; w/wl: a tó égtükre és fénye
const P = (o) => { const r = {}; for (const k in o) r[k] = typeof o[k] === 'string' ? new THREE.Color(o[k]) : o[k]; return r; };
const PAL = {
  night: P({ top: '#0b1530', mid: '#1a2a50', hor: '#2c3f66', fNear: '#1c2744', fMid: '#263a5e', fFar: '#3c5478', sc: '#6f86c0', sun: '#a9bdf0', sunI: 0.7, hemi: '#34467a', hemiG: '#141822', hemiI: 0.5, sh: [0.8, 0.88, 1.15], hi: [1, 1, 1.05], fd: 230, ex: 1.35, w: '#2a3a60', wl: [0.2, 0.24, 0.36] }),
  dusk: P({ top: '#24365f', mid: '#8c5f92', hor: '#f6a582', fNear: '#5b4f86', fMid: '#8a6398', fFar: '#e39a92', sc: '#ffa080', sun: '#ff8a6a', sunI: 1.2, hemi: '#5a5f9a', hemiG: '#3a2c40', hemiI: 0.8, sh: [0.72, 0.78, 1.2], hi: [1.15, 0.95, 0.95], fd: 260, ex: 1.25, w: '#6a5a8a', wl: [0.32, 0.28, 0.42] }),
  gold: P({ top: '#3a7a96', mid: '#eea067', hor: '#fcd9a2', fNear: '#d98a5c', fMid: '#f0a26a', fFar: '#f9d09a', sc: '#ffd59a', sun: '#ffb46e', sunI: 3.3, hemi: '#6d7fb4', hemiG: '#8a5a3c', hemiI: 0.95, sh: [0.78, 0.84, 1.14], hi: [1.12, 1, 0.84], fd: 300, ex: 1.1, w: '#f4ad78', wl: [0.95, 0.72, 0.62] }),
  aft: P({ top: '#3787ab', mid: '#b9d2c2', hor: '#f3e2b8', fNear: '#b9b08a', fMid: '#c9c09a', fFar: '#ead9b0', sc: '#ffe8b8', sun: '#ffe2b0', sunI: 3.25, hemi: '#8aa6cc', hemiG: '#86704a', hemiI: 1, sh: [0.78, 0.88, 1.12], hi: [1.12, 1.02, 0.84], fd: 240, ex: 1.06, w: '#cfe0d0', wl: [0.95, 0.93, 0.85] }),
  day: P({ top: '#3d8fae', mid: '#8cc6cf', hor: '#dcecdc', fNear: '#8fb5b4', fMid: '#86b4c0', fFar: '#c2dcdc', sc: '#fff2c8', sun: '#fff1d6', sunI: 3.2, hemi: '#8fb4d6', hemiG: '#7b6a44', hemiI: 1, sh: [0.78, 0.9, 1.12], hi: [1.1, 1.02, 0.86], fd: 200, ex: 1.04, w: '#a9d6d8', wl: [0.85, 0.92, 0.95] }),
  dawn: P({ top: '#2a4070', mid: '#7a6aa0', hor: '#f0b0a0', fNear: '#4f5a88', fMid: '#7a73a0', fFar: '#d8a8b0', sc: '#ffb8a0', sun: '#ff9a80', sunI: 1.2, hemi: '#5a66a0', hemiG: '#383040', hemiI: 0.8, sh: [0.74, 0.8, 1.18], hi: [1.12, 0.96, 0.98], fd: 250, ex: 1.25, w: '#7a6a9a', wl: [0.34, 0.32, 0.46] }),
  morn: P({ top: '#4a86b0', mid: '#f0b8a8', hor: '#fde3c8', fNear: '#b89aa8', fMid: '#d8b2b4', fFar: '#f4d8cc', sc: '#ffe0c0', sun: '#ffc69a', sunI: 3.1, hemi: '#7a90c0', hemiG: '#7a6058', hemiI: 0.95, sh: [0.8, 0.86, 1.14], hi: [1.1, 1, 0.9], fd: 260, ex: 1.1, w: '#e8b8b0', wl: [0.95, 0.82, 0.8] }),
};
const KEYS_EVE = [[-0.15, PAL.night], [-0.04, PAL.dusk], [0.2, PAL.gold], [0.38, PAL.aft], [0.56, PAL.day]];
const KEYS_MORN = [[-0.15, PAL.night], [-0.04, PAL.dawn], [0.2, PAL.morn], [0.48, PAL.day]];
function palLerp(out, a, b, t) {
  for (const k in a) {
    const va = a[k], vb = b[k];
    if (va.isColor) (out[k] || (out[k] = new THREE.Color())).copy(va).lerp(vb, t);
    else if (Array.isArray(va)) { const o = out[k] || (out[k] = [0, 0, 0]); for (let i = 0; i < 3; i++) o[i] = va[i] + (vb[i] - va[i]) * t; }
    else out[k] = va + (vb - va) * t;
  }
  return out;
}
function palAt(out, keys, e) {
  if (e <= keys[0][0]) return palLerp(out, keys[0][1], keys[0][1], 0);
  for (let i = 1; i < keys.length; i++) if (e <= keys[i][0]) { const [e0, a] = keys[i - 1], [e1, b] = keys[i]; return palLerp(out, a, b, smoothstep(0, 1, (e - e0) / (e1 - e0))); }
  const l = keys[keys.length - 1][1]; return palLerp(out, l, l, 0);
}

export class Env {
  constructor({ renderer, scene, world, sun, hemi, props, house, grass, fauna }) {
    Object.assign(this, { renderer, scene, world, sun, hemi, props, house, grass, fauna });
    this.U = { uSnow: { value: 0 }, uAut: { value: 0 }, uSpring: { value: 0 }, uBare: { value: 0 }, uGrassTint: { value: new THREE.Color(1, 1, 1) } };
    this.sunDir = new THREE.Vector3().copy(new THREE.Vector3(0.55, 0.64, 0.42)).normalize(); this.moonDir = new THREE.Vector3(0, 1, 0); this.lightDir = new THREE.Vector3();
    this.night = 0; this.day = 1; this.season = 'nyar'; this.cur = { snow: 0, aut: 0, spring: 0, bare: 0, ice: 0, tint: new THREE.Color(1, 1, 1) };
    this.tmpC = new THREE.Color(); this.tmpC2 = new THREE.Color();
    this.fw = {}; this._pe = {}; this._pm = {}; this.postFw = false; // postFw: a festett köd az utófeldolgozásban készül (Normál/Szép), különben a sima köd veszi át a színeit
    this.buildSky();
    // évszak-árnyalás a terepre, fákra, tetőkre
    this.seasonize(world.terrain.material, 'ground');
    const TA = world.treeAssets;
    this.seasonize(TA.decMat, 'dec'); this.seasonize(TA.birchMat, 'birch'); this.seasonize(TA.appleMat, 'apple'); this.seasonize(TA.autMat, 'aut'); this.seasonize(TA.conMat, 'needle');
    for (const m of [world.rockMat, props.roofMat, house.M.roof, props.yardMat, props.arenaMat, ...ROOF_MATS]) if (m) this.seasonize(m, 'snow');
    this.lavender = world.lavenderMat;
    // esti fények: udvari lámpa és a ház belső fénye
    const lp = this.lampPos = new THREE.Vector3(-6.2, 0, -30.6);
    const pm = new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.5, metalness: 0.5 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.0, 8), pm); post.position.set(lp.x, 1.5, lp.z); post.castShadow = true; scene.add(post);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.05), pm); arm.position.set(lp.x + 0.25, 2.95, lp.z); scene.add(arm);
    const lan = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.32, 8), props.lampMat); lan.position.set(lp.x + 0.5, 2.75, lp.z); scene.add(lan);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 8), pm); cap.position.set(lp.x + 0.5, 2.98, lp.z); scene.add(cap);
    world.addCircle(lp.x, lp.z, 0.15, 99);
    this.yardLight = new THREE.PointLight('#ffc77a', 0, 26, 1.4); this.yardLight.position.set(lp.x + 0.5, 2.6, lp.z); scene.add(this.yardLight);
    this.buildPrecip();
  }

  // ---------- ég: színátmenet, nap, hold, csillagok ----------
  buildSky() {
    const u = this.skyU = {
      top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, gnd: { value: new THREE.Color() },
      sunDir: { value: this.sunDir }, moonDir: { value: this.moonDir }, uNight: { value: 0 }, uSunVis: { value: 1 }, uGlow: { value: new THREE.Color('#ffd08c') }, uTime: { value: 0 },
    };
    this.world.sky.material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `varying vec3 vDir; uniform vec3 top, mid, hor, gnd, sunDir, moonDir, uGlow; uniform float uNight, uSunVis, uTime;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
        void main(){ vec3 d = normalize(vDir); float h = d.y;
          vec3 col = mix(hor, mid, smoothstep(-0.02, 0.1, h)); col = mix(col, top, smoothstep(0.07, 0.38, h));
          col = mix(col, gnd, smoothstep(0.0, -0.12, h));
          float s = max(dot(d, sunDir), 0.0);
          col += uGlow*(pow(s, 12.0)*0.5 + pow(s, 120.0)*0.8)*uSunVis;
          col = mix(col, vec3(1.0,0.97,0.88)*3.0, smoothstep(0.9988, 0.9993, s)*uSunVis);
          if (uNight > 0.01 && h > 0.0) {
            vec3 q = d*230.0; vec3 c = floor(q); float r = h3(c);
            float st = step(0.9955, r) * smoothstep(0.42, 0.0, length(fract(q)-0.5));
            col += vec3(0.9,0.93,1.0) * st * uNight * (0.55 + 0.45*sin(uTime*2.3 + r*80.0)) * smoothstep(0.0, 0.2, h) * 1.6;
          }
          float m = dot(d, moonDir);
          col += vec3(0.95,0.96,1.0)*smoothstep(0.99935, 0.9997, m)*1.4*uNight + vec3(0.45,0.55,0.8)*pow(max(m,0.0), 60.0)*0.25*uNight;
          gl_FragColor = vec4(col,1.0);
          #include <colorspace_fragment>
        }`,
    });
  }

  // ---------- hó / falevél ----------
  buildPrecip() {
    const N = 1600, pos = new Float32Array(N * 3), rnd = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = Math.random() * 56; pos[i * 3 + 1] = Math.random() * 22; pos[i * 3 + 2] = Math.random() * 56; rnd[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.BufferAttribute(rnd, 1));
    this.pU = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uFall: { value: 1.2 }, uSway: { value: 0.6 }, uSize: { value: 0.05 }, uScale: { value: 600 }, uLeaf: { value: 0 }, uBright: { value: 1 } };
    this.precip = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.pU, transparent: true, depthWrite: false,
      vertexShader: `attribute float aR; uniform float uTime, uFall, uSway, uSize, uScale, uLeaf; uniform vec3 uCam; varying float vR;
        void main(){ vR = aR; vec3 p = position;
          float y = mod(p.y - uTime*uFall*(0.7 + 0.6*aR), 22.0);
          float sx = sin(uTime*(0.6+aR) + y*0.45 + aR*20.0)*uSway, sz = cos(uTime*(0.5+aR*0.7) + y*0.37 + aR*9.0)*uSway;
          vec3 w = vec3(uCam.x + mod(p.x + sx - uCam.x, 56.0) - 28.0, uCam.y - 7.0 + y, uCam.z + mod(p.z + sz - uCam.z, 56.0) - 28.0);
          vec4 mv = viewMatrix*vec4(w,1.0); gl_PointSize = uSize*(1.0 + uLeaf*aR*1.5)*uScale/max(-mv.z, 0.3); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uLeaf, uBright; varying float vR;
        void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c*vec2(1.0, 1.0 + uLeaf*0.8)); if (d > 0.5) discard;
          vec3 col = uLeaf > 0.5 ? (vR < 0.4 ? vec3(0.85,0.35,0.06) : vR < 0.75 ? vec3(0.7,0.12,0.05) : vec3(0.9,0.62,0.1)) : vec3(1.0);
          gl_FragColor = vec4(col*uBright, (1.0 - smoothstep(0.25, 0.5, d))*(uLeaf > 0.5 ? 1.0 : 0.85));
          #include <colorspace_fragment>
        }`,
    }));
    this.precip.frustumCulled = false; this.precip.renderOrder = 6; this.precip.visible = false; this.scene.add(this.precip);
  }

  // anyag kiegészítése évszak-kóddal (meglévő onBeforeCompile megtartásával)
  seasonize(mat, kind) {
    if (!mat || mat.userData.season) return; mat.userData.season = kind;
    const prev = mat.onBeforeCompile, U = this.U;
    const prevKey = prev && prev !== THREE.Material.prototype.onBeforeCompile ? 'p' : 'n';
    const AUT = { dec: 'vSTH < 0.34 ? vec3(0.95,0.42,0.07) : vSTH < 0.67 ? vec3(0.8,0.14,0.04) : vec3(0.95,0.7,0.1)', birch: 'vec3(0.95,0.78,0.16)', apple: 'vec3(0.9,0.6,0.12)' };
    let frag;
    if (kind === 'ground') frag = `{ vec3 c = diffuseColor.rgb; float gr = clamp((c.g - max(c.r, c.b)) * 14.0, 0.0, 1.0);
        c = mix(c, c * uGrassTint, gr);
        float n = sin(vSWP.x * 0.37 + sin(vSWP.z * 0.21) * 2.0) * sin(vSWP.z * 0.41 + vSWP.x * 0.13);
        c = mix(c, vec3(0.86, 0.89, 0.94), uSnow * smoothstep(0.72, 0.9, vSNy) * (0.9 + 0.1 * n));
        diffuseColor.rgb = c; }`;
    else if (kind === 'snow') frag = `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.91, 0.95), uSnow * smoothstep(0.5, 0.82, vSNy));`;
    else if (kind === 'needle') frag = `if (vMapUv.x < 0.88) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.92), uSnow * smoothstep(0.3, 0.75, vSNy) * 0.8);`;
    else frag = `if (vMapUv.x < 0.88) {
        if (uBare > 0.5) discard;
        vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11));
        ${kind === 'apple' ? 'float fruit = step(c.g * 1.7, c.r); float bl = max(fruit, smoothstep(0.35, 0.6, sin(vMapUv.x * 38.0 + sin(vMapUv.y * 11.0)) * sin(vMapUv.y * 34.0 + vMapUv.x * 7.0) * 0.5 + 0.5));' : 'float fruit = 0.0;'}
        ${AUT[kind] ? `c = mix(c, (${AUT[kind]}) * (0.18 + l * 2.6), uAut * (1.0 - fruit));` : ''}
        ${kind !== 'aut' ? 'c = mix(c, c * vec3(0.95, 1.2, 0.75), uSpring);' : ''}
        ${kind === 'apple' ? 'c = mix(c, vec3(0.95, 0.8, 0.86) * (0.35 + l * 2.4), uSpring * bl * 0.85);' : ''}
        diffuseColor.rgb = c; }`;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(mat, sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying float vSNy; varying vec3 vSWP; varying float vSTH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 sN = objectNormal; vec4 sP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        sN = mat3(instanceMatrix) * sN; sP = instanceMatrix * sP; vSTH = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
        #else
        vSTH = 0.5;
        #endif
        vSNy = normalize(mat3(modelMatrix) * sN).y; vSWP = (modelMatrix * sP).xyz;`);
      sh.fragmentShader = 'uniform float uSnow, uAut, uSpring, uBare; uniform vec3 uGrassTint; varying float vSNy; varying vec3 vSWP; varying float vSTH;\n' +
        sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + frag);
    };
    mat.customProgramCacheKey = () => 'season-' + kind + '-' + prevKey;
    mat.needsUpdate = true;
  }

  setSeason(k) { this.season = SEASON_P[k] ? k : 'nyar'; this.target = SEASON_P[this.season]; this.applySeason(true); }
  applySeason(now) {
    const T = this.target || SEASON_P.nyar, c = this.cur, U = this.U;
    for (const key of ['snow', 'aut', 'spring', 'bare', 'ice']) c[key] = T[key];
    c.tint.setRGB(...T.tint);
    U.uSnow.value = c.snow; U.uAut.value = c.aut; U.uSpring.value = c.spring; U.uBare.value = c.bare; U.uGrassTint.value.copy(c.tint);
    this.grass.uniforms.uSnow.value = c.snow; this.grass.uniforms.uGrassTint.value.copy(c.tint);
    this.grass.flowers.visible = this.season === 'tavasz' || this.season === 'nyar';
    if (this.world.lakeMat) this.world.lakeMat.uniforms.uIce.value = c.ice;
    if (this.lavender) { this.lavender.visible = this.season !== 'tel'; this.lavender.color.set(this.season === 'osz' ? '#b6a27c' : this.season === 'tavasz' ? '#cfe0b0' : '#ffffff'); }
    this.precip.visible = this.season === 'tel' || this.season === 'osz';
    const leaf = this.season === 'osz';
    this.pU.uLeaf.value = leaf ? 1 : 0; this.pU.uFall.value = leaf ? 0.9 : 1.25; this.pU.uSway.value = leaf ? 1.6 : 0.7; this.pU.uSize.value = leaf ? 0.07 : 0.045;
    this.precip.geometry.setDrawRange(0, leaf ? 260 : 1600);
  }

  // napállás: sinE (emelkedés szinusza)
  sunAt(tod) {
    const P = this.target || SEASON_P.nyar, th = (tod - 13) / 24 * Math.PI * 2;
    const sinE = clamp(P.A * Math.cos(th) + P.B, -1, 1), cosE = Math.sqrt(1 - sinE * sinE), az = BASE_AZ + th * 0.95;
    return { sinE, dir: this.sunDir.set(cosE * Math.sin(az), sinE, cosE * Math.cos(az)), az };
  }

  update(dt, time, tod, focus, camera, inside) {
    const { sinE, az } = this.sunAt(tod);
    const maz = az + Math.PI, me = 0.62; this.moonDir.set(Math.cos(me) * Math.sin(maz), Math.sin(me), Math.cos(me) * Math.cos(maz));
    const D = smoothstep(-0.12, 0.2, sinE), N = this.night = 1 - smoothstep(-0.1, 0.1, sinE); this.day = D;
    const tw = smoothstep(-0.16, 0.0, sinE) * (1 - smoothstep(0.02, 0.3, sinE)); // alkony
    // festett paletta: reggeli és esti változat, délben átúsznak egymásba
    const F = this.fw, h = ((tod % 24) + 24) % 24, mrn = h < 12 ? 1 - smoothstep(10.5, 12, h) : 0;
    palAt(this._pe, KEYS_EVE, sinE); palAt(this._pm, KEYS_MORN, sinE); palLerp(F, this._pe, this._pm, mrn);
    // ég
    const u = this.skyU;
    u.top.value.copy(F.top); u.mid.value.copy(F.mid); u.hor.value.copy(F.hor); u.gnd.value.copy(F.fMid).lerp(F.hor, 0.4);
    u.uNight.value = N; u.uSunVis.value = smoothstep(-0.06, 0.02, sinE); u.uTime.value = time;
    u.uGlow.value.copy(F.sc);
    const W = this.world, hor = W.horizon;
    hor.copy(F.fMid);
    const fog = this.scene.fog;
    // halvány alapköd (a távoli hegyek kifakulnak), erre jön Normál/Szép grafikán a rétegzett színes köd
    if (fog) { fog.color.copy(F.fFar).lerp(F.hor, 0.5); if (this.postFw) { fog.near = 90; fog.far = 520; } else { fog.color.lerp(F.fMid, 0.35); fog.near = 50; fog.far = 430; } }
    if (this.scene.background && this.scene.background.isColor) this.scene.background.copy(hor);
    // fények
    const sun = this.sun, sunI = F.sunI * smoothstep(-0.02, 0.12, sinE), moonI = 0.7 * (1 - smoothstep(-0.12, 0.03, sinE));
    const useSun = sunI >= moonI;
    this.lightDir.copy(useSun ? this.sunDir : this.moonDir);
    sun.intensity = Math.max(sunI, moonI);
    sun.color.copy(useSun ? F.sun : this.tmpC.set('#a9bdf0').lerp(F.sun, 0.25));
    const tx = Math.round(focus.x / 0.5) * 0.5, tz = Math.round(focus.z / 0.5) * 0.5;
    sun.target.position.set(tx, W.heightAt(tx, tz), tz); sun.position.copy(sun.target.position).addScaledVector(this.lightDir, 90);
    this.hemi.intensity = F.hemiI;
    this.hemi.color.copy(F.hemi);
    this.hemi.groundColor.copy(F.hemiG); if (this.season === 'tel') this.hemi.groundColor.lerp(this.tmpC.set('#b4bccb'), 0.6 * D);
    this.renderer.toneMappingExposure = F.ex;
    this.scene.environmentIntensity = 0.55 * (0.14 + 0.86 * D);
    // víz és felhők
    W.waterLight.value.setRGB(...F.wl); if (W.lakeMat && W.lakeMat.uniforms.uSky) W.lakeMat.uniforms.uSky.value.copy(F.w);
    if (W.clouds) for (const sp of W.clouds.children) sp.material.color.set('#ffffff').lerp(this.tmpC.set('#ffc6a0'), tw * 0.8 + (1 - D) * 0.2).lerp(this.tmpC2.set('#2a3352'), N);
    // esti fények
    const lit = this.lit = smoothstep(0.25, 0.75, N + tw * 0.4);
    this.props.lampMat.emissiveIntensity = lit * 3.2; this.props.glassMat.emissiveIntensity = lit * 0.9;
    this.house.lampMat.emissiveIntensity = 0.15 + lit * 2.6; this.house.glassMat.emissiveIntensity = lit * 1.3;
    this.house.ceilMat.emissiveIntensity = 0.12 + D * 0.75 + lit * 0.25;
    this.house.glassInMat.emissiveIntensity = D * 0.95; this.house.glassInMat.emissive.set('#d4e9ff').lerp(this.tmpC.set('#ffc39a'), tw);
    this.yardLight.intensity = lit * 14;
    this.house.light.intensity = (inside ? 4 + lit * 16 + (this.house.fireOn ? 3 : 0) : lit * 6) * (this.house.lightK || 1);
    // madarak csak nappal, pillangók nyáron/tavasszal
    if (this.fauna.birds) this.fauna.birds.visible = D > 0.35;
    if (this.fauna.bf) this.fauna.bf.visible = D > 0.35 && (this.season === 'nyar' || this.season === 'tavasz');
    // csapadék
    if (this.precip.visible) {
      this.pU.uTime.value = time; this.pU.uCam.value.copy(camera.position);
      this.pU.uBright.value = lerp(0.35, 1, D);
      this.precip.material.visible = !inside;
    }
  }
}
