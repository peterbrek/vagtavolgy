import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAKE, WATER, BEACH } from './world.js';
import { mulberry32, clamp, lerp, smoothstep, dampAngle } from './noise.js';
import { canvasTexture } from './geom.js';

// Élet a tó mélyén: színes halrajok, bohóchalak a tengerirózsákban, csikóhalak, korallok, tengeri csillagok, hínár, kövek.
// A halak kitérnek a búvár és a delfinek elől; a bohóchalak elbújnak a tengerirózsában, ha közel úszol.
const TIME = { value: 0 };

// a hal farka csap (csúcsárnyalóban, példányonként eltolt fázissal)
function wiggle(mat, amp, freq, len) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = TIME;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ph = dot(instanceMatrix[3].xyz, vec3(1.7, 2.3, 1.1));
        float tz = clamp(-transformed.z / ${len.toFixed(3)}, 0.0, 1.4);
        transformed.x += sin(uTime * ${freq.toFixed(2)} + ph + transformed.z * 9.0) * ${amp.toFixed(3)} * (0.2 + tz * tz); }`);
  };
  mat.customProgramCacheKey = () => `wig${amp}_${freq}_${len}`;
  return mat;
}
// lassú ringás (tengerirózsa csápjai, hínár)
function sway(mat, amp, freq, hgt) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = TIME;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ph = dot(instanceMatrix[3].xyz, vec3(0.7, 0.3, 0.9)); float k = clamp(transformed.y / ${hgt.toFixed(3)}, 0.0, 1.0);
        transformed.x += sin(uTime * ${freq.toFixed(2)} + ph + transformed.z * 3.0) * ${amp.toFixed(3)} * k * k;
        transformed.z += cos(uTime * ${(freq * 0.8).toFixed(2)} + ph + transformed.x * 3.0) * ${(amp * 0.7).toFixed(3)} * k * k; }`);
  };
  mat.customProgramCacheKey = () => `sway${amp}_${freq}_${hgt}`;
  return mat;
}

