import * as THREE from 'three';
import './shadow.js';
import { World, TIE, STABLE, HOUSE, ARENA, WATER, HOME, SUN_DIR, HALF, SIZE, LAKE, REG, WORLD_VERSION, inRect } from './world.js';
import { House } from './house.js';
import { Env, SEASONS, TOD_PRESETS, presetHour } from './env.js';
import { Fauna } from './fauna.js';
import { buildProps } from './props.js';
import { Grass } from './grass.js';
import { Horse, COATS, SADDLES, PALETTE } from './horse.js';
import { Rider, HAIR } from './rider.js';
import { Sound } from './audio.js';
import { DynTube, canvasTexture } from './geom.js';
import { Rig, RIG, PARK } from './vehicle.js';
import { Post } from './post.js';
import { PART_LAYER } from './skin.js';
import { LakeLife } from './lakelife.js';
import { Dolphins } from './dolphins.js';
import { Beach } from './beach.js';
import { clamp, lerp, smoothstep, damp, dampAngle, wrapAngle } from './noise.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const TAU = Math.PI * 2;

// ---------- ikonok ----------
const ICON = {
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#f2c33a" stroke="#c98a12" stroke-width="2"/><circle cx="12" cy="12" r="5.8" fill="none" stroke="#c98a12" stroke-width="1.6" opacity=".7"/></svg>',
  shoe: '<svg viewBox="0 0 24 24"><path d="M6 20C3 14 3 7 8 4c2.5-1.4 5.5-1.4 8 0 5 3 5 10 2 16" fill="none" stroke="#e0a417" stroke-width="3.8" stroke-linecap="round"/><g fill="#7a5200"><circle cx="6.2" cy="13" r=".95"/><circle cx="7.6" cy="8" r=".95"/><circle cx="17.8" cy="13" r=".95"/><circle cx="16.4" cy="8" r=".95"/></g></svg>',
  gift: '<svg viewBox="0 0 24 24"><rect x="3.5" y="9" width="17" height="12" rx="1.5" fill="#d0302a"/><rect x="2.5" y="6.5" width="19" height="4" rx="1.2" fill="#e0453c"/><rect x="10.6" y="6.5" width="2.8" height="14.5" fill="#f2c33a"/><path d="M12 6.5c-1.6-3.8-6-3.6-5 -.6.6 1.6 3.4.6 5 .6zm0 0c1.6-3.8 6-3.6 5-.6-.6 1.6-3.4.6-5 .6z" fill="#f2c33a"/></svg>',
  hoof: '<svg viewBox="0 0 24 24"><path d="M6 20C3 14 3 7 8 4c2.5-1.4 5.5-1.4 8 0 5 3 5 10 2 16" fill="none" stroke="#8b8f96" stroke-width="3.8" stroke-linecap="round"/><path d="M15 3l5-2" stroke="#6b4a2e" stroke-width="2.4" stroke-linecap="round"/></svg>',
  brush: '<svg viewBox="0 0 48 48"><rect x="7" y="13" width="34" height="15" rx="7" fill="#8a5a33"/><g stroke="#3b2a1d" stroke-width="2.6" stroke-linecap="round"><path d="M12 29v8M17 29v9M22 29v9M27 29v9M32 29v9M37 29v8"/></g><rect x="12" y="9" width="24" height="6" rx="3" fill="#b07a4a"/></svg>',
};
document.querySelectorAll('.ico-coin').forEach((e) => (e.innerHTML = ICON.coin));
document.querySelectorAll('.ico-shoe').forEach((e) => (e.innerHTML = ICON.shoe));
$('brushCur').innerHTML = ICON.brush;

// ---------- mentés ----------
const KEY = 'vagtavolgy.v1';
const MAX_HORSES = 6;
const TACK0 = () => ({ saddle: null, pad: null, bridle: null, wraps: null, blanket: 'kek' });
const STATS0 = () => ({ food: 55, water: 45, clean: 30, mood: 70 });
const newHorseData = (name = 'Csillag', coat = 'pej', o = {}) => ({ id: Math.floor(Math.random() * 1e9), name, coat, blaze: true, socks: false, tack: TACK0(), stats: STATS0(), loc: 'stall', x: 0, z: 0, yaw: 0, ...o });
const DEFAULT = () => ({
  horses: [newHorseData()], cur: 0,
  rider: { jacket: '#1f2f5c', helmet: '#1d1d22', hair: 'barna' },
  coins: 15, shoes: [], best: {}, cleanJumps: 0, sound: true, quality: isTouch ? 'normal' : 'szep',
  inv: { alma: 0, repa: 0 }, flowers: [], found: [], friends: [], worldV: WORLD_VERSION,
  tod: 10, todAuto: false, season: seasonOfDate(), day: 1, fridgeDay: 0, truck: null, gifts: [],
  tut: { fed: false, water: false, brush: false, tack: false, done: false, ride: false, drive: false },
});
// S.name, S.tack, S.stats ... mindig az éppen választott lóra mutat
const HORSE_KEYS = ['name', 'coat', 'blaze', 'socks', 'tack', 'stats'];
function linkCur(S) {
  for (const k of HORSE_KEYS) Object.defineProperty(S, k, { get() { return S.horses[S.cur][k]; }, set(v) { S.horses[S.cur][k] = v; }, enumerable: false, configurable: true });
  return S;
}
let S = null;
// alapból a naptár szerinti évszak: dec–feb tél, márc–máj tavasz, jún–aug nyár, szept–nov ősz
function seasonOfDate(d = new Date()) { const m = d.getMonth(); return m === 11 || m <= 1 ? 'tel' : m <= 4 ? 'tavasz' : m <= 7 ? 'nyar' : 'osz'; }
function load() { try { const s = localStorage.getItem(KEY); if (!s) return null; const d = DEFAULT(), o = JSON.parse(s);
  if (!o.horses) o.horses = [newHorseData(o.name || 'Csillag', o.coat || 'pej', { blaze: o.blaze !== false, socks: !!o.socks, tack: o.tack || TACK0(), stats: o.stats || STATS0() })];
  for (const k of HORSE_KEYS) delete o[k];
  const r = { ...d, ...o, rider: { ...d.rider, ...o.rider }, tut: { ...d.tut, ...o.tut }, inv: { ...d.inv, ...(o.inv || {}) } };
  r.horses = r.horses.slice(0, MAX_HORSES).map((h) => ({ ...newHorseData(), ...h, tack: { ...TACK0(), ...h.tack }, stats: { ...STATS0(), ...h.stats } }));
  const slots = new Set();
  for (const h of r.horses) {
    if (h.loc === 'trailer' && r.truck && (h.slot === 0 || h.slot === 1) && !slots.has(h.slot)) { slots.add(h.slot); continue; }
    if (h.loc !== 'out') h.loc = 'stall';
  }
  r.cur = clamp(r.cur | 0, 0, r.horses.length - 1);
  r.season = seasonOfDate(); if (!Array.isArray(r.gifts)) r.gifts = [];
  if (r.best && r.best.faults !== undefined) r.best = { dij: r.best }; if (!r.best) r.best = {};
  if (r.worldV !== WORLD_VERSION) { r.shoes = []; r.flowers = []; r.found = []; r.worldV = WORLD_VERSION; r.newWorld = true; }
  return linkCur(r); } catch (e) { console.error(e); return null; } }
function save() { if (!S) return; if (rig) S.truck = rig.state(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }

// ---------- állapot ----------
const SPEED = { stand: 0, walk: 1.8, trot: 4.2, canter: 7.5, gallop: 12.5 };
const GAIT_HU = { stand: 'Áll', walk: 'Lépés', trot: 'Ügetés', canter: 'Vágta', gallop: 'Galopp' };
const R = {
  mode: 'loading', x: TIE.x, z: TIE.z, yaw: Math.PI / 2, v: 0, yawRate: 0, gait: 'stand', energy: 100, tired: false,
  lift: 0, pitch: 0, roll: 0, jump: { active: false, t: 0, dur: 0.85, h: 1, o: null, queued: null }, refuse: 0,
  px: TIE.x, pz: TIE.z, drink: 0, course: { active: false, next: 1, t0: 0, faults: 0, refusals: 0, out: 0 },
  cool: new Map(), msgCool: {}, careAct: null, brush: false, lastPet: 0,
  pose: null, lead: -1, fade: 0, trl: null, honk: false,
};
const input = { jx: 0, jy: 0, m: 0, gallop: false, jump: false, keys: {} };
const cam = { yaw: Math.PI, pitch: 0.3, dist: 6, target: new THREE.Vector3(TIE.x, 1.3, TIE.z), user: 9, shake: 0 };

let lakeLife, dolphins, beach, fauna, post, renderer, scene, camera, world, props, grass, horse, rider, sound, sun, hemi, mapCanvas, arrow, house, env, walker, reinMat, rig;
const herd = []; // a saját lovak: { h: Horse, reins, ... } – S.horses-szal azonos sorrendben
let outVis = true, parts = {}, time = 0, hudT = 0, saveT = 0, birdT = 5, pixelRatio = 1;
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();

// ---------- részecskék ----------
class Particles {
  constructor(scene, tex, cap = 240, additive = false) {
    this.cap = cap; this.i = 0;
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3); this.size = new Float32Array(cap); this.alpha = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap).fill(1); this.grav = new Float32Array(cap); this.s0 = new Float32Array(cap); this.grow = new Float32Array(cap);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.u = { map: { value: tex }, uScale: { value: 400 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec3 aColor; attribute float aSize, aAlpha; varying vec3 vC; varying float vA; uniform float uScale; void main(){ vC=aColor; vA=aAlpha; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = aSize*uScale/max(-mv.z,0.1); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); if (t.a*vA < 0.01) discard; gl_FragColor = vec4(vC*t.rgb, t.a*vA);\n#include <colorspace_fragment>\n}',
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
  }
  emit(p, vx, vy, vz, life, size, color, grav = -2, grow = 1) {
    const i = this.i = (this.i + 1) % this.cap;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.max[i] = life; this.s0[i] = size; this.grav[i] = grav; this.grow[i] = grow;
    const c = color; this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
  }
  update(dt) {
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt; const t = 1 - this.life[i] / this.max[i];
      this.vel[i * 3 + 1] += this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = this.life[i] > 0 ? Math.min(1, t * 6) * (1 - t) : 0; this.size[i] = this.s0[i] * (1 + this.grow[i] * t);
    }
    const a = this.points.geometry.attributes; a.position.needsUpdate = a.aAlpha.needsUpdate = a.aSize.needsUpdate = a.aColor.needsUpdate = true;
  }
}

// ---------- indítás ----------
function init() {
  S = load();
  renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, depth: false, stencil: false, alpha: false, powerPreference: 'high-performance' }); // élsimítás a jelenet saját képén (post.js)
  renderer.debug.checkShaderErrors = !!window.__noAuto; // élesben ne várjon a shaderek ellenőrzésére
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 4000);
  const q = (S && S.quality) || (isTouch ? 'normal' : 'szep');
  world = new World(scene, q);
  scene.fog = new THREE.Fog(world.horizon, 80, 440);
  scene.background = world.horizon;
  hemi = new THREE.HemisphereLight('#d9e9ff', '#6f7d48', 1.15); scene.add(hemi);
  sun = new THREE.DirectionalLight('#ffe8c4', 3.1); sun.castShadow = true;
  {
    // környezeti tükröződés az égboltból (fényes szőr, bőr, fém)
    const pm = new THREE.PMREMGenerator(renderer); const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), world.sky.material.clone()));
    scene.environment = pm.fromScene(es, 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose();
  }
  post = new Post(renderer, scene, camera);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.camera.layers.enable(1);
  scene.add(sun); scene.add(sun.target);
  props = buildProps(world, scene);
  grass = new Grass(world, scene); grass.setQuality(q);
  house = new House(scene, world, HOUSE);
  rig = new Rig(scene, world); // pickup + lószállító az istálló mellett
  reinMat = new THREE.MeshStandardMaterial({ color: '#4a2c1b', roughness: 0.6 });
  syncHerd();
  horse = herd[S ? S.cur : 0].h;
  rider = new Rider(horse);
  walker = new THREE.Group(); scene.add(walker);
  sound = new Sound();
  world.paddock = props.paddock;
  fauna = new Fauna(scene, world, sound);
  lakeLife = new LakeLife(scene, world); dolphins = new Dolphins(scene); beach = new Beach(scene, world); // élet a tóban, delfinek, strand
  env = new Env({ renderer, scene, world, sun, hemi, props, house, grass, fauna });
  applySeason(S ? S.season : seasonOfDate());
  // részecske-textúrák
  const dot = canvasTexture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const heart = canvasTexture(64, 64, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(32, 54); c.bezierCurveTo(4, 34, 8, 8, 32, 20); c.bezierCurveTo(56, 8, 60, 34, 32, 54); c.fill(); });
  const star = canvasTexture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 6 : 30; c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } c.fill(); });
  parts.dust = new Particles(scene, dot, 260);
  parts.heart = new Particles(scene, heart, 60);
  parts.star = new Particles(scene, star, 120, true);
  // következő akadály nyíl
  arrow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 16), new THREE.MeshStandardMaterial({ color: '#ff8a2a', emissive: '#c24a00', emissiveIntensity: 0.6 }));
  arrow.rotation.x = Math.PI; arrow.visible = false; scene.add(arrow);
  mapCanvas = world.renderMap(400);
  applyQuality(q);
  if (S) applyLook(); else { horse.setCoat('pej', { blaze: true }); horse.setTack(TACK0()); rider.setLook(DEFAULT().rider); }
  placeHorseAtTie();
  setupInput();
  setupUI();
  addEventListener('resize', onResize); onResize();
  if (S && S.newWorld) { delete S.newWorld; setTimeout(() => toast('A völgy kibővült: szurdok, vízesés, várrom, tanya és vadlovak várnak!', 'gold'), 1500); }
  window.__vv = { beach: () => beach, dolphins: () => dolphins, lake: () => lakeLife, rig: () => rig, enterTruck, exitTruck, loadHorse, unloadHorse, info: () => JSON.stringify(renderer.info.render) + JSON.stringify(renderer.info.memory), R, S: () => S, input, cam, horse: () => horse, herd, rider, world, house, env: () => env, dismount, mountHorse, enterHouse, exitHouse, addHorse, chooseHorse, toStall, sitOn, standUp, sleep, setTod, setSeason, foot: (x, z, y) => goFoot(x, z, y), saveNow: () => save(), props, enterCare, mount, setMode: (m) => (R.mode = m), startNew, sound, placeHorse, closeModal, fauna: () => fauna, step: (n, d = 1 / 30, r = true) => { for (let i = 0; i < n; i++) update(d); if (r) post.render(); }, render: () => post.render(), camera, renderer: () => renderer };
  // első kép
  update(0.016); post.render();
  $('loading').style.opacity = '0'; setTimeout(() => $('loading').classList.add('hide'), 500);
  showTitle();
  // a láthatatlan részfák mátrixait nem kell képkockánként számolni (boxban álló lovak, elrejtett díszek, távoli vadlovak)
  { const P = THREE.Object3D.prototype, full = P.updateMatrixWorld; P.updateMatrixWorld = function (force) { if (!this.visible && this.parent) { if (force) this.matrixWorldNeedsUpdate = true; return; } full.call(this, force); }; }
  requestAnimationFrame(frame);
  setTimeout(warmUp, 900);
}
// a később felbukkanó dolgok (vadlovak, delfinek, karácsonyi díszek…) shaderei előre, a háttérben fordulnak le, így nem akad meg a kép, amikor először látszanak
function warmUp() {
  try { renderer.setRenderTarget(post.rt); renderer.compile({ traverse: (fn) => scene.traverse((o) => { if (o.layers.mask & 3) fn(o); }), traverseVisible() { } }, camera, scene); } catch (e) { } finally { renderer.setRenderTarget(null); }
}

function applyQuality(q) {
  const [lo, st, hi] = pixelRange(q); let sv = 0; try { sv = +localStorage.getItem('vv_ratio_' + q) || 0; } catch (e) { }
  pixelRatio = sv && !window.__noAuto ? clamp(sv, lo, hi) : st; Object.assign(AQ, { t: 0, n: 0, skip: 3, slow: 0, good: 0, ceil: 9, drops: 0 });
  renderer.setPixelRatio(pixelRatio);
  if (grass) grass.setQuality(q);
  if (post) post.setQuality(q);
  const ms = q === 'gyors' ? 1024 : 2048;
  if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  const e = q === 'gyors' ? 22 : 30; const c = sun.shadow.camera; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 10; c.far = 200; c.updateProjectionMatrix();
  onResize();
}
function onResize() {
  if (!renderer) return;
  renderer.setSize(innerWidth, innerHeight, false);
  if (post) post.resize();
  camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 62 : 55; camera.updateProjectionMatrix();
  const sc = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  for (const k in parts) parts[k].u.uScale.value = sc;
  if (env) env.pU.uScale.value = sc;
}

function applyLook() {
  props.horseshoes.items.forEach((it) => (it.taken = S.shoes.includes(it.id)));
  props.gifts.items.forEach((it) => (it.taken = S.gifts.includes(it.id)));
  props.flowers.forEach((f) => (f.taken = S.flowers.includes(f.id)));
  { const T = S.truck; if (T && isFinite(T.x) && isFinite(T.z)) rig.place(T.x, T.z, T.yaw || 0, T.ty ?? T.yaw ?? 0); else rig.place(PARK.x, PARK.z, PARK.yaw); }
  syncHerd();
  rider.setLook(S.rider);
  $('hname').textContent = S.name; $('careName').textContent = S.name;
}
// saját lovak: Horse példányok létrehozása / frissítése a mentés alapján
function horseLook(i) {
  const d = S.horses[i], e = herd[i]; if (!e) return;
  e.h.setCoat(d.coat, { blaze: d.blaze, socks: d.socks }); e.h.setTack(d.tack); e.h.setDirt(dirtOf(d.stats.clean)); e.sig = d.coat + d.blaze + d.socks;
}
function syncHerd() {
  const n = S ? S.horses.length : 1;
  while (herd.length < n) {
    const h = new Horse(); scene.add(h.root);
    const rs = [new DynTube(10, 0.008, reinMat), new DynTube(10, 0.008, reinMat)]; rs.forEach((r) => scene.add(r.mesh));
    herd.push({ h, reins: rs, idle: Math.random() * 10, look: 0, lookT: 0, v: 0, gait: 'stand' });
  }
  while (herd.length > n) { const e = herd.pop(); scene.remove(e.h.root); e.reins.forEach((r) => scene.remove(r.mesh)); }
  if (!S) return;
  for (let i = 0; i < n; i++) { horseLook(i); }
  for (let i = 0; i < 6; i++) props.setPlate(i, S.horses[i] ? S.horses[i].name : null);
  if (rider && horse !== herd[S.cur].h) { horse = herd[S.cur].h; if (R.mode === 'ride') rider.attach(horse); }
}
const dirtOf = (c) => clamp((85 - c) / 85, 0, 1) * 0.95;

function placeHorseAtTie() { placeHorse(TIE.x, TIE.z, Math.PI / 2); }
const TITLE_SPOT = { x: -30, z: 8, yaw: -2.3 };
function placeHorse(x, z, yaw) { R.x = x; R.z = z; R.yaw = yaw; R.v = 0; R.lift = 0; R.jump.active = false; R.jump.queued = null; R.px = R.x; R.pz = R.z; R.yawRate = 0; }

