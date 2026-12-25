import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from './geom.js';
import { mulberry32 } from './noise.js';

// Karácsonyi díszek: fenyőfa gömbökkel, fényfüzérrel és csillaggal, becsomagolt ajándékok,
// harisnyák a kandallóra, koszorú, hóember, fényfüzér az ereszre. Csak télen látszanak.

const V3 = THREE.Vector3;
const std = (c, r = 0.6, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o });
const MC = new Map();
const sm = (key, make) => { let m = MC.get(key); if (!m) MC.set(key, (m = make())); return m; };

// villogó izzók: fázisban eltolva → futófény. A színek és a fázisok az összevonáskor csúcsadatok lesznek: egy füzércsalád = egy rajzhívás
let TWID = 0;
export class Twinkle {
  constructor() { this.cache = new Map(); this.id = ++TWID; this.u = { value: 0 }; }
  material() {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true }), u = this.u;
    m.onBeforeCompile = (sh) => { sh.uniforms.uTw = u; sh.vertexShader = 'attribute float aPh; uniform float uTw;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb *= 0.25 + 0.35 + 0.65 * max(0.0, sin(uTw * 2.1 + aPh));'); };
    m.customProgramCacheKey = () => 'twinkle'; return m;
  }
  mat(hex, phase, k = 2.6) {
    const key = hex + '|' + phase; let m = this.cache.get(key); if (m) return m;
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }); m.userData.ph = phase; m.userData.tw = this; this.cache.set(key, m); return m;
  }
  update(t) { this.u.value = t; }
}
const BULBS = ['#ffcf6a', '#ff4a3a', '#3fd06a', '#4a8cff', '#ffe9b0'];
const WIRE = new THREE.MeshLambertMaterial({ color: '#1f3a22' });

// fenyőtű-textúra: függőleges sötét és világos tűcsíkok (a kúp v-tengelye a magasság)
let NEEDLE = null;
function needleTex() {
  if (NEEDLE) return NEEDLE;
  const r = mulberry32(41);
  NEEDLE = canvasTexture(256, 128, (c, W, H) => {
    c.fillStyle = '#2f5a2c'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 1400; i++) {
      const x = r() * W, y = r() * H, l = 6 + r() * 12, g = r();
      c.strokeStyle = g < 0.45 ? 'rgba(20,48,24,0.75)' : g < 0.85 ? 'rgba(70,118,60,0.7)' : 'rgba(120,160,90,0.6)';
      c.lineWidth = 1 + r() * 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 4, y + l); c.stroke();
    }
  });
  NEEDLE.wrapS = NEEDLE.wrapT = THREE.RepeatWrapping; NEEDLE.repeat.set(4, 1);
  return NEEDLE;
}
// fenyőszint: kúp, az alsó peremén lelógó ághegyekkel
function tierGeo(r, h, seg, seed) {
  const g = new THREE.ConeGeometry(r, h, seg, 4, false), p = g.attributes.position, rr = mulberry32(seed);
  const jit = Array.from({ length: seg + 1 }, () => rr());
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = (h / 2 - y) / h; // 0 csúcs … 1 perem
    if (t < 0.05) continue;
    const a = Math.atan2(z, x), k = Math.round(((a + Math.PI) / (Math.PI * 2)) * seg) % seg;
    const tip = (k % 2 === 0 ? 1 : 0.82) * (0.92 + jit[k] * 0.16);
    const s = 1 + (tip - 1) * t * t;
    p.setXYZ(i, x * s, y - (k % 2 === 0 ? 0.07 : 0) * t * t * h, z * s);
  }
  g.computeVertexNormals(); return g;
}

