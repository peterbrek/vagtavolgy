import * as THREE from 'three';

// Utófeldolgozás: a jelenet egyetlen (élsimított) képre készül, utána kis felbontású ragyogás, végül EGY teljes képernyős menet,
// amelyik mindent egyszerre intéz: ragyogás, festett (Firewatch-szerű) légköri köd mélység és magasság szerint, víz alatti nézet,
// színkorrekció, tónusleképezés. (Korábban ez 16 külön menet volt.)
const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const FINAL_FRAG = `
  #include <common>
  uniform sampler2D tScene, tBloom; uniform highp sampler2D tDepth; uniform mat4 projInv, camWorld; uniform vec3 camPos, sunDir, fNear, fMid, fFar, sunCol, shTint, hiTint;
  uniform float fDist, hBase, hFall, fMax, fStart, uSat, uUnder, uTime, uWater, uBloom; uniform vec3 uwNear, uwFar; varying vec2 vUv;
  float caustic(vec2 p, float t) { p *= 0.42; float a = sin(p.x * 2.9 + t * 1.2 + sin(p.y * 2.1 + t * 0.8) * 1.6); float b = sin(p.y * 2.6 - t * 1.0 + sin(p.x * 1.7 - t * 0.6) * 1.6); return pow(clamp(1.0 - abs(a + b) * 0.5, 0.0, 1.0), 6.0); }
  vec3 worldPos(float d) { vec4 vp = projInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return (camWorld * vec4(vp.xyz / vp.w, 1.0)).xyz; }
  vec3 underwater(vec3 c, float d) {
    // víz alatt: kékeszöld pára, a vörös elnyelődik, fénymintázat a fenéken, fölfelé a világos vízfelszín
    vec3 wq = worldPos(d); vec3 rq = wq - camPos; float dq = length(rq); vec3 rdq = rq / max(dq, 1e-4);
    float up = clamp(rdq.y, 0.0, 1.0);
    vec3 surf = mix(uwNear * 1.4, vec3(0.75, 0.95, 0.95), pow(up, 5.0)) + vec3(0.25, 0.3, 0.25) * caustic(camPos.xz + rdq.xz * 6.0, uTime) * up;
    if (d >= 0.99999) return surf;
    vec3 col = c * vec3(0.6, 0.88, 0.96);
    col *= 1.0 + caustic(wq.xz, uTime) * 0.5 * smoothstep(uWater - 14.0, uWater - 0.5, wq.y) * step(wq.y, uWater);
    float f = 1.0 - exp(-dq / 21.0);
    vec3 fc = mix(uwNear, uwFar, smoothstep(uWater - 1.0, uWater - 10.0, min(wq.y, camPos.y)));
    col = mix(col, fc, clamp(f, 0.0, 0.97));
    return wq.y > uWater + 0.05 ? mix(col, surf, 0.85) : col;
  }
  vec3 paint(vec3 c, float d) {
    vec3 ray = worldPos(d) - camPos; float wy = ray.y + camPos.y; float dist = length(ray); vec3 rd = ray / max(dist, 1e-4);
    float s = max(dot(rd, sunDir), 0.0);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    vec3 col = max(mix(vec3(l), c, uSat), 0.0);
    // osztott tónus: hűvös lila-kék árnyék, meleg fény
    col *= mix(shTint, hiTint, smoothstep(0.02, 0.45, l));
    float fd = 1.0 - exp(-max(dist - fStart, 0.0) / fDist);
    float hf = exp(-max(wy - hBase, 0.0) / hFall);
    float f = clamp(pow(fd, 1.25) * mix(0.6, 1.0, hf), 0.0, 1.0);
    vec3 fc = mix(fNear, fMid, smoothstep(0.0, 0.55, f)); fc = mix(fc, fFar, smoothstep(0.55, 1.0, f));
    float s2 = s * s; fc += sunCol * s2 * s2 * s2 * 0.55 * f;
    return mix(col, fc, f * fMax);
  }
  void main(){
    vec3 c = texture2D(tScene, vUv).rgb;
    #ifdef BLOOM
    c += texture2D(tBloom, vUv).rgb * uBloom;
    #endif
    float d = texture2D(tDepth, vUv).x;
    if (uUnder > 0.5) c = underwater(c, d); else if (d < 0.99999) c = paint(c, d);
    // színkorrekció: telítettség, enyhén meleg tónus, kontraszt, finom vignetta
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, 1.17), 0.0) * vec3(1.035, 1.0, 0.955);
    c = pow(c, vec3(1.06)) * 1.04;
    vec2 dv = vUv - 0.5; c *= 1.0 - 0.34 * dot(dv, dv) * 1.8;
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (rand(gl_FragCoord.xy) - 0.5) / 255.0; // a sima égbolt ne legyen sávos
  }`;