// halfajok textúrája: a vászon teteje a fej, az alja a farok; x=192 a hát, x=64 a has, x=0/128 a két oldal
function fishTex(paint) {
  const t = canvasTexture(256, 128, (c, w, h) => {
    paint(c, w, h);
    // szemek a két oldalon
    for (const x of [0, 128, 256]) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, h * 0.12, 7, 0, 7); c.fill(); c.fillStyle = '#101418'; c.beginPath(); c.arc(x, h * 0.12, 4.6, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(x + 1.5, h * 0.12 - 1.5, 1.4, 0, 7); c.fill(); }
  });
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
const band = (c, w, h, v0, v1, col, edge) => { const y0 = (1 - v1) * h, y1 = (1 - v0) * h; if (edge) { c.fillStyle = edge; c.fillRect(0, y0 - 2.5, w, y1 - y0 + 5); } c.fillStyle = col; c.fillRect(0, y0, w, y1 - y0); };
const SPECIES = {
  clown: { L: 0.2, w: 0.07, h: 0.1, tail: 0.6, dorsal: 0.35, tex: () => fishTex((c, w, h) => { c.fillStyle = '#ff7417'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,190,90,.0)'); g.addColorStop(0.75, 'rgba(255,150,40,.35)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    band(c, w, h, 0.72, 0.8, '#fffaf2', '#15120f'); band(c, w, h, 0.42, 0.53, '#fffaf2', '#15120f'); band(c, w, h, 0.1, 0.16, '#fffaf2', '#15120f'); c.fillStyle = '#15120f'; c.fillRect(0, h - 6, w, 6); }) },
  bluetang: { L: 0.24, w: 0.06, h: 0.16, tail: 0.55, dorsal: 0.25, tex: () => fishTex((c, w, h) => { c.fillStyle = '#1f62e0'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#0d1f55'; for (const x0 of [140, 236]) { c.beginPath(); c.ellipse(x0 - 30, h * 0.5, 30, h * 0.32, 0, 0, 7); c.fill(); }
    c.fillStyle = '#1f62e0'; for (const x0 of [140, 236]) { c.beginPath(); c.ellipse(x0 - 34, h * 0.48, 14, h * 0.14, 0, 0, 7); c.fill(); }
    c.fillStyle = '#ffd21f'; c.fillRect(0, h * 0.86, w, h * 0.14); }) },
  yellowtang: { L: 0.22, w: 0.055, h: 0.17, tail: 0.5, dorsal: 0.3, tex: () => fishTex((c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#ffe23a'); g.addColorStop(0.25, '#ffd21a'); g.addColorStop(0.75, '#ffc40f'); g.addColorStop(1, '#ffe23a'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#fff8d8'; c.fillRect(0, h * 0.8, w, 3); }) },
  angel: { L: 0.18, w: 0.045, h: 0.22, tail: 0.5, dorsal: 0.6, tall: true, tex: () => fishTex((c, w, h) => { c.fillStyle = '#e9eef2'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0.6, 'rgba(255,200,60,0)'); g.addColorStop(0.75, 'rgba(255,190,40,.55)'); g.addColorStop(0.9, 'rgba(255,200,60,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    band(c, w, h, 0.78, 0.86, '#15181c'); band(c, w, h, 0.5, 0.6, '#15181c'); band(c, w, h, 0.18, 0.26, '#15181c'); }) },
  neon: { L: 0.13, w: 0.035, h: 0.05, tail: 0.6, dorsal: 0.25, tex: () => fishTex((c, w, h) => { c.fillStyle = '#cfd8e0'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8343a'; c.fillRect(20, h * 0.25, 88, h * 0.55); c.fillStyle = '#2fe0ff'; for (const x of [0, 128, 256]) c.fillRect(x - 7, 0, 14, h * 0.75); c.fillStyle = '#7a8a96'; c.fillRect(150, 0, 84, h); }) },
  parrot: { L: 0.34, w: 0.1, h: 0.14, tail: 0.6, dorsal: 0.3, tex: () => fishTex((c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3fd6b0'); g.addColorStop(0.5, '#28b5c9'); g.addColorStop(1, '#5aa2ff'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,120,190,.75)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(Math.random() * w, h * (0.25 + Math.random() * 0.55), 10, 5, 0, 0, 7); c.fill(); } c.fillStyle = '#ff7ac0'; c.fillRect(0, h * 0.9, w, h * 0.1); c.fillStyle = '#9af0d8'; c.fillRect(0, 0, w, h * 0.06); }) },
};
// hal geometria: a fej +z felé; a test hátul elvékonyodik, faroktüske és hátúszó
function fishGeo(sp) {
  const { L, w, h } = sp;
  const b = new THREE.SphereGeometry(1, 14, 9); b.rotateX(Math.PI / 2); // pólusok a z tengelyen: v=1 a fejnél
  const p = b.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const t = z < 0 ? Math.pow(-z, 1.6) : 0, k = 1 - 0.62 * t;
    x *= w * k; y *= h * k * (sp.tall && z < 0.2 ? 1.08 : 1); z *= L; if (z > 0) y -= h * 0.12 * z / L * (y < 0 ? 1 : 0.3);
    p.setXYZ(i, x, y, z);
  }
  b.computeVertexNormals();
  const finUV = (g, u, v) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v); return g; };
  const tri = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pts.length / 3 * 2).fill(0), 2)); g.computeVertexNormals(); return g; };
  const th = h * sp.tail * 1.6;
  const tail = tri([0, 0, -L * 0.85, 0, th, -L * 1.5, 0, 0, -L * 1.28, 0, 0, -L * 0.85, 0, 0, -L * 1.28, 0, -th, -L * 1.5]);
  const dh = h * (sp.tall ? 1.9 : 1) * sp.dorsal * 2;
  const dors = tri([0, h * 0.85, L * 0.35, 0, h * 0.8 + dh, -L * 0.45, 0, h * 0.6, -L * 0.6]);
  const parts = [b, finUV(tail, 0.5, 0.02), finUV(dors, 0.75, 0.45)];
  if (sp.tall) parts.push(finUV(tri([0, -h * 0.8, L * 0.1, 0, -h * 0.7, -L * 0.6, 0, -h * 0.8 - dh * 0.9, -L * 0.5]), 0.25, 0.4));
  else parts.push(finUV(tri([0, -h * 0.75, -L * 0.1, 0, -h * 0.55, -L * 0.6, 0, -h * 0.75 - h * 0.5, -L * 0.55]), 0.25, 0.3));
  // mellúszók
  for (const s of [-1, 1]) parts.push(finUV(tri([s * w * 0.9, -h * 0.15, L * 0.45, s * (w * 0.9 + h * 0.55), -h * 0.45, L * 0.1, s * w * 0.9, -h * 0.35, L * 0.25]), s < 0 ? 0 : 0.5, 0.75));
  const g = mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)));
  return g;
}
const FISH_MAT = (sp) => wiggle(new THREE.MeshStandardMaterial({ map: sp.tex(), roughness: 0.38, metalness: 0.15, side: THREE.DoubleSide }), sp.w * 0.45, 9 + 0.2 / sp.L, sp.L * 1.3);

export class LakeLife {
  constructor(scene, world) {
    this.world = world; const rnd = mulberry32(4243);
    this.group = new THREE.Group(); scene.add(this.group);
    const G = this.group;
    const depthAt = (x, z) => WATER - world.heightAt(x, z);
    const spot = (minD, maxD, rMax = LAKE.r, near = null) => {
      for (let k = 0; k < 400; k++) {
        let x, z;
        if (near) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * near.r; x = near.x + Math.cos(a) * r; z = near.z + Math.sin(a) * r; }
        else { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * rMax; x = LAKE.x + Math.cos(a) * r; z = LAKE.z + Math.sin(a) * r; }
        const d = depthAt(x, z); if (d > minD && d < maxD) return { x, z, d, y: world.heightAt(x, z) };
      }
      return null;
    };
    // korallkert a strand előtt (a sekélyből a mélybe lejtő parton)
    const GARDEN = { x: LAKE.x + Math.cos(BEACH.a) * 26, z: LAKE.z + Math.sin(BEACH.a) * 26, r: 16 };
    this.garden = GARDEN;

    // ---------- hínár ----------
    const weed = [];
    for (let k = 0; k < 140; k++) { const s = spot(1.4, 11); if (s) weed.push(s); }
    const blade = (() => { const g1 = new THREE.PlaneGeometry(0.26, 1, 1, 4), g2 = g1.clone(); g2.rotateY(Math.PI / 2); for (const g of [g1, g2]) { g.translate(0, 0.5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y * 0.6)); p.setZ(i, p.getZ(i) * (1 - y * 0.6)); } } return mergeGeometries([g1, g2]); })();
    this.weed = new THREE.InstancedMesh(blade, sway(new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide }), 0.35, 0.9, 1.0), weed.length);
    { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
      weed.forEach((w, i) => { const hgt = Math.min(w.d - 0.7, (w.d > 5 ? 2.2 : 0.8) + rnd() * (w.d > 5 ? 3 : 1.4)); const s = 0.8 + rnd() * 0.8;
        m.compose(new THREE.Vector3(w.x, w.y - 0.05, w.z), q.setFromEuler(e.set(0, rnd() * 3, 0)), new THREE.Vector3(s, hgt, s)); this.weed.setMatrixAt(i, m);
        this.weed.setColorAt(i, c.setHSL(0.22 + rnd() * 0.12, 0.6, 0.24 + rnd() * 0.14)); }); }
    G.add(this.weed);

    // ---------- statikus fenék: kövek, korallok, szivacsok (csúcsszínekkel egy hálóban) ----------
    const parts = [];
    const colorize = (g, col, vary = 0.08) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(col); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } void vary; g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
    const tipGrad = (g, c0, c1, h) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, a = new Float32Array(n * 3), A = new THREE.Color(c0), B = new THREE.Color(c1), c = new THREE.Color(); for (let i = 0; i < n; i++) { c.copy(A).lerp(B, smoothstep(0, h, p.getY(i))); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
    const place = (g, x, y, z, ry = 0, s = 1) => { g.scale(s, s, s); g.rotateY(ry); g.translate(x, y, z); parts.push(g); };
    // kövek
    for (let n = 0; n < 22; n++) { const s0 = spot(2.2, 12, LAKE.r * 0.9); if (!s0) continue; const s = 0.45 + rnd() * 1.1, g = new THREE.IcosahedronGeometry(s, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.9 + rnd() * 0.2), p.getY(i) * (0.55 + rnd() * 0.15), p.getZ(i)); g.computeVertexNormals(); place(colorize(g, rnd() < 0.5 ? '#7a7f72' : '#8b8676'), s0.x, s0.y + s * 0.12, s0.z, rnd() * 3); }
    // ágas korall
    const CORAL = ['#ff6fa8', '#ff8a3d', '#b07cff', '#ff5a5a', '#ffd24a', '#5fe0c8'];
    const branchCoral = (x, y, z, col, s) => {
      const segs = [];
      const grow = (px, py, pz, dx, dy, dz, len, r, depth) => {
        const g = new THREE.CylinderGeometry(r * 0.7, r, len, 5, 1, true); g.translate(0, len / 2, 0);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()); g.applyQuaternion(q); g.translate(px, py, pz); segs.push(g);
        const ex = px + dx * len, ey = py + dy * len, ez = pz + dz * len;
        if (depth > 0) for (let i = 0; i < 2 + (rnd() < 0.4 ? 1 : 0); i++) { const a = rnd() * 6.28, sp = 0.35 + rnd() * 0.45; grow(ex, ey, ez, dx * 0.6 + Math.cos(a) * sp, dy * 0.8 + 0.2, dz * 0.6 + Math.sin(a) * sp, len * (0.7 + rnd() * 0.15), r * 0.72, depth - 1); }
        else { const t = new THREE.IcosahedronGeometry(r * 1.1, 0); t.translate(ex, ey, ez); segs.push(t); }
      };
      for (let i = 0; i < 3; i++) { const a = rnd() * 6.28; grow(0, 0, 0, Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3, 0.26, 0.05, 2); }
      const g = tipGrad(mergeGeometries(segs.map((q) => q.toNonIndexed())), new THREE.Color(col).multiplyScalar(0.65), new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.25), 0.7);
      place(g, x, y, z, rnd() * 6, s);
    };
    // agykorall (barázdált félgömb)
    const brainCoral = (x, y, z, col, s) => { const g = new THREE.SphereGeometry(0.45, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2); const p = g.attributes.position, A = new THREE.Color(col), B = new THREE.Color(col).multiplyScalar(0.55), a = new Float32Array(p.count * 3), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), t = 0.5 + 0.5 * Math.sin(X * 26 + Math.sin(Z * 18) * 2.2 + Y * 9); p.setXYZ(i, X * (1 + t * 0.03), Y * 0.75 * (1 + t * 0.04), Z * (1 + t * 0.03)); c.copy(B).lerp(A, t); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); place(g.toNonIndexed(), x, y - 0.05, z, rnd() * 6, s); };
    // csőszivacs-csokor
    const tubes = (x, y, z, col, s) => { const segs = []; for (let i = 0; i < 4 + Math.floor(rnd() * 3); i++) { const h = 0.35 + rnd() * 0.55, r = 0.07 + rnd() * 0.05, g = new THREE.CylinderGeometry(r, r * 0.8, h, 10, 1, true); g.translate((rnd() - 0.5) * 0.35, h / 2, (rnd() - 0.5) * 0.35); g.rotateZ((rnd() - 0.5) * 0.4); segs.push(g.toNonIndexed()); }
      place(tipGrad(mergeGeometries(segs), new THREE.Color(col).multiplyScalar(0.6), col, 0.8), x, y, z, rnd() * 6, s); };
    // legyezőkorall: egy síkban elágazó vékony ágak
    const fan = (x, y, z, col, s) => { const segs = [];
      const grow = (px, py, dx, dy, len, r, depth) => { const g = new THREE.CylinderGeometry(r * 0.75, r, len, 4, 1, true); g.translate(0, len / 2, 0); g.rotateZ(-Math.atan2(dx, dy)); g.translate(px, py, 0); segs.push(g.toNonIndexed());
        const ex = px + dx * len, ey = py + dy * len; if (depth > 0) for (const k of [-1, 1]) { const a = Math.atan2(dx, dy) + k * (0.35 + rnd() * 0.35); grow(ex, ey, Math.sin(a), Math.cos(a), len * (0.72 + rnd() * 0.12), r * 0.75, depth - 1); } };
      grow(0, 0, 0, 1, 0.16, 0.035, 4);
      place(tipGrad(mergeGeometries(segs), new THREE.Color(col).multiplyScalar(0.55), col, 0.7), x, y, z, rnd() * 6, s * 1.3); };
    let nCor = 0;
    for (let k = 0; k < 60; k++) { const s0 = k < 38 ? spot(1.2, 6.5, 0, GARDEN) : spot(1.5, 8, LAKE.r * 0.8); if (!s0) continue; nCor++;
      const col = CORAL[Math.floor(rnd() * CORAL.length)], t = rnd(), s = 0.9 + rnd() * 0.9;
      if (t < 0.4) branchCoral(s0.x, s0.y - 0.03, s0.z, col, s); else if (t < 0.62) brainCoral(s0.x, s0.y, s0.z, rnd() < 0.5 ? '#c9d65a' : '#e88ab8', s); else if (t < 0.85) tubes(s0.x, s0.y - 0.03, s0.z, rnd() < 0.5 ? '#b56cff' : '#ffb13d', s); else fan(s0.x, s0.y - 0.02, s0.z, rnd() < 0.5 ? '#ff4f7a' : '#a55cff', s); }
    const bottom = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    bottom.receiveShadow = true; G.add(bottom); void nCor;

    // ---------- tengerirózsák (ringó csápok) bohóchalakkal ----------
    this.anem = [];
    for (let k = 0; k < 9; k++) { const s0 = spot(1.3, 5, 0, k < 6 ? GARDEN : { x: LAKE.x, z: LAKE.z, r: LAKE.r * 0.7 }); if (s0) this.anem.push({ ...s0, col: ['#ff7ab8', '#c48cff', '#ff9e6e', '#7fe3d1'][k % 4] }); }
    const anemGeo = (() => { const segs = []; const base = new THREE.CylinderGeometry(0.22, 0.3, 0.14, 14); base.translate(0, 0.07, 0); segs.push(base.toNonIndexed());
      for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 0.04 + Math.sqrt(i / 46) * 0.2, L = 0.24 + rnd() * 0.12, g = new THREE.CylinderGeometry(0.008, 0.022, L, 5); g.translate(0, L / 2, 0); g.rotateZ(-0.25 - r * 2.2); g.rotateY(-a); g.translate(Math.cos(a) * r, 0.12, Math.sin(a) * r); segs.push(g.toNonIndexed()); const tip = new THREE.SphereGeometry(0.016, 5, 3); tip.translate(0, L, 0); tip.rotateZ(-0.25 - r * 2.2); tip.rotateY(-a); tip.translate(Math.cos(a) * r, 0.12, Math.sin(a) * r); segs.push(tip.toNonIndexed()); }
      return tipGrad(mergeGeometries(segs), '#8a6a70', '#ffffff', 0.42); })();
    this.anemMesh = new THREE.InstancedMesh(anemGeo, sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), 0.06, 1.7, 0.45), this.anem.length);
    { const m = new THREE.Matrix4(), c = new THREE.Color(); this.anem.forEach((a, i) => { const s = 1.4 + rnd() * 0.6; a.top = a.y + 0.3 * s; m.compose(new THREE.Vector3(a.x, a.y - 0.02, a.z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); this.anemMesh.setMatrixAt(i, m); this.anemMesh.setColorAt(i, c.set(a.col)); }); }
    G.add(this.anemMesh);

    // ---------- tengeri csillagok és kagylók a homokon ----------
    { const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.07 : 0.2; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 2 }); g.rotateX(-Math.PI / 2);
      const stars = []; for (let k = 0; k < 26; k++) { const s0 = k < 14 ? spot(0.35, 3, 0, { x: LAKE.x + Math.cos(BEACH.a) * 40, z: LAKE.z + Math.sin(BEACH.a) * 40, r: 13 }) : spot(1, 7); if (s0) stars.push(s0); }
      this.stars = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }), stars.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
      stars.forEach((s, i) => { const k = 1.2 + rnd() * 0.8; m.compose(new THREE.Vector3(s.x, s.y + 0.03, s.z), q.setFromEuler(e.set(0, rnd() * 6.28, 0)), new THREE.Vector3(k, k, k)); this.stars.setMatrixAt(i, m); this.stars.setColorAt(i, c.set(['#ff7a2a', '#e8443a', '#ffb02e', '#b05cff'][i % 4])); });
      G.add(this.stars); }

    // ---------- csikóhalak ----------
    this.horses = [];
    for (let k = 0; k < 10; k++) { const s0 = spot(1.4, 6, 0, k < 6 ? GARDEN : { x: LAKE.x, z: LAKE.z, r: LAKE.r * 0.75 }); if (s0) this.horses.push({ x: s0.x, z: s0.z, y0: Math.min(WATER - 0.6, s0.y + 0.6 + rnd() * 1.2), ph: rnd() * 6.28, yaw: rnd() * 6.28, col: ['#ffcf3a', '#ff8a3a', '#ff7ab8', '#b98aff', '#5fd6c0'][k % 5] }); }
    this.seahorse = new THREE.InstancedMesh(seahorseGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), this.horses.length);
    { const c = new THREE.Color(); this.horses.forEach((h, i) => this.seahorse.setColorAt(i, c.set(h.col))); }
    G.add(this.seahorse);

    // ---------- halak ----------
    this.kinds = {}; this.fish = [];
    const addKind = (key, n) => { const sp = SPECIES[key]; const mesh = new THREE.InstancedMesh(fishGeo(sp), FISH_MAT(sp), n); mesh.frustumCulled = false; G.add(mesh); this.kinds[key] = { mesh, n: 0, sp }; };
    // rajok: körpálya a tó közepe körül, különböző mélységben
    const SCH = [
      { kind: 'neon', n: 34, r: 15, w: 0.34, spread: 1.6, depth: 0.45 }, { kind: 'neon', n: 24, r: 27, w: -0.26, spread: 1.4, depth: 0.3 },
      { kind: 'bluetang', n: 12, r: 21, w: -0.2, spread: 2.2, depth: 0.5 }, { kind: 'yellowtang', n: 14, r: 11, w: 0.24, spread: 2, depth: 0.55 },
      { kind: 'yellowtang', n: 10, r: 0, w: 0.3, spread: 2.4, depth: 0.5, garden: true }, { kind: 'bluetang', n: 8, r: 0, w: -0.25, spread: 2.6, depth: 0.45, garden: true },
      { kind: 'angel', n: 8, r: 0, w: 0.18, spread: 3, depth: 0.6, garden: true }, { kind: 'parrot', n: 6, r: 17, w: 0.12, spread: 4, depth: 0.75 },
    ];
    const counts = {}; for (const s of SCH) counts[s.kind] = (counts[s.kind] || 0) + s.n; counts.clown = this.anem.length * 3;
    for (const k in counts) addKind(k, counts[k]);
    this.schools = SCH.map((S, i) => ({ S, a: i * 1.3, x: LAKE.x, y: WATER - 2, z: LAKE.z }));
    SCH.forEach((S, si) => { const K = this.kinds[S.kind]; for (let i = 0; i < S.n; i++) this.fish.push({ K, id: K.n++, si, ox: (rnd() - 0.5) * 2 * S.spread, oy: (rnd() - 0.5) * S.spread * 0.5, oz: (rnd() - 0.5) * 2 * S.spread, ph: rnd() * 6.28, x: 0, y: WATER - 2, z: 0, yaw: rnd() * 6, s: 0.85 + rnd() * 0.3 }); });
    // bohóchalak: tengerirózsánként 3, kis körökön a csápok fölött
    this.clowns = []; this.anem.forEach((a, ai) => { for (let i = 0; i < 3; i++) this.clowns.push({ K: this.kinds.clown, id: this.kinds.clown.n++, a, ph: rnd() * 6.28, r: 0.35 + rnd() * 0.45, w: (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5), hide: 0, x: a.x, y: a.top, z: a.z, yaw: 0, s: i === 0 ? 1.15 : 0.85 + rnd() * 0.15, ai }); });

    for (const o of [this.weed, this.anemMesh, this.stars, this.seahorse]) o.frustumCulled = false;
    // a tó egészére közös vágógömb: ha a kamera másfelé néz, semmi sem rajzolódik
    const bs = new THREE.Sphere(new THREE.Vector3(LAKE.x, WATER - 4, LAKE.z), LAKE.r + 8); G.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = false; if (o.isInstancedMesh) { o.boundingSphere = bs; o.frustumCulled = true; } } });
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3();
    this.update(0.016, 0, null, true, []);
  }
  // diver: {x, y, z} ha búvár van a vízben; avoid: [{x, y, z, r}] (delfinek) — a halak kitérnek előlük
  update(dt, time, diver, near, avoid = []) {
    this.group.visible = near; if (!near) return;
    TIME.value = time;
    const W = this.world, m = this._m, q = this._q, e = this._e, v = this._v, s = this._s;
    const push = (o) => {
      if (diver) { const dx = o.x - diver.x, dy = o.y - diver.y, dz = o.z - diver.z, d = Math.hypot(dx, dy, dz); if (d < 2.6 && d > 0.01) { const k = (2.6 - d) / d; o.x += dx * k; o.y += dy * k * 0.5; o.z += dz * k; } }
      for (const a of avoid) { const dx = o.x - a.x, dy = o.y - a.y, dz = o.z - a.z, d = Math.hypot(dx, dy, dz), R = a.r; if (d < R && d > 0.01) { const k = (R - d) / d; o.x += dx * k; o.y += dy * k * 0.5; o.z += dz * k; } }
    };
    const put = (f, x, y, z, pitch = 0) => {
      const vx = x - f.x, vz = z - f.z; if (vx * vx + vz * vz > 1e-6) f.yaw = dampAngle(f.yaw, Math.atan2(vx, vz), 8, Math.max(dt, 0.016));
      f.x = x; f.y = y; f.z = z;
      q.setFromEuler(e.set(pitch, f.yaw + Math.sin(time * 3 + f.ph) * 0.08, 0, 'YXZ')); m.compose(v.set(x, y, z), q, s.setScalar(f.s));
      f.K.mesh.setMatrixAt(f.id, m);
    };
    for (const sc of this.schools) {
      sc.a += dt * sc.S.w * 0.9;
      if (sc.S.garden) { sc.x = this.garden.x + Math.cos(sc.a) * 7; sc.z = this.garden.z + Math.sin(sc.a * 1.3) * 6; }
      else { sc.x = LAKE.x + Math.cos(sc.a) * sc.S.r; sc.z = LAKE.z + Math.sin(sc.a) * sc.S.r * 0.85; }
      const bot = W.heightAt(sc.x, sc.z); sc.y = Math.min(WATER - 0.8, lerp(bot + 0.6, WATER - 0.6, sc.S.depth) + Math.sin(time * 0.3 + sc.S.r + sc.S.n) * 0.5);
    }
    for (const f of this.fish) {
      const sc = this.schools[f.si], wob = Math.sin(time * 1.3 + f.ph);
      const o = { x: sc.x + f.ox + Math.sin(time * 0.7 + f.ph) * 0.6, y: sc.y + f.oy + wob * 0.2, z: sc.z + f.oz + Math.cos(time * 0.6 + f.ph) * 0.6 };
      push(o);
      o.y = Math.min(o.y, WATER - 0.35); o.y = Math.max(o.y, W.heightAt(o.x, o.z) + 0.3);
      put(f, o.x, o.y, o.z, clamp((f.y - o.y) * 2, -0.4, 0.4));
    }
    for (const f of this.clowns) {
      const a = f.a, dd = diver ? Math.hypot(diver.x - a.x, diver.y - a.top, diver.z - a.z) : 99;
      f.hide = clamp(f.hide + (dd < 2.2 ? 2 : -0.6) * dt, 0, 1); // ha közel úszol, elbújnak a csápok közé
      const r = f.r * (1 - f.hide * 0.75), ang = time * f.w + f.ph;
      put(f, a.x + Math.cos(ang) * r, a.top + 0.1 + (0.35 + Math.sin(time * 1.7 + f.ph) * 0.12) * (1 - f.hide * 0.8), a.z + Math.sin(ang) * r);
    }
    this.horses.forEach((h, i) => {
      const y = h.y0 + Math.sin(time * 0.8 + h.ph) * 0.15; h.yaw += dt * 0.12 * (i % 2 ? 1 : -1);
      let x = h.x + Math.sin(time * 0.2 + h.ph) * 0.4, z = h.z + Math.cos(time * 0.17 + h.ph) * 0.4;
      if (diver) { const dx = x - diver.x, dz = z - diver.z, d = Math.hypot(dx, dz); if (d < 1.3 && d > 0.01) { x += dx / d * (1.3 - d); z += dz / d * (1.3 - d); } }
      q.setFromEuler(e.set(Math.sin(time * 0.9 + h.ph) * 0.08, h.yaw, Math.sin(time * 0.7 + h.ph) * 0.06)); m.compose(v.set(x, y, z), q, s.setScalar(1.5));
      this.seahorse.setMatrixAt(i, m);
    });
    this.seahorse.instanceMatrix.needsUpdate = true;
    for (const k in this.kinds) this.kinds[k].mesh.instanceMatrix.needsUpdate = true;
  }
}