// ---------- bemenet ----------
function setupInput() {
  const zone = $('joyzone'), base = $('joybase'), knob = $('joyknob');
  let joyId = null, cx = 0, cy = 0; const RAD = 58;
  const rest = () => { base.style.left = `calc(100% - 96px - env(safe-area-inset-right,0px))`; base.style.top = `calc(100% - 112px - env(safe-area-inset-bottom,0px))`; knob.style.transform = ''; };
  rest();
  zone.addEventListener('pointerdown', (e) => {
    if (joyId !== null) return; joyId = e.pointerId; zone.setPointerCapture(e.pointerId);
    const r = zone.getBoundingClientRect(); cx = clamp(e.clientX, r.left + 20, r.right - 70); cy = clamp(e.clientY, r.top + 20, r.bottom - 70);
    base.style.left = (cx - r.left) + 'px'; base.style.top = (cy - r.top) + 'px'; zone.classList.remove('idle'); move(e); e.preventDefault();
    sound.init();
  });
  const move = (e) => {
    if (e.pointerId !== joyId) return;
    let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
    if (d > RAD) { dx *= RAD / d; dy *= RAD / d; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    input.jx = dx / RAD; input.jy = -dy / RAD; input.m = Math.min(1, d / RAD);
  };
  zone.addEventListener('pointermove', move);
  const up = (e) => { if (e.pointerId !== joyId) return; joyId = null; input.jx = input.jy = input.m = 0; zone.classList.add('idle'); rest(); };
  zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);

  const hold = (el, on, off) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on'); on(); sound.init(); });
    const u = () => { el.classList.remove('on'); off && off(); };
    el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); el.addEventListener('lostpointercapture', u);
  };
  hold($('btnGallop'), () => (input.gallop = true), () => (input.gallop = false));
  hold($('btnJump'), () => (input.jump = true));
  hold($('btnUp'), () => (input.up = true), () => (input.up = false));
  hold($('btnDown'), () => (input.down = true), () => (input.down = false));

  // kamera húzás + gondozás
  const cv = renderer.domElement; const ptrs = new Map();
  cv.addEventListener('pointerdown', (e) => {
    sound.init();
    const p = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), brushing: false };
    if (R.mode === 'care' && R.brush) { const h = hitHorse(e.clientX, e.clientY); if (h) { p.brushing = true; showBrush(e.clientX, e.clientY); } }
    ptrs.set(e.pointerId, p); cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (p.brushing) { brushAt(e.clientX, e.clientY, Math.hypot(dx, dy)); return; }
    if (ptrs.size === 2 && R.mode !== 'ride') { // csípés: zoom
      const arr = [...ptrs.values()]; const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      if (p.pd) cam.zoom = clamp((cam.zoom || 1) * (p.pd / d), 0.6, 1.6); p.pd = d; return;
    }
    cam.yaw -= dx * 0.0065; cam.pitch = clamp(cam.pitch + dy * 0.004, -0.05, 1.1); cam.user = 0;
  });
  const end = (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return; ptrs.delete(e.pointerId);
    $('brushCur').classList.add('hide');
    const moved = Math.hypot(e.clientX - p.sx, e.clientY - p.sy);
    if (R.mode === 'care' && !p.brushing && moved < 10 && performance.now() - p.t < 400) { const h = hitHorse(e.clientX, e.clientY); if (h) pet(h.point); }
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  // billentyűzet (gépen teszteléshez)
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    input.keys[e.code] = true;
    if (e.code === 'Space') { input.jump = true; e.preventDefault(); }
    if (e.code === 'Digit1') input.kGait = 0.4; if (e.code === 'Digit2') input.kGait = 0.7; if (e.code === 'Digit3') input.kGait = 1;
    sound.init();
  });
  addEventListener('keyup', (e) => { input.keys[e.code] = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  addEventListener('pagehide', save);
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
}

function readKeys() {
  const k = input.keys; let x = 0, y = 0;
  if (k.KeyW || k.ArrowUp) y += 1; if (k.KeyS || k.ArrowDown) y -= 1; if (k.KeyA || k.ArrowLeft) x -= 1; if (k.KeyD || k.ArrowRight) x += 1;
  if (x || y) { const d = Math.hypot(x, y); const m = input.kGait || 0.7; return { jx: x / d * m, jy: y / d * m, m, gallop: !!(k.ShiftLeft || k.ShiftRight) }; }
  return null;
}

// ---------- lovaglás ----------
// a tó: télen befagy (korcsolyázni lehet rajta), nyáron úszni lehet benne
const inLake = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 32;
const onIce = (x, z) => !!S && S.season === 'tel' && inLake(x, z) && world.heightAt(x, z) < WATER + 0.02;
const lakeDepth = (x, z) => inLake(x, z) ? WATER - world.heightAt(x, z) : -9;
const DIVE_MIN = 2.4; // ennél mélyebb vízben lehet lemerülni
const WCOL = new THREE.Color('#e8f4ff'), _hv = new THREE.Vector3();
function splashFx(x, z, k = 1) { if (sound.ctx) sound.splashIn(k); for (let i = 0; i < 10 + 12 * k; i++) parts.dust.emit(tmpV.set(x + (Math.random() - 0.5) * 0.5, WATER + 0.08, z + (Math.random() - 0.5) * 0.5), (Math.random() - 0.5) * 3 * k, 1.4 + Math.random() * 2.6 * k, (Math.random() - 0.5) * 3 * k, 0.8, 0.12 + 0.06 * k, WCOL, -9, 0.25); }
const groundY = (x, z) => onIce(x, z) ? WATER + 0.03 : (house && house.onFloor(x, z)) ? house.floorY() : world.heightAt(x, z) + (world.inArena(x, z) ? 0.04 : world.inYard(x, z) ? 0.035 : 0);
function gaitFor(v, prev) {
  const order = ['stand', 'walk', 'trot', 'canter', 'gallop'], th = [0.12, 2.9, 5.9, 10.2];
  let i = 0; while (i < 4 && v >= th[i]) i++;
  const pi = order.indexOf(prev);
  if (Math.abs(i - pi) === 1 && Math.abs(v - th[Math.min(i, pi)]) < 0.2) return prev;
  return order[i];
}
const jumpDur = (v) => clamp(0.95 - v * 0.013, 0.74, 0.92);

function aheadOf(o) {
  const fx = Math.sin(R.yaw), fz = Math.cos(R.yaw);
  const dx = R.x - o.x, dz = R.z - o.z;
  const cosA = fx * o.f.x + fz * o.f.y; if (Math.abs(cosA) < 0.35) return null;
  const sg = Math.sign(cosA), lf = dx * o.f.x + dz * o.f.y, la = dx * o.a.x + dz * o.a.y;
  const dist = -lf * sg;
  const lat = la + (fx * o.a.x + fz * o.a.y) * (Math.max(dist, 0) / Math.abs(cosA));
  return { o, dist, lat, sg };
}
function obstacleLoose() {
  let best = null;
  for (const o of props.obstacles) {
    if (Math.abs(R.x - o.x) > 16 || Math.abs(R.z - o.z) > 16) continue;
    const q = aheadOf(o); if (!q) continue;
    const fx = Math.sin(R.yaw), fz = Math.cos(R.yaw), cosA = Math.abs(fx * o.f.x + fz * o.f.y);
    const laNow = (R.x - o.x) * o.a.x + (R.z - o.z) * o.a.y;
    if (cosA < 0.45 || q.dist < 0.8 || q.dist > 14 || Math.abs(laNow) > o.w / 2 + 2.5 || Math.abs(q.lat) > o.w / 2 + 6) continue;
    if (!best || q.dist < best.dist) best = q;
  }
  return best;
}
function obstacleAhead() {
  let best = null; const fx = Math.sin(R.yaw), fz = Math.cos(R.yaw);
  for (const o of props.obstacles) {
    const dx = R.x - o.x, dz = R.z - o.z; if (Math.abs(dx) > 20 || Math.abs(dz) > 20) continue;
    const cosA = fx * o.f.x + fz * o.f.y; if (Math.abs(cosA) < 0.5) continue;
    const sg = Math.sign(cosA), lf = dx * o.f.x + dz * o.f.y, la = dx * o.a.x + dz * o.a.y;
    const dist = -lf * sg; if (dist < -0.3 || dist > 15) continue;
    const lat = la + (fx * o.a.x + fz * o.a.y) * (Math.max(dist, 0) / Math.abs(cosA));
    if (Math.abs(lat) > o.w / 2 + 0.25) continue;
    if (!best || dist < best.dist) best = { o, dist, sg };
  }
  return best;
}

function takeoff(o, dist) {
  const dur = jumpDur(R.v);
  let H = o ? Math.max(o.h + 0.32, 1.05) : 1.25;
  if (o) {
    const tc = clamp(dist / (Math.max(R.v, 4) * dur), 0.05, 0.95);
    const need = (o.h + 0.02) / (4 * tc * (1 - tc));
    if (need > H) H = Math.min(need, o.h + 0.6);
  }
  R.jump = { active: true, t: 0, dur, h: H, o, queued: null };
  R.v = Math.max(R.v, 4.2);
  R.energy = Math.max(0, R.energy - 4);
  sound.burst({ f: 500, q: 0.7, dur: 0.25, vol: 0.18 });
}

function refuse(o) {
  dbg('refuse ' + o.id + ' c' + o.course + ' v' + R.v.toFixed(1));
  R.v = 0; R.refuse = 1.1; R.jump.queued = null;
  const back = 0.6; R.x -= Math.sin(R.yaw) * back; R.z -= Math.cos(R.yaw) * back;
  sound.snort(); S.stats.mood = Math.max(0, S.stats.mood - 3);
  toast('A lovad megtorpant! Nyomd meg időben az Ugrás gombot.', 'bad');
  if (R.course.active && o.course === R.course.key && o.num === R.course.next) {
    R.course.faults += 4; R.course.refusals++;
    if (R.course.refusals >= 3) { endCourse(false); toast('Harmadik megtorpanás – kiestél. Próbáld újra!', 'bad'); }
  }
}

function onClear(o, dirOk, lift) {
  if (o.lastCross && time - o.lastCross < 1.5) return; o.lastCross = time;
  dbg('clear ' + o.id + ' c' + o.course + ' dir' + dirOk + ' lift' + lift.toFixed(2) + ' h' + o.h);
  const clean = lift >= o.h - 0.03;
  const now = time;
  if (clean) {
    S.cleanJumps++;
    for (let i = 0; i < 10; i++) parts.star.emit(tmpV.set(R.x, groundY(R.x, R.z) + 1.4, R.z), (Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3, 0.9, 0.2, new THREE.Color('#ffe08a'), -1, 0);
    if (!R.course.active || o.course !== R.course.key) {
      const last = R.cool.get(o.id) || -99;
      if (now - last > 15) { R.cool.set(o.id, now); addCoins(1); toast('Szép ugrás! +1 érme', 'good'); }
      else toast('Szép ugrás!', 'good');
    }
  } else {
    if (o.poles.length) { props.knock(o); sound.pole(); }
    else sound.thud();
    if (!R.course.active) toast(o.poles.length ? 'Leverte a rudat! Kicsit korábban ugorj.' : 'Hozzáért, de átjutott.', 'bad');
  }
  if (R.course.active && o.course === R.course.key) {
    if (o.num === R.course.next && dirOk) {
      if (!clean) { R.course.faults += 4; toast('Leverés: +4 hibapont', 'bad'); }
      else toast(`${o.num}. akadály – tiszta!`, 'good');
      R.course.next++; R.course.refusals = 0;
      if (R.course.next > R.course.c.jumps.length) toast('Most lovagolj át a CÉL kapun!', 'good');
    } else if (o.num !== R.course.next) toast(`Ez nem a soron következő! Most a(z) ${R.course.next}. jön.`);
  }
}

function crossGate(g, dx0, dz0, dx1, dz1) {
  const l0 = dx0 * g.f.x + dz0 * g.f.y, l1 = dx1 * g.f.x + dz1 * g.f.y;
  const la = dx1 * g.a.x + dz1 * g.a.y;
  return l0 < 0 && l1 >= 0 && Math.abs(la) < g.hw;
}

function startCourse(c) {
  props.resetPoles();
  R.course = { active: true, key: c.key, c, next: 1, t0: time, faults: 0, refusals: 0, out: 0 };
  $('course').classList.remove('hide');
  toast(`${c.name}: rajt! Ugord át az akadályokat sorban, 1-től ${c.jumps.length}-ig.`, 'good');
  sound.success();
}
function endCourse(finished) {
  const c = R.course; c.active = false; $('course').classList.add('hide'); arrow.visible = false;
  if (!finished) return;
  const t = time - c.t0;
  const clean = c.faults === 0;
  const reward = clean ? 25 : 10;
  addCoins(reward);
  let rec = false;
  const b = S.best[c.key];
  if (!b || c.faults < b.faults || (c.faults === b.faults && t < b.time)) { S.best[c.key] = { faults: c.faults, time: t }; rec = true; }
  const B = S.best[c.key];
  sound.success(); if (clean) setTimeout(() => sound.neigh(), 600);
  modal(`<h2>${clean ? '🏆 Hibátlan kör!' : '🎉 Célba értél!'}</h2>
    <div class="res"><div><b>${t.toFixed(1)} mp</b>idő</div><div><b>${c.faults}</b>hibapont</div><div><b>+${reward}</b>érme</div></div>
    <p><b>${c.c.name}</b> · ${rec ? '⭐ Új egyéni csúcs!' : `Legjobb: ${B.faults} hibapont, ${B.time.toFixed(1)} mp`}</p>
    <p style="color:#666;font-size:14px">A rajtkapun újra átlovagolva újrakezdheted.</p>
    <button class="big" data-close>Szuper!</button>`);
  save();
}

function rideUpdate(dt) {
  const k = readKeys();
  let jx = input.jx, jy = input.jy, m = input.m, gal = input.gallop;
  if (k) { jx = k.jx; jy = k.jy; m = k.m; gal = gal || k.gallop; }
  let gaitT = 'stand', desired = R.yaw;
  if (R.drink > 0) { m = 0; }
  if (m > 0.12) {
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
    desired = input.absYaw != null ? input.absYaw : Math.atan2(fx * jy + rx * jx, fz * jy + rz * jx);
    gaitT = m < 0.5 ? 'walk' : m < 0.88 ? 'trot' : 'canter';
    if (gal && m > 0.3) gaitT = 'gallop';
  }
  if (R.jump.queued && m > 0.12) {
    const o = R.jump.queued, q = aheadOf(o);
    if (q) { const tx = o.x + o.f.x * q.sg * 2.5, tz = o.z + o.f.y * q.sg * 2.5; desired = Math.atan2(tx - R.x, tz - R.z); }
  } else if (m > 0.12 && R.v > 1.2 && !R.jump.active) {
    // fák kerülgetése: a ló magától kitér a törzsek elől
    const dg = world.dodge(R.x, R.z, Math.sin(R.yaw), Math.cos(R.yaw), 2.2 + R.v * 0.42, 1.25);
    R.dodge = damp(R.dodge || 0, dg, 10, dt);
  } else R.dodge = damp(R.dodge || 0, 0, 10, dt);
  if (Math.abs(R.dodge || 0) > 0.01 && !R.jump.queued) desired = R.yaw + clamp(wrapAngle(desired - R.yaw) + R.dodge * 0.95, -1.4, 1.4);
  if (gaitT === 'gallop' && (R.tired || R.energy < 6)) { gaitT = 'canter'; if (!R.tired) { R.tired = true; toast('A lovad elfáradt – pihentesd lépésben!', 'bad'); } }
  if (R.tired && R.energy > 40) R.tired = false;
  if (R.refuse > 0) { R.refuse -= dt; gaitT = 'stand'; R.v = 0; }

  const diff = wrapAngle(desired - R.yaw);
  const tr = lerp(2.3, 0.85, clamp((R.v - 1) / 11, 0, 1));
  const want = m > 0.12 && R.refuse <= 0 ? clamp(diff * 3.2, -tr, tr) : 0;
  R.yawRate = damp(R.yawRate, want * (R.jump.active ? 0.25 : 1), 9, dt);
  R.yaw = wrapAngle(R.yaw + R.yawRate * dt);
  let vt = SPEED[gaitT];
  if (Math.abs(diff) > 1.5 && m > 0.12) vt = Math.min(vt, 1.7);
  const fx = Math.sin(R.yaw), fz = Math.cos(R.yaw);
  const hC = world.heightAt(R.x, R.z);
  const slope = (world.heightAt(R.x + fx * 1.5, R.z + fz * 1.5) - hC) / 1.5;
  vt *= clamp(1 - slope * 1.5, 0.35, 1.12);
  const depth = WATER - hC; if (depth > 0) vt *= clamp(1 - depth * 0.55, 0.3, 1);
  if (!R.jump.active) { const a = vt > R.v ? 2.6 + R.v * 0.12 : 6.5; R.v = R.v < vt ? Math.min(vt, R.v + a * dt) : Math.max(vt, R.v - a * dt); }
  R.gait = gaitFor(R.v, R.gait);

  // ugrás
  const ahead = obstacleAhead();
  if (input.jump) {
    input.jump = false;
    if (!R.jump.active && R.refuse <= 0) {
      dbg('press v' + R.v.toFixed(1) + ' ' + (ahead ? 'o' + ahead.o.id + ' d' + ahead.dist.toFixed(1) : 'none') + ' x' + R.x.toFixed(1) + ' z' + R.z.toFixed(1) + ' yaw' + R.yaw.toFixed(2));
      const loose = ahead || obstacleLoose();
      if (R.v < 2.6) toast(loose ? 'Ügetésből vagy vágtából tudsz ugratni!' : 'Gyorsíts ügetésre vagy vágtára az ugráshoz!');
      else if (loose) {
        const dTake = Math.max(R.v, 4.2) * jumpDur(R.v) * 0.5;
        if (loose.dist > dTake + 0.25 || !ahead) R.jump.queued = loose.o;
        else if (loose.dist - loose.o.d / 2 > 0.15) takeoff(loose.o, loose.dist);
      } else takeoff(null, 0);
    }
  }
  if (!R.jump.active && R.jump.queued) {
    const q = aheadOf(R.jump.queued);
    const laNow = q ? (R.x - q.o.x) * q.o.a.x + (R.z - q.o.z) * q.o.a.y : 99;
    if (!q || q.dist < -0.3 || q.dist > 16 || Math.abs(laNow) > q.o.w / 2 + 3) R.jump.queued = null;
    else if (Math.abs(q.lat) > q.o.w / 2 - 0.3) { /* még igazodik */ }
    else {
      const dTake = Math.max(R.v, 4.2) * jumpDur(R.v) * 0.5;
      if (q.dist <= dTake + 0.05) {
        if ((S.stats.mood < 22 && Math.random() < 0.35) || R.energy < 3) refuse(q.o); else takeoff(q.o, q.dist);
      }
    }
  }
  if (!R.jump.active && ahead && R.v > 1.2 && R.refuse <= 0 && !R.jump.queued && ahead.dist - ahead.o.d / 2 < 1.55) refuse(ahead.o);
  if (R.jump.active) {
    R.jump.t += dt / R.jump.dur;
    const t = Math.min(R.jump.t, 1);
    R.lift = R.jump.h * 4 * t * (1 - t);
    if (R.jump.t >= 1) {
      R.jump.active = false; R.lift = 0; sound.thud(); cam.shake = 0.12;
      for (let i = 0; i < 10; i++) parts.dust.emit(tmpV.set(R.x + (Math.random() - 0.5), groundY(R.x, R.z) + 0.1, R.z + (Math.random() - 0.5)), (Math.random() - 0.5) * 2, Math.random() * 1.2, (Math.random() - 0.5) * 2, 1.0, 0.5, dustColor(R.x, R.z), -0.5, 2);
    }
  }

  // mozgás
  let nx = R.x + fx * R.v * dt, nz = R.z + fz * R.v * dt;
  const hN = world.heightAt(nx, nz);
  const steep = (hN - hC) / Math.max(R.v * dt, 1e-3);
  const iceN = onIce(nx, nz), lakeN = inLake(nx, nz);
  if (Math.abs(nx) > EDGE || Math.abs(nz) > EDGE) { [nx, nz] = atEdge(nx, nz); R.v = Math.min(R.v, Math.hypot(nx - R.x, nz - R.z) / Math.max(dt, 1e-3) + 0.8); }
  if (hN < WATER - 1.25 || iceN || (steep > 1.05 && R.v > 0.1)) {
    nx = R.x; nz = R.z; if (!R.jump.active) R.v *= 0.3;
    if (iceN) msgOnce('iceride', 'A befagyott tóra lóval nem lehet. Szállj le, és korcsolyázz! ⛸️', 12);
    else if (hN < WATER - 1.25) msgOnce('deep', lakeN && S.season === 'nyar' ? 'Lóval itt már túl mély. Szállj le, és ússz egyet! 🏊' : 'Ott már túl mély a víz!');
    else msgOnce('steep', 'Arra túl meredek.');
  }
  // ütközés két körrel (mar, far)
  for (const [off, r] of [[0.78, 0.42], [-0.62, 0.42]]) {
    const p = { x: nx + fx * off, z: nz + fz * off }, ox = p.x, oz = p.z;
    const hw = world.resolve(p, r, R.lift), hh = R.lift < 0.3 && pushFromHorses(p, r, S.cur);
    if (hw || hh) {
      const px = p.x - ox, pz = p.z - oz, pl = Math.hypot(px, pz) || 1;
      nx += px; nz += pz;
      // szemből ütközve megáll, súrolva csak lassul
      const head = clamp(-(px * fx + pz * fz) / pl, 0, 1);
      if (off > 0 && !R.jump.active) R.v *= Math.pow(lerp(0.7, 0.05, head), dt);
    }
  }
  // átkelés akadályon / kapun
  for (const o of props.obstacles) {
    const dx0 = R.px - o.x, dz0 = R.pz - o.z; if (Math.abs(dx0) > 8 || Math.abs(dz0) > 8) continue;
    const dx1 = nx - o.x, dz1 = nz - o.z;
    const l0 = dx0 * o.f.x + dz0 * o.f.y, l1 = dx1 * o.f.x + dz1 * o.f.y, la = dx1 * o.a.x + dz1 * o.a.y;
    if (l0 * l1 < 0 && Math.abs(la) < o.w / 2 + 0.2 && R.lift > 0.15) onClear(o, l1 > 0, R.lift);
  }
  const gx = (g) => crossGate(g, R.px - g.x, R.pz - g.z, nx - g.x, nz - g.z);
  if (!R.course.active) { for (const c of props.courses) if (gx(c.start)) { startCourse(c); break; } }
  else if (R.course.next > R.course.c.jumps.length && gx(R.course.c.finish)) endCourse(true);
  if (R.course.active) {
    R.course.out = R.course.c.inside(nx, nz) ? 0 : R.course.out + dt;
    if (R.course.out > 6 || time - R.course.t0 > 240) { endCourse(false); toast('A kör megszakadt.'); }
  }
  R.px = R.x; R.pz = R.z; R.x = nx; R.z = nz;

  pickups(dt);

  // energia és állapot
  const g = R.gait;
  const drain = { stand: -6, walk: -5, trot: -0.8, canter: 0.6, gallop: 7 }[g];
  const maxE = 40 + 0.6 * Math.min(S.stats.food, S.stats.water);
  R.energy = clamp(R.energy - drain * dt, 0, maxE);
  const st = S.stats;
  const inWater = depth > 0.05;
  st.food = clamp(st.food - dt * (0.05 + (g === 'gallop' ? 0.08 : 0)) + (horse.grazing ? dt * 0.6 : 0), 0, 100);
  st.water = clamp(st.water - dt * (0.06 + (g === 'gallop' || g === 'canter' ? 0.06 : 0)) + (R.drink > 0 ? dt * 14 : 0), 0, 100);
  st.clean = clamp(st.clean - dt * (0.02 + (R.v > 5 ? 0.08 : 0) + (inWater && R.v > 1 ? 0.25 : 0)), 0, 100);
  const tgtMood = (st.food + st.water + st.clean) / 3 + 15;
  st.mood = clamp(st.mood + (tgtMood - st.mood) * 0.004 * dt, 0, 100);
  if (R.drink > 0) { R.drink -= dt; if (R.drink <= 0) toast('Jólesett neki a friss víz! 💧', 'good'); }
  horse.setDirt(dirtOf(st.clean));
  if (st.food < 20) msgOnce('hungry', `${S.name} éhes! Legeltesd (állj meg vele), vagy etesd meg az istállóban.`, 60);
  if (st.water < 20) msgOnce('thirsty', `${S.name} szomjas! Itasd meg a tónál vagy az istállónál.`, 60);
}

// ---------- gyalog ----------
function footUpdate(dt) {
  if (R.pose) { R.v = 0; R.pose.t += dt; return; }
  const k = readKeys();
  let jx = input.jx, jy = input.jy, m = input.m, run = input.gallop;
  if (k) { jx = k.jx; jy = k.jy; m = k.m; run = run || k.gallop; }
  // a tavon: télen korcsolya, nyáron úszás
  if (R.mode === 'foot') {
    if (R.fall) return fallUpdate(dt);
    const ice = onIce(R.x, R.z) && !R.pier, depth = lakeDepth(R.x, R.z);
    if (ice && !R.skate) { R.skate = true; R.vx = Math.sin(R.yaw) * R.v; R.vz = Math.cos(R.yaw) * R.v; rider.setOutfit('skate'); leaveShoreWithHorse(); msgOnce('skate', 'Korcsolyázz! ⛸️ Húzd az ujjad arra, amerre siklanál; visszafelé húzva megállsz.', 120); }
    else if (!ice && R.skate) { R.skate = false; R.v = Math.min(R.v, 2.2); rider.setOutfit('ride'); }
    const swimNow = R.dive || (S.season !== 'tel' && !R.pier && depth > (R.swim ? 0.85 : 1.0));
    if (swimNow && !R.swim) { R.swim = true; R.swimT = 0; if (rider.outfit !== 'dive') rider.setOutfit('swim'); leaveShoreWithHorse(); msgOnce('swim', 'Úszol! 🏊 Húzd az ujjad arra, amerre úsznál. A mély vízben a ▼ Le gombbal lemerülhetsz.', 120); }
    else if (!swimNow && R.swim) R.swim = false;
    if (!R.swim && (rider.outfit === 'swim' || rider.outfit === 'dive') && depth < 0.25 && !R.pier) rider.setOutfit('ride');
    if (!R.skate && !R.swim && !R.pier) R.shore = { x: R.x, z: R.z };
    if (!R.pier && !R.swim && !R.skate && beach.onPier(R.x, R.z)) { if (beach.pier.deckY - world.heightAt(R.x, R.z) < 1.1) R.pier = true; else { const o = beach.outSide(R.x, R.z); R.x = o.x; R.z = o.z; } }
    diveUI();
    if (R.skate) return skateUpdate(dt, m, jx, jy, run);
    if (R.swim && !R.dive && (input.down || input.keys.KeyC) && depth > DIVE_MIN) startDive();
    if (R.dive) return diveUpdate(dt, m, jx, jy, run);
    if (R.swim) return swimUpdate(dt, m, jx, jy, run);
  }
  let vt = 0;
  if (m > 0.12) {
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
    const desired = input.absYaw != null ? input.absYaw : Math.atan2(fx * jy + rx * jx, fz * jy + rz * jx);
    R.yaw = dampAngle(R.yaw, desired, 11, dt);
    vt = run || m > 0.88 ? 4.0 : lerp(0.8, 1.7, clamp((m - 0.12) / 0.6, 0, 1));
    if (R.mode === 'house') vt = Math.min(vt, 2.0);
    else if (!R.pier) { const dC = WATER - world.heightAt(R.x, R.z); if (dC > 0.12 && !onIce(R.x, R.z)) vt *= clamp(1 - dC * 0.55, 0.45, 1); }
  }
  R.v = damp(R.v, vt, vt > R.v ? 7 : 12, dt);
  const fx = Math.sin(R.yaw), fz = Math.cos(R.yaw);
  let nx = R.x + fx * R.v * dt, nz = R.z + fz * R.v * dt;
  const hC = world.heightAt(R.x, R.z), hN = world.heightAt(nx, nz), steep = (hN - hC) / Math.max(R.v * dt, 1e-3);
  // gázolás a tóban: lassít; nyáron mélyebben úszni lehet, télen a jégre rá lehet lépni
  const dN = WATER - hN, iceN = onIce(nx, nz), swimOK = S.season !== 'tel' && inLake(nx, nz);
  // a stég: a homok felől lehet rámenni; a széléről vagy a végéről a vízbe lehet ugrani
  if (R.mode === 'foot') {
    const onP = beach.onPier(nx, nz);
    if (R.pier && !onP) {
      if (beach.pierT(nx, nz) < 0.4) R.pier = false;
      else { R.pier = false; R.fall = { y: beach.pier.deckY, vy: 2.6, h: Math.max(R.v, 1.8) }; leaveShoreWithHorse(); msgOnce('jumped', 'Hoppá! Beugrottál a vízbe! 🤸', 30); return; }
    } else if (!R.pier && onP) { if (beach.pier.deckY - hN < 1.1) R.pier = true; else { nx = R.x; nz = R.z; msgOnce('pierUp', 'Itt túl magas a stég. A homok felől menj fel rá, vagy úszva a létrán a végén! 🪜', 20); } }
  }
  if (Math.abs(nx) > EDGE || Math.abs(nz) > EDGE) [nx, nz] = atEdge(nx, nz);
  if (!R.pier && ((dN > 0.45 && !iceN && !swimOK) || (steep > 1.4 && !iceN))) {
    nx = R.x; nz = R.z;
    if (dN > 0.45 && !iceN) msgOnce('deep', 'Ott már túl mély a víz!', 10);
  }
  const p = { x: nx, z: nz }; world.resolve(p, 0.27, 0, 'foot'); pushFromHorses(p, 0.3, -1); nx = p.x; nz = p.z;
  R.px = R.x; R.pz = R.z; R.x = nx; R.z = nz;
  setIndoors(house.contains(R.x, R.z));
  if (R.mode === 'foot') pickups(dt);
  // lépések hangja
  const ph = rider.wph || 0, step = Math.floor(ph * 2);
  if (R.v > 0.4 && step !== R.lastStep) { R.lastStep = step; if (sound.ctx) sound.hoof(R.mode === 'house' ? 'hard' : surfaceAt(R.x, R.z), 0.6, 0.25); }
}

// a völgy széle: nem fal, hanem a dombgerinc; onnan már csak kilátni, a mozgás a gerinc mentén siklik tovább
const EDGE = HALF - 8;
function atEdge(x, z) { msgOnce('edge', 'Idáig tart a völgy, de nézd, milyen messzire ellátni! 🏞️', 25); return [clamp(x, -EDGE, EDGE), clamp(z, -EDGE, EDGE)]; }
// ha a lovat vezetted, a parton marad
function leaveShoreWithHorse() { if (R.lead >= 0) { const d = S.horses[R.lead]; stopLead(); toast(`${d.name} a parton vár rád. 🐴`); } }
const joyYaw = (jx, jy) => { const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw); return input.absYaw != null ? input.absYaw : Math.atan2(fx * jy + rx * jx, fz * jy + rz * jx); };
// korcsolyázás: tehetetlenség, a sebesség lassan a test irányába fordul (él), visszafelé húzva fékez
function skateUpdate(dt, m, jx, jy, run) {
  let push = false;
  const sp0 = Math.hypot(R.vx, R.vz), hv = sp0 > 0.05 ? Math.atan2(R.vx, R.vz) : R.yaw;
  let sp = sp0;
  if (m > 0.12) {
    const want = joyYaw(jx, jy), back = Math.abs(wrapAngle(want - hv)) > 2.3 && sp > 0.8;
    if (back) { sp = Math.max(0, sp - 7 * dt); R.braking = true; }
    else { R.braking = false; R.yaw = dampAngle(R.yaw, want, 4.5, dt); push = true; sp += (run || m > 0.88 ? 4.0 : 2.3) * dt * clamp(1 - sp / (run || m > 0.88 ? 7.5 : 5.2), 0, 1) * 1.6; }
  } else R.braking = false;
  sp *= Math.exp(-dt * (push ? 0.12 : 0.45));
  const nh = dampAngle(hv, R.yaw, push ? 3.2 : 1.2, dt);
  R.vx = Math.sin(nh) * sp; R.vz = Math.cos(nh) * sp; R.v = sp; R.skPush = push;
  if (!push && sp > 0.6 && !R.braking) R.yaw = dampAngle(R.yaw, nh, 2, dt);
  let nx = R.x + R.vx * dt, nz = R.z + R.vz * dt;
  if (Math.abs(nx) > EDGE || Math.abs(nz) > EDGE) { nx = R.x; nz = R.z; R.vx = R.vz = 0; }
  // a jégről a stéghez érve fellép rá (a stégen nincs korcsolya)
  if (beach.onPier(nx, nz)) { R.skate = false; R.pier = true; R.x = nx; R.z = nz; R.v = Math.min(R.v, 1.5); R.vx = R.vz = 0; rider.setOutfit('ride'); return; }
  const p = { x: nx, z: nz }; world.resolve(p, 0.27, 0, 'foot'); pushFromHorses(p, 0.3, -1);
  if (Math.hypot(p.x - nx, p.z - nz) > 1e-3) { R.vx *= 0.3; R.vz *= 0.3; }
  R.px = R.x; R.pz = R.z; R.x = p.x; R.z = p.z;
  pickups(dt);
  // korcsolyaél hangja és jégpor minden rúgásnál, fékezéskor sistergés
  const st = Math.floor(rider.sph * 2);
  if (push && st !== R.lastStep) { R.lastStep = st; if (sound.ctx) sound.skate(0.5 + sp * 0.08);
    const s = st === 0 ? 1 : -1, lx = Math.cos(R.yaw) * 0.25 * s, lz = -Math.sin(R.yaw) * 0.25 * s;
    for (let i = 0; i < 6; i++) parts.dust.emit(tmpV.set(R.x + lx - Math.sin(R.yaw) * 0.3, WATER + 0.06, R.z + lz - Math.cos(R.yaw) * 0.3), (Math.random() - 0.5) * 1.2 + lx * 3, 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 1.2 + lz * 3, 0.7, 0.12, new THREE.Color('#eef6ff'), -3, 1.2); }
  if (R.braking && Math.random() < dt * 30) { parts.dust.emit(tmpV.set(R.x, WATER + 0.06, R.z), (Math.random() - 0.5) * 2, 0.5 + Math.random(), (Math.random() - 0.5) * 2, 0.6, 0.15, new THREE.Color('#ffffff'), -3, 1); if (sound.ctx && Math.random() < dt * 6) sound.skate(0.8); }
}
// úszás (a Monstervölgyből): gyorsúszás, a fej kint van a vízből, karcsapásonként csobbanás
function swimUpdate(dt, m, jx, jy, run) {
  let vt = 0;
  if (m > 0.12) { R.yaw = dampAngle(R.yaw, joyYaw(jx, jy), 3.5, dt); vt = run || m > 0.88 ? 2.1 : lerp(0.6, 1.5, clamp((m - 0.12) / 0.6, 0, 1)); }
  R.v = damp(R.v, vt, vt > R.v ? 2.5 : 2, dt);
  let nx = R.x + Math.sin(R.yaw) * R.v * dt, nz = R.z + Math.cos(R.yaw) * R.v * dt;
  if (!inLake(nx, nz)) { nx = R.x; nz = R.z; }
  const p = { x: nx, z: nz }; beach.pushSwimmer(p); pushFromHorses(p, 0.3, -1);
  R.px = R.x; R.pz = R.z; R.x = p.x; R.z = p.z;
  // létra a stég végén
  const ld = Math.hypot(R.x - beach.ladder.x, R.z - beach.ladder.z);
  R.swimT = (R.swimT || 0) + dt;
  if (ld < 1.8 && R.swimT > 1.5) { msgOnce('ladder', 'Itt a létra! Úszz neki, és felmászol a stégre. 🪜', 60); const toL = Math.atan2(beach.ladder.x - R.x, beach.ladder.z - R.z); if (m > 0.12 && ld < 1.1 && Math.abs(wrapAngle(toL - R.yaw)) < 1.1) return climbPier(); }
  pickups(dt);
  if (R.v > 0.2) { const st = Math.floor((rider.swph || 0) * 2); if (st !== R.lastStroke) { R.lastStroke = st; if (sound.ctx) sound.swimStroke(0.9); const h = rider.handWorld(st % 2, _hv);
    for (let i = 0; i < 6; i++) parts.dust.emit(tmpV.set(h.x, WATER + 0.05, h.z), (Math.random() - 0.5) * 1.6, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 1.6, 0.55, 0.1, WCOL, -9, 0.3); } }
}
function climbPier() {
  const P = beach.pier; R.swim = false; R.dive = false; R.pier = true; R.v = 0;
  R.x = P.S.x + P.A.x * (P.L - 0.9); R.z = P.S.z + P.A.z * (P.L - 0.9); R.yaw = P.yaw + Math.PI;
  for (let i = 0; i < 8; i++) parts.dust.emit(tmpV.set(R.x, P.deckY + 0.3, R.z), (Math.random() - 0.5) * 0.6, 0.3, (Math.random() - 0.5) * 0.6, 0.6, 0.1, WCOL, -6, 0.5);
  toast('Felmásztál a stégre! A végéről beugorhatsz a vízbe. 🤸');
}
// a stégről a vízbe ugrás: rövid ív, nagy csobbanás
function fallUpdate(dt) {
  const F = R.fall; F.vy -= 13 * dt; F.y += F.vy * dt;
  let nx = R.x + Math.sin(R.yaw) * F.h * dt, nz = R.z + Math.cos(R.yaw) * F.h * dt;
  if (beach.onPier(nx, nz, 0) && F.y < beach.pier.deckY - 0.05) { nx = R.x; nz = R.z; } // ne essen a stég alá
  R.x = nx; R.z = nz;
  const d = lakeDepth(R.x, R.z), floor = d > 1.0 && S.season !== 'tel' ? WATER - 1.0 : Math.max(world.heightAt(R.x, R.z), onIce(R.x, R.z) ? WATER + 0.03 : -99);
  if (F.y <= floor) { R.fall = null; R.v = F.h * 0.3; if (d > 0.2) splashFx(R.x, R.z, d > 1 ? 1.3 : 0.6); else if (sound.ctx) sound.thud(); }
}
function startDive() {
  R.dive = true; R.dy = WATER - 0.35; R.dvy = -1.2; rider.setOutfit('dive'); splashFx(R.x, R.z, 0.7);
  msgOnce('dive', 'Búvárruhában vagy! 🤿 Húzd az ujjad arra, amerre úsznál, a ▲ Fel / ▼ Le gombbal fel és le úszol. Keresd meg a bohóchalakat és a csikóhalakat!', 120);
}
function diveUI() { const on = !!(R.mode === 'foot' && (R.dive || (R.swim && lakeDepth(R.x, R.z) > DIVE_MIN))); if (on !== !!R.diveUI) { R.diveUI = on; document.body.classList.toggle('dive', on); if (on && !R.dive) msgOnce('candive', 'Itt már mély a víz: a ▼ Le gombbal lemerülhetsz! 🤿', 120); } }
function diveUpdate(dt, m, jx, jy, run) {
  const K = input.keys, up = input.up || K.Space || K.PageUp, dn = input.down || K.KeyC || K.PageDown;
  let vt = 0;
  if (m > 0.12) { R.yaw = dampAngle(R.yaw, joyYaw(jx, jy), 3, dt); vt = run || m > 0.88 ? 2.8 : lerp(0.6, 2.2, clamp((m - 0.12) / 0.6, 0, 1)); }
  R.v = damp(R.v, vt, 2.5, dt);
  R.dvy = damp(R.dvy || 0, (up ? 1.5 : 0) - (dn ? 1.5 : 0), 3, dt);
  let nx = R.x + Math.sin(R.yaw) * R.v * dt, nz = R.z + Math.cos(R.yaw) * R.v * dt, ny = R.dy + R.dvy * dt;
  const bN = world.heightAt(nx, nz) + 0.5;
  if (bN > WATER - 0.25 || !inLake(nx, nz)) { nx = R.x; nz = R.z; ny = Math.max(ny, R.dy + 0.6 * dt); } // a part felé emelkedik
  ny = Math.max(ny, world.heightAt(nx, nz) + 0.5); ny = Math.min(ny, WATER - 0.3);
  const p = { x: nx, y: ny, z: nz }; dolphins.pushOut(p); beach.pushSwimmer(p);
  R.px = R.x; R.pz = R.z; R.x = p.x; R.z = p.z; R.dy = clamp(p.y, world.heightAt(p.x, p.z) + 0.45, WATER - 0.3);
  // buborékok
  if ((R.bubT = (R.bubT || 0) - dt) < 0) { R.bubT = 2.2 + Math.random(); if (sound.ctx) sound.bubbles(0.8); const h = rider.head.getWorldPosition(_hv);
    for (let i = 0; i < 7; i++) parts.dust.emit(tmpV.set(h.x + (Math.random() - 0.5) * 0.15, h.y + 0.1, h.z + (Math.random() - 0.5) * 0.15), (Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.6, (Math.random() - 0.5) * 0.3, Math.min(2.2, (WATER - h.y) / 1.2), 0.06 + Math.random() * 0.05, WCOL, 1.5, 0.2); }
  // feljutott a felszínre
  if (R.dy >= WATER - 0.32 && R.dvy > 0.2) { R.dive = false; R.dvy = 0; splashFx(R.x, R.z, 0.5); }
  pickups(dt);
}

// ---------- pickup + lószállító ----------
function driveUpdate(dt) {
  const k = readKeys();
  let jx = input.jx, jy = input.jy, m = input.m;
  if (k) { jx = k.jx; jy = k.jy; m = k.m; }
  let vt = 0, st = 0;
  const maxSt = lerp(0.62, 0.22, clamp(Math.abs(rig.v) / 15, 0, 1));
  if (m > 0.12) {
    // arra megy, amerre húzod; hátrafelé húzva tolat
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
    const desired = input.absYaw != null ? input.absYaw : Math.atan2(fx * jy + rx * jx, fz * jy + rz * jx);
    const e = wrapAngle(desired - rig.yaw), mm = clamp((m - 0.12) / 0.78, 0, 1);
    if (Math.abs(e) < 2.0) { vt = (m < 0.9 ? lerp(2, 11, mm) : 15) * (1 - 0.4 * clamp(Math.abs(e) / 1.6, 0, 1)); st = clamp(e * 1.15, -maxSt, maxSt); }
    else if (rig.v > 1.5) vt = 0;
    else { const eb = wrapAngle(desired - rig.yaw - Math.PI); vt = -lerp(1.2, 4.5, mm); st = clamp(-eb * 1.1, -0.6, 0.6); }
  }
  const res = rig.step(dt, vt, st, (p, r) => pushFromHorses(p, r, -1));
  if (res.msg === 'deep') msgOnce('cdeep', 'Ott túl mély a víz a kocsinak!');
  else if (res.msg === 'steep') msgOnce('csteep', 'Arra túl meredek a kocsinak.');
  else if (res.msg === 'edge') msgOnce('edge', 'Idáig tart a völgy, de nézd, milyen messzire ellátni! 🏞️', 25);
  else if (res.msg === 'trailer') msgOnce('ctrl', 'A lószállító beakadt. Tolass egy kicsit, vagy kanyarodj másfelé!', 6);
  if (res.bump) { sound.thud(); cam.shake = 0.15; }
  const c = rig.center(); R.px = R.x; R.pz = R.z; R.x = c.x; R.z = c.z; R.yaw = rig.yaw; R.v = Math.abs(rig.v);
  if (input.gallop && !R.honk) { R.honk = true; sound.horn(); } else if (!input.gallop) R.honk = false;
  landmarks(dt);
  // por a hátsó kerekek mögött földúton
  if (Math.abs(rig.v) > 4 && Math.random() < dt * 14) {
    const sf = surfaceAt(rig.x, rig.z);
    if (sf === 'sand' || sf === 'hard') { const s = Math.random() < 0.5 ? 1 : -1, lx = Math.cos(rig.yaw) * 0.85 * s, lz = -Math.sin(rig.yaw) * 0.85 * s; parts.dust.emit(tmpV.set(rig.x + lx, groundY(rig.x, rig.z) + 0.2, rig.z + lz), -Math.sin(rig.yaw) * 0.8 + (Math.random() - 0.5), 0.4 + Math.random() * 0.5, -Math.cos(rig.yaw) * 0.8 + (Math.random() - 0.5), 1.2, 0.55, dustColor(rig.x, rig.z), -0.2, 2.5); }
  }
}
function rigUpdate(dt) {
  const rf = rig.rampFoot();
  const open = !!R.trl || (R.mode === 'foot' && Math.abs(rig.v) < 0.05 && Math.hypot(R.x - rf.x, R.z - rf.z) < 9);
  if (open !== R.rampOpen) { if (R.rampOpen !== undefined && sound.ctx) setTimeout(() => sound.ramp(), open ? 650 : 500); R.rampOpen = open; }
  rig.pose(dt, open);
  rig.setNight(env ? env.night : 0);
  rig.setVisible(Math.hypot(rig.x - camera.position.x, rig.z - camera.position.z) < 240);
}
// saját, szabadon álló lovak helyzete (a vadlovak kikerülik őket)
const spots = [];
function ownSpots() {
  spots.length = 0; if (!S) return spots;
  S.horses.forEach((d, i) => { if (i === S.cur && (R.mode === 'ride' || R.mode === 'care')) return; if (d.loc === 'out') spots.push({ x: d.x, z: d.z }); else if (d.loc === 'tie') spots.push({ x: TIE.x, z: TIE.z }); });
  if (R.mode === 'care') spots.push({ x: TIE.x, z: TIE.z });
  return spots;
}
function enterTruck() {
  if (R.trl || R.mode === 'drive') return;
  stopLead(); leaveHouse();
  R.mode = 'drive'; R.pose = null; R.v = 0;
  rider.detach(rig.seat); rider.setOutfit('ride'); rider.setHelmet(false); rider.root.visible = true;
  const c = rig.center(); R.x = c.x; R.z = c.z; R.yaw = rig.yaw;
  cam.yaw = rig.yaw; cam.pitch = 0.36; cam.user = 9; cam.zoom = 1; cam.target.set(c.x, world.heightAt(c.x, c.z) + 2.2, c.z);
  $('hud').classList.remove('foot'); $('hud').classList.add('drive'); $('careHint').classList.add('hide');
  sound.door(); setTimeout(() => sound.engineStart(), 300);
  if (!S.tut.drive) {
    S.tut.drive = true;
    setTimeout(() => modal(`<h2>🚙 Vezetés</h2><ul>
      <li>Húzd az ujjad <b>arra, amerre menni szeretnél</b>. Minél jobban húzod, annál gyorsabban megy.</li>
      <li><b>Lefelé</b> húzva <b>tolat</b>.</li>
      <li>A <b>Duda</b> gombbal dudálhatsz.</li>
      <li>Ha megálltál, a <b>Kiszállok</b> gombbal szállhatsz ki. A lovakat a lószállító mögött állva tudod be- és kivezetni.</li></ul>
      <button class="big" data-close>Indulás!</button>`), 350);
  }
  save();
}
function exitTruck() {
  if (R.mode !== 'drive' || Math.abs(rig.v) > 0.6) return;
  rig.v = 0; rig.steer = 0;
  const p = rig.doorXZ();
  goFoot(p.x, p.z, wrapAngle(rig.yaw + Math.PI / 2));
  cam.yaw = rig.yaw + 0.6; cam.pitch = 0.28;
  sound.door(); save();
}
const trailerFree = () => { const used = new Set(); S.horses.forEach((d) => { if (d.loc === 'trailer') used.add(d.slot); }); return [0, 1].filter((k) => !used.has(k)); };
// a lószállító mögött álló lovak (gyalogosan vezetve vagy kikötés nélkül)
function loadable() {
  const out = [], rf = rig.rampFoot();
  S.horses.forEach((d, i) => { if (d.loc !== 'out') return; const l = rig.toTLocal(d.x, d.z); if (l.z < RIG.back - 0.4 && Math.abs(l.x) < 4 && Math.hypot(d.x - rf.x, d.z - rf.z) < 4.6) out.push(i); });
  return out;
}
function polyLen(P) { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); return L; }
function polyAt(P, s) {
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b.x - a.x, b.z - a.z);
    if (s <= l || i === P.length - 1) { const t = l > 1e-6 ? clamp(s / l, 0, 1) : 1; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / (l || 1), dz: (b.z - a.z) / (l || 1) }; }
    s -= l;
  }
  const e = P[P.length - 1]; return { x: e.x, z: e.z, dx: 0, dz: 1 };
}
function loadHorse(i) {
  const d = S.horses[i], free = trailerFree();
  if (!d || d.loc !== 'out' || !free.length || R.trl) return;
  if (R.lead === i) stopLead();
  const k = free[0], sx = RIG.slotX[k], st = rig.toTLocal(d.x, d.z);
  const pts = [{ x: st.x, z: st.z }];
  if (!(st.z > RIG.rampTipZ - 1.6 && Math.abs(st.x - sx) < 1.2)) pts.push({ x: sx * 0.6, z: RIG.rampTipZ - 1.3 });
  pts.push({ x: sx, z: RIG.rampTipZ - 0.15 }, { x: sx, z: RIG.slotZ });
  d.loc = 'trailer'; d.slot = k;
  R.trl = { i, dir: 1, pts, s: 0, len: polyLen(pts), yawL: wrapAngle(d.yaw - rig.ty), turn: 0 };
  sound.nicker(); save();
}
function unloadHorse(i) {
  const d = S.horses[i]; if (!d || d.loc !== 'trailer' || R.trl) return;
  const sx = RIG.slotX[d.slot];
  const pts = [{ x: sx, z: RIG.slotZ }, { x: sx, z: RIG.rampTipZ - 0.15 }, { x: sx, z: RIG.rampTipZ - 1.5 }];
  R.trl = { i, dir: -1, pts, s: 0, len: polyLen(pts), yawL: 0, turn: 0 };
  sound.snort();
}
const rampY = (z) => clamp((z - RIG.rampTipZ) / (RIG.back - RIG.rampTipZ), 0, 1) * RIG.floor;
const tQ = new THREE.Quaternion(), tE = new THREE.Euler();
// be- és kivezetés: a ló a rámpán sétál fel, kifelé hátrál, majd megfordul
function trailerAnim(e, d, dt) {
  const A = R.trl, h = e.h; let v = 0, yawRate = 0, lx, lz;
  if (A.s < A.len) {
    if (A.dir > 0) {
      const p = polyAt(A.pts, A.s), want = Math.atan2(p.dx, p.dz), diff = wrapAngle(want - A.yawL);
      const ny = dampAngle(A.yawL, want, 4.5, dt); yawRate = wrapAngle(ny - A.yawL) / Math.max(dt, 1e-4); A.yawL = ny;
      v = 1.25 * clamp(1 - Math.abs(diff) / 1.4, 0.15, 1);
    } else v = -0.95;
    // a rámpa még csak most nyílik: várjon rá
    if (rig.rampA < 0.85 && polyAt(A.pts, A.s + 0.6).z > RIG.rampTipZ - 0.3 && polyAt(A.pts, A.s).z < RIG.back) v = 0;
    A.s = Math.min(A.len, A.s + Math.abs(v) * dt);
    const q = polyAt(A.pts, A.s); lx = q.x; lz = q.z;
  } else if (A.dir < 0) {
    A.turn += dt; const sg = RIG.slotX[d.slot] > 0 ? 1 : -1, T = 1.7;
    const ny = sg * Math.PI * smoothstep(0, 1, Math.min(A.turn / T, 1)); yawRate = (ny - A.yawL) / Math.max(dt, 1e-4); A.yawL = ny;
    const q = polyAt(A.pts, A.len); lx = q.x; lz = q.z;
    if (A.turn >= T) {
      const w = rig.tLocal(lx, lz); d.loc = 'out'; d.x = w.x; d.z = w.z; d.yaw = wrapAngle(rig.ty + A.yawL); delete d.slot; R.trl = null;
      toast(`${d.name} kint van! Felszállhatsz rá, vagy vezetheted. 🐴`, 'good'); sound.nicker(); save();
    }
  } else {
    lx = RIG.slotX[d.slot]; lz = RIG.slotZ; A.yawL = dampAngle(A.yawL, 0, 6, dt); R.trl = null;
    toast(`${d.name} a lószállítóban! 🐴 Ülj be a kocsiba, és indulhattok.`, 'good'); sound.snort(); save();
  }
  const cf = Math.cos(A.yawL), yF = rampY(lz + cf * 0.6), yH = rampY(lz - cf * 0.7);
  h.root.position.copy(rig.trailer.localToWorld(tmpV.set(lx, Math.max(rampY(lz), (yF + yH) / 2), lz)));
  h.root.quaternion.copy(rig.trailer.quaternion).multiply(tQ.setFromEuler(tE.set(Math.atan2(yH - yF, 1.3), A.yawL, 0, 'YXZ')));
  const moving = Math.abs(v) > 0.05 || Math.abs(yawRate) > 0.1;
  const evs = h.update(dt, { gait: moving ? 'walk' : 'stand', v, yawRate, jumpT: -1, mode: 'care', headDown: 0, chew: false, nod: 0, liftLeg: -1, liftAmt: 0, lookYaw: 0 });
  h.placeStirrups(null);
  if (evs.length && sound.ctx) sound.hoof(lz > RIG.rampTipZ - 0.1 ? 'hard' : surfaceAt(h.root.position.x, h.root.position.z), 1.4, 0.55);
}

