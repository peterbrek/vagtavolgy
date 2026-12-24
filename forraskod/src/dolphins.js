import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAKE, WATER } from './world.js';
import { loft } from './geom.js';
import { clamp, lerp, smoothstep, damp, dampAngle, wrapAngle } from './noise.js';

// Delfinek a tóban: három delfin (köztük egy borjú) körbe úszik a mély vízben, és időnként egymás után kiugrik a vízből
// (néha pörögve). Ha úszol, közelebb jönnek; ha lemerülsz, odaúsznak hozzád, és körbeúsznak. Télen a jég alatt maradnak.
const TOP = new THREE.Color('#4b5a69'), SIDE = new THREE.Color('#8e9ba7'), BELLY = new THREE.Color('#efe9e4');
function shade(g, eye = false) {
  g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  const n = g.attributes.normal, p = g.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    if (eye) c.set('#121417');
    else { const t = n.getY(i) + p.getY(i) * 0.8; c.copy(t > 0.1 ? SIDE.clone().lerp(TOP, smoothstep(0.1, 0.65, t)) : BELLY.clone().lerp(SIDE, smoothstep(-0.55, 0.05, t))); }
    a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
function finShape(pts) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i += 2) s.quadraticCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]); return s; }
function buildGeo() {
  // törzs: csőr, homlok (dinnye), test, a farokcsonk elejéig; a fej a +z irányba néz
  const R = (z, rx, ry, y = 0) => ({ p: [0, y, z], rx, ry });
  const body = loft([R(1.27, 0.03, 0.025, -0.03), R(1.16, 0.055, 0.045, -0.035), R(1.04, 0.09, 0.09, -0.02), R(0.93, 0.15, 0.18, 0.02), R(0.74, 0.2, 0.24, 0.02), R(0.45, 0.245, 0.285, 0.0), R(0.1, 0.24, 0.28, 0.0), R(-0.25, 0.18, 0.215, 0.0), R(-0.52, 0.1, 0.15, 0.01)], { radial: 20, sub: 4, power: 2 });
  const dorsal = new THREE.ExtrudeGeometry(finShape([[0.1, 0.22], [-0.05, 0.42], [-0.32, 0.6], [-0.2, 0.42], [-0.3, 0.2]]), { depth: 0.035, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 6 });
  dorsal.rotateY(-Math.PI / 2); dorsal.translate(-0.018, 0, 0); { const p = dorsal.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * 1 - 0.0); }
  // a ShapeGeometry x tengelye itt a z (előre), y fölfelé
  { const p = dorsal.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, z, p.getY(i), -x); } }
  const flip = [];
  for (const s of [-1, 1]) { const f = new THREE.SphereGeometry(1, 12, 8); f.scale(0.03, 0.075, 0.17); f.translate(0, 0, -0.1); f.rotateZ(s * 1.1); f.rotateY(s * 0.5); f.rotateX(0.35); f.translate(s * 0.2, -0.13, 0.48); flip.push(f); }
  const eyes = []; for (const s of [-1, 1]) { const e = new THREE.SphereGeometry(0.022, 8, 6); e.translate(s * 0.158, 0.035, 0.8); eyes.push(shade(e, true)); }
  const front = mergeGeometries([shade(body), shade(dorsal), ...flip.map((f) => shade(f)), ...eyes]);
  // farok: farokcsonk és a vízszintes farokúszó (a csuklópont a test végén)
  const ped = loft([R(0.02, 0.1, 0.15, 0.0), R(-0.28, 0.065, 0.115, 0.0), R(-0.52, 0.035, 0.05, 0.0), R(-0.6, 0.02, 0.022, 0.0)], { radial: 14, sub: 4, power: 2 });
  const fl = new THREE.ExtrudeGeometry(finShape([[0, 0.05], [0.18, 0.06], [0.4, -0.12], [0.36, -0.2], [0.24, -0.16], [0.12, -0.12], [0, -0.06], [-0.12, -0.12], [-0.24, -0.16], [-0.36, -0.2], [-0.4, -0.12], [-0.18, 0.06], [0, 0.05]]), { depth: 0.025, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 6 });
  fl.rotateX(-Math.PI / 2); fl.translate(0, -0.012, -0.55);
  const tail = mergeGeometries([shade(ped), shade(fl)]);
  return { front, tail };
}

