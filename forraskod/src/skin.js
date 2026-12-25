import * as THREE from 'three';

// Merev részekből álló figurák (ló, lovas) összevonása: minden rész a saját csoportjával mozog tovább, de a rajzolás
// egy-egy közös hálóval történik (rész = „csont”). 48 rajzhívás helyett 3, a látvány és az animációs kód változatlan.
export const PART_LAYER = 31; // az eredeti részek rétege: nem rajzolódnak ki, de a sugárkövetés (csutakolás) és a mozgatás ezeken fut

class PartSkeleton extends THREE.Skeleton {
  constructor(parts, root) {
    super(parts, parts.map(() => new THREE.Matrix4())); // a csúcsok a rész saját koordinátáiban vannak: nem kell inverz
    this.chains = parts.map((p) => { const a = []; for (let q = p; q && q !== root; q = q.parent) a.push(q); return a; });
  }
  update() {
    const M = this.boneMatrices;
    for (let i = 0; i < this.bones.length; i++) {
      const c = this.chains[i]; let on = true; for (let k = 0; k < c.length; k++) if (!c[k].visible) { on = false; break; }
      if (on) this.bones[i].matrixWorld.toArray(M, i * 16); else M.fill(0, i * 16, i * 16 + 16); // elrejtett rész: elfajult háromszögek
    }
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}

// merev kötés: csúcsonként egyetlen csont (a gyári 4 helyett), minden anyagváltozatban, az árnyékban is
export function rigidSkinning(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <skinbase_vertex>', '#ifdef USE_SKINNING\n mat4 boneMatX = getBoneMatrix( skinIndex.x );\n#endif')
    .replace('#include <skinnormal_vertex>', '#ifdef USE_SKINNING\n objectNormal = mat3( boneMatX ) * objectNormal;\n#endif')
    .replace('#include <skinning_vertex>', '#ifdef USE_SKINNING\n transformed = ( boneMatX * vec4( transformed, 1.0 ) ).xyz;\n#endif');
}
// önárnyék részenként (aRs): a nyeregalátét, a kantár és a szálak nem kapnak árnyékot, a pata és a ruha igen
export function partShadow(sh) {
  sh.vertexShader = 'attribute float aRs; varying float vRs;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vRs = aRs;\n#include <begin_vertex>');
  sh.fragmentShader = 'varying float vRs;\n' + sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll('&& receiveShadow', '&& receiveShadow && vRs > 0.5'));
}
const depthMats = {};
function depthMat(map) {
  const key = map ? map.uuid : '-'; if (depthMats[key]) return depthMats[key];
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: map ? 0.38 : 0, side: map ? THREE.DoubleSide : THREE.BackSide });
  m.onBeforeCompile = rigidSkinning; return (depthMats[key] = m);
}

// groups: [{ mat, meshes, attrs(mesh, index) -> { név: [értékek] | fn(vertexIndex)->[...] }, cast, depthMap }]
export function buildSkins(root, groups, { center = [0, 1.25, 0], radius = 2.3 } = {}) {
  const parts = []; for (const g of groups) for (const m of g.meshes) if (!parts.includes(m)) parts.push(m);
  const skel = new PartSkeleton(parts, root), sphere = new THREE.Sphere(), c = new THREE.Vector3(...center), out = [];
  for (const g of groups) {
    let nv = 0, ni = 0; for (const m of g.meshes) { const q = m.geometry; nv += q.attributes.position.count; ni += q.index ? q.index.count : q.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = g.uv ? new Float32Array(nv * 2) : null, bone = new Uint8Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), extra = {};
    let v0 = 0, i0 = 0;
    g.meshes.forEach((m, mi) => {
      const q = m.geometry, p = q.attributes.position, n = p.count, b = parts.indexOf(m);
      if (!q.attributes.normal) q.computeVertexNormals();
      pos.set(p.array.subarray(0, n * 3), v0 * 3); nor.set(q.attributes.normal.array.subarray(0, n * 3), v0 * 3);
      if (uv && q.attributes.uv) uv.set(q.attributes.uv.array.subarray(0, n * 2), v0 * 2);
      const A = g.attrs ? g.attrs(m, mi) : {}; if (g.partShadow) A.aRs = [m.receiveShadow ? 1 : 0];
      for (const k in A) {
        const first = typeof A[k] === 'function' ? A[k](0) : A[k], sz = first.length, e = extra[k] || (extra[k] = { sz, a: new Float32Array(nv * sz) });
        for (let i = 0; i < n; i++) { const val = typeof A[k] === 'function' ? A[k](i) : first; for (let s = 0; s < sz; s++) e.a[(v0 + i) * sz + s] = val[s]; }
      }
      for (let i = 0; i < n; i++) bone[(v0 + i) * 4] = b;
      if (q.index) { const s = q.index.array; for (let i = 0; i < q.index.count; i++) idx[i0 + i] = s[i] + v0; i0 += q.index.count; } else { for (let i = 0; i < n; i++) idx[i0 + i] = v0 + i; i0 += n; }
      v0 += n; m.layers.set(PART_LAYER);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4)); for (const k in extra) geo.setAttribute(k, new THREE.BufferAttribute(extra[k].a, extra[k].sz));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.boundingSphere = new THREE.Sphere(c.clone(), radius);
    const s = new THREE.SkinnedMesh(geo, g.mat);
    s.castShadow = g.cast !== false; s.receiveShadow = g.meshes.some((m) => m.receiveShadow); s.userData.cs = s.castShadow; s.userData.skin = true;
    if (s.castShadow) s.customDepthMaterial = depthMat(g.depthMap || null);
    // a háló a világban áll (a csontok világmátrixok), a láthatóságot a gyökértől örökli; a vágógömb a gyökérrel mozog
    s.bindMode = THREE.DetachedBindMode; s.skeleton = skel; s.bindMatrix.identity(); s.bindMatrixInverse.identity();
    s.matrixAutoUpdate = false; s.boundingSphere = sphere;
    s.updateMatrixWorld = () => { sphere.center.copy(c).applyMatrix4(root.matrixWorld); sphere.radius = radius; };
    root.add(s); out.push(s);
  }
  return out;
}

// Egyszínű részek közös, palettás anyaga: a szín, az érdesség, a fémesség és a lakkréteg részenként más (az eredeti anyagokból, minden képkockán átvéve)
export function paletteMaterial(sources, max, extra = {}) {
  const col = [], par = []; for (let i = 0; i < max; i++) { col.push(new THREE.Color()); par.push(new THREE.Vector3(0.6, 0, 0)); }
  const m = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.2, metalness: 1, roughness: 1, side: THREE.DoubleSide, shadowSide: THREE.BackSide, ...extra });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPalC = { value: col }; sh.uniforms.uPalP = { value: par }; rigidSkinning(sh); partShadow(sh);
    sh.vertexShader = `uniform vec3 uPalC[${max}]; uniform vec3 uPalP[${max}]; attribute float aPal; varying vec3 vPalC; varying vec3 vPalP;\n` + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { int pi = int(aPal + 0.5); vPalC = uPalC[pi]; vPalP = uPalP[pi]; }');
    sh.fragmentShader = 'varying vec3 vPalC; varying vec3 vPalP;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = vPalC;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPalP.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPalP.y;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat = vPalP.z;');
  };
  m.customProgramCacheKey = () => 'palette' + max;
  const sync = () => { for (let i = 0; i < sources.length; i++) { const s = sources[i]; col[i].copy(s.color); par[i].set(s.roughness ?? 0.7, s.metalness || 0, s.clearcoat || 0); } };
  sync(); m.userData.sync = sync; return m;
}