// saját lovak, amelyeket nem R mozgat: boxban, kikötve, kint legelnek vagy vezetjük őket
function updateOwned(dt) {
  if (!S) return;
  const cx = camera.position.x, cz = camera.position.z;
  for (let i = 0; i < herd.length; i++) {
    const e = herd[i], d = S.horses[i], h = e.h;
    if (!d) { h.root.visible = false; continue; }
    if (i === S.cur && (R.mode === 'ride' || R.mode === 'care' || R.mode === 'title')) { e.driven = true; h.root.visible = true; h.setStall(false); h.setShadow(true); h.setDetail(true); continue; }
    e.driven = false;
    // lószállítóban (vagy éppen be-/kivezetve)
    if (d.loc === 'trailer' || (R.trl && R.trl.i === i)) {
      const p = rig.trailer.position, dc = Math.hypot(p.x - cx, p.z - cz), vis = dc < 150 && rig.trailer.visible;
      h.root.visible = vis; e.reins.forEach((r) => (r.mesh.visible = false)); if (!vis) continue;
      h.setDetail(dc < 30); h.setStall(false); h.setShadow(!!(R.trl && R.trl.i === i));
      if (R.trl && R.trl.i === i) { trailerAnim(e, d, dt); continue; }
      h.root.position.copy(rig.trailer.localToWorld(tmpV.set(RIG.slotX[d.slot], RIG.floor, RIG.slotZ)));
      h.root.quaternion.copy(rig.trailer.quaternion);
      e.lookT -= dt; if (e.lookT < 0) { e.lookT = 2 + Math.random() * 5; e.look = (Math.random() - 0.5) * 0.6; e.nod = Math.random() < 0.3 ? 1 : 0; }
      h.update(dt, { gait: 'stand', v: 0, yawRate: 0, jumpT: -1, mode: 'care', headDown: 0, chew: false, nod: e.nod * 0.3, liftLeg: -1, liftAmt: 0, lookYaw: e.look });
      h.placeStirrups(null);
      continue;
    }
    let x, z, yaw, mode = 'ride';
    if (d.loc === 'stall') { const st = props.stalls[i]; x = st.x; z = st.z; yaw = st.yaw; mode = 'care'; e.v = 0; }
    else if (d.loc === 'tie') { x = TIE.x; z = TIE.z; yaw = Math.PI / 2; mode = 'care'; e.v = 0; }
    else {
      if (R.lead === i) {
        const dx = R.x - d.x, dz = R.z - d.z, dd = Math.hypot(dx, dz);
        if (dd > 30 || R.mode !== 'foot') stopLead();
        const want = dd > 2.4 ? clamp((dd - 2.1) * 1.7, 0, Math.max(R.v + 1.2, 1.8)) : 0;
        e.v = damp(e.v, want, 3.5, dt);
        if (e.v > 0.15) d.yaw = dampAngle(d.yaw, Math.atan2(dx, dz), 3.2, dt);
        const p = { x: d.x + Math.sin(d.yaw) * e.v * dt, z: d.z + Math.cos(d.yaw) * e.v * dt };
        if (onIce(p.x, p.z) || WATER - world.heightAt(p.x, p.z) > 1.1) { p.x = d.x; p.z = d.z; e.v = 0; }
        world.resolve(p, 0.45, 0); d.x = p.x; d.z = p.z;
      } else e.v = damp(e.v, 0, 4, dt);
      x = d.x; z = d.z; yaw = d.yaw;
    }
    const inStall = d.loc === 'stall', dc = Math.hypot(x - cx, z - cz), vis = dc < (inStall ? 70 : 150) && !(R.mode === 'house' && dc > 60);
    h.root.visible = vis; e.reins.forEach((r) => (r.mesh.visible = vis && h.tack.bridle.visible && dc < 45 && !inStall));
    if (!vis) continue;
    h.setDetail(dc < 30); h.setStall(inStall); h.setShadow(!inStall && dc < 45);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), gy = groundY(x, z);
    const hf = groundY(x + fx * 0.8, z + fz * 0.8), hb = groundY(x - fx * 0.75, z - fz * 0.75);
    h.root.position.set(x, Math.max(gy, (hf + hb) / 2 - 0.02), z); h.root.rotation.set(Math.atan2(hb - hf, 1.55), yaw, 0);
    // a boxban álló lovak néha kinéznek, fejüket mozgatják
    e.lookT -= dt; if (e.lookT < 0) { e.lookT = 2 + Math.random() * 5; e.look = (Math.random() - 0.5) * 0.9; e.nod = Math.random() < 0.3 ? 1 : 0; }
    if (dc < 80 || (e.skip = !e.skip)) {
      const g = e.v > 5.5 ? 'canter' : e.v > 2.7 ? 'trot' : e.v > 0.12 ? 'walk' : 'stand';
      h.update(dt * (dc < 80 ? 1 : 2), { gait: g, v: e.v, yawRate: 0, jumpT: -1, mode, headDown: 0, chew: false, nod: mode === 'care' ? e.nod * 0.4 : 0, liftLeg: -1, liftAmt: 0, lookYaw: mode === 'care' ? e.look : 0 });
      h.placeStirrups(null);
      if (dc < 45 && h.tack.bridle.visible && !inStall) restReins(e, R.lead === i);
    }
  }
}
function restReins(e, led) {
  const h = e.h;
  for (let k = 0; k < 2; k++) {
    const a = h.bitWorld(k, tmpV.clone());
    let b, sag = 0.12;
    if (led && k === 0) { b = rider.handWorld(1, new THREE.Vector3()); sag = 0.35; }
    else { const s = h.neckSmp[3]; b = h.neck.localToWorld(s.p.clone().addScaledVector(s.U, s.ry + 0.01).addScaledVector(s.S, (k === 0 ? 1 : -1) * 0.02)); }
    const pts = []; for (let q = 0; q <= 10; q++) { const t = q / 10, p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * sag; pts.push(p); }
    e.reins[k].update(pts);
  }
}
// lovak teste két körrel: a gyalogos és a lovagolt ló nem megy át rajtuk
const bodyC = [];
function horseBodies(skip) {
  bodyC.length = 0;
  const add = (x, z, yaw, sc = 1) => { const fx = Math.sin(yaw), fz = Math.cos(yaw); bodyC.push({ ax: x - fx * 0.7 * sc, az: z - fz * 0.7 * sc, bx: x + fx * 0.85 * sc, bz: z + fz * 0.85 * sc, x, z, r: 0.42 * sc }); };
  if (S) S.horses.forEach((d, i) => {
    if (i === skip || d.loc === 'stall') return;
    if (i === S.cur && (R.mode === 'ride' || R.mode === 'care' || R.mode === 'title')) return;
    if (d.loc === 'tie') add(TIE.x, TIE.z, Math.PI / 2); else if (d.loc === 'out') add(d.x, d.z, d.yaw);
  });
  for (const w of fauna.wild) if (w.h.root.visible) add(w.x, w.z, w.h.root.rotation.y, w.scale);
  return bodyC;
}
function pushFromHorses(p, r, skip) {
  let hit = false;
  for (const c of horseBodies(skip)) {
    if (Math.abs(p.x - c.x) > 3 || Math.abs(p.z - c.z) > 3) continue;
    // legközelebbi pont a ló testének szakaszán
    const sx = c.bx - c.ax, sz = c.bz - c.az, t = clamp(((p.x - c.ax) * sx + (p.z - c.az) * sz) / (sx * sx + sz * sz), 0, 1);
    const qx = c.ax + sx * t, qz = c.az + sz * t, dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz), m = r + c.r;
    if (d < m && d > 1e-4) { p.x = qx + dx / d * m; p.z = qz + dz / d * m; hit = true; }
  }
  return hit;
}
function nearestOwn(x, z, maxD = 2.8) {
  let best = -1, bd = maxD;
  S.horses.forEach((d, i) => { if (d.loc !== 'out' && d.loc !== 'tie') return; const hx = d.loc === 'tie' ? TIE.x : d.x, hz = d.loc === 'tie' ? TIE.z : d.z; const dd = Math.hypot(hx - x, hz - z); if (dd < bd) { bd = dd; best = i; } });
  return best;
}