// ragyogás: küszöb + fokozatos kicsinyítés, majd fokozatos nagyítás (kettős Kawase-szűrő) negyed felbontástól
const BRIGHT = `uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThr; varying vec2 vUv;
  vec3 b(vec2 o) { vec3 c = min(texture2D(tMap, vUv + o * uTexel).rgb, vec3(12.0)); float l = dot(c, vec3(0.299, 0.587, 0.114)); return c * smoothstep(uThr, uThr + 0.05, l); }
  void main(){ gl_FragColor = vec4((b(vec2(-1.0, -1.0)) + b(vec2(1.0, -1.0)) + b(vec2(-1.0, 1.0)) + b(vec2(1.0, 1.0))) * 0.25, 1.0); }`;
const DOWN = `uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
  void main(){ vec3 s = texture2D(tMap, vUv).rgb * 4.0; s += texture2D(tMap, vUv - uTexel).rgb; s += texture2D(tMap, vUv + uTexel).rgb; s += texture2D(tMap, vUv + vec2(uTexel.x, -uTexel.y)).rgb; s += texture2D(tMap, vUv + vec2(-uTexel.x, uTexel.y)).rgb; gl_FragColor = vec4(s / 8.0, 1.0); }`;
const UP = `uniform sampler2D tMap, tAdd; uniform vec2 uTexel; uniform float uMix; varying vec2 vUv;
  void main(){ vec2 h = uTexel; vec3 s = texture2D(tMap, vUv + vec2(-h.x * 2.0, 0.0)).rgb + texture2D(tMap, vUv + vec2(h.x * 2.0, 0.0)).rgb + texture2D(tMap, vUv + vec2(0.0, h.y * 2.0)).rgb + texture2D(tMap, vUv + vec2(0.0, -h.y * 2.0)).rgb;
    s += (texture2D(tMap, vUv + vec2(-h.x, h.y)).rgb + texture2D(tMap, vUv + h).rgb + texture2D(tMap, vUv + vec2(h.x, -h.y)).rgb + texture2D(tMap, vUv - h).rgb) * 2.0;
    gl_FragColor = vec4(texture2D(tAdd, vUv).rgb + s / 12.0 * uMix, 1.0); }`;
const V2 = () => ({ value: new THREE.Vector2() });
const LEVELS = 4;