// karácsonyfa: H magas; opts.snow: havas (kinti fa), opts.lights: izzók
export function christmasTree(H = 2.2, { seed = 7, twinkle = null, presents = true, snow = false } = {}) {
  const g = new THREE.Group(), r = mulberry32(seed), R = H * 0.36;
  const needle = sm('needle' + snow, () => { const m = std('#ffffff', 0.85, { map: needleTex() }); m.userData.snow = snow; return m; }), bark = sm('bark', () => std('#5a3a22', 0.9));
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.03, H * 0.045, H * 0.2, 10), bark); trunk.position.y = H * 0.1; trunk.castShadow = true; g.add(trunk);
  const N = 6, tiers = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), rad = R * (1 - t * 0.78), hh = H * (0.3 - t * 0.08), y = H * 0.13 + t * H * 0.68 + hh / 2;
    tiers.push({ rad, hh, y });
    const m = new THREE.Mesh(tierGeo(rad, hh, 18, seed * 10 + i), needle); m.position.y = y; m.rotation.y = r() * 6; m.castShadow = true; m.receiveShadow = true; g.add(m);
  }
  // csúcsdísz: csillag
  const st = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 0.045 : 0.11; const x = Math.cos(a) * rr * H / 2.2, y = Math.sin(a) * rr * H / 2.2; k ? st.lineTo(x, y) : st.moveTo(x, y); }
  const sg = new THREE.ExtrudeGeometry(st, { depth: 0.02 * H / 2.2, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 }); sg.center();
  const star = new THREE.Mesh(sg, sm('star', () => std('#ffd24a', 0.3, { metalness: 0.6, emissive: '#ffb21a', emissiveIntensity: 1.6 }))); star.position.y = H * 0.99; g.add(star);
  // gömbök
  const cols = ['#c8261f', '#e0a417', '#2a5fc0', '#d9dde3', '#8a2fa0'], byC = cols.map(() => []);
  for (let i = 0; i < N - 1; i++) {
    const T = tiers[i], n = Math.round(7 - i * 0.8);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r() * 0.5 + i, rad = T.rad * 0.86, y = T.y - T.hh * 0.42;
      const s = new THREE.SphereGeometry(H * (0.022 + r() * 0.008), 12, 8); s.translate(Math.cos(a) * rad, y, Math.sin(a) * rad); byC[(k + i) % cols.length].push(s);
    }
  }
  byC.forEach((list, i) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list), sm('ball' + i, () => std(cols[i], 0.22, { metalness: 0.55 }))); m.castShadow = true; g.add(m); });
  // girland (arany spirál)
  const gp = []; for (let k = 0; k <= 90; k++) { const t = k / 90, y = H * 0.18 + t * H * 0.72, rad = R * (1 - (y - H * 0.13) / (H * 0.85) * 0.85) * 0.92 + 0.02; const a = t * Math.PI * 2 * 3.2; gp.push(new V3(Math.cos(a) * rad, y, Math.sin(a) * rad)); }
  const gar = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gp), 180, 0.012 * H / 2.2, 5, false), sm('garland', () => std('#f0c24a', 0.3, { metalness: 0.8 }))); g.add(gar);
  // izzók
  if (twinkle) {
    const lists = BULBS.map(() => []);
    for (let k = 0; k < 70; k++) { const t = (k + 0.5) / 70, y = H * 0.16 + t * H * 0.74, rad = R * (1 - (y - H * 0.13) / (H * 0.85) * 0.85) * 0.97 + 0.03, a = t * Math.PI * 2 * 4.3 + 1.3; const s = new THREE.SphereGeometry(0.018 * H / 2.2 + 0.006, 6, 4); s.translate(Math.cos(a) * rad, y, Math.sin(a) * rad); lists[k % BULBS.length].push(s); }
    lists.forEach((l, i) => g.add(new THREE.Mesh(mergeGeometries(l), twinkle.mat(BULBS[i], i * 1.3))));
  }
  if (presents) {
    const P = [[0.32, 0.22, 0.32, 0, 0.55, 0.3], [0.24, 0.3, 0.24, 1, -0.5, 0.42], [0.42, 0.18, 0.3, 2, 0.05, 0.62], [0.2, 0.2, 0.2, 3, 0.62, -0.25], [0.3, 0.26, 0.22, 4, -0.45, -0.45], [0.18, 0.14, 0.26, 5, 0.25, 0.75]];
    for (const [w, h, d, k, x, z] of P) { const p = present(w * H / 2.2, h * H / 2.2, d * H / 2.2, k); p.position.set(x * H / 2.2, 0, z * H / 2.2); p.rotation.y = r() * 1.5; g.add(p); }
  }
  g.userData.needle = needle;
  return g;
}