function pickups(dt) {
  // aranypatkók (télen helyettük ajándékok)
  const X = xmasOn(), C = X ? props.gifts : props.horseshoes, got = X ? S.gifts : S.shoes;
  for (const it of C.items) {
    if (it.taken) continue;
    if (Math.abs(it.x - R.x) < 2.3 && Math.abs(it.z - R.z) < 2.3 && Math.hypot(it.x - R.x, it.z - R.z) < 2.3) {
      it.taken = true; got.push(it.id); addCoins(5); if (X) sound.bells(); else sound.coin();
      for (let i = 0; i < 18; i++) parts.star.emit(tmpV.set(it.x, it.y, it.z), (Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4, 1, 0.25, new THREE.Color(X ? (i % 2 ? '#ff6a5a' : '#ffe27a') : '#ffd54a'), -2, 0);
      const n = got.length, tot = C.items.length;
      if (n === tot) { addCoins(50); toast(X ? `Mind a ${tot} ajándék megvan! +50 érme 🎄` : `Mind a ${tot} aranypatkó megvan! +50 érme 🏆`, 'gold'); sound.success(); }
      else toast(X ? `Ajándék! +5 érme (${n}/${tot}) 🎁` : `Aranypatkó! +5 érme (${n}/${tot})`, 'gold');
      save();
    }
  }

  // virágok, alma, répa
  for (const f of props.flowers) {
    if (f.taken || Math.abs(f.x - R.x) > 2.6 || Math.abs(f.z - R.z) > 2.6) continue;
    if (Math.hypot(f.x - R.x, f.z - R.z) < 2.4) {
      f.taken = true; S.flowers.push(f.id); addCoins(3); sound.coin();
      const F = props.FLOWERS[f.sp], have = props.flowers.filter((q) => q.sp === f.sp && q.taken).length, all = props.flowers.filter((q) => q.sp === f.sp).length;
      for (let i = 0; i < 12; i++) parts.star.emit(tmpV.set(f.x, f.y + 0.8, f.z), (Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3, 0.9, 0.2, new THREE.Color(F.petal), -2, 0);
      toast(`${F.name} a gyűjteménybe! (${have}/${all}) +3 érme`, 'gold'); save();
    }
  }
  for (const a of [...props.apples, ...props.carrots]) {
    if (a.taken || Math.abs(a.x - R.x) > 2.2 || Math.abs(a.z - R.z) > 2.2) continue;
    if (Math.hypot(a.x - R.x, a.z - R.z) < 2.0) { a.taken = true; a.back = time + 150; S.inv[a.kind]++; sound.munch(); toast(a.kind === 'alma' ? `Felvettél egy almát! 🍎 (${S.inv.alma} db)` : `Kihúztál egy répát! 🥕 (${S.inv.repa} db)`, 'good'); }
  }
  landmarks(dt);
}
// felfedezések (kocsiból is)
function landmarks(dt) {
  R.lmT = (R.lmT || 0) - dt;
  if (R.lmT <= 0) {
    R.lmT = 0.5;
    for (const L of props.landmarks) if (!S.found.includes(L.key) && Math.hypot(L.x - R.x, L.z - R.z) < L.r) {
      S.found.push(L.key); addCoins(10); sound.success();
      toast(`Felfedezted: ${L.name}! +10 érme (${S.found.length}/${props.landmarks.length})`, 'gold'); save();
    }
  }

}

function dbg(t) { const l = R.log || (R.log = []); l.push(t); if (l.length > 60) l.shift(); }
function msgOnce(key, txt, cool = 4) { if ((R.msgCool[key] || -99) + cool < time) { R.msgCool[key] = time; toast(txt); } }
function dustColor(x, z) { return world.inArena(x, z) ? new THREE.Color('#cdb48a') : world.inYard(x, z) ? new THREE.Color('#a89c88') : new THREE.Color('#9b8263'); }
function surfaceAt(x, z) {
  if (WATER - world.heightAt(x, z) > 0.02 || world.creekDist(x, z) < 1.7 || Math.hypot(x - world.pool.x, z - world.pool.z) < 5.5) return 'water';
  if (world.canyonDist(x, z) < 9) return 'hard';
  if (world.inArena(x, z)) return 'sand'; if (world.inYard(x, z)) return 'hard';
  if (world.pathDist(x, z) < 1.8) return 'sand'; return 'grass';
}

// ---------- gondozás ----------
let hayMesh, bucket;
function careProps() {
  if (hayMesh) return;
  const hg = new THREE.Group();
  for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 + Math.random() * 0.08, 0), props.hayMat); s.position.set((Math.random() - 0.5) * 0.45, 0.1 + Math.random() * 0.08, (Math.random() - 0.5) * 0.45); s.scale.y = 0.55; s.castShadow = true; hg.add(s); }
  hayMesh = hg; hayMesh.visible = false; scene.add(hayMesh);
  const bg = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.3, 18, 1, true), new THREE.MeshStandardMaterial({ color: '#2f6fd0', roughness: 0.5, side: THREE.DoubleSide })); b.position.y = 0.15; b.castShadow = true; bg.add(b);
  const bot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 18), b.material); bot.rotation.x = -Math.PI / 2; bot.position.y = 0.01; bg.add(bot);
  const fill = new THREE.Mesh(new THREE.CircleGeometry(0.19, 18), new THREE.MeshStandardMaterial({ color: '#4a8fb0', roughness: 0.1 })); fill.rotation.x = -Math.PI / 2; fill.position.y = 0.24; bg.add(fill);
  bucket = { g: bg, fill, body: b }; bg.visible = false; scene.add(bg);
}

