import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, hash2 } from './noise.js';

// A ló körül folyamatosan újraszórt, szélben hajló fű és virágok.
const CELL = 0.82, N = 24, BLOCK = CELL * N; // egy mező: 24×24 fűcsomó (kb. 20 m)

// A lovas körül mezőnként betöltődő fű és virágok. Egy mező csak egyszer készül el, amikor a közelébe érsz (nincs többé
// rendszeres akadás újraszóráskor), csak a látható mezők rajzolódnak ki, és a távolabbiak ritkább szálú csomókkal.
export class Grass {
  constructor(world, scene) {
    this.world = world; this.scene = scene; this.radius = 52;
    this.uniforms = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector2() }, uRadius: { value: this.radius }, uHorse: { value: new THREE.Vector3(0, 0, -999) }, uSnow: { value: 0 }, uGrassTint: { value: new THREE.Color(1, 1, 1) } };
    // fűcsomó: közel 6 hajló penge, távol 3 szélesebb háromszög
    const tuft = (blades, wide, simple) => {
      const r = mulberry32(3), geos = [];
      for (let b = 0; b < 6; b++) {
        const h = 0.3 + r() * 0.32, w = (0.045 + r() * 0.03) * wide, bend = (r() - 0.3) * 0.18, ox = (r() - 0.5) * 0.26, oz = (r() - 0.5) * 0.26, a = r() * Math.PI;
        if (b >= blades) continue;
        const v = simple ? [[-w / 2, 0, 0], [w / 2, 0, 0], [0, h, bend]] : [[-w / 2, 0, 0], [w / 2, 0, 0], [-w * 0.32, h * 0.55, bend * 0.4], [w * 0.32, h * 0.55, bend * 0.4], [0, h, bend]];
        const pos = [], col = [], nor = [], ca = Math.cos(a), sa = Math.sin(a);
        for (const [x, y, z] of v) { pos.push(ox + x * ca + z * sa, y, oz - x * sa + z * ca); const c = 0.5 + y / 0.62 * 0.75; col.push(c, c, c * 0.92); nor.push(0, 1, 0); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setIndex(simple ? [0, 1, 2] : [0, 1, 2, 1, 3, 2, 2, 3, 4]); geos.push(g);
      }
      return mergeGeometries(geos);
    };
    this.near = tuft(6, 1, false); this.far = tuft(4, 1.75, true);
    const mat = this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); mat.defines = { VV_FAST_SHADOW: '' };
    this.patch(mat, 1.0);
    this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; scene.add(this.group);
    this.blocks = new Map(); this.pool = []; this.queue = [];

    // virágok: egy közös háló a betöltött mezők virágaival
    const petals = [];
    for (let k = 0; k < 5; k++) {
      const s = new THREE.OctahedronGeometry(0.04, 0); s.scale(1, 0.35, 0.6);
      const a = (k / 5) * Math.PI * 2; s.translate(Math.cos(a) * 0.035, 0, Math.sin(a) * 0.035); s.deleteAttribute('uv'); petals.push(s);
    }
    const fgeo = mergeGeometries(petals); fgeo.translate(0, 0.32, 0);
    const fmat = new THREE.MeshLambertMaterial({}); fmat.defines = { VV_FAST_SHADOW: '' };
    this.patch(fmat, 0.6);
    this.flowers = new THREE.InstancedMesh(fgeo, fmat, 1200);
    this.flowers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.flowers.frustumCulled = false; this.flowers.count = 0; this.flowers.setColorAt(0, new THREE.Color()); this.flowers.matrixAutoUpdate = false;
    this.group.add(this.flowers);
    this.fcols = ['#ffffff', '#e8cf4a', '#cf6d92', '#9a80c4', '#df8f4c', '#f0ecdc', '#6f8fcf'].map((c) => new THREE.Color(c));
    this.dirtyF = false;
  }

  setQuality(q) { this.low = q === 'gyors'; this.radius = this.low ? 36 : 52; this.uniforms.uRadius.value = this.radius; this.nearD = this.low ? 6 : 22; for (const b of this.blocks.values()) b.mesh.receiveShadow = !this.low; }
  patch(mat, windAmt) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = 'uniform float uTime; uniform vec2 uCenter; uniform float uRadius; uniform vec3 uHorse; uniform float uSnow;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float fd = distance(ip.xz, uCenter);
          transformed *= 1.0 - smoothstep(uRadius*0.72, uRadius, fd);
          transformed.y *= 1.0 - uSnow * 0.72;`)
        .replace('#include <project_vertex>', `
          vec4 mvPosition = vec4(transformed, 1.0);
          mvPosition = instanceMatrix * mvPosition;
          float hy = transformed.y * transformed.y;
          float w = sin(uTime*1.7 + ip.x*0.31 + ip.z*0.23)*0.6 + sin(uTime*2.9 + ip.x*0.8 - ip.z*0.5)*0.25;
          mvPosition.x += w * hy * ${(0.75 * windAmt).toFixed(2)}; mvPosition.z += w * hy * ${(0.4 * windAmt).toFixed(2)};
          vec2 away = mvPosition.xz - uHorse.xz; float ad = length(away);
          float push = (1.0 - smoothstep(0.4, 1.5, ad)) * uHorse.y;
          mvPosition.xz += normalize(away + 1e-4) * push * hy * 2.2; mvPosition.y -= push * hy * 0.8;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = 'uniform float uSnow; uniform vec3 uGrassTint;\n' + sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= uGrassTint; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8,0.84,0.9), uSnow*0.6);');
    };
  }

  // egy mező feltöltése (a helyek csak a rácstól függnek, ezért mindig ugyanott nő a fű)
  fill(bi, bj) {
    const W = this.world, b = this.pool.pop() || this.make(), M = b.mesh.instanceMatrix.array, C = b.mesh.instanceColor.array, c = this._c || (this._c = new THREE.Color());
    b.bi = bi; b.bj = bj; b.fl = []; let n = 0, y0 = 1e9, y1 = -1e9;
    for (let j = bj * N; j < (bj + 1) * N; j++) for (let i = bi * N; i < (bi + 1) * N; i++) {
      const hx = hash2(i, j), x = (i + hx) * CELL, z = (j + hash2(i + 917, j - 331)) * CELL;
      const d = W.grassDensity(x, z); if (d <= 0) continue; const hr = hash2(i * 3 + 7, j * 5 - 2); if (hr > d) continue;
      const y = W.heightAt(x, z) - 0.03, sc = 0.65 + hash2(i - 41, j + 13) * 0.7 * (0.6 + d * 0.6), sy = sc * (0.8 + hr * 0.5), a = hash2(i + 5, j + 9) * 6.283, ca = Math.cos(a), sa = Math.sin(a), o = n * 16;
      M[o] = ca * sc; M[o + 1] = 0; M[o + 2] = -sa * sc; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = sy; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = sa * sc; M[o + 9] = 0; M[o + 10] = ca * sc; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
      W.gridColor(x, z, c); const k = 0.95 + hash2(i, j + 77) * 0.25; C[n * 3] = c.r * k; C[n * 3 + 1] = c.g * k; C[n * 3 + 2] = c.b * k; n++;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (d > 0.5 && hash2(i + 333, j - 999) < 0.045 * d) {
        const fs = 0.8 + hr * 0.6, pick = Math.floor(hash2(Math.floor(i / 9), Math.floor(j / 9)) * this.fcols.length);
        b.fl.push([x, y, z, ca * fs, sa * fs, fs * (0.7 + hx), hash2(i, j - 5) < 0.75 ? this.fcols[pick] : this.fcols[(pick + 2) % this.fcols.length]]);
      }
    }
    b.n = n; b.mesh.count = n; b.mesh.instanceMatrix.needsUpdate = true; b.mesh.instanceColor.needsUpdate = true;
    b.cx = (bi + 0.5) * BLOCK; b.cz = (bj + 0.5) * BLOCK; b.mesh.boundingSphere.center.set(b.cx, n ? (y0 + y1) / 2 + 0.3 : 0, b.cz); b.mesh.boundingSphere.radius = Math.hypot(BLOCK * 0.71, n ? (y1 - y0) / 2 : 0) + 1;
    if (b.fl.length) this.dirtyF = true;
    this.blocks.set(bi + ',' + bj, b); this.group.add(b.mesh); return b;
  }
  make() {
    const mesh = new THREE.InstancedMesh(this.near, this.mat, N * N); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 3), 3);
    mesh.receiveShadow = !this.low; mesh.matrixAutoUpdate = false; mesh.boundingSphere = new THREE.Sphere(); return { mesh, fl: [] };
  }

  update(px, pz, time, horse) {
    this.uniforms.uTime.value = time;
    this.uniforms.uCenter.value.set(px, pz);
    if (horse) this.uniforms.uHorse.value.set(horse.x, 1, horse.z); else this.uniforms.uHorse.value.set(0, 0, -999);
    const R = this.radius, dist = (bi, bj) => Math.hypot(Math.max(bi * BLOCK - px, 0, px - (bi + 1) * BLOCK), Math.max(bj * BLOCK - pz, 0, pz - (bj + 1) * BLOCK));
    // a távol maradtak elengedése, a közelben hiányzók betöltése (képkockánként egy; ugráskor mind egyszerre)
    let missing = 0, best = null, bd = 1e9;
    const i0 = Math.floor((px - R) / BLOCK), i1 = Math.floor((px + R) / BLOCK), j0 = Math.floor((pz - R) / BLOCK), j1 = Math.floor((pz + R) / BLOCK);
    for (const [k, b] of this.blocks) { const d = dist(b.bi, b.bj); if (d > R + 6) { this.blocks.delete(k); this.group.remove(b.mesh); this.pool.push(b); if (b.fl.length) this.dirtyF = true; } else { b.mesh.visible = b.n > 0 && d < R; b.mesh.geometry = d < this.nearD ? this.near : this.far; } }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (this.blocks.has(i + ',' + j)) continue; const d = dist(i, j); if (d >= R) continue; missing++; if (d < bd) { bd = d; best = [i, j]; } }
    if (missing > 8 || bd < R * 0.6) { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!this.blocks.has(i + ',' + j) && dist(i, j) < R) this.fill(i, j).mesh.geometry = dist(i, j) < this.nearD ? this.near : this.far; }
    else if (best) this.fill(best[0], best[1]).mesh.geometry = this.far;
    if (this.dirtyF) {
      this.dirtyF = false; let n = 0; const F = this.flowers, M = F.instanceMatrix.array, C = F.instanceColor.array, max = M.length / 16;
      for (const b of this.blocks.values()) for (const [x, y, z, c, s, sy, col] of b.fl) { if (n >= max) break; const o = n * 16; M[o] = c; M[o + 1] = 0; M[o + 2] = -s; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = sy; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = s; M[o + 9] = 0; M[o + 10] = c; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1; C[n * 3] = col.r; C[n * 3 + 1] = col.g; C[n * 3 + 2] = col.b; n++; }
      F.count = n; F.instanceMatrix.needsUpdate = true; F.instanceColor.needsUpdate = true;
    }
  }
}
