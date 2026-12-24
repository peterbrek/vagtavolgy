import * as THREE from 'three';
import { LAKE, WATER, BEACH } from './world.js';
import { canvasTexture } from './geom.js';
import { clamp, lerp, mulberry32 } from './noise.js';
import { mergeStatic } from './props.js';

// Strand a tó északkeleti partján: homok, csíkos napernyők, nyugágyak, törölközők, homokvár, strandlabda (rúgható),
// úszógumi, bójasor, vízimentő-torony, öltözőkabinok, tábla, és egy hosszú fa stég létrával (a végéről a vízbe lehet ugrani).
const pol = (a, d) => ({ x: LAKE.x + Math.cos(a) * d, z: LAKE.z + Math.sin(a) * d });
const faceLake = (a) => Math.atan2(-Math.cos(a), -Math.sin(a)); // a helyi +z a tó közepe felé néz
const std = (c, r = 0.7, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o });
function stripes(cols, n, w = 256, h = 16, vertical = true) {
  const t = canvasTexture(w, h, (c, W, H) => { for (let i = 0; i < n; i++) { c.fillStyle = cols[i % cols.length]; if (vertical) c.fillRect(i * W / n, 0, W / n + 1, H); else c.fillRect(0, i * H / n, W, H / n + 1); } });
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function woodTex(base) {
  const t = canvasTexture(128, 128, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { c.strokeStyle = `rgba(${Math.random() < 0.5 ? '60,40,20' : '255,240,210'},${0.06 + Math.random() * 0.08})`; c.lineWidth = 1 + Math.random() * 2; const y = Math.random() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 6, w * 0.7, y + (Math.random() - 0.5) * 6, w, y); c.stroke(); } });
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const box = (g, w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
const cyl = (g, r0, r1, h, m, x, y, z, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };

export class Beach {
  constructor(scene, world) {
    this.world = world; const W = world, rnd = mulberry32(777);
    this.group = new THREE.Group(); scene.add(this.group);
    this.base = new THREE.Group(); this.summer = new THREE.Group(); this.group.add(this.base, this.summer);
    this.summerBoxes = [];
    const white = std('#f4f1ea', 0.6), red = std('#e0413a', 0.55), sand = std('#dcc490', 1.0);
    const deck = std('#ffffff', 0.85, { map: woodTex('#b08a5e') }), deck2 = std('#ffffff', 0.85, { map: woodTex('#9c7850') }), wet = std('#5e4a36', 0.9);

    // ---------- stég ----------
    { const ap = BEACH.a - 0.27, S = pol(ap, 57), E = pol(ap, 31), L = Math.hypot(E.x - S.x, E.z - S.z), A = { x: (E.x - S.x) / L, z: (E.z - S.z) / L }, B = { x: -A.z, z: A.x }, Wd = 2.4;
      const deckY = WATER + 0.72, yaw = Math.atan2(A.x, A.z);
      this.pier = { S, A, B, L, W: Wd, deckY, yaw };
      const g = new THREE.Group(); g.position.set(S.x, 0, S.z); g.rotation.y = yaw; this.base.add(g);
      for (let t = 0.12, i = 0; t < L; t += 0.25, i++) box(g, Wd, 0.05, 0.21, i % 3 === 1 ? deck2 : deck, 0, deckY - 0.025, t);
      for (const sx of [-1, 1]) box(g, 0.12, 0.18, L, wet, sx * (Wd / 2 - 0.25), deckY - 0.14, L / 2);
      for (let t = 0.4; t < L; t += 2.6) for (const sx of [-1, 1]) { const wx = S.x + A.x * t + B.x * sx * (Wd / 2 - 0.1) * -1, wz = S.z + A.z * t + B.z * sx * (Wd / 2 - 0.1) * -1, bot = W.heightAt(wx, wz) - 0.3; cyl(g, 0.09, 0.1, deckY - bot, wet, sx * (Wd / 2 - 0.1), (deckY + bot) / 2 - 0.02, t, 8); }
      // a végén oszlopok, pad, mentőöv, létra
      for (const sx of [-1, 1]) cyl(g, 0.1, 0.1, 0.55, deck2, sx * (Wd / 2 - 0.1), deckY + 0.27, L - 0.15, 8);
      { const bx = 0, bz = L - 1.2; box(g, 1.5, 0.06, 0.4, deck, bx, deckY + 0.45, bz); for (const sx of [-0.6, 0.6]) box(g, 0.08, 0.42, 0.36, deck2, bx + sx, deckY + 0.21, bz); }
      { cyl(g, 0.05, 0.05, 1.3, white, Wd / 2 - 0.12, deckY + 0.65, L - 3.2, 8); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.075, 8, 18), std('#ffffff', 0.5, { map: stripes(['#e0413a', '#f4f1ea'], 8) })); ring.position.set(Wd / 2 - 0.12, deckY + 1.0, L - 3.05); ring.rotation.y = Math.PI / 2; ring.castShadow = true; g.add(ring); }
      { const steel = std('#c9ced4', 0.3, { metalness: 0.85 }); for (const sx of [-0.28, 0.28]) { cyl(g, 0.025, 0.025, 2.1, steel, sx, deckY - 0.25, L + 0.08, 8); const top = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 10, Math.PI), steel); top.position.set(sx, deckY + 0.8, L - 0.08); top.rotation.y = Math.PI / 2; g.add(top); }
        for (let y = deckY - 0.15; y > WATER - 1.3; y -= 0.3) box(g, 0.56, 0.03, 0.05, steel, 0, y, L + 0.08); }
      // lépcső a homokról
      { const gy = W.heightAt(S.x - A.x * 0.4, S.z - A.z * 0.4), hh = Math.max(0.05, deckY - gy); box(g, Wd, hh * 0.66, 0.36, deck2, 0, gy + hh * 0.33, -0.2); box(g, Wd, hh * 0.33, 0.36, deck, 0, gy + hh * 0.17, -0.55); }
      const cb = W.addBox(S.x + A.x * L / 2, S.z + A.z * L / 2, Wd / 2, L / 2, yaw, deckY + 0.5); cb.only = 'horse'; // a lovat és a kocsit megállítja, gyalog fel lehet menni
      this.ladder = { x: S.x + A.x * (L + 0.6), z: S.z + A.z * (L + 0.6) };
    }

    // ---------- vízimentő-torony ----------
    { const p = pol(BEACH.a, 64), y = W.heightAt(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y, p.z); g.rotation.y = faceLake(BEACH.a); this.base.add(g);
      const H = 2.5;
      for (const [a, c] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) box(g, 0.14, H + 0.3, 0.14, white, a, H / 2 - 0.15, c);
      for (const s of [-1, 1]) { box(g, 0.06, 2.3, 0.08, white, s * 0.8, H / 2, 0, 0.6, 0, 0); box(g, 0.06, 2.3, 0.08, white, 0, H / 2, s * 0.8, 0, 0, 0.6); }
      box(g, 2.1, 0.12, 2.1, white, 0, H, 0);
      // fülke: piros mellvéd, oszlopok, fehér tető, zászló
      box(g, 2.0, 0.85, 0.06, red, 0, H + 0.48, 1.0); for (const s of [-1, 1]) box(g, 0.06, 0.85, 2.0, red, s * 1.0, H + 0.48, 0); box(g, 2.0, 1.6, 0.06, white, 0, H + 0.86, -1.0);
      for (const [a, c] of [[-0.97, 0.97], [0.97, 0.97]]) box(g, 0.07, 1.65, 0.07, white, a, H + 0.85, c);
      { const r = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.7, 4), std('#ffffff', 0.6, { map: stripes(['#e0413a', '#f4f1ea'], 8) })); r.position.set(0, H + 2.0, 0); r.rotation.y = Math.PI / 4; r.castShadow = true; g.add(r); }
      cyl(g, 0.03, 0.03, 1.5, white, 0, H + 2.9, 0, 6); { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.42), std('#e0413a', 0.7, { side: THREE.DoubleSide })); f.position.set(0.36, H + 3.4, 0); g.add(f); }
      { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 8, 18), std('#ffffff', 0.5, { map: stripes(['#e0413a', '#f4f1ea'], 8) })); ring.position.set(0, H + 0.55, 1.06); g.add(ring); }
      // létra hátul
      { const g2 = new THREE.Group(); g2.position.set(0, 0, -1.3); g2.rotation.x = -0.32; g.add(g2); for (const s of [-0.3, 0.3]) box(g2, 0.06, H + 0.4, 0.06, white, s, (H + 0.4) / 2, 0); for (let yy = 0.3; yy < H; yy += 0.32) box(g2, 0.6, 0.04, 0.06, white, 0, yy, 0); }
      W.addBox(p.x, p.z, 0.95, 0.95, faceLake(BEACH.a), 99);
      this.tower = p;
    }

    // ---------- öltözőkabinok ----------
    [['#2f86d6', 0.6], ['#e0413a', 0.665], ['#f0b928', 0.73]].forEach(([col, a]) => {
      const p = pol(a, 69), y = W.heightAt(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y, p.z); g.rotation.y = faceLake(a); this.base.add(g);
      const m = std('#ffffff', 0.7, { map: stripes([col, '#f6f2ea'], 10) });
      box(g, 1.5, 2.2, 1.5, m, 0, 1.1, 0); box(g, 0.75, 1.75, 0.04, std(col, 0.6), 0, 0.98, 0.76); { const h = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), std('#d8d8d8', 0.3, { metalness: 0.8 })); h.position.set(0.25, 1.0, 0.8); g.add(h); }
      { const sh = new THREE.Shape(); sh.moveTo(-0.9, 0); sh.lineTo(0.9, 0); sh.lineTo(0, 0.6); sh.lineTo(-0.9, 0); const rg = new THREE.ExtrudeGeometry(sh, { depth: 1.75, bevelEnabled: false }); rg.translate(0, 0, -0.875);
        const roof = new THREE.Mesh(rg, std('#f6f2ea', 0.6)); roof.position.set(0, 2.24, 0); roof.castShadow = true; g.add(roof); }
      box(g, 1.6, 0.06, 1.6, std(col, 0.6), 0, 2.22, 0);
      W.addBox(p.x, p.z, 0.8, 0.8, faceLake(a), 3);
    });

    // ---------- tábla ----------
    { const a = BEACH.a - 0.1, p = pol(a, 72), y = W.heightAt(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y, p.z); g.rotation.y = faceLake(a) + Math.PI; this.base.add(g);
      const tex = canvasTexture(512, 192, (c, w, h) => { c.fillStyle = '#1f7fd0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffffff'; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20);
        c.fillStyle = '#ffffff'; c.font = '900 92px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('STRAND', w / 2, h * 0.42);
        c.strokeStyle = '#bfe6ff'; c.lineWidth = 7; for (let k = 0; k < 2; k++) { c.beginPath(); for (let x = 60; x <= w - 60; x += 4) { const yy = h * (0.75 + k * 0.1) + Math.sin(x * 0.05) * 7; x === 60 ? c.moveTo(x, yy) : c.lineTo(x, yy); } c.stroke(); } });
      tex.colorSpace = THREE.SRGBColorSpace;
      const brd = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.08), [deck2, deck2, deck2, deck2, std('#ffffff', 0.6, { map: tex }), std('#ffffff', 0.6, { map: tex })]); brd.position.set(0, 2.1, 0); brd.castShadow = true; brd.userData.dynamic = true; g.add(brd);
      for (const s of [-1, 1]) cyl(g, 0.06, 0.06, 2.6, deck2, s * 1.0, 1.3, -0.06, 8);
      W.addCircle(p.x, p.z, 1.0, 3);
    }

    // ---------- napernyők, nyugágyak, törölközők ----------
    const UCOL = ['#e0413a', '#2f86d6', '#f0b928', '#3aa860', '#ff7ab0'];
    [[0.24, 57.5], [0.36, 59], [0.48, 57.5], [0.6, 59], [0.71, 57.5]].forEach(([a, d], i) => {
      const p = pol(a, d), y = W.heightAt(p.x, p.z), col = UCOL[i % UCOL.length], g = new THREE.Group(); g.position.set(p.x, y, p.z); g.rotation.y = faceLake(a); this.summer.add(g);
      const U = new THREE.Group(); g.add(U); U.rotation.set(-0.07, 0, (rnd() - 0.5) * 0.14);
      cyl(U, 0.028, 0.028, 2.35, white, 0, 1.15, 0, 8);
      const can = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.48, 16, 1, true), std('#ffffff', 0.75, { map: stripes([col, '#f6f2ea'], 16), side: THREE.DoubleSide })); can.position.set(0, 2.32, 0); can.castShadow = true; U.add(can);
      { const k = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), white); k.position.set(0, 2.6, 0); U.add(k); }
      this.summerBoxes.push(W.addCircle(p.x, p.z, 0.12, 2.5));
      // nyugágy az ernyő mellett, a tó felé fordítva
      const side = i % 2 ? 1 : -1, lx = side * 0.95;
      const L = new THREE.Group(); L.position.set(lx, 0, 0.15); g.add(L); L.rotation.y = side * 0.12;
      const cm = std(UCOL[(i + 2) % UCOL.length], 0.85);
      for (const sx of [-0.3, 0.3]) { box(L, 0.05, 0.05, 1.8, white, sx, 0.3, 0); for (const sz of [-0.8, 0.75]) box(L, 0.05, 0.3, 0.05, white, sx, 0.15, sz); }
      box(L, 0.58, 0.05, 1.15, cm, 0, 0.35, 0.25); box(L, 0.58, 0.05, 0.75, cm, 0, 0.55, -0.55, 0.62);
      const wp = { x: p.x + Math.cos(g.rotation.y) * lx + Math.sin(g.rotation.y) * 0.15, z: p.z - Math.sin(g.rotation.y) * lx + Math.cos(g.rotation.y) * 0.15 };
      this.summerBoxes.push(W.addBox(wp.x, wp.z, 0.35, 0.95, g.rotation.y, 0.6));
    });
    [[0.3, 55.2, ['#ff7ab0', '#ffffff', '#ffd23a']], [0.43, 55.6, ['#2f86d6', '#ffffff']], [0.55, 55.0, ['#3aa860', '#f0b928', '#ffffff']], [0.66, 55.5, ['#e0413a', '#ffffff']]].forEach(([a, d, cols], i) => {
      const p = pol(a, d), y = W.heightAt(p.x, p.z), t = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.015, 1.85), std('#ffffff', 0.95, { map: stripes(cols, cols.length * 3, 16, 256, false) }));
      t.position.set(p.x, y + 0.02, p.z); t.rotation.order = 'YXZ'; t.rotation.set(Math.atan(0.07), faceLake(a) + (rnd() - 0.5) * 0.4, 0); t.receiveShadow = true; this.summer.add(t); void i;
    });
    // homokvár
    { const a = BEACH.a + 0.08, p = pol(a, 53.6), y = W.heightAt(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y - 0.03, p.z); g.rotation.y = faceLake(a); this.summer.add(g);
      cyl(g, 0.55, 0.62, 0.28, sand, 0, 0.14, 0, 16);
      for (const [x, z] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) { cyl(g, 0.12, 0.14, 0.42, sand, x, 0.45, z, 10); const c = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.2, 10), sand); c.position.set(x, 0.76, z); g.add(c); }
      cyl(g, 0.22, 0.25, 0.62, sand, 0, 0.58, 0, 12); { const c = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.3, 12), sand); c.position.set(0, 1.04, 0); g.add(c); }
      for (let k = 0; k < 8; k++) { const ang = k / 8 * Math.PI * 2; box(g, 0.08, 0.08, 0.08, sand, Math.cos(ang) * 0.24, 0.92, Math.sin(ang) * 0.24); }
      cyl(g, 0.008, 0.008, 0.35, white, 0, 1.3, 0, 4); { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.1), std('#e0413a', 0.7, { side: THREE.DoubleSide })); f.position.set(0.09, 1.42, 0); g.add(f); }
      { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 12), std('#2f86d6', 0.5)); b.position.set(0.75, 0.08, 0.3); g.add(b); const h = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.01, 4, 10, Math.PI), std('#2f86d6', 0.5)); h.position.set(0.75, 0.2, 0.3); g.add(h); }
    }
    mergeStatic(this.base); mergeStatic(this.summer);

    // ---------- mozgó apróságok: strandlabda, úszógumi, bójasor ----------
    { const tex = canvasTexture(256, 128, (c, w, h) => { const cols = ['#e0413a', '#ffffff', '#2f86d6', '#ffffff', '#f0b928', '#ffffff']; for (let i = 0; i < 6; i++) { c.fillStyle = cols[i]; c.fillRect(i * w / 6, 0, w / 6 + 1, h); } c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, 10); c.fillRect(0, h - 10, w, 10); }); tex.colorSpace = THREE.SRGBColorSpace;
      const p = pol(BEACH.a - 0.04, 54.5);
      this.ball = { mesh: new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14), std('#ffffff', 0.35, { map: tex })), x: p.x, z: p.z, y: W.heightAt(p.x, p.z) + 0.24, vx: 0, vz: 0, vy: 0, home: p, q: new THREE.Quaternion() };
      this.ball.mesh.castShadow = true; this.summer.add(this.ball.mesh); }
    { const p = pol(BEACH.a + 0.15, 46.5); this.ring = { mesh: new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.12, 10, 22), std('#ffffff', 0.4, { map: stripes(['#ff5a8a', '#ffffff'], 10) })), x: p.x, z: p.z, ph: 0 };
      this.ring.mesh.rotation.x = Math.PI / 2; this.ring.mesh.castShadow = true; this.summer.add(this.ring.mesh); }
    { const pts = []; for (let a = BEACH.a - 0.38; a <= BEACH.a + 0.38; a += 1.1 / 29) pts.push(pol(a, 29));
      this.buoys = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 10, 8), std('#ffffff', 0.4), pts.length); this.buoyPts = pts; const c = new THREE.Color();
      pts.forEach((_, i) => this.buoys.setColorAt(i, c.set(i % 2 ? '#f6f2ea' : '#e0413a'))); this.summer.add(this.buoys); }
    // ide visz a menü „Strand” gombja
    { const p = pol(BEACH.a, 58); this.spawn = { x: p.x, z: p.z, yaw: faceLake(BEACH.a) }; }
    this.center = pol(BEACH.a, 55);
    this.update(0, 0, []);
  }
  // gyalog a stégen: rajta áll-e (a széle 15 cm-rel beljebb)
  onPier(x, z, m = 0.15) { const P = this.pier, dx = x - P.S.x, dz = z - P.S.z, t = dx * P.A.x + dz * P.A.z, l = dx * P.B.x + dz * P.B.z; return t > -0.1 && t < P.L + 0.02 && Math.abs(l) < P.W / 2 - m; }
  // a stég mellé (a közelebbi oldalra), ha valaki alá került
  outSide(x, z) { const P = this.pier, dx = x - P.S.x, dz = z - P.S.z, t = dx * P.A.x + dz * P.A.z, l = dx * P.B.x + dz * P.B.z, l2 = (l < 0 ? -1 : 1) * (P.W / 2 + 0.35); return { x: P.S.x + P.A.x * t + P.B.x * l2, z: P.S.z + P.A.z * t + P.B.z * l2 }; }
  pierT(x, z) { const P = this.pier; return (x - P.S.x) * P.A.x + (z - P.S.z) * P.A.z; }
  // az úszó nem úszik át a stég oszlopain
  pushSwimmer(p) { const P = this.pier, dx = p.x - P.S.x, dz = p.z - P.S.z, t = dx * P.A.x + dz * P.A.z, l = dx * P.B.x + dz * P.B.z;
    if (t > 0 && t < P.L + 0.4) for (const s of [-1, 1]) { const pl = s * (P.W / 2 - 0.1), tt = Math.round((t - 0.4) / 2.6) * 2.6 + 0.4, ex = t - tt, el = l - pl, d = Math.hypot(ex, el); if (d < 0.42 && d > 1e-3) { const k = 0.42 / d; const nt = tt + ex * k, nl = pl + el * k; p.x = P.S.x + P.A.x * nt + P.B.x * nl; p.z = P.S.z + P.A.z * nt + P.B.z * nl; } } }
  setSeason(k) { const on = k !== 'tel'; this.summer.visible = on; for (const b of this.summerBoxes) b.off = !on; this.on = on; }
  cull(cx, cz) { this.group.visible = Math.hypot(cx - this.center.x, cz - this.center.z) < 300; }
  // movers: [{x, z, vx, vz, r}] — gyalogos, ló: a labdát el lehet rúgni
  update(dt, time, movers) {
    if (!this.on && this.on !== undefined) return null;
    const W = this.world; let kicked = null;
    // bóják és úszógumi ringanak a vízen
    { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
      this.buoyPts.forEach((p, i) => { m.compose(v.set(p.x, WATER + 0.03 + Math.sin(time * 1.6 + i * 0.7) * 0.04, p.z), q.setFromEuler(e.set(Math.sin(time * 1.3 + i) * 0.15, 0, 0)), s); this.buoys.setMatrixAt(i, m); });
      this.buoys.instanceMatrix.needsUpdate = true; }
    { const R = this.ring; R.ph += dt; R.mesh.position.set(R.x + Math.sin(time * 0.13) * 1.2, WATER + 0.04 + Math.sin(time * 1.4) * 0.04, R.z + Math.cos(time * 0.11) * 1.2); R.mesh.rotation.set(Math.PI / 2 + Math.sin(time * 1.1) * 0.06, Math.sin(time * 0.9) * 0.06, time * 0.1); }
    // strandlabda: rúgás, pattogás, gurulás a homokon, úszik a vízen
    const b = this.ball; if (dt <= 0) { b.mesh.position.set(b.x, b.y, b.z); return null; }
    for (const m of movers) {
      const dx = b.x - m.x, dz = b.z - m.z, d = Math.hypot(dx, dz), R = m.r + 0.24;
      if (d < R && d > 1e-3 && Math.abs(b.y - (m.y ?? b.y)) < 1.6) {
        const nx = dx / d, nz = dz / d; b.x = m.x + nx * R; b.z = m.z + nz * R;
        const rel = (m.vx * nx + m.vz * nz) - (b.vx * nx + b.vz * nz);
        if (rel > 0.15) { const sp = Math.hypot(m.vx, m.vz); b.vx += nx * rel * 1.5 + m.vx * 0.35; b.vz += nz * rel * 1.5 + m.vz * 0.35; b.vy = Math.max(b.vy, 1.2 + sp * 0.55); kicked = clamp(sp / 4, 0.3, 1); }
      }
    }
    const g0 = W.heightAt(b.x, b.z), inWater = g0 < WATER - 0.12, floor = inWater ? WATER + 0.1 + Math.sin(time * 1.5) * 0.03 : g0 + 0.24;
    b.vy -= 9.8 * dt; b.y += b.vy * dt;
    if (b.y <= floor) { b.y = floor; if (inWater) { b.vy *= 0.2; } else { b.vy = Math.abs(b.vy) > 1.2 ? -b.vy * 0.45 : 0; } }
    const fr = Math.exp(-dt * (inWater ? 0.6 : b.y > floor + 0.05 ? 0.15 : 1.1));
    b.vx *= fr; b.vz *= fr;
    const px = b.x, pz = b.z; b.x += b.vx * dt; b.z += b.vz * dt;
    const p = { x: b.x, z: b.z }; W.resolve(p, 0.24, Math.max(0, b.y - floor), 'foot'); if (Math.abs(p.x - b.x) + Math.abs(p.z - b.z) > 1e-3) { b.vx *= -0.5; b.vz *= -0.5; b.x = p.x; b.z = p.z; }
    // ne guruljon el messzire
    const dh = Math.hypot(b.x - LAKE.x, b.z - LAKE.z); if (dh > LAKE.r + 45) { b.x = lerp(b.x, px, 1); b.z = lerp(b.z, pz, 1); b.vx *= -0.5; b.vz *= -0.5; }
    // gurulás
    const mv = Math.hypot(b.x - px, b.z - pz); if (mv > 1e-4 && !inWater) { const ax = new THREE.Vector3(b.z - pz, 0, -(b.x - px)).normalize(); b.q.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, mv / 0.24)); }
    b.mesh.position.set(b.x, b.y, b.z); b.mesh.quaternion.copy(b.q);
    return kicked;
  }
  resetBall() { const b = this.ball; b.x = b.home.x; b.z = b.home.z; b.vx = b.vz = b.vy = 0; b.y = this.world.heightAt(b.x, b.z) + 0.24; }
}