function enterCare() {
  if (R.course.active) endCourse(false);
  R.trl = null; if (rig) rig.v = 0;
  leaveHouse(); stopLead();
  for (const h of S.horses) if (h.loc === 'tie' || h.loc === 'ride') h.loc = h === S.horses[S.cur] ? 'tie' : 'stall';
  S.horses[S.cur].loc = 'tie';
  R.mode = 'care'; R.pose = null; placeHorseAtTie(); R.brush = false; R.careAct = null; R.drink = 0;
  cam.yaw = Math.PI + 0.35; cam.pitch = 0.22; cam.zoom = 1; cam.user = 9;
  cam.target.set(TIE.x, 1.25, TIE.z);
  $('hud').classList.add('hide'); $('care').classList.remove('hide'); $('title').classList.add('hide');
  input.jx = input.jy = input.m = 0;
  $('hname').textContent = S.name; $('careName').textContent = S.name;
  careProps(); setTab(curTab === 'horses' ? 'horses' : 'care'); updateCareStats();
  save();
}

function mount() {
  if (!S.tack.saddle || !S.tack.bridle) { toast('Előbb tedd fel a nyerget és a kantárt!', 'bad'); setTab('tack'); return; }
  if (R.careAct) return;
  if (S.tack.blanket) { S.tack.blanket = null; horse.setTack(S.tack); toast('A takarót levetted, indulhattok!'); }
  R.brush = false; $('careHint').classList.add('hide');
  R.x = TIE.x + 0.4; R.z = TIE.z + 2.6; R.yaw = 0.85; R.px = R.x; R.pz = R.z; R.v = 0;
  startRide();
  if (hayMesh) hayMesh.visible = false; if (bucket) bucket.g.visible = false;
  S.tut.done = true;
  if (!S.tut.ride) {
    S.tut.ride = true;
    setTimeout(() => modal(`<h2>Irányítás</h2><ul>
      <li><b>Jobb oldal:</b> húzd az ujjad arra, amerre menni szeretnél. Kicsit = <b>lépés</b>, félig = <b>ügetés</b>, teljesen = <b>vágta</b>.</li>
      <li><b>Galopp gomb:</b> tartsd nyomva a leggyorsabb vágtához (fárasztó).</li>
      <li><b>Ugrás gomb:</b> nyomd meg az akadály előtt, a ló a megfelelő helyen elrugaszkodik.</li>
      <li><b>Bal oldal és a kép többi része:</b> húzással körbenézhetsz. A <b>Galopp</b> és az <b>Ugrás</b> gomb bal oldalt van.</li>
      <li><b>Leszállás:</b> ha megállsz, alul megjelenik a <b>Leszállok</b> gomb. A ló ott marad és legel, bármikor visszaülhetsz.</li>
      <li>Gyűjtsd össze az <b>aranypatkókat</b>, és próbáld ki a <b>díjugrató pályát</b>: lovagolj át a zöld START kapun!</li></ul>
      <button class="big" data-close>Indulás!</button>`), 300);
  }
  sound.snort(); save();
}
// lóra ülés (bárhonnan): R a ló helyzetét veszi át
function startRide() {
  stopLead(); leaveHouse(); R.trl = null; if (rig) { rig.v = 0; rig.steer = 0; }
  const d = S.horses[S.cur];
  d.loc = 'ride'; R.mode = 'ride'; R.pose = null; R.jump.active = false; R.jump.queued = null; R.lift = 0; R.refuse = 0; R.drink = 0;
  horse = herd[S.cur].h; rider.setOutfit('ride'); R.skate = R.swim = R.dive = R.pier = false; R.fall = null; R.diveUI = false; document.body.classList.remove('dive'); rider.attach(horse);
  cam.yaw = R.yaw; cam.pitch = 0.26; cam.user = 9; cam.target.set(R.x, 1.9, R.z);
  $('care').classList.add('hide'); $('hud').classList.remove('hide'); $('hud').classList.remove('foot'); $('hud').classList.remove('drive'); $('title').classList.add('hide');
  $('hname').textContent = S.name;
}
function mountHorse(i) {
  const d = S.horses[i]; if (!d) return;
  if (!d.tack.saddle || !d.tack.bridle) { toast(`${d.name} nincs felnyergelve. Vezesd az istállóhoz, és ott nyergeld fel!`, 'bad'); return; }
  S.cur = i; horse = herd[i].h;
  if (d.loc === 'tie') { d.x = TIE.x; d.z = TIE.z; d.yaw = Math.PI / 2; }
  R.x = d.x; R.z = d.z; R.yaw = d.yaw; R.px = R.x; R.pz = R.z; R.v = 0; R.yawRate = 0;
  startRide(); sound.snort(); save();
}
function dismount() {
  if (R.mode !== 'ride') return;
  if (R.course.active) endCourse(false);
  const d = S.horses[S.cur]; d.loc = 'out'; d.x = R.x; d.z = R.z; d.yaw = R.yaw;
  const e = herd[S.cur]; e.v = 0;
  // a lovas a ló bal oldalára száll le
  const lx = -Math.cos(R.yaw), lz = Math.sin(R.yaw);
  goFoot(R.x + lx * 1.15, R.z + lz * 1.15, R.yaw);
  toast(`Leszálltál. ${d.name} itt marad és legel.`);
  save();
}
function goFoot(x = R.x, z = R.z, yaw = R.yaw) {
  rider.detach(walker); rider.setOutfit('ride'); rider.setHelmet(true); R.skate = R.swim = R.dive = R.pier = false; R.fall = null; R.diveUI = false; document.body.classList.remove('dive'); if (rig) { rig.v = 0; rig.steer = 0; }
  R.mode = 'foot'; R.pose = null; R.x = x; R.z = z; R.yaw = yaw; R.v = 0; R.px = x; R.pz = z; R.lift = 0; R.jump.active = false;
  const p = { x, z }; world.resolve(p, 0.3, 0); R.x = p.x; R.z = p.z;
  $('care').classList.add('hide'); $('hud').classList.remove('hide'); $('hud').classList.add('foot'); $('hud').classList.remove('drive'); $('title').classList.add('hide'); $('careHint').classList.add('hide');
  if (hayMesh) hayMesh.visible = false; if (bucket) bucket.g.visible = false;
  cam.user = 9;
}
// gondozásból gyalog: a ló kikötve marad
function walkFromCare() {
  if (R.careAct) return;
  R.brush = false;
  S.horses[S.cur].loc = 'tie';
  goFoot(TIE.x - 1.3, TIE.z + 1.6, 0.3);
  cam.yaw = 0.3; cam.pitch = 0.3;
}
function stopLead() { R.lead = -1; }
function toStall(i) {
  const d = S.horses[i]; if (!d) return;
  if (R.mode === 'ride' && i === S.cur) {
    const st = props.stalls[i]; d.loc = 'stall';
    goFoot(st.x + 1.2, st.z + 3.2, Math.PI);
  } else d.loc = 'stall';
  if (R.lead === i) stopLead();
  d.stats.water = Math.max(d.stats.water, 60); d.stats.food = Math.max(d.stats.food, 50);
  toast(`${d.name} a boxában pihen. 🐴`, 'good'); sound.nicker(); save();
}
// ló választása a kikötőhöz (gondozás)
function chooseHorse(i) {
  if (!S.horses[i] || R.careAct) return;
  const old = S.horses[S.cur]; if (old.loc === 'tie' || old.loc === 'ride') old.loc = 'stall';
  S.cur = i; horse = herd[i].h; S.horses[i].loc = 'tie';
  if (R.lead === i) stopLead();
  placeHorseAtTie(); horse.setDirt(dirtOf(S.stats.clean));
  $('hname').textContent = S.name; $('careName').textContent = S.name;
  sound.nicker(); renderPane(); updateCareStats(); save();
}
function addHorse(name, coat, blaze = true, socks = false) {
  if (S.horses.length >= MAX_HORSES) { toast('Az istállóban csak 6 ló fér el.'); return false; }
  S.horses.push(newHorseData(name, coat, { blaze, socks })); syncHerd(); save();
  toast(`${name} beköltözött a(z) ${S.horses.length}. boxba! 🎉`, 'gold'); sound.success();
  return true;
}

// ---------- ház ----------
function setIndoors(on) {
  if (on === (R.mode === 'house')) return;
  R.mode = on ? 'house' : 'foot'; house.setInside(on); rider.setHelmet(!on);
  if (!on) { standUp(true); house.setTV(false); }
  if (on) stopLead();
}
function enterHouse() {
  stopLead(); R.pose = null;
  const p = house.toWorld(house.doorIn.x, house.doorIn.z); R.x = p.x; R.z = p.z; R.yaw = Math.PI; R.v = 0;
  if (R.mode !== 'foot' && R.mode !== 'house') goFoot(p.x, p.z, Math.PI);
  setIndoors(true); cam.yaw = Math.PI; cam.pitch = 0.2; cam.user = 9; cam.target.set(R.x, house.floorY() + 1.45, R.z);
}
function exitHouse() {
  const p = house.toWorld(house.doorOut.x, house.doorOut.z); R.x = p.x; R.z = p.z; R.yaw = 0; R.v = 0;
  setIndoors(false); cam.yaw = 0; cam.pitch = 0.28; cam.user = 9;
}
function leaveHouse() { if (R.mode === 'house' || house.inside) { standUp(true); house.setInside(false); house.setTV(false); rider.setHelmet(true); } }
function sitOn(key) {
  const sp = house.spots[key]; if (!sp) return;
  const w = house.toWorld(sp.x, sp.z);
  R.pose = { kind: sp.kind, key, x: w.x, z: w.z, yaw: sp.yaw, y: sp.y || 0, t: 0 }; R.v = 0;
  cam.yaw = sp.yaw + (sp.kind === 'lie' ? Math.PI * 0.6 : Math.PI); cam.pitch = sp.kind === 'lie' ? 0.75 : 0.3; cam.user = 0;
  if (key === 'sofa') house.setTV(true);
  if (key === 'fridge') { R.pose = null; fridge(); }
  if (key === 'tub') sound.splash && sound.splash();
}
function standUp(silent) {
  if (!R.pose) return; const k = R.pose.key; R.pose = null; house.setTV(false);
  if (!silent && k) { const sp = house.spots[k]; const w = house.toWorld(sp.x, sp.z); R.x = w.x + Math.sin(sp.yaw) * 0.75; R.z = w.z + Math.cos(sp.yaw) * 0.75; if (k === 'bed') { R.x = w.x + 1.15; R.z = w.z + 0.3; } if (k === 'tub') { R.x = w.x - 0.4; R.z = w.z + 0.95; } }
}
function fridge() {
  if (S.fridgeDay === S.day) { toast('A hűtőben most nincs több alma. Holnap reggelre lesz!'); return; }
  S.fridgeDay = S.day; S.inv.alma += 2; S.inv.repa += 2; sound.munch();
  toast('A hűtőből: 2 alma 🍎 és 2 répa 🥕 a lovaknak!', 'good'); save();
}
function sleep() {
  fadeFlash(1.6);
  setTimeout(() => {
    S.day++; setTod(7.5, S.todAuto);
    for (const h of S.horses) if (h.loc === 'stall') { h.stats.food = Math.max(h.stats.food, 80); h.stats.water = Math.max(h.stats.water, 80); h.stats.mood = Math.min(100, h.stats.mood + 10); }
    R.energy = 100; toast('Jó reggelt! ☀️ A boxban álló lovak éjjel szénát és vizet kaptak.', 'gold'); save();
  }, 700);
}
function fadeFlash(dur = 0.8) { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = '1'; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = `opacity ${dur}s`; f.style.opacity = '0'; })); }
function setTod(h, auto) { S.tod = ((h % 24) + 24) % 24; if (auto !== undefined) S.todAuto = auto; }
function setSeason(k) { S.season = k; applySeason(k); save(); }
// télen karácsony: díszek, fenyőfa, harisnyák, tűz a kandallóban, patkók helyett ajándékok
function applySeason(k) {
  env.setSeason(k);
  const x = k === 'tel';
  props.setXmas(x); house.setXmas(x, x || k === 'osz'); beach.setSeason(k);
  document.querySelectorAll('.ico-shoe').forEach((e) => (e.innerHTML = x ? ICON.gift : ICON.shoe));
  hudT = 0;
}
const xmasOn = () => !!S && S.season === 'tel';

const ACTIONS = [
  { id: 'brush', ico: ICON.brush, name: 'Csutakolás', sub: 'húzd a lovon' },
  { id: 'hoof', ico: ICON.hoof, name: 'Patakaparás', sub: '' },
  { id: 'hay', ico: '🌾', name: 'Széna', sub: 'ingyen' },
  { id: 'water', ico: '💧', name: 'Víz', sub: 'ingyen' },
  { id: 'oats', ico: '🥣', name: 'Zab', sub: '3 érme', cost: 3 },
  { id: 'apple', ico: '🍎', name: 'Alma', sub: '1 érme', cost: 1, inv: 'alma' },
  { id: 'carrot', ico: '🥕', name: 'Répa', sub: '1 érme', cost: 1, inv: 'repa' },
  { id: 'pet', ico: '❤️', name: 'Simogatás', sub: 'koppints rá' },
];
let curTab = 'care';
function setTab(t) {
  curTab = t;
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  renderPane();
}
function chip(label, on, attrs, color) {
  return `<button class="chip ${color && !label ? 'sw' : ''} ${on ? 'on' : ''}" ${attrs}>${color ? `<span class="dot" style="background:${color}"></span>` : ''}${label || ''}</button>`;
}
function renderPane() {
  const P = $('carePane'); let h = '';
  if (curTab === 'care') {
    if (!S.tut.done) {
      const t = S.tut; const it = (ok, txt) => `<div class="${ok ? 'ok' : ''}">${ok ? '✅' : '⬜'} ${txt}</div>`;
      h += `<div id="tut" class="panel" style="margin-bottom:8px;box-shadow:none;background:#fff6e6"><h5>Első lépések</h5>
        ${it(t.fed, 'Adj neki szénát')}${it(t.water, 'Adj neki vizet')}${it(t.brush, 'Csutakold tisztára (✨ 80% fölé)')}${it(S.tack.saddle && S.tack.bridle, 'Nyergeld fel (Felszerelés fül)')}</div>`;
    }
    h += '<div class="agrid">' + ACTIONS.map((a) => `<button class="act ${a.id === 'brush' && R.brush ? 'on' : ''}" data-act="${a.id}" ${R.careAct || (a.cost && S.coins < a.cost && !(a.inv && S.inv[a.inv] > 0)) ? 'disabled' : ''}><i>${a.ico}</i>${a.name}<small>${a.inv && S.inv[a.inv] > 0 ? S.inv[a.inv] + ' db' : a.sub}</small></button>`).join('') + '</div>';
  } else if (curTab === 'tack') {
    const T = S.tack;
    const sec = (title, key, opts) => `<div class="opt"><h4>${title}</h4><div class="chips">${opts}</div></div>`;
    const leather = (key) => chip('Nincs', !T[key], `data-tack="${key}" data-v=""`) + Object.entries(SADDLES).map(([k, c]) => chip({ barna: 'Barna', fekete: 'Fekete', konyak: 'Konyak' }[k], T[key] === k, `data-tack="${key}" data-v="${k}"`, c)).join('');
    const pal = (key) => chip('Nincs', !T[key], `data-tack="${key}" data-v=""`) + Object.entries(PALETTE).map(([k, p]) => chip('', T[key] === k, `data-tack="${key}" data-v="${k}" aria-label="${p.name}"`, p.c)).join('');
    h += sec('Nyereg', 'saddle', leather('saddle')) + sec('Kantár', 'bridle', leather('bridle')) + sec('Nyeregalátét', 'pad', pal('pad')) + sec('Fásli (lábvédő)', 'wraps', pal('wraps')) + sec('Takaró (csak az istállóban)', 'blanket', pal('blanket'));
  } else if (curTab === 'horses') {
    if (R.nh) {
      const N = R.nh;
      h += `<div class="opt"><h4>Új ló neve</h4><input class="namein" id="nhName" maxlength="16" value="${esc(N.name)}"></div>`;
      h += `<div class="opt"><h4>Szőrszín</h4><div class="chips">${Object.entries(COATS).map(([k, c]) => chip(c.name, N.coat === k, `data-nhc="${k}"`, c.patch ? `linear-gradient(135deg,${c.base} 50%,${c.patch} 50%)` : c.base)).join('')}</div></div>`;
      h += `<div class="opt"><h4>Jegyek</h4><div class="chips">${chip('Hóka a homlokán', N.blaze, 'data-nhf="blaze"')}${chip('Fehér zokni', N.socks, 'data-nhf="socks"')}</div></div>`;
      h += `<div style="display:flex;gap:8px"><button class="big alt" data-nhok style="flex:2">✔️ Beköltözik</button><button class="big ghost" data-nhcancel style="flex:1">Mégse</button></div>`;
    } else {
      const loc = (d, i) => d.loc === 'stall' ? `${i + 1}. boksz` : d.loc === 'tie' ? 'A kikötőnél' : d.loc === 'out' ? `Kint legel (${Math.round(Math.hypot(d.x - TIE.x, d.z - TIE.z))} m)` : d.loc === 'trailer' ? '🚙 A lószállítóban' : 'Nyeregben';
      const bar = (v) => `<b><s style="width:${v.toFixed(0)}%;${v < 25 ? 'background:#e0533d' : ''}"></s></b>`;
      h += '<div class="hlist">' + S.horses.map((d, i) => {
        const c = COATS[d.coat] || COATS.pej, sw = c.patch ? `linear-gradient(135deg,${c.base} 50%,${c.patch} 50%)` : c.base;
        return `<div class="hrow ${i === S.cur ? 'on' : ''}"><span class="hdot" style="background:${sw}"></span><div class="hinfo"><b>${esc(d.name)}</b><small>${loc(d, i)}</small><div class="hbars">${['food', 'water', 'clean', 'mood'].map((k) => bar(d.stats[k])).join('')}</div></div>${i === S.cur ? '<span class="here">Itt van</span>' : `<button class="chip" data-pick="${i}">Kihozom</button>`}</div>`;
      }).join('') + '</div>';
      h += S.horses.length < MAX_HORSES ? `<button class="big alt" data-newh>＋ Új ló (${S.horses.length}/${MAX_HORSES})</button>` : '<p style="text-align:center;font-weight:700;color:#777">Mind a 6 boksz foglalt.</p>';
    }
  } else {
    h += `<div class="opt"><h4>A lovad neve</h4><input class="namein" id="nameIn" maxlength="16" value="${esc(S.name)}"></div>`;
    h += `<div class="opt"><h4>Szőrszín</h4><div class="chips">${Object.entries(COATS).map(([k, c]) => chip(c.name, S.coat === k, `data-coat="${k}"`, c.patch ? `linear-gradient(135deg,${c.base} 50%,${c.patch} 50%)` : c.base)).join('')}</div></div>`;
    h += `<div class="opt"><h4>Jegyek</h4><div class="chips">${chip('Hóka a homlokán', S.blaze, 'data-flag="blaze"')}${chip('Fehér zokni', S.socks, 'data-flag="socks"')}</div></div>`;
    const jc = ['#1f2f5c', '#2f63d6', '#d23a33', '#8a55d0', '#f27aaa', '#2e9a58', '#21b3ae', '#222222', '#f4f2ec'];
    h += `<div class="opt"><h4>Lovas kabátja</h4><div class="chips">${jc.map((c) => chip('', S.rider.jacket === c, `data-rider="jacket" data-v="${c}"`, c)).join('')}</div></div>`;
    h += `<div class="opt"><h4>Lovas sisakja</h4><div class="chips">${['#1d1d22', '#1f2f5c', '#f4f2ec', '#f27aaa', '#8a55d0', '#d23a33', '#c9a13a'].map((c) => chip('', S.rider.helmet === c, `data-rider="helmet" data-v="${c}"`, c)).join('')}</div></div>`;
    h += `<div class="opt"><h4>Lovas haja</h4><div class="chips">${Object.entries(HAIR).map(([k, c]) => chip({ barna: 'Barna', szoke: 'Szőke', fekete: 'Fekete', voros: 'Vörös' }[k], S.rider.hair === k, `data-rider="hair" data-v="${k}"`, c)).join('')}</div></div>`;
  }
  P.innerHTML = h;
  const ni = $('nameIn'); if (ni) ni.addEventListener('input', () => { S.name = ni.value.trim() || 'Csillag'; $('hname').textContent = S.name; $('careName').textContent = S.name; props.setPlate(S.cur, S.name); save(); });
  const nn = $('nhName'); if (nn) nn.addEventListener('input', () => { R.nh.name = nn.value.trim(); });
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function careClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  sound.init();
  if (b.dataset.act) return doAction(b.dataset.act);
  if (b.dataset.tack !== undefined) {
    const k = b.dataset.tack, v = b.dataset.v || null; S.tack[k] = v; horse.setTack(S.tack);
    if (S.tack.saddle && S.tack.bridle) S.tut.tack = true;
    sound.tone({ f: 660, dur: 0.08, vol: 0.1, type: 'triangle' }); renderPane(); save(); return;
  }
  if (b.dataset.coat) { S.coat = b.dataset.coat; horseLook(S.cur); renderPane(); save(); return; }
  if (b.dataset.flag) { S[b.dataset.flag] = !S[b.dataset.flag]; horseLook(S.cur); renderPane(); save(); return; }
  if (b.dataset.pick !== undefined) { chooseHorse(+b.dataset.pick); return; }
  if (b.dataset.newh !== undefined) { const names = ['Villám', 'Hópihe', 'Szellő', 'Bogár', 'Csoki', 'Mazsola', 'Pötty', 'Zserbó', 'Fecske', 'Mókus']; R.nh = { name: names.find((n) => !S.horses.some((d) => d.name === n)) || 'Paci', coat: ['sarga', 'szurke', 'fekete', 'palomino', 'tarka', 'almas'][S.horses.length % 6], blaze: Math.random() < 0.5, socks: Math.random() < 0.4 }; renderPane(); return; }
  if (b.dataset.nhc) { R.nh.coat = b.dataset.nhc; renderPane(); return; }
  if (b.dataset.nhf) { R.nh[b.dataset.nhf] = !R.nh[b.dataset.nhf]; renderPane(); return; }
  if (b.dataset.nhcancel !== undefined) { R.nh = null; renderPane(); return; }
  if (b.dataset.nhok !== undefined) { const N = R.nh; R.nh = null; if (addHorse(N.name || 'Paci', N.coat, N.blaze, N.socks)) chooseHorse(S.horses.length - 1); renderPane(); return; }
  if (b.dataset.rider) { S.rider[b.dataset.rider] = b.dataset.v; rider.setLook(S.rider); renderPane(); save(); }
}