// csikóhal: összetekert farok, hasas test, cső alakú orr, kis hátúszó és tarajos fej (csúcsszín: fehér test, fekete szem)
function seahorseGeo() {
  const segs = [];
  const tube = (pts, r0, r1, rad = 8) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(curve, pts.length * 6, 1, rad, false); const p = g.attributes.position, n = g.attributes.normal;
    // a cső vastagsága a hossz mentén változik
    const ring = rad + 1, N = p.count / ring;
    for (let i = 0; i < N; i++) { const t = i / (N - 1), r = lerp(r0, r1, t), c = curve.getPointAt(t);
      for (let j = 0; j < ring; j++) { const k = i * ring + j; p.setXYZ(k, c.x + n.getX(k) * r, c.y + n.getY(k) * r, c.z + n.getZ(k) * r); } }
    g.computeVertexNormals(); return g.toNonIndexed();
  };
  // törzs: nyaktól a has alá
  const body = tube([[0, 0.22, -0.005], [0, 0.17, 0.03], [0, 0.1, 0.045], [0, 0.04, 0.025], [0, -0.01, -0.005]], 0.035, 0.028);
  { const p = body.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), bulge = Math.exp(-Math.pow((y - 0.1) / 0.06, 2)) * 0.022; if (p.getZ(i) > 0.02) p.setZ(i, p.getZ(i) + bulge); } body.computeVertexNormals(); }
  segs.push([body, 1]);
  // farok: lefelé vékonyodik és előre tekeredik
  segs.push([tube([[0, -0.01, -0.005], [0, -0.06, -0.025], [0, -0.11, -0.02], [0, -0.14, 0.01], [0, -0.13, 0.04], [0, -0.1, 0.045], [0, -0.085, 0.025]], 0.026, 0.006, 7), 1]);
  // fej és orr
  { const h = new THREE.SphereGeometry(0.036, 12, 9); h.scale(0.85, 1, 1.1); h.translate(0, 0.25, 0.0); segs.push([h.toNonIndexed(), 1]); }
  { const s = new THREE.CylinderGeometry(0.011, 0.016, 0.07, 8); s.rotateX(Math.PI / 2 - 0.35); s.translate(0, 0.238, 0.05); segs.push([s.toNonIndexed(), 1]); }
  { const c = new THREE.ConeGeometry(0.016, 0.04, 6); c.translate(0, 0.29, -0.01); segs.push([c.toNonIndexed(), 1]); }
  // hátúszó
  { const g = new THREE.CircleGeometry(0.04, 8, Math.PI / 2, Math.PI); g.rotateY(Math.PI / 2); g.translate(0, 0.1, -0.03); segs.push([g.toNonIndexed(), 1]); }
  // szemek
  for (const sx of [-1, 1]) { const e = new THREE.SphereGeometry(0.009, 6, 4); e.translate(sx * 0.028, 0.258, 0.014); segs.push([e.toNonIndexed(), 0.05]); }
  const geos = segs.map(([g, b]) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); const n = g.attributes.position.count, a = new Float32Array(n * 3).fill(b); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; });
  return mergeGeometries(geos);
}