// csomagolópapír-minták: egyetlen textúrán (3×2), hogy minden ajándék egy anyagon osztozzon
let PAPER = null;
function paperMat() {
  if (PAPER) return PAPER;
  const c = document.createElement('canvas'); c.width = 384; c.height = 256; const x = c.getContext('2d');
  for (let k = 0; k < 6; k++) { x.save(); x.translate((k % 3) * 128, Math.floor(k / 3) * 128); x.beginPath(); x.rect(0, 0, 128, 128); x.clip(); drawPaper(x, 128, 128, k); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (PAPER = std('#ffffff', 0.65, { map: t }));
}
function drawPaper(c, W, H, k) {
  const defs = [['#c8261f', '#ffffff', 'dot'], ['#2f7a3a', '#f0c24a', 'stripe'], ['#2a4fa0', '#ffffff', 'star'], ['#e0a417', '#c8261f', 'dot'], ['#8a2fa0', '#f0c24a', 'stripe'], ['#f4efe6', '#c8261f', 'star']];
  const [bg, fg, kind] = defs[k % defs.length];
  {
    c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.strokeStyle = fg;
    if (kind === 'dot') for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.beginPath(); c.arc(x * 32 + 16 + (y % 2) * 16, y * 32 + 16, 5, 0, 7); c.fill(); }
    else if (kind === 'stripe') { c.lineWidth = 7; for (let i = -4; i < 8; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + 128, 128); c.stroke(); } }
    else for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const cx = x * 42 + 21 + (y % 2) * 10, cy = y * 42 + 21; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 4 : 10; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } c.fill(); }
  }
}
const RIBBON = std('#f0d06a', 0.35, { metalness: 0.35 }), RIBBON2 = std('#f4f4f0', 0.4);
// becsomagolt ajándék szalaggal és masnival
export function present(w, h, d, k = 0) {
  const g = new THREE.Group(), rib = k % 3 === 2 ? RIBBON2 : RIBBON;
  const bg = new THREE.BoxGeometry(w, h, d), uv = bg.attributes.uv, kk = k % 6; for (let i = 0; i < uv.count; i++) uv.setXY(i, ((kk % 3) + 0.015 + uv.getX(i) * 0.97) / 3, 1 - (Math.floor(kk / 3) + 0.985 - uv.getY(i) * 0.97) / 2);
  const b = new THREE.Mesh(bg, paperMat()); b.position.y = h / 2; b.castShadow = true; b.receiveShadow = true; g.add(b);
  const s = Math.min(w, d) * 0.16;
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, h + 0.004, s), rib); r1.position.y = h / 2; g.add(r1);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(s, h + 0.004, d + 0.004), rib); r2.position.y = h / 2; g.add(r2);
  for (const sgn of [-1, 1]) { const l = new THREE.Mesh(new THREE.TorusGeometry(s * 0.9, s * 0.28, 6, 14), rib); l.position.set(sgn * s * 0.8, h + s * 0.7, 0); l.rotation.set(0, Math.PI / 2, sgn * 0.6); l.scale.z = 0.6; g.add(l); }
  return g;
}