function doAction(id) {
  const a = ACTIONS.find((x) => x.id === id);
  if (R.careAct && id !== 'brush') return;
  if (a.inv && S.inv[a.inv] > 0) S.inv[a.inv]--;
  else if (a.cost) { if (S.coins < a.cost) { toast('Nincs elég érméd. Gyűjts aranypatkót vagy ugorj!'); return; } addCoins(-a.cost); }
  if (id === 'brush') { R.brush = !R.brush; $('careHint').textContent = 'Húzd az ujjad a lovon a csutakoláshoz!'; $('careHint').classList.toggle('hide', !R.brush); renderPane(); return; }
  if (id === 'pet') { toast('Koppints a lovadra a simogatáshoz! ❤️'); return; }
  R.brush = false; $('careHint').classList.add('hide');
  const head = new THREE.Vector3(TIE.x + 1.55, groundY(TIE.x + 1.55, TIE.z), TIE.z);
  const durs = { hoof: 4.6, hay: 5, water: 4, oats: 4, apple: 2.2, carrot: 2.2 };
  R.careAct = { id, t: 0, dur: durs[id] };
  if (id === 'hay') { hayMesh.position.copy(head); hayMesh.scale.setScalar(1); hayMesh.visible = true; }
  if (id === 'water' || id === 'oats') {
    bucket.g.position.copy(head); bucket.g.visible = true; bucket.fill.position.y = 0.24;
    bucket.fill.material.color.set(id === 'water' ? '#4a8fb0' : '#d8b26a'); bucket.body.material.color.set(id === 'water' ? '#2f6fd0' : '#c9453a');
  }
  if (id === 'apple' || id === 'carrot') sound.munch();
  renderPane();
}

function careUpdate(dt) {
  const hs = { mode: R.mode === 'title' ? 'ride' : 'care', headDown: 0, chew: false, nod: 0, liftLeg: -1, liftAmt: 0, lookYaw: 0 };
  if (!S) return hs;
  const st = S.stats; const a = R.careAct;
  if (a) {
    a.t += dt; const p = a.t / a.dur;
    if (a.id === 'hay') { hs.headDown = p < 0.92 ? 1 : 0; hs.chew = true; st.food = Math.min(100, st.food + dt * 8); hayMesh.scale.setScalar(Math.max(0.2, 1 - p * 0.8)); if (Math.random() < dt * 2) sound.munch(); }
    if (a.id === 'water') { hs.headDown = p < 0.9 ? 1 : 0; st.water = Math.min(100, st.water + dt * 13); bucket.fill.position.y = 0.24 - p * 0.18; }
    if (a.id === 'oats') { hs.headDown = p < 0.9 ? 1 : 0; hs.chew = true; st.food = Math.min(100, st.food + dt * 7); st.mood = Math.min(100, st.mood + dt * 1.5); bucket.fill.position.y = 0.24 - p * 0.18; if (Math.random() < dt * 2) sound.munch(); }
    if (a.id === 'apple' || a.id === 'carrot') { hs.chew = true; hs.nod = 0.6; st.mood = Math.min(100, st.mood + dt * 6); st.food = Math.min(100, st.food + dt * 1.5); if (Math.random() < dt * 5) heartsAt(headWorld()); }
    if (a.id === 'hoof') {
      const seg = 1.15, i = Math.floor(a.t / seg), f = (a.t % seg) / seg;
      if (i < 4) { hs.liftLeg = i; hs.liftAmt = Math.sin(Math.PI * clamp(f * 1.15, 0, 1)); if (f > 0.4 && f < 0.6 && Math.random() < dt * 25) { horse.legs[i].hoof.getWorldPosition(tmpV); parts.dust.emit(tmpV, (Math.random() - 0.5), 0.5, (Math.random() - 0.5), 0.8, 0.12, new THREE.Color('#5e4630'), -4, 0); } }
    }
    if (a.t >= a.dur) {
      if (a.id === 'hay') { hayMesh.visible = false; S.tut.fed = true; toast('Megette a szénát! 🌾', 'good'); }
      if (a.id === 'water') { bucket.g.visible = false; S.tut.water = true; toast('Jóllakott vízzel! 💧', 'good'); }
      if (a.id === 'oats') { bucket.g.visible = false; S.tut.fed = true; toast('Nyamm, zab! 🥣', 'good'); }
      if (a.id === 'apple' || a.id === 'carrot') { toast(a.id === 'apple' ? 'Imádta az almát! 🍎' : 'Ropi-ropi, répa! 🥕', 'good'); sound.nicker(); }
      if (a.id === 'hoof') { st.clean = Math.min(100, st.clean + 10); st.mood = Math.min(100, st.mood + 3); toast('A paták tiszták!', 'good'); }
      R.careAct = null; renderPane(); save();
    }
  }
  // fej a kamera felé
  const toCam = Math.atan2(camera.position.x - R.x, camera.position.z - R.z);
  hs.lookYaw = R.mode === 'care' && !a ? clamp(wrapAngle(toCam - R.yaw) * 0.35, -0.45, 0.45) : 0;
  return hs;
}
const headWorld = () => horse.head.localToWorld(tmpV2.set(0, -0.2, 0.25));
function heartsAt(p) { parts.heart.emit(p, (Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6, 1.4, 0.18, new THREE.Color('#ff5a8a'), -0.1, 0.4); }

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); ray.layers.enable(PART_LAYER);
function hitHorse(x, y) {
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const h = ray.intersectObjects(horse.meshes, false); return h[0] || null;
}
let brushSnd = 0;
function showBrush(x, y) { const b = $('brushCur'); b.classList.remove('hide'); b.style.left = x + 'px'; b.style.top = y + 'px'; }
function brushAt(x, y, d) {
  showBrush(x, y);
  const h = hitHorse(x, y); if (!h) return;
  const st = S.stats; const before = st.clean;
  st.clean = Math.min(100, st.clean + d * 0.03); st.mood = Math.min(100, st.mood + d * 0.004);
  horse.setDirt(dirtOf(st.clean));
  if (Math.random() < 0.5) parts.dust.emit(h.point, (Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 0.6, 0.9, 0.12, st.clean > 80 ? new THREE.Color('#fff2b0') : new THREE.Color('#8a7356'), -0.3, 1.5);
  if (st.clean > 80 && Math.random() < 0.15) parts.star.emit(h.point, 0, 0.4, 0, 0.7, 0.15, new THREE.Color('#fff3c4'), 0, 0);
  if (time - brushSnd > 0.13) { brushSnd = time; sound.brush(); }
  if (before < 80 && st.clean >= 80) { S.tut.brush = true; toast(`${S.name} ragyog! ✨`, 'good'); renderPane(); horse.happyT = 2; }
  if (before < 100 && st.clean >= 100) { R.brush = false; $('careHint').classList.add('hide'); $('brushCur').classList.add('hide'); renderPane(); }
}
function pet(p) {
  if (time - R.lastPet < 0.5) return; R.lastPet = time;
  for (let i = 0; i < 4; i++) heartsAt(p);
  S.stats.mood = Math.min(100, S.stats.mood + 4); sound.nicker(); horse.happyT = 1.5;
}

// ---------- UI ----------
function setupUI() {
  $('carePane').addEventListener('click', careClick);
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { sound.init(); setTab(b.dataset.tab); }));
  $('btnMount').addEventListener('click', () => { sound.init(); mount(); });
  $('btnWalk').addEventListener('click', () => { sound.init(); walkFromCare(); });
  $('btnMenu').addEventListener('click', openMenu);
  $('cstop').addEventListener('click', () => { endCourse(false); toast('Kör megszakítva.'); });
  $('mini').addEventListener('click', openBigMap);
  $('bigmap').addEventListener('click', () => $('bigmap').classList.add('hide'));
  $('modal').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (e.target.id === 'modal') return closeModal();
    if (!b) return; if (b.dataset.close !== undefined) return closeModal();
    const a = b.dataset.m;
    if (a === 'stable') { closeModal(); enterCare(); }
    if (a === 'beach') { closeModal(); if (R.mode === 'ride') dismount(); leaveHouse(); const sp = beach.spawn; goFoot(sp.x, sp.z, sp.yaw); cam.yaw = sp.yaw; cam.pitch = 0.2; }
    if (a === 'home') { closeModal(); if (R.mode === 'ride') dismount(); leaveHouse(); const p = house.toWorld(house.doorOut.x, house.doorOut.z + 1.2); goFoot(p.x, p.z, Math.PI); cam.yaw = Math.PI; }
    if (a === 'tod') { const i = (TOD_PRESETS.findIndex((t) => t.k === todKey()) + 1) % TOD_PRESETS.length, t = TOD_PRESETS[i]; if (t.auto) S.todAuto = true; else setTod(presetHour(t.k, S.season), false); save(); openMenu(); }
    if (a === 'season') { const ks = Object.keys(SEASONS); setSeason(ks[(ks.indexOf(S.season) + 1) % ks.length]); openMenu(); }
    if (a === 'arena' || a === 'terep') { closeModal(); if (R.mode !== 'ride') { if (!S.tack.saddle || !S.tack.bridle) { toast('Előbb nyergeld fel a lovat!'); return; } mount(); } const g = props.courses[a === 'arena' ? 0 : 1].start; placeHorse(g.x - g.f.x * 6, g.z - g.f.y * 6, g.yaw); cam.yaw = R.yaw; toast('Lovagolj át a zöld START kapun!'); }
    if (a === 'truck') { closeModal(); if (R.mode !== 'drive') { R.trl = null; rig.place(PARK.x, PARK.z, PARK.yaw); save(); toast('A kocsi és a lószállító újra az istálló mellett áll. 🚙', 'good'); } }
    if (a === 'coll') collectionModal();
    if (a === 'map') { closeModal(); openBigMap(); }
    if (a === 'sound') { S.sound = !S.sound; sound.setOn(S.sound); save(); openMenu(); }
    if (a === 'q') { const o = ['gyors', 'normal', 'szep']; S.quality = o[(o.indexOf(S.quality) + 1) % 3]; applyQuality(S.quality); save(); openMenu(); }
    if (a === 'help') helpModal();
    if (a === 'title') { closeModal(); save(); showTitle(); }
  });
}
function modal(html) { $('modalBox').innerHTML = html; $('modal').classList.remove('hide'); R.paused = true; }
function closeModal() { $('modal').classList.add('hide'); R.paused = false; }
function openMenu() {
  const qn = { gyors: 'Gyors', normal: 'Normál', szep: 'Szép' }[S.quality] || 'Normál';
  modal(`<h2>Menü</h2>
    <button class="big" data-close>▶️ Folytatás</button>
    <button class="big alt" data-m="stable">🐴 Az istállóhoz (gondozás)</button>
    <button class="big alt" data-m="home">🏡 Haza, a házhoz</button>
    <button class="big alt" data-m="beach">${S.season === 'tel' ? '⛸️ A befagyott tóhoz' : '🏖️ Strand és tó'}</button>
    <button class="big alt" data-m="arena">🏁 Díjugrató pálya</button>
    <button class="big alt" data-m="terep">🌳 Terepugrató pálya</button>
    ${R.mode !== 'drive' && Math.hypot(rig.x - PARK.x, rig.z - PARK.z) > 25 ? '<button class="big alt" data-m="truck">🚙 A kocsi vissza az istálló mellé</button>' : ''}
    <button class="big ghost" data-m="coll">📒 Gyűjtemény</button>
    <button class="big ghost" data-m="map">🗺️ Térkép</button>
    <div style="display:flex;gap:8px"><button class="big ghost" data-m="tod" style="flex:1">${TOD_PRESETS.find((t) => t.k === todKey()).ico} ${TOD_PRESETS.find((t) => t.k === todKey()).name}</button><button class="big ghost" data-m="season" style="flex:1">${SEASONS[S.season].ico} ${SEASONS[S.season].name}</button></div>
    <button class="big ghost" data-m="sound">${S.sound ? '🔊 Hang: be' : '🔇 Hang: ki'}</button>
    <button class="big ghost" data-m="q">⚙️ Grafika: ${qn}</button>
    <button class="big ghost" data-m="help">❓ Súgó</button>
    <button class="big ghost" data-m="title">🚪 Címlap</button>
    ${props.courses.map((c) => S.best[c.key] ? `<p style="text-align:center;margin:8px 0 0">🏆 ${c.name}: ${S.best[c.key].faults} hibapont, ${S.best[c.key].time.toFixed(1)} mp</p>` : '').join('')}`);
}
function todKey() { if (S.todAuto) return 'auto'; let best = TOD_PRESETS[0], bd = 99; for (const t of TOD_PRESETS) if (!t.auto) { const dd = Math.abs(((S.tod - presetHour(t.k, S.season) + 36) % 24) - 12); if (dd < bd) { bd = dd; best = t; } } return best.k; }
function helpModal() {
  modal(`<h2>Súgó</h2><ul>
    <li><b>Mozgás:</b> jobb oldalon húzd az ujjad. Kicsit = lépés, félig = ügetés, teljesen = vágta. A <b>Galopp</b> gombot tartsd nyomva a leggyorsabb tempóhoz.</li>
    <li><b>Ugrás:</b> ügetésben vagy vágtában, az akadály előtt nyomd meg. Ha korán nyomod, a ló kivárja a jó elugrási pontot. Ha túl későn, leverheti a rudat.</li>
    <li><b>Kamera:</b> a kép többi részén húzással körbenézel. A Galopp és az Ugrás gomb bal oldalt van.</li>
    <li><b>Energia:</b> a galopp fáraszt. Lépésben vagy állva visszatölt. Jóllakott, itatott ló tovább bírja.</li>
    <li><b>Gondozás:</b> az istállónál etesd, itasd, csutakold. Útközben megállva legel, a tóba besétálva ihat.</li>
    <li><b>Díjugratás:</b> az aréna zöld START kapuján át indul az idő. Ugord át sorban az 1–8. akadályt, majd menj át a piros CÉL kapun. Leverés vagy megtorpanás 4 hibapont.</li>
    <li><b>Aranypatkók:</b> 40 darab van elrejtve a völgyben. A térképen sárga pöttyök jelzik.</li>
    <li><b>Több ló:</b> az istállóban 6 boksz van. A gondozásnál a <b>Lovak</b> fülön új lovat hozhatsz, vagy kihozhatod a többit.</li>
    <li><b>Le- és felszállás:</b> megállva a <b>Leszállok</b> gombbal szállhatsz le, a ló ott marad és legel. Mellette állva felszállhatsz, vezetheted, az istállónál beállíthatod a boxába.</li>
    <li><b>Vadlovak:</b> ha lépésben, lassan közelítesz hozzájuk, óvatosan követni kezdenek, és akár az istállóig is elkísérnek. Ha ügetni kezdesz, sokáig állsz, vagy eltávolodsz, visszamennek a rétjükre.</li>
    <li><b>Kocsi és lószállító:</b> az istálló mellett áll. Vezesd a lovat a lószállító mögé, és tedd be. Utána ülj be a kocsiba, és vezess. Ha megálltál, szállj ki, és a lószállító mögött állva vedd ki a lovat.</li>
    <li><b>Ház:</b> gyalog besétálhatsz az istálló melletti ház ajtaján. Leülhetsz a kanapéra, megfürödhetsz, lefekhetsz az ágyba, és reggelig alhatsz.</li>
    <li><b>Napszak, évszak:</b> a menüben váltható.</li></ul>
    <button class="big" data-close>Értem</button>`);
}

function showTitle() {
  leaveHouse(); stopLead();
  if (S && (S.horses[S.cur].loc === 'ride' || S.horses[S.cur].loc === 'tie')) S.horses[S.cur].loc = 'stall';
  if (S && (S.horses[S.cur].loc === 'out' || S.horses[S.cur].loc === 'trailer')) { const i = S.horses.findIndex((d) => d.loc === 'stall'); if (i >= 0) S.cur = i; }
  if (rig) { rig.v = 0; rig.steer = 0; }
  if (R.trl) { const d = S && S.horses[R.trl.i]; if (d && R.trl.dir < 0) { d.loc = 'trailer'; } R.trl = null; }
  if (S) horse = herd[S.cur].h;
  R.mode = 'title'; R.pose = null; placeHorse(TITLE_SPOT.x, TITLE_SPOT.z, TITLE_SPOT.yaw);
  $('hud').classList.add('hide'); $('care').classList.add('hide'); $('careHint').classList.add('hide');
  rider.root.visible = false;
  cam.yaw = TITLE_SPOT.yaw + 2.4; cam.pitch = 0.1; cam.zoom = 1;
  const box = $('titleBox');
  const has = !!S;
  box.innerHTML = `<div class="logo">Vágtavölgy</div><p>Lovas kaland a saját lovaddal</p>${seasonOfDate() === 'tel' ? '<p style="color:#c8261f;font-weight:700">🎄 Boldog karácsonyt! Gyűjtsd össze az ajándékokat! 🎁</p>' : ''}${justUpdated ? '<p style="color:#2e8a4e">✨ Frissítve a legújabb változatra!</p>' : ''}
    ${has ? `<button class="big" id="tContinue">Folytatás – ${S.horses.map((d) => esc(d.name)).join(', ')}</button><button class="big ghost" id="tNew">Új játék</button>` : newHorseForm()}`;
  $('title').classList.remove('hide');
  if (has) {
    $('tContinue').onclick = () => { sound.init(); sound.setOn(S.sound); applyLook(); applySeason(S.season); enterCare(); };
    $('tNew').onclick = () => { box.innerHTML = `<div class="logo">Vágtavölgy</div><p style="color:#b5452e">Az új játék törli a mostani mentést (${S.horses.length} ló, ${S.coins} érme).</p>${newHorseForm()}<button class="big ghost" id="tBack">Vissza</button>`; bindNew(); $('tBack').onclick = showTitle; };
  } else bindNew();
}
function newHorseForm() {
  return `<label class="l">Mi legyen a lovad neve?</label><input class="namein" id="tName" maxlength="16" value="Csillag">
    <label class="l">Milyen színű legyen?</label><div class="chips" id="tCoats" style="justify-content:center">${Object.entries(COATS).map(([k, c], i) => chip(c.name, i === 0, `data-c="${k}"`, c.patch ? `linear-gradient(135deg,${c.base} 50%,${c.patch} 50%)` : c.base)).join('')}</div>
    <button class="big" id="tStart">Irány az istálló!</button>`;
}
let newCoat = 'pej';
function bindNew() {
  newCoat = 'pej';
  $('tCoats').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; newCoat = b.dataset.c; document.querySelectorAll('#tCoats .chip').forEach((c) => c.classList.toggle('on', c === b)); horse.setCoat(newCoat, { blaze: true }); };
  $('tStart').onclick = () => { sound.init(); startNew($('tName').value.trim() || 'Csillag', newCoat); };
}
function startNew(name, coat) {
  S = linkCur(DEFAULT()); S.horses[0].name = name; S.horses[0].coat = coat; R.energy = 100;
  props.horseshoes.items.forEach((it) => (it.taken = false)); props.gifts.items.forEach((it) => (it.taken = false));
  syncHerd(); horse = herd[0].h; applySeason(S.season);
  applyLook(); save(); enterCare();
}

function openBigMap() {
  const c = $('bigc'), ctx = c.getContext('2d'), W = c.width;
  ctx.drawImage(mapCanvas, 0, 0, W, W);
  const k = W / SIZE, toS = (x, z) => [(x + HALF) * k, (z + HALF) * k];
  ctx.strokeStyle = 'rgba(120,85,50,.0)';
  for (const it of (xmasOn() ? props.gifts : props.horseshoes).items) if (!it.taken) { const [x, y] = toS(it.x, it.z); ctx.fillStyle = xmasOn() ? '#e0453c' : '#ffd23a'; ctx.strokeStyle = xmasOn() ? '#fff2c0' : '#7a5200'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill(); ctx.stroke(); }
  const label = (txt, x, z) => { const [sx, sy] = toS(x, z); ctx.font = 'bold 27px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.strokeText(txt, sx, sy); ctx.fillStyle = '#2a2733'; ctx.fillText(txt, sx, sy); };
  label('🏠 Istálló', STABLE.x, STABLE.z - 10); label('🏁 Aréna', ARENA.x, ARENA.z - ARENA.hd - 6); label(S.season === 'tel' ? '⛸️ Tó (jég)' : '🏊 Tó', LAKE.x, LAKE.z - 6); label('🏖️ Strand', beach.center.x + 14, beach.center.z + 16);
  for (const L of props.landmarks) if (!['to'].includes(L.key)) label((S.found.includes(L.key) ? '' : '❔ ') + L.name, L.x, L.z + (L.key === 'vizeses' ? 14 : L.key === 'vadlovak' ? -38 : 0));
  { const hp = fauna.herdPos(), [hx, hy] = toS(hp.x, hp.z); ctx.font = '46px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🐴', hx, hy); ctx.textBaseline = 'alphabetic'; }
  S.horses.forEach((d, i) => { if (d.loc !== 'out' || (R.mode === 'ride' && i === S.cur)) return; const [x, y] = toS(d.x, d.z), c = COATS[d.coat] || COATS.pej; ctx.fillStyle = c.base; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 11, 0, TAU); ctx.fill(); ctx.stroke(); label(d.name, d.x, d.z - 14); });
  label('🏡 Ház', HOUSE.x + 6, HOUSE.z + 16);
  { const c = rig.center(), [x, y] = toS(c.x, c.z); ctx.font = '40px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🚙', x, y); ctx.textBaseline = 'alphabetic'; }
  const [px, py] = toS(R.x, R.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(Math.cos(R.yaw), Math.sin(R.yaw)));
  ctx.fillStyle = '#e8402a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, 10); ctx.lineTo(-5, 0); ctx.lineTo(-10, -10); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  $('bigmap').classList.remove('hide');
}