export class Post {
  constructor(renderer, scene, camera) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.q = null; this.rt = null; this.fw = true;
    // egyetlen, a képernyőt lefedő háromszög
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.tri.matrixAutoUpdate = false; this.fsCam = new THREE.Camera(); this.fsScene = new THREE.Scene(); this.fsScene.matrixWorldAutoUpdate = false; this.fsScene.add(this.tri);
    const mk = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    this.u = {
      tScene: { value: null }, tBloom: { value: null }, tDepth: { value: null }, uBloom: { value: 0.2 }, projInv: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() },
      sunDir: { value: new THREE.Vector3(0, 0.2, 1) },
      fNear: { value: new THREE.Color('#e0905a') }, fMid: { value: new THREE.Color('#f2a868') }, fFar: { value: new THREE.Color('#f7cf9a') }, sunCol: { value: new THREE.Color('#ffd9a0') },
      fDist: { value: 230 }, hBase: { value: 2 }, hFall: { value: 22 }, fMax: { value: 0.93 }, fStart: { value: 32 },
      shTint: { value: new THREE.Vector3(0.8, 0.86, 1.12) }, hiTint: { value: new THREE.Vector3(1.1, 1.0, 0.86) }, uSat: { value: 1.1 },
      uUnder: { value: 0 }, uTime: { value: 0 }, uWater: { value: -1.1 }, uwNear: { value: new THREE.Color('#2f9aa2') }, uwFar: { value: new THREE.Color('#0d5064') },
    };
    this.final = mk(FINAL_FRAG, this.u, { toneMapped: true });
    this.bright = mk(BRIGHT, { tMap: { value: null }, uTexel: V2(), uThr: { value: 1.05 } });
    this.down = mk(DOWN, { tMap: { value: null }, uTexel: V2() });
    this.up = mk(UP, { tMap: { value: null }, tAdd: { value: null }, uTexel: V2(), uMix: { value: 0.8 } });
    this.mips = []; this.ups = [];
  }
  setUnder(on, time, water) { const u = this.u; u.uUnder.value = on ? 1 : 0; u.uTime.value = time; u.uWater.value = water; }
  // napszak szerinti paletta az Env-ből
  setPalette(F, sunDir) {
    const u = this.u;
    u.fNear.value.copy(F.fNear); u.fMid.value.copy(F.fMid); u.fFar.value.copy(F.fFar); u.sunCol.value.copy(F.sc); u.sunDir.value.copy(sunDir);
    u.fDist.value = F.fd; u.shTint.value.set(...F.sh); u.hiTint.value.set(...F.hi);
  }
  // 'gyors': ugyanaz a festett látvány, csak ragyogás nélkül
  setQuality(q) {
    if (this.q === q) return; this.q = q; this.hasBloom = q !== 'gyors';
    this.u.uBloom.value = q === 'szep' ? 0.32 : 0.25;
    this.final.defines = this.hasBloom ? { BLOOM: '' } : {}; this.final.needsUpdate = true;
    this.free(); this.resize();
  }
  free() { if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); this.rt = null; } for (const t of [...this.mips, ...this.ups]) t.dispose(); this.mips = []; this.ups = []; }
  resize() {
    if (!this.q) return;
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(1, s.x), h = Math.max(1, s.y);
    if (this.rt && this.rt.width === w && this.rt.height === h) return;
    this.free();
    const rt = this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.q === 'szep' ? 4 : 2, generateMipmaps: false });
    rt.depthTexture = new THREE.DepthTexture(w, h); rt.depthTexture.type = THREE.UnsignedIntType;
    if (this.hasBloom) for (let i = 0, d = 4; i < LEVELS; i++, d *= 2) {
      const o = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }, mw = Math.max(2, Math.round(w / d)), mh = Math.max(2, Math.round(h / d));
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, o)); if (i < LEVELS - 1) this.ups.push(new THREE.WebGLRenderTarget(mw, mh, o));
    }
  }
  pass(mat, target) { this.tri.material = mat; this.r.setRenderTarget(target); this.r.render(this.fsScene, this.fsCam); }
  render() {
    const r = this.r, cam = this.camera, u = this.u;
    r.setRenderTarget(this.rt); r.render(this.scene, cam);
    const sa = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    if (this.hasBloom) {
      const M = this.mips, U = this.ups, B = this.bright.uniforms, D = this.down.uniforms, P = this.up.uniforms;
      B.tMap.value = this.rt.texture; B.uTexel.value.set(1 / this.rt.width, 1 / this.rt.height); this.pass(this.bright, M[0]);
      for (let i = 1; i < M.length; i++) { D.tMap.value = M[i - 1].texture; D.uTexel.value.set(1 / M[i - 1].width, 1 / M[i - 1].height); this.pass(this.down, M[i]); }
      let src = M[M.length - 1];
      for (let i = M.length - 2; i >= 0; i--) { P.tMap.value = src.texture; P.tAdd.value = M[i].texture; P.uTexel.value.set(0.5 / src.width, 0.5 / src.height); this.pass(this.up, U[i]); src = U[i]; }
      u.tBloom.value = src.texture;
    }
    u.tScene.value = this.rt.texture; u.tDepth.value = this.rt.depthTexture;
    u.projInv.value.copy(cam.projectionMatrixInverse); u.camWorld.value.copy(cam.matrixWorld); u.camPos.value.setFromMatrixPosition(cam.matrixWorld);
    this.pass(this.final, null);
    r.shadowMap.autoUpdate = sa;
  }
}