// harisnya a kandallóra
const BOOT = (() => { const s = new THREE.Shape(); s.moveTo(-0.07, 0.2); s.lineTo(0.07, 0.2); s.lineTo(0.075, -0.06); s.bezierCurveTo(0.08, -0.13, 0.15, -0.14, 0.19, -0.16); s.bezierCurveTo(0.23, -0.18, 0.22, -0.26, 0.16, -0.27); s.lineTo(-0.02, -0.27); s.bezierCurveTo(-0.08, -0.27, -0.08, -0.2, -0.075, -0.14); s.closePath(); return s; })();
const CUFF = new Map(); let KNIT = null;
export function stocking(color, cuff = '#f6f2ea', emblem = 0) {
  const g = new THREE.Group();
  const knit = KNIT || (KNIT = canvasTexture(64, 64, (c, W, H) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 2; for (let y = 0; y < H; y += 6) for (let x = 0; x < W; x += 8) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 4, y + 5); c.lineTo(x + 8, y); c.stroke(); } }));
  knit.wrapS = knit.wrapT = THREE.RepeatWrapping; knit.repeat.set(6, 6);
  const bg = new THREE.ExtrudeGeometry(BOOT, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 3, curveSegments: 10 }); bg.translate(0, 0, -0.025);
  const body = new THREE.Mesh(bg, std(color, 0.95, { map: knit })); body.castShadow = true; g.add(body);
  const cm = CUFF.get(cuff) || (CUFF.set(cuff, std(cuff, 1.0)), CUFF.get(cuff));
  const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.12, 4, 10), cm); c.rotation.z = Math.PI / 2; c.position.set(0, 0.215, 0); c.scale.set(1, 1, 0.75); g.add(c);
  // jelkép a mandzsettán (csillag / szív / hópehely / patkó)
  const em = canvasTexture(64, 64, (x) => { x.clearRect(0, 0, 64, 64); x.fillStyle = ['#e0a417', '#c8261f', '#2a6fd0', '#e0a417'][emblem % 4]; x.strokeStyle = x.fillStyle; x.lineWidth = 6; x.lineCap = 'round';
    if (emblem % 4 === 0) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 11 : 26; x.lineTo(32 + Math.cos(a) * r, 34 + Math.sin(a) * r); } x.fill(); }
    else if (emblem % 4 === 1) { x.beginPath(); x.moveTo(32, 52); x.bezierCurveTo(4, 32, 14, 6, 32, 20); x.bezierCurveTo(50, 6, 60, 32, 32, 52); x.fill(); }
    else if (emblem % 4 === 2) { for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; x.beginPath(); x.moveTo(32 - Math.cos(a) * 24, 32 - Math.sin(a) * 24); x.lineTo(32 + Math.cos(a) * 24, 32 + Math.sin(a) * 24); x.stroke(); } }
    else { x.beginPath(); x.arc(32, 30, 18, Math.PI * 0.85, Math.PI * 2.15); x.lineWidth = 9; x.stroke(); } });
  const e = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), new THREE.MeshLambertMaterial({ map: em, transparent: true, alphaTest: 0.3 })); e.position.set(0, 0.215, 0.036); g.add(e);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 4, 10), cm); loop.position.set(-0.05, 0.27, 0); g.add(loop);
  return g;
}

// koszorú masnival és bogyókkal
export function wreath(R = 0.3, seed = 3) {
  const g = new THREE.Group(), r = mulberry32(seed), leaf = sm('wleaf', () => std('#2f5a2c', 0.85, { map: needleTex() })), berry = sm('berry', () => std('#c8261f', 0.3)), bow = sm('bow', () => std('#c8261f', 0.55));
  const base = new THREE.Mesh(new THREE.TorusGeometry(R, R * 0.28, 8, 24), leaf); g.add(base);
  const ls = [];
  for (let k = 0; k < 26; k++) { const a = (k / 26) * Math.PI * 2, s = new THREE.SphereGeometry(R * 0.2, 7, 5); s.scale(1.4, 0.8, 0.8); s.rotateZ(a + 0.6); s.translate(Math.cos(a) * R * (1 + (r() - 0.5) * 0.25), Math.sin(a) * R * (1 + (r() - 0.5) * 0.25), R * 0.08); ls.push(s); }
  g.add(new THREE.Mesh(mergeGeometries(ls), leaf));
  const bs = []; for (let k = 0; k < 12; k++) { const a = r() * Math.PI * 2, s = new THREE.SphereGeometry(R * 0.06, 6, 5); s.translate(Math.cos(a) * R * (0.9 + r() * 0.3), Math.sin(a) * R * (0.9 + r() * 0.3), R * 0.25); bs.push(s); }
  g.add(new THREE.Mesh(mergeGeometries(bs), berry));
  for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.TorusGeometry(R * 0.22, R * 0.07, 6, 12), bow); l.position.set(s * R * 0.2, -R, R * 0.25); l.rotation.z = s * 0.5; l.scale.y = 0.7; g.add(l); const t = new THREE.Mesh(new THREE.BoxGeometry(R * 0.12, R * 0.5, R * 0.03), bow); t.position.set(s * R * 0.12, -R * 1.3, R * 0.22); t.rotation.z = s * 0.3; g.add(t); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// fényfüzér a pontok között (belógó zsinór, színes izzók)