function drawMini() {
  const c = $('mini'), ctx = c.getContext('2d'), W = c.width;
  ctx.save(); ctx.clearRect(0, 0, W, W); ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2, 0, TAU); ctx.clip();
  const view = 190, sc = mapCanvas.width / SIZE, k = W / view;
  ctx.fillStyle = '#626d43'; ctx.fillRect(0, 0, W, W); // a völgyön túl is rét
  ctx.drawImage(mapCanvas, (R.x + HALF) * sc - view / 2 * sc, (R.z + HALF) * sc - view / 2 * sc, view * sc, view * sc, 0, 0, W, W);
  const toS = (x, z) => [W / 2 + (x - R.x) * k, W / 2 + (z - R.z) * k];
  const edge = (x, z, col, r) => { let [sx, sy] = toS(x, z); const dx = sx - W / 2, dy = sy - W / 2, d = Math.hypot(dx, dy); if (d > W / 2 - 10) { sx = W / 2 + dx / d * (W / 2 - 10); sy = W / 2 + dy / d * (W / 2 - 10); } ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); };
  for (const it of (xmasOn() ? props.gifts : props.horseshoes).items) if (!it.taken && Math.abs(it.x - R.x) < view * 0.6 && Math.abs(it.z - R.z) < view * 0.6) { const [x, y] = toS(it.x, it.z); ctx.fillStyle = xmasOn() ? '#e0453c' : '#ffd23a'; ctx.strokeStyle = xmasOn() ? '#fff2c0' : '#7a5200'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.fill(); ctx.stroke(); }
  for (const w of fauna.wild) if (Math.abs(w.x - R.x) < view * 0.5 && Math.abs(w.z - R.z) < view * 0.5) { const [x, y] = toS(w.x, w.z); ctx.fillStyle = '#6b3f1f'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, w.scale < 0.8 ? 3 : 4.5, 0, TAU); ctx.fill(); ctx.stroke(); }
  S.horses.forEach((d, i) => { if (d.loc !== 'out' || (R.mode === 'ride' && i === S.cur)) return; const c = COATS[d.coat] || COATS.pej; edge(d.x, d.z, c.base, 6); });
  edge(STABLE.x, STABLE.z, '#b5452e', 7);
  if (R.mode !== 'drive') { const c = rig.center(); if (Math.abs(c.x - R.x) < view * 0.55 && Math.abs(c.z - R.z) < view * 0.55) { const [x, y] = toS(c.x, c.z); ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(Math.cos(rig.yaw), Math.sin(rig.yaw))); ctx.fillStyle = '#45ada3'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(-9, -4, 15, 8, 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#f6ecd2'; ctx.beginPath(); ctx.roundRect(-21, -4.5, 11, 9, 2); ctx.fill(); ctx.stroke(); ctx.restore(); } }
  if (R.course.active) { const c = R.course.c, t = R.course.next > c.jumps.length ? c.finish : c.jumps[R.course.next - 1]; edge(t.x, t.z, '#ff8a2a', 7); }
  ctx.translate(W / 2, W / 2); ctx.rotate(Math.atan2(Math.cos(R.yaw), Math.sin(R.yaw)));
  ctx.fillStyle = '#e8402a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-9, 9); ctx.lineTo(-4, 0); ctx.lineTo(-9, -9); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function toast(txt, cls = '') {
  const t = document.createElement('div'); t.className = 'tst ' + cls; t.textContent = txt;
  const box = $('toast'); box.appendChild(t); while (box.children.length > 3) box.removeChild(box.firstChild);
  setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 400); }, 2600);
}
function addCoins(n) { S.coins = Math.max(0, S.coins + n); }

function feedWild() {
  const nw = fauna.nearestWild(R.x, R.z); if (!nw || S.inv.alma <= 0) return;
  S.inv.alma--; sound.munch(); setTimeout(() => sound.nicker(), 500);
  const hp = nw.w.h.head.localToWorld(new THREE.Vector3(0, -0.2, 0.25)); for (let i = 0; i < 6; i++) heartsAt(hp);
  if (!S.friends.includes(nw.w.name)) { S.friends.push(nw.w.name); addCoins(10); toast(`${nw.w.name} a barátod lett! 💛 +10 érme (${S.friends.length}/${fauna.wild.length})`, 'gold'); }
  else toast(`${nw.w.name} örül az almának! 🍎`, 'good');
  fauna.herd.stillT = 0; fauna.herd.curious = nw.w; save();
}
function collectionModal() {
  const fl = Object.entries(props.FLOWERS).map(([k, F]) => { const all = props.flowers.filter((f) => f.sp === k), got = all.filter((f) => S.flowers.includes(f.id)).length; return `<li><span style="color:${F.petal};text-shadow:0 0 2px #555">●</span> ${F.name}: <b>${got}/${all.length}</b></li>`; }).join('');
  const lm = props.landmarks.map((L) => `<li>${S.found.includes(L.key) ? '✅' : '⬜'} ${S.found.includes(L.key) ? L.name : '???'}</li>`).join('');
  const fr = fauna.wild.map((w) => `<li>${S.friends.includes(w.name) ? '💛' : '🤍'} ${S.friends.includes(w.name) ? w.name : '???'}</li>`).join('');
  modal(`<h2>📒 Gyűjtemény</h2>
    <p><b>Aranypatkók:</b> ${S.shoes.length}/${props.horseshoes.items.length} &nbsp; <b>Ajándékok:</b> ${S.gifts.length}/${props.gifts.items.length} &nbsp; <b>Érmék:</b> ${S.coins}</p>
    <p style="color:#666;font-size:14px;margin-top:-6px">Télen a patkók helyén becsomagolt ajándékok várnak 🎁</p>
    <p><b>Készlet:</b> 🍎 ${S.inv.alma} alma, 🥕 ${S.inv.repa} répa <span style="color:#777;font-size:13px">(almáskert és veteményes a tanyán)</span></p>
    <h3 style="margin:10px 0 4px">Ritka virágok</h3><ul style="margin-top:0">${fl}</ul>
    <h3 style="margin:10px 0 4px">Felfedezések (${S.found.length}/${props.landmarks.length})</h3><ul style="columns:2;margin-top:0">${lm}</ul>
    <h3 style="margin:10px 0 4px">Vadló barátok (${S.friends.length}/${fauna.wild.length})</h3><ul style="margin-top:0">${fr}</ul>
    <p style="color:#666;font-size:14px">Tipp: a vadlovak a tanyától északra legelnek. Ha lépésben közelítesz, követni kezdenek, és hazakísérnek. Ha megállsz, odajönnek – egy almával barátot szerezhetsz.</p>
    <button class="big" data-close>Bezárás</button>`);
}
function updateHud() {
  const st = S.stats;
  for (const k of ['food', 'water', 'clean', 'mood']) {
    const e = $('hb_' + k); e.querySelector('s').style.width = st[k].toFixed(0) + '%'; e.classList.toggle('low', st[k] < 25);
  }
  $('coinN').textContent = S.coins; $('shoeN').textContent = xmasOn() ? `${S.gifts.length}/${props.gifts.items.length}` : `${S.shoes.length}/${props.horseshoes.items.length}`;
  const maxE = 40 + 0.6 * Math.min(st.food, st.water);
  $('energy').querySelector('s').style.width = (R.energy / 100 * 100).toFixed(0) + '%';
  $('energy').querySelector('s').style.background = R.tired ? '#e0533d' : R.energy > maxE - 1 ? '#ffd34d' : '#ffd34d';
  $('btnGallop').classList.toggle('dis', R.tired);
  $('gaitlbl').textContent = R.jump.active ? 'Ugrás!' : GAIT_HU[R.gait];
  // környezeti gombok
  const ctxEl = $('ctx'); let html = '';
  const B = (c, label, a = '') => `<button class="cbtn" data-c="${c}" data-a="${a}">${label}</button>`;
  const nearStable = Math.abs(R.x - STABLE.x) < STABLE.w / 2 + 2 && R.z > STABLE.z && R.z < TIE.z + 7;
  const foot = R.mode === 'foot', inHouse = R.mode === 'house';
  const drive = R.mode === 'drive';
  $('gaitlbl').textContent = R.mode === 'ride' ? (R.jump.active ? 'Ugrás!' : GAIT_HU[R.gait]) : drive ? `${Math.round(Math.abs(rig.v) * 3.6)} km/h` : inHouse ? (R.pose ? '' : 'Otthon') : R.skate ? (R.braking ? 'Fékezés' : 'Korcsolya') : R.dive ? `${R.v > 0.2 ? 'Búvárúszás' : 'Lebeg'} · ↓ ${Math.max(0, Math.round(WATER - R.dy))} m` : R.fall ? 'Csobbanás!' : R.swim ? (R.v > 0.2 ? 'Úszás' : 'Lebeg') : R.v > 2.6 ? 'Futás' : R.v > 0.2 ? 'Séta' : 'Gyalog';
  $('btnGallop').textContent = R.mode === 'ride' ? 'Galopp' : drive ? 'Duda' : R.skate || R.swim ? 'Gyorsan' : 'Futás';
  if (R.mode === 'ride') {
    if (nearStable && R.v < 3) html += B('stable', '🧽 Gondozás') + B('box', '📥 Boxba', S.cur);
    if (((WATER - world.heightAt(R.x, R.z) > 0.05 && !onIce(R.x, R.z)) || world.creekDist(R.x, R.z) < 1.8 || Math.hypot(R.x - world.pool.x, R.z - world.pool.z) < 5.5) && R.v < 1.5 && R.drink <= 0) html += B('drink', '💧 Itatás');
    const nw = fauna.nearestWild(R.x, R.z);
    if (nw && nw.d < 5.5 && R.v < 1.2 && S.inv.alma > 0) html += B('feedwild', `🍎 Almát adok: ${esc(nw.w.name)}`);
    if (R.v < 2.2 && !R.jump.active && R.drink <= 0 && !R.course.active) html += B('dismount', '⬇️ Leszállok');
  } else if (foot) {
    const i = nearestOwn(R.x, R.z, 2.7);
    if (i >= 0) {
      const d = S.horses[i];
      if (d.tack.saddle && d.tack.bridle) html += B('mount', `🐴 Felszállok: ${esc(d.name)}`, i);
      if (d.loc === 'tie') html += B('care', '🧽 Gondozás', i);
      else html += R.lead === i ? B('unlead', '✋ Elengedem') : B('lead', `🪢 Vezetem`, i);
    }
    if (R.lead >= 0 && Math.hypot(R.x - TIE.x, R.z - TIE.z) < 6) html += B('tie', '🪢 Kikötöm');
    if (R.lead >= 0 && nearStable) html += B('box', '📥 Boxba', R.lead);
    if (R.lead < 0 && i < 0 && nearStable) html += B('stable', '🏠 Istálló');
    const nw = fauna.nearestWild(R.x, R.z);
    if (nw && nw.d < 4 && R.v < 1.2 && S.inv.alma > 0) html += B('feedwild', `🍎 Almát adok: ${esc(nw.w.name)}`);
    // pickup és lószállító
    if (!R.trl) {
      const dr = rig.doorXZ(), c = rig.center();
      if (Math.hypot(R.x - dr.x, R.z - dr.z) < 2.6 || Math.hypot(R.x - c.x, R.z - c.z) < 3.0) html += B('car', '🚙 Beülök a kocsiba');
      const rf = rig.rampFoot();
      if (Math.hypot(R.x - rf.x, R.z - rf.z) < 6) {
        if (trailerFree().length) for (const k of loadable()) html += B('load', `🐴 Beteszem a lószállítóba: ${esc(S.horses[k].name)}`, k);
        S.horses.forEach((d, k) => { if (d.loc === 'trailer') html += B('unload', `🐴 Kiveszem: ${esc(d.name)}`, k); });
      }
    }
  } else if (drive) {
    if (Math.abs(rig.v) < 0.6) html += B('exitcar', '🚪 Kiszállok');
  } else if (inHouse) {
    if (R.pose) {
      if (R.pose.kind === 'lie') html += B('sleep', '😴 Alszom reggelig') + B('stand', '⬆️ Felkelek');
      else html += B('stand', '⬆️ Felállok');
    } else {
      const sp = house.nearSpot(R.x, R.z); if (sp) html += B('spot', sp.label, sp.key);
    }
  }
  if (ctxEl.dataset.h !== html) { ctxEl.dataset.h = html; ctxEl.innerHTML = html; ctxEl.querySelectorAll('button').forEach((b) => b.onclick = () => ctxAction(b.dataset.c, b.dataset.a)); }
  if (R.course.active) {
    $('ctime').textContent = (time - R.course.t0).toFixed(1); $('cfault').textContent = R.course.faults;
    $('cnext').textContent = R.course.next > R.course.c.jumps.length ? '→ CÉL' : `Köv.: ${R.course.next}.`;
  }
}
function ctxAction(c, a) {
  sound.init(); const i = a === '' ? -1 : +a;
  if (c === 'stable') { if (R.mode !== 'ride' && R.lead >= 0) S.cur = R.lead; enterCare(); }
  if (c === 'care') { S.cur = i; enterCare(); }
  if (c === 'box') toStall(i);
  if (c === 'drink') { R.drink = 3.5; S.tut.water = true; }
  if (c === 'feedwild') feedWild();
  if (c === 'dismount') dismount();
  if (c === 'mount') mountHorse(i);
  if (c === 'lead') { const d = S.horses[i]; if (d.loc === 'tie') { d.loc = 'out'; d.x = TIE.x; d.z = TIE.z; d.yaw = Math.PI / 2; } R.lead = i; toast(`${d.name} jön utánad. 🪢`); sound.nicker(); }
  if (c === 'unlead') { toast(`${S.horses[R.lead].name} itt marad legelni.`); stopLead(); }
  if (c === 'tie') { S.cur = R.lead; stopLead(); enterCare(); }
  if (c === 'enter') enterHouse();
  if (c === 'exit') exitHouse();
  if (c === 'spot') sitOn(a);
  if (c === 'stand') standUp();
  if (c === 'sleep') sleep();
  if (c === 'car') enterTruck();
  if (c === 'exitcar') exitTruck();
  if (c === 'load') loadHorse(i);
  if (c === 'unload') unloadHorse(i);
  $('ctx').dataset.h = '#'; hudT = 0;
}
function updateCareStats() {
  const st = S.stats;
  for (const k of ['food', 'water', 'clean', 'mood']) { const e = $('cs_' + k); e.querySelector('s').style.width = st[k].toFixed(0) + '%'; e.classList.toggle('low', st[k] < 25); }
  $('careCoinN').textContent = S.coins;
  if (!S.tut.done && curTab === 'care') {
    const sig = [S.tut.fed, S.tut.water, S.tut.brush, !!(S.tack.saddle && S.tack.bridle)].join();
    if (sig !== updateCareStats.sig) { updateCareStats.sig = sig; renderPane(); }
  }
}

// ---------- fő ciklus ----------
let last = performance.now(), frameNo = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(0.05, raw);
  if (window.__freeze) return;
  frameNo++; if (R.paused && frameNo % 4) return; // nyitott menü mögött áll a kép: elég ritkábban rajzolni (kíméli az akkut)
  if (!document.hidden) { update(R.paused ? 0 : dt); post.render(); }
  if (!R.paused && !document.hidden) adapt(raw);
}

// ---------- felbontás a telefon erejéhez igazítva ----------
// Ha a kép akadozni kezd, kicsit csökken a felbontás; ha tartósan bőven belefér, kicsit nő (élesebb kép). A bevált érték megmarad a következő indításra.
const RANGE = { gyors: [0.8, 1, 1.25], normal: [1, 1.6, 2], szep: [1.3, 2.2, 2.6] }; // legkisebb, induló, legnagyobb képpontarány
const AQ = { t: 0, n: 0, skip: 3, slow: 0, good: 0, ceil: 9, drops: 0, first: 0, start: 1, cap30: false };
function pixelRange(q) { const d = window.devicePixelRatio || 1, [a, b, c] = RANGE[q] || RANGE.normal; return [Math.min(d, a), Math.min(d, b), Math.min(d, c)]; }
function setRatio(v) { pixelRatio = v; renderer.setPixelRatio(v); onResize(); AQ.t = AQ.n = AQ.slow = AQ.good = 0; AQ.skip = 0.6; try { localStorage.setItem('vv_ratio_' + S.quality, v.toFixed(2)); } catch (e) { } }
function adapt(raw) {
  if (window.__noAuto || !S || raw > 0.25) return;
  if (AQ.skip > 0) { AQ.skip -= raw; return; }
  AQ.t += raw; AQ.n++; if (AQ.t < 1.2) return;
  const avg = AQ.t / AQ.n, [lo, , hi] = pixelRange(S.quality), limit = AQ.cap30 ? 0.037 : 0.0205; AQ.t = AQ.n = 0;
  if (avg > limit) {
    AQ.good = 0; if (++AQ.slow < 2) return;
    // energiatakarékos módban a telefon 30 képkockára fogja vissza a játékot: ilyenkor hiába csökkenne a felbontás, visszaállítjuk
    if (AQ.drops >= 2 && avg > 0.0322 && avg < 0.0345 && Math.abs(avg - AQ.first) < 0.0012) { AQ.cap30 = true; AQ.drops = 0; setRatio(AQ.start); return; }
    if (pixelRatio > lo + 0.02) { if (!AQ.drops++) { AQ.first = avg; AQ.start = pixelRatio; } AQ.ceil = pixelRatio * 0.96; setRatio(Math.max(lo, pixelRatio * (avg > 0.03 ? 0.8 : 0.9))); }
    else if (S.quality !== 'gyors' && avg > 0.036 && AQ.slow >= 4 && !AQ.cap30) { S.quality = 'gyors'; applyQuality('gyors'); toast('A grafikát gyorsabbra állítottam.'); }
  } else {
    AQ.slow = 0; AQ.drops = 0;
    if (avg < (AQ.cap30 ? 0.0345 : 0.0178)) { if (++AQ.good >= 12 && pixelRatio * 1.1 <= Math.min(hi, AQ.ceil) + 0.01) setRatio(Math.min(hi, pixelRatio * 1.1)); } else AQ.good = 0;
  }
}