export class Dolphins {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    const { front, tail } = buildGeo();
    const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25 });
    this.list = [];
    // vezér, társ, borjú
    [[1.05, 0, 0], [1.0, -2.2, 3.4], [0.66, 1.6, 1.8]].forEach(([s, off, lag], i) => {
      const root = new THREE.Group(), pitchG = new THREE.Group(); root.add(pitchG);
      const fm = new THREE.Mesh(front, mat); fm.castShadow = true; pitchG.add(fm);
      const tg = new THREE.Group(); tg.position.set(0, 0.01, -0.52); pitchG.add(tg); const tm = new THREE.Mesh(tail, mat); tm.castShadow = true; tg.add(tm);
      root.scale.setScalar(s * 1.05); this.group.add(root);
      this.list.push({ root, pitchG, tg, s, off, lag, i, x: LAKE.x + 20, y: WATER - 1.6, z: LAKE.z, yaw: 0, pitch: 0, roll: 0, ph: i * 1.7, jump: null, wasUp: false });
    });
    this.a = 0; this.cx = LAKE.x; this.cz = LAKE.z; this.rad = 19; this.nextJump = 5; this.mode = 'roam'; this.cool = 0;
    this.leader = this.list[0];
  }
  // ctx: { swimmer: {x,z} | null, diver: {x,y,z} | null, frozen, near }
  update(dt, time, ctx, bottomAt) {
    const ev = [];
    const vis = ctx.near && !ctx.frozen; this.group.visible = vis; if (!vis) return ev;
    const D = ctx.diver, Sw = ctx.swimmer;
    // hová úsznak: alapból a tó közepe körül; úszó közelében arrébb tolódik a kör; búvárt körbeúszkálnak
    let cx = LAKE.x, cz = LAKE.z, rad = 19, depth = 1.5, speed = 4.4;
    const pd = D ? Math.hypot(D.x - this.leader.x, D.z - this.leader.z) : 99;
    if (D && (pd < 26 || this.mode === 'play')) { this.mode = 'play'; cx = D.x; cz = D.z; rad = 7; depth = clamp(WATER - D.y, 1.4, 6); speed = 3.2; }
    else { this.mode = 'roam'; if (Sw) { const k = 0.45 * smoothstep(40, 12, Math.hypot(Sw.x - LAKE.x, Sw.z - LAKE.z) - 0); cx = lerp(LAKE.x, Sw.x, 0.4 + k * 0); cz = lerp(LAKE.z, Sw.z, 0.4); rad = 14; } }
    // a kör ne lógjon ki a sekély vízbe
    { const dc = Math.hypot(cx - LAKE.x, cz - LAKE.z), lim = Math.max(0, LAKE.r * 0.62 - rad); if (dc > lim && this.mode !== 'play') { cx = LAKE.x + (cx - LAKE.x) / dc * lim; cz = LAKE.z + (cz - LAKE.z) / dc * lim; } }
    this.cx = damp(this.cx, cx, 0.6, dt); this.cz = damp(this.cz, cz, 0.6, dt); this.rad = damp(this.rad, rad, 0.5, dt);
    this.a += dt * speed / Math.max(this.rad, 3);
    // ugrás: a csapat egymás után ugrik ki (búvár mellett ritkábban)
    this.nextJump -= dt;
    if (this.nextJump < 0) {
      this.nextJump = (this.mode === 'play' ? 14 : 6) + Math.random() * 6;
      const spin = Math.random() < 0.3;
      for (const d of this.list) if (!d.jump && WATER - bottomAt(d.x, d.z) > 2.4 && !(Sw && Math.hypot(Sw.x - d.x, Sw.z - d.z) < 6)) d.jump = { t: -d.i * 0.5 - (d.i === 2 ? 0.2 : 0), spin: spin || (d.i === 2 && Math.random() < 0.5) };
    }
    for (const d of this.list) {
      // a pályán: a vezér a körön, a többiek kicsit mögötte, oldalt
      const a = this.a - d.lag / Math.max(this.rad, 3), r = this.rad + d.off * (this.mode === 'play' ? 0.5 : 1);
      let tx = this.cx + Math.cos(a) * r, tz = this.cz + Math.sin(a) * r;
      // sekély vízbe nem úsznak: a cél a tó közepe felé tolódik
      for (let k = 0; k < 12 && WATER - bottomAt(tx, tz) < 2.0; k++) { const dx = LAKE.x - tx, dz = LAKE.z - tz, l = Math.hypot(dx, dz) || 1; tx += dx / l * 2; tz += dz / l * 2; }
      const px = d.x, pz = d.z;
      d.x = damp(d.x, tx, 2.2, dt); d.z = damp(d.z, tz, 2.2, dt);
      const vx = (d.x - px) / Math.max(dt, 1e-4), vz = (d.z - pz) / Math.max(dt, 1e-4), sp = Math.hypot(vx, vz);
      if (sp > 0.2) d.yaw = dampAngle(d.yaw, Math.atan2(vx, vz), 5, dt);
      // a búvárt nem úszzák át
      if (D) { const ex = d.x - D.x, ez = d.z - D.z, e = Math.hypot(ex, ez); if (e < 2.4 && e > 1e-3) { d.x = D.x + ex / e * 2.4; d.z = D.z + ez / e * 2.4; } }
      let y = WATER - depth - 0.3 * Math.sin(time * 0.9 + d.ph) - d.i * 0.15, pitch = Math.cos(time * 0.9 + d.ph) * 0.12, roll = 0, beat = 1;
      const bot = bottomAt(d.x, d.z) + 0.8; if (y < bot) y = bot;
      if (d.jump) {
        const J = d.jump; J.t += dt; const t = J.t;
        if (t >= 0) {
          const RISE = 0.9, VY = 5.4, G = 9.8, AIR = 2 * VY / G, SURF = WATER - 0.25;
          if (t < RISE) { const k = smoothstep(0, 1, t / RISE); y = lerp(y, SURF, k); pitch = lerp(pitch, Math.atan2(VY, Math.max(sp, 3)), k); }
          else if (t < RISE + AIR) { const u = t - RISE; y = SURF + VY * u - 0.5 * G * u * u; pitch = Math.atan2(VY - G * u, Math.max(sp, 3)); beat = 0.15; if (J.spin) roll = (u / AIR) * Math.PI * 2; }
          else if (t < RISE + AIR + 1.2) { const k = smoothstep(0, 1, (t - RISE - AIR) / 1.2); y = lerp(SURF, y, k); pitch = lerp(-Math.atan2(VY, Math.max(sp, 3)), pitch, k); }
          else d.jump = null;
        }
      }
      const up = y > WATER - 0.05;
      if (up !== d.wasUp) { ev.push({ type: 'splash', x: d.x, y: WATER, z: d.z, big: !up, s: d.s, vx, vz }); d.wasUp = up; }
      d.y = y; d.pitch = damp(d.pitch, pitch, 10, dt); d.roll = roll;
      d.ph += dt * (2.2 + sp * 0.35) * beat;
      d.root.position.set(d.x, d.y, d.z); d.root.rotation.set(0, d.yaw, 0);
      d.pitchG.rotation.set(-d.pitch + Math.sin(d.ph) * 0.04 * beat, 0, d.roll);
      d.tg.rotation.x = Math.sin(d.ph - 0.6) * 0.38 * beat;
    }
    if (D && this.mode === 'play' && (this.cool -= dt) < 0) { this.cool = 4 + Math.random() * 4; ev.push({ type: 'click', x: this.leader.x, y: this.leader.y, z: this.leader.z }); }
    return ev;
  }
  // a búvár nem tud átúszni rajtuk
  pushOut(p) {
    for (const d of this.list) {
      const fx = Math.sin(d.yaw), fz = Math.cos(d.yaw), L = 1.1 * d.s;
      const dx = p.x - d.x, dy = p.y - d.y, dz = p.z - d.z, al = clamp(dx * fx + dz * fz, -L, L);
      const cx = d.x + fx * al, cz = d.z + fz * al, ex = p.x - cx, ey = p.y - d.y, ez = p.z - cz, dd = Math.hypot(ex, ey, ez), R = 0.45 * d.s + 0.35;
      if (dd < R && dd > 1e-3) { const k = R / dd; p.x = cx + ex * k; p.y = d.y + ey * k; p.z = cz + ez * k; }
      void dy; void wrapAngle;
    }
  }
  avoiders() { return this.list.map((d) => ({ x: d.x, y: d.y, z: d.z, r: 2.2 * d.s })); }
}