export function lightString(parent, pts, twinkle, { sag = 0.18, step = 0.32, r = 0.035 } = {}) {
  const P = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new V3(...pts[i]), b = new V3(...pts[i + 1]), n = Math.max(2, Math.round(a.distanceTo(b) / 0.4));
    for (let k = 0; k <= n; k++) { if (i > 0 && k === 0) continue; const t = k / n, p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * sag; P.push(p); }
  }
  const curve = new THREE.CatmullRomCurve3(P);
  parent.add(new THREE.Mesh(new THREE.TubeGeometry(curve, P.length * 3, 0.008, 4, false), WIRE));
  const L = curve.getLength(), n = Math.floor(L / step), lists = BULBS.map(() => []);
  for (let k = 0; k <= n; k++) { const p = curve.getPointAt(k / n); const s = new THREE.SphereGeometry(r, 6, 4); s.scale(0.8, 1.2, 0.8); s.translate(p.x, p.y - r * 1.1, p.z); lists[k % BULBS.length].push(s); }
  lists.forEach((l, i) => { if (l.length) parent.add(new THREE.Mesh(mergeGeometries(l), twinkle.mat(BULBS[i], i * 1.3))); });
}

// hóember sállal, répaorral és seprűvel
export function snowman(seed = 5) {
  const g = new THREE.Group(), snow = std('#f4f7fb', 0.9), coal = std('#1d1d22', 0.6), carrot = std('#ee7a22', 0.6), scarf = std('#c8261f', 0.95), hat = std('#232328', 0.7), stick = std('#5a3a22', 0.9);
  const ball = (r, y) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), snow); m.position.y = y; m.scale.y = 0.92; m.castShadow = true; m.receiveShadow = true; g.add(m); };
  ball(0.55, 0.48); ball(0.4, 1.2); ball(0.28, 1.72);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), coal); e.position.set(s * 0.1, 1.79, 0.24); g.add(e); }
  for (let k = 0; k < 5; k++) { const a = -0.6 + k * 0.3, m = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), coal); m.position.set(Math.sin(a) * 0.2, 1.62 - Math.cos(a) * 0.05 - 0.04, 0.24 + Math.cos(a) * 0.02); g.add(m); }
  for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), coal); m.position.set(0, 1.0 + k * 0.17, 0.38 - Math.abs(k - 1) * 0.02); g.add(m); }
  const n = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 10), carrot); n.rotation.x = Math.PI / 2; n.position.set(0, 1.72, 0.38); g.add(n);
  const sc = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.06, 8, 20), scarf); sc.rotation.x = Math.PI / 2; sc.position.y = 1.5; g.add(sc);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.04), scarf); tail.position.set(0.16, 1.32, 0.25); tail.rotation.z = 0.2; g.add(tail);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 20), hat); brim.position.y = 1.95; g.add(brim);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.3, 20), hat); top.position.y = 2.1; g.add(top);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.192, 0.06, 20), scarf); band.position.y = 2.0; g.add(band);
  for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.7, 5), stick); a.position.set(s * 0.6, 1.3, 0); a.rotation.z = s * -1.0; g.add(a); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