function update(dt) {
  time += dt;
  if (S && env) { if (S.todAuto) S.tod = (S.tod + dt / 60) % 24; }
  let hs = { mode: 'ride' };
  const onFoot = R.mode === 'foot' || R.mode === 'house', driving = R.mode === 'drive';
  if (R.mode === 'ride') rideUpdate(dt);
  else if (onFoot) footUpdate(dt);
  else if (driving) driveUpdate(dt);
  else hs = careUpdate(dt);
  const mounted = R.mode === 'ride';
  if (driving) {
    // a lovas a volán mögött ül
    rider.root.visible = true; rider.root.position.set(0, 0, 0); rider.root.rotation.set(0, 0, 0);
    rider.updateFoot(dt, { v: 0, pose: 'drive' });
  } else if (!onFoot) {
    if (horse.happyT > 0) { horse.happyT -= dt; hs.happy = true; }
    const gy = groundY(R.x, R.z);
    // test dőlése a terephez
    const fx = Math.sin(R.yaw), fz = Math.cos(R.yaw);
    const hf = groundY(R.x + fx * 0.8, R.z + fz * 0.8), hb = groundY(R.x - fx * 0.75, R.z - fz * 0.75);
    R.pitch = damp(R.pitch, R.jump.active ? 0 : Math.atan2(hb - hf, 1.55), 8, dt);
    R.roll = damp(R.roll, clamp(-R.yawRate * R.v * 0.03, -0.18, 0.18), 5, dt);
    horse.root.position.set(R.x, Math.max(gy, (hf + hb) / 2 - 0.02) + R.lift, R.z);
    horse.root.rotation.set(R.pitch, R.yaw, R.roll);
    const st = { gait: mounted ? (R.drink > 0 ? 'stand' : R.gait) : 'stand', v: mounted ? R.v : 0, yawRate: R.yawRate, jumpT: R.jump.active ? R.jump.t : -1, ...hs };
    if (mounted && R.drink > 0) { st.headDown = 1; }
    if (R.refuse > 0) st.jumpT = -1;
    const events = horse.update(dt, st);
    if (R.refuse > 0) { horse.body.rotation.x -= Math.sin(clamp(R.refuse / 1.1, 0, 1) * Math.PI) * 0.18; horse.neck.rotation.x -= Math.sin(clamp(R.refuse / 1.1, 0, 1) * Math.PI) * 0.25; }
    // patadobogás
    if (mounted) for (const i of events) {
      horse.legs[i].hoof.getWorldPosition(tmpV); const sf = surfaceAt(tmpV.x, tmpV.z);
      sound.hoof(sf, R.v);
      if ((sf === 'sand' || sf === 'hard') && R.v > 3) for (let k = 0; k < 2; k++) parts.dust.emit(tmpV, -fx * R.v * 0.15 + (Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 0.6, -fz * R.v * 0.15 + (Math.random() - 0.5) * 0.6, 0.9 + Math.random() * 0.5, 0.35, dustColor(tmpV.x, tmpV.z), -0.3, 2.2);
      if (sf === 'water') for (let k = 0; k < 4; k++) parts.dust.emit(tmpV.setY(WATER + 0.05), (Math.random() - 0.5) * 1.5, 1.2 + Math.random() * 1.5, (Math.random() - 0.5) * 1.5, 0.6, 0.18, new THREE.Color('#e8f4ff'), -9, 0.5);
    }
    horse.root.updateMatrixWorld(true);
    rider.root.visible = mounted;
    if (mounted) rider.update(dt, { gait: st.gait, v: R.v, jumpT: st.jumpT, yawRate: R.yawRate });
    horse.placeStirrups(mounted ? rider.feetBody : null);
    updateReins(mounted);
  } else {
    // gyalogos lovas
    rider.root.visible = true;
    const P = R.pose;
    if (P) {
      const fy = house.floorY();
      walker.position.set(P.x, fy + P.y + (P.kind === 'lie' ? 0 : 0.1), P.z); walker.rotation.set(0, P.yaw, 0);
      rider.root.rotation.set(P.kind === 'lie' ? -Math.PI / 2 : 0, 0, 0);
      if (P.kind === 'bath' && Math.random() < dt * 8) parts.heart.emit(tmpV.set(P.x + (Math.random() - 0.5) * 1.2, fy + 0.55, P.z + (Math.random() - 0.5) * 0.5), 0, 0.25, 0, 1.6, 0.09, new THREE.Color('#e8f6ff'), 0, 0.5);
      if (P.kind === 'lie' && Math.random() < dt * 0.6) parts.star.emit(tmpV.set(P.x, fy + P.y + 0.5, P.z - 0.6), 0.1, 0.35, 0, 2.2, 0.12, new THREE.Color('#cfe0ff'), 0, 0.8);
    } else {
      const gy = R.mode === 'house' ? house.floorY() : groundY(R.x, R.z);
      walker.rotation.set(0, R.yaw, 0);
      if (R.dive) { walker.position.set(R.x, R.dy, R.z); rider.root.rotation.set(1.5 - clamp(R.dvy || 0, -1.5, 1.5) * 0.35, 0, 0); }
      else if (R.fall) { walker.position.set(R.x, R.fall.y + 0.915, R.z); rider.root.rotation.set(clamp(0.25 - R.fall.vy * 0.08, -0.2, 0.7), 0, 0); }
      else if (R.swim) {
        // úszás: hasra fordulva, a fej kint van a vízből, kicsit ring a víz
        walker.position.set(R.x, WATER - 0.085 + Math.sin(time * 2.2) * 0.03, R.z); rider.root.rotation.set(1.22, 0, 0);
        if (Math.random() < dt * 3) parts.dust.emit(tmpV.set(R.x + Math.sin(R.yaw) * 0.6, WATER + 0.04, R.z + Math.cos(R.yaw) * 0.6), (Math.random() - 0.5) * 0.4, 0.25, (Math.random() - 0.5) * 0.4, 0.6, 0.1, WCOL, -1, 0.5);
      } else { walker.position.set(R.x, (R.pier && R.mode === 'foot' ? beach.pier.deckY : gy) + 0.915 + (R.skate ? 0.065 : 0), R.z); rider.root.rotation.set(0, 0, 0); }
    }
    rider.updateFoot(dt, { v: R.fall ? 0 : R.v, pose: P ? P.kind : R.dive ? 'dive' : R.swim && !R.fall ? 'swim' : R.skate ? 'skate' : 'stand', push: R.skPush });
    walker.updateMatrixWorld(true);
  }
  rigUpdate(dt);
  updateOwned(dt);
  // kamera
  updateCamera(dt);
  // környezet
  const focus = mounted ? horse.root.position : onFoot ? walker.position : driving ? rig.truck.position : cam.target;
  grass.update(focus.x, focus.z, time, mounted ? horse.root.position : { x: R.x, z: R.z });
  world.updateChunks(camera.position); world.updateShadowProxies(focus.x, focus.z);
  { const out = R.mode !== 'house' || house.doorInView(camera); if (out !== outVis) { outVis = out; for (const g of [world.group, world.sky, world.clouds, props.group, grass.group]) g.visible = out; } } // bentről csak a nyitott ajtón át látni ki
  R.cullT = (R.cullT || 0) - dt; if (R.cullT <= 0) { R.cullT = 0.25; props.cull(camera.position); }
  world.waterUniforms.uTime.value = time; world.treeUniforms.uTime.value = time;
  world.sky.position.copy(camera.position);
  props.update(dt, time); house.update(time); (xmasOn() ? props.gifts : props.horseshoes).update(time, camera.position); house.cull(camera.position); props.cullXmas(camera.position); props.collectUpdate(time, camera.position);
  world.fallUniform.value = time;
  const onLake = onFoot && (R.skate || R.swim || R.dive || R.pier || R.fall) && R.shore;
  const fev = fauna.update(dt, time, { px: onLake ? R.shore.x : R.x, pz: onLake ? R.shore.z : R.z, pv: onLake ? 0 : mounted || onFoot || driving ? R.v : 0, cx: camera.position.x, cz: camera.position.z, mode: onFoot ? 'ride' : R.mode, who: R.mode, others: ownSpots() });
  if (mounted || onFoot || driving) for (const e of fev) {
    if (e.type === 'flee') msgOnce('flee', driving ? 'A vadlovak megijedtek a kocsitól!' : 'A vadlovak megijedtek! Lassan, lépésben közelíts hozzájuk.', 20);
    if (e.type === 'curious') msgOnce('cur', `${e.name} kíváncsian közelebb jön…`, 25);
    if (e.type === 'near') msgOnce('herd', 'Nyerítés! Vadlovak legelnek a közelben 🐴', 90);
    if (e.type === 'follow') { toast('A vadlovak óvatosan követnek! 🐴 Maradj lépésben, és elkísérnek.', 'good'); sound.nicker(); }
    if (e.type === 'home') toast(e.why === 'fast' ? 'Túl gyorsan mentél, a vadlovak lemaradtak. Visszaindultak a rétjükre.' : e.why === 'idle' ? 'A vadlovak megunták a várakozást, és hazaindultak a rétjükre.' : 'A vadlovak szem elől vesztettek, és visszamentek a rétjükre.');
  }
  { const nearLake = Math.hypot(camera.position.x - LAKE.x, camera.position.z - LAKE.z) < LAKE.r + 115, frozen = !!S && S.season === 'tel';
    const diver = onFoot && R.dive ? { x: R.x, y: R.dy, z: R.z } : null, swimmer = onFoot && R.swim && !R.dive ? { x: R.x, z: R.z } : null;
    const dev = dolphins.update(dt, time, { swimmer, diver, frozen, near: nearLake }, (x, z) => world.heightAt(x, z));
    for (const e of dev) {
      const dd = Math.hypot(e.x - camera.position.x, e.z - camera.position.z);
      if (e.type === 'splash' && dd < 140) {
        for (let i = 0; i < (e.big ? 24 : 12); i++) parts.dust.emit(tmpV.set(e.x + (Math.random() - 0.5) * 0.7, WATER + 0.06, e.z + (Math.random() - 0.5) * 0.7), (Math.random() - 0.5) * 2.4 + e.vx * 0.12, 1.4 + Math.random() * (e.big ? 3.6 : 2.4), (Math.random() - 0.5) * 2.4 + e.vz * 0.12, 0.9, e.big ? 0.2 : 0.15, WCOL, -9, 0.3);
        if (sound.ctx) sound.splash(clamp(1 - dd / 100, 0.05, 1) * (e.big ? 1.3 : 0.7) * e.s);
        if (!e.big && dd < 80) { if (sound.ctx && Math.random() < 0.6) sound.dolphin(clamp(1 - dd / 80, 0.15, 1)); if (dd < 75) msgOnce('dolphin', 'Nézd, delfinek ugrálnak a tóban! 🐬', 300); }
      }
      if (e.type === 'click' && sound.ctx) sound.dolphin(0.8, true);
    }
    lakeLife.update(dt, time, diver, nearLake && !frozen && (!!diver || Math.hypot(camera.position.x - LAKE.x, camera.position.z - LAKE.z) < LAKE.r + 32), dolphins.avoiders());
    if (diver) {
      for (const a of lakeLife.anem) if (Math.hypot(a.x - R.x, a.z - R.z) < 4) { msgOnce('clown', 'Bohóchalak a tengerirózsában! 🐠 Ha közel úszol, elbújnak a csápok közé.', 200); break; }
      for (const h of lakeLife.horses) if (Math.hypot(h.x - R.x, h.z - R.z) < 3.5) { msgOnce('seahorse', 'Csikóhal! A farkával kapaszkodik, és lassan lebeg. 🌊', 200); break; }
      if (dolphins.mode === 'play') msgOnce('dolphinPlay', 'A delfinek odaúsztak hozzád, és körbeúsznak! 🐬', 200);
    }
    beach.cull(camera.position.x, camera.position.z);
    if (nearLake) {
      const mv = [];
      if (R.mode === 'foot' && !R.dive) mv.push({ x: R.x, z: R.z, y: R.swim ? WATER : R.pier ? beach.pier.deckY : world.heightAt(R.x, R.z), vx: Math.sin(R.yaw) * R.v, vz: Math.cos(R.yaw) * R.v, r: R.swim ? 0.45 : 0.32 });
      if (mounted) { const fx = Math.sin(R.yaw), fz = Math.cos(R.yaw); for (const o of [0, 0.85]) mv.push({ x: R.x + fx * o, z: R.z + fz * o, y: world.heightAt(R.x, R.z), vx: fx * R.v, vz: fz * R.v, r: 0.6 }); }
      const kick = beach.update(dt, time, mv);
      if (kick) { if (sound.ctx) sound.boing(kick); msgOnce('ball', 'Pattan a strandlabda! ⚽ Rúgd be a vízbe, vagy lóval is meglököd.', 300); }
    } }
  { const wb = world.waterfallBase, dw = Math.hypot(camera.position.x - wb.x, camera.position.z - wb.z);
    if (dw < 70 && Math.random() < dt * 30) parts.dust.emit(tmpV.set(wb.x + (Math.random() - 0.5) * 4, wb.y + 0.3, wb.z + (Math.random() - 0.5) * 4), (Math.random() - 0.5) * 1.5, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 1.5, 1.4, 0.7, new THREE.Color('#eef6fb'), -0.3, 2);
    if (sound.ctx) sound.water(clamp(1 - dw / 70, 0, 1) * 0.3 + clamp(1 - world.creekDist(R.x, R.z) / 25, 0, 1) * 0.08); }
  for (const k in parts) parts[k].update(dt);
  // nap / hold, ég, évszak
  env.update(dt, time, S ? S.tod : 10.5, focus, camera, R.mode === 'house');
  post.setPalette(env.fw, env.sunDir);
  { const cx = camera.position.x, cz = camera.position.z, under = camera.position.y < WATER - 0.02 && lakeDepth(cx, cz) > 0 && !(S && S.season === 'tel');
    post.setUnder(under, time, WATER); }
  // következő akadály jelzése
  if (R.course.active) {
    const c = R.course.c, t = R.course.next > c.jumps.length ? c.finish : c.jumps[R.course.next - 1];
    arrow.visible = true; arrow.position.set(t.x, (t.h || 1.0) + 2.9 + Math.sin(time * 4) * 0.15, t.z); arrow.rotation.y = time * 2;
  } else arrow.visible = false;
  // hang
  if (sound.ctx) {
    sound.wind(mounted ? R.v : driving ? R.v * 0.6 : R.mode === 'house' ? -1 : 0);
    sound.engine(driving ? 1 : 0, Math.abs(rig.v), driving ? input.m : 0);
    birdT -= dt; if (birdT < 0) { birdT = 3 + Math.random() * 8; if (R.mode !== 'house' && (!env || env.night < 0.5) && S && S.season !== 'tel' && (world.forestAt(R.x, R.z) > 0.2 || Math.random() < 0.5)) sound.bird(); }
    if (R.mode === 'care' && Math.random() < dt * 0.04) sound.snort();
  }
  // HUD
  hudT -= dt;
  if (hudT < 0 && S) { hudT = 0.2; if (mounted || onFoot || driving) updateHud(); else if (R.mode === 'care') updateCareStats(); }
  if ((mounted || onFoot || driving) && S) drawMiniMaybe(dt);
  saveT += dt; if (saveT > 6 && S && R.mode !== 'title') { saveT = 0; save(); }
}
let miniT = 0;
function drawMiniMaybe(dt) { miniT += dt; if (miniT > 0.066) { miniT = 0; drawMini(); } }

function updateReins(mounted) {
  const e = herd[S ? S.cur : 0]; if (!e) return;
  const vis = horse.tack.bridle.visible;
  e.reins.forEach((r) => (r.mesh.visible = vis));
  if (!vis) return;
  if (!mounted) { restReins(e, false); return; }
  for (let i = 0; i < 2; i++) {
    const a = horse.bitWorld(i, tmpV.clone()), b = rider.handWorld(i, new THREE.Vector3());
    const sag = lerp(0.07, 0.025, clamp(R.v / 10, 0, 1)), pts = [];
    for (let k = 0; k <= 10; k++) { const t = k / 10; const p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * sag; pts.push(p); }
    e.reins[i].update(pts);
  }
}

function treeNear(x, z, r) {
  const i = Math.floor(x / 8), j = Math.floor(z / 8);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const a = world.circles.get((i + di) * 4096 + (j + dj)); if (!a) continue;
    for (const c of a) if (c.h === 50 && Math.hypot(c.x - x, c.z - z) < r + c.r * 3) return true;
  }
  return false;
}
function updateCamera(dt) {
  cam.user += dt;
  let tgt, dist;
  const portrait = innerWidth < innerHeight;
  if (R.mode === 'ride') {
    const fx = Math.sin(R.yaw), fz = Math.cos(R.yaw);
    tgt = tmpV3.set(R.x + fx * 0.5, groundY(R.x, R.z) + 1.85 + R.lift * 0.45, R.z + fz * 0.5);
    dist = lerp(5.4, 8.2, clamp(R.v / 12.5, 0, 1)) * (portrait ? 1.22 : 1);
    if (cam.user > 1.3 && R.v > 0.5) { cam.yaw = dampAngle(cam.yaw, R.yaw, 1.7 * clamp(R.v / 3, 0.3, 1), dt); cam.pitch = damp(cam.pitch, 0.24, 1.2, dt); }
    cam.target.x = damp(cam.target.x, tgt.x, 14, dt); cam.target.z = damp(cam.target.z, tgt.z, 14, dt); cam.target.y = damp(cam.target.y, tgt.y, 7, dt);
  } else if (R.mode === 'drive') {
    const fx = Math.sin(rig.yaw), fz = Math.cos(rig.yaw), c = rig.center();
    tgt = tmpV3.set(c.x - fx * 1.6, world.heightAt(c.x, c.z) + 2.2, c.z - fz * 1.6);
    dist = lerp(12.5, 15, clamp(Math.abs(rig.v) / 15, 0, 1)) * (portrait ? 1.25 : 1) * (cam.zoom || 1);
    if (cam.user > 1.3 && Math.abs(rig.v) > 0.5) { cam.yaw = dampAngle(cam.yaw, rig.yaw, 1.8 * clamp(Math.abs(rig.v) / 4, 0.3, 1), dt); cam.pitch = damp(cam.pitch, 0.36, 1.2, dt); }
    cam.target.x = damp(cam.target.x, tgt.x, 12, dt); cam.target.z = damp(cam.target.z, tgt.z, 12, dt); cam.target.y = damp(cam.target.y, tgt.y, 6, dt);
  } else if (R.mode === 'foot') {
    tgt = tmpV3.set(R.x, R.dive ? R.dy + 0.35 : R.fall ? R.fall.y + 1.4 : R.swim ? WATER + 0.7 : (R.pier ? beach.pier.deckY : groundY(R.x, R.z)) + (R.skate ? 1.35 : 1.4), R.z);
    dist = (R.skate ? 4.6 : R.dive ? 4.4 : R.swim ? 4.2 : 3.9) * (portrait ? 1.3 : 1) * (cam.zoom || 1);
    if (cam.user > 1.3 && R.v > 0.5) { cam.yaw = dampAngle(cam.yaw, R.yaw, 1.6, dt); cam.pitch = damp(cam.pitch, 0.26, 1.2, dt); }
    cam.target.x = damp(cam.target.x, tgt.x, 12, dt); cam.target.z = damp(cam.target.z, tgt.z, 12, dt); cam.target.y = damp(cam.target.y, tgt.y, 7, dt);
  } else if (R.mode === 'house') {
    const P = R.pose, fy = house.floorY();
    tgt = P ? tmpV3.set(P.x, fy + P.y + (P.kind === 'lie' ? 0.35 : 0.55), P.z) : tmpV3.set(R.x, fy + 1.45, R.z);
    dist = (P ? 2.3 : 2.6) * (portrait ? 1.15 : 1) * (cam.zoom || 1);
    if (!P && cam.user > 1.3 && R.v > 0.4) { cam.yaw = dampAngle(cam.yaw, R.yaw, 2.2, dt); cam.pitch = damp(cam.pitch, 0.2, 1.5, dt); }
    cam.target.x = damp(cam.target.x, tgt.x, 12, dt); cam.target.z = damp(cam.target.z, tgt.z, 12, dt); cam.target.y = damp(cam.target.y, tgt.y, 8, dt);
  } else {
    if (R.mode === 'title') { cam.yaw += dt * 0.08; tgt = tmpV3.set(R.x, groundY(R.x, R.z) + 1.05, R.z); }
    else tgt = tmpV3.set(TIE.x + 0.25, 1.15, TIE.z);
    cam.target.lerp(tgt, 1 - Math.exp(-dt * 5));
    dist = (R.mode === 'title' ? 5.4 : 4.3) * (cam.zoom || 1) * (portrait ? 1.5 : 1);
  }
  if (cam.fixDist) dist = cam.fixDist;
  cam.dist = damp(cam.dist, dist, 3, dt);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  camera.position.set(cam.target.x - Math.sin(cam.yaw) * cp * cam.dist, cam.target.y + sp * cam.dist, cam.target.z - Math.cos(cam.yaw) * cp * cam.dist);
  // kamera ne kerüljön fa lombjába: húzzuk közelebb
  if (R.mode === 'ride' || R.mode === 'foot' || R.mode === 'drive') {
    for (let k = 0; k < 6 && treeNear(camera.position.x, camera.position.z, 2.6); k++) camera.position.lerp(cam.target, 0.18);
  }
  // a kamera ne menjen át falon (ház, istálló), bent ne menjen a plafon fölé
  if (R.mode === 'foot' || R.mode === 'ride' || R.mode === 'house' || R.mode === 'drive') {
    const t = world.segmentHit(cam.target.x, cam.target.z, camera.position.x, camera.position.z, camera.position.y, 0.22, R.mode === 'drive');
    if (t < 1) { const k = Math.max(0.04, t - 0.03); camera.position.x = lerp(cam.target.x, camera.position.x, k); camera.position.z = lerp(cam.target.z, camera.position.z, k); camera.position.y = lerp(cam.target.y, camera.position.y, Math.max(k, 0.5)); }
    if (R.mode === 'house') camera.position.y = Math.min(camera.position.y, house.ceilingY() - 0.22);
  }
  { const fov = R.mode === 'house' ? (portrait ? 80 : 70) : (portrait ? 62 : 55); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 6, dt); camera.updateProjectionMatrix(); } }
  const diving = R.mode === 'foot' && R.dive;
  const gyc = diving ? world.heightAt(camera.position.x, camera.position.z) + 0.4 : Math.max(world.heightAt(camera.position.x, camera.position.z), inLake(camera.position.x, camera.position.z) ? WATER + 0.1 : -99) + 0.5;
  if (camera.position.y < gyc) camera.position.y = gyc;
  if (diving && R.dy < WATER - 0.9) camera.position.y = Math.min(camera.position.y, WATER - 0.2); // lemerülve a kamera is a víz alatt marad
  if (cam.shake > 0) { cam.shake -= dt; camera.position.y += (Math.random() - 0.5) * cam.shake * 0.4; }
  camera.lookAt(cam.target);
  const side = R.mode === 'care' || R.mode === 'title';
  if (side && !portrait) {
    camera.setViewOffset(innerWidth, innerHeight, Math.min(R.mode === 'title' ? 230 : 190, innerWidth * 0.24), 0, innerWidth, innerHeight);
  } else if (side) {
    camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * (R.mode === 'title' ? 0.24 : 0.26), innerWidth, innerHeight);
  } else if (camera.view && camera.view.enabled) camera.clearViewOffset();
}

// ---------- frissítés: ha a háttérből visszatérve újabb kiadás van fent, újratölt ----------
let justUpdated = false;
function setupUpdates() {
  if (!window.__BUILD || location.protocol !== 'https:') return;
  let hiddenAt = 0;
  const check = async (force) => {
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
      const j = await r.json(); if (!j.v || j.v === window.__BUILD) return;
      let tried = null; try { tried = sessionStorage.getItem('vvUpdTo'); } catch (e) { }
      if (tried === j.v) return; // már próbáltuk: ne töltsön újra körbe-körbe
      if (!force && R.mode !== 'title') return;
      save(); try { sessionStorage.setItem('vvUpdTo', j.v); } catch (e) { }
      location.reload();
    } catch (e) { }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else if (hiddenAt && Date.now() - hiddenAt > 60000) check(true); });
  setTimeout(() => check(false), 2500);
  try { if (sessionStorage.getItem('vvUpdTo') === window.__BUILD) { sessionStorage.removeItem('vvUpdTo'); justUpdated = true; const p = R.mode === 'title' && document.querySelector('#titleBox p'); if (p) p.insertAdjacentHTML('afterend', '<p style="color:#2e8a4e">✨ Frissítve a legújabb változatra!</p>'); } } catch (e) { }
}

setTimeout(() => { init(); setupUpdates(); }, 40);
