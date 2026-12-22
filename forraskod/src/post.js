import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Színkorrekció: telítettség, enyhén meleg tónus, finom vignetta (lineáris térben, tónusleképezés előtt)
const Grade = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.17 }, uVig: { value: 0.34 }, uWarm: { value: new THREE.Vector3(1.035, 1.0, 0.955) }, uCon: { value: 1.06 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat, uVig, uCon; uniform vec3 uWarm; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = max(mix(vec3(l), c.rgb, uSat), 0.0) * uWarm;
      c.rgb = pow(c.rgb, vec3(uCon)) * 1.04;
      vec2 d = vUv - 0.5; c.rgb *= 1.0 - uVig * dot(d, d) * 1.8;
      gl_FragColor = c;
    }`,
};

// Festett (Firewatch-szerű) stílus: mélység és magasság szerinti színes légköri köd rétegekben, meleg fények, hűvös árnyékok.
// A színeket az Env palettája adja napszak szerint (setPalette); az eget az Env égbolt-shadere festi, azt itt nem bántjuk.
const FW = {
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null }, projInv: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() },
    sunDir: { value: new THREE.Vector3(0, 0.2, 1) },
    fNear: { value: new THREE.Color('#e0905a') }, fMid: { value: new THREE.Color('#f2a868') }, fFar: { value: new THREE.Color('#f7cf9a') }, sunCol: { value: new THREE.Color('#ffd9a0') },
    fDist: { value: 230 }, hBase: { value: 2 }, hFall: { value: 22 }, fMax: { value: 0.93 }, fStart: { value: 32 },
    shTint: { value: new THREE.Vector3(0.8, 0.86, 1.12) }, hiTint: { value: new THREE.Vector3(1.1, 1.0, 0.86) }, uSat: { value: 1.1 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform mat4 projInv, camWorld; uniform vec3 camPos, sunDir, fNear, fMid, fFar, sunCol, shTint, hiTint;
    uniform float fDist, hBase, hFall, fMax, fStart, uSat; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float d = texture2D(tDepth, vUv).x;
      if (d >= 0.99999) { gl_FragColor = c; return; }
      vec4 vp = projInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vp /= vp.w;
      vec3 wp = (camWorld * vp).xyz; vec3 ray = wp - camPos; float dist = length(ray); vec3 rd = ray / max(dist, 1e-4);
      float s = max(dot(rd, sunDir), 0.0);
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(mix(vec3(l), col, uSat), 0.0);
      // osztott tónus: hűvös lila-kék árnyék, meleg fény
      float t = smoothstep(0.02, 0.45, l);
      col *= mix(shTint, hiTint, t);
      float fd = 1.0 - exp(-max(dist - fStart, 0.0) / fDist);
      float hf = exp(-max(wp.y - hBase, 0.0) / hFall);
      float f = clamp(pow(fd, 1.25) * mix(0.6, 1.0, hf), 0.0, 1.0);
      vec3 fc = mix(fNear, fMid, smoothstep(0.0, 0.55, f)); fc = mix(fc, fFar, smoothstep(0.55, 1.0, f));
      fc += sunCol * pow(s, 6.0) * 0.55 * f;
      col = mix(col, fc, f * fMax);
      gl_FragColor = vec4(col, c.a);
    }`,
};
class FWPass extends ShaderPass {
  constructor(cam) { super(FW); this.cam = cam; }
  render(r, w, rb, dt, m) {
    const u = this.uniforms, cam = this.cam;
    u.tDepth.value = rb.depthTexture; u.projInv.value.copy(cam.projectionMatrixInverse); u.camWorld.value.copy(cam.matrixWorld); u.camPos.value.setFromMatrixPosition(cam.matrixWorld);
    super.render(r, w, rb, dt, m);
  }
}

export class Post {
  constructor(renderer, scene, camera) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.q = null; this.composer = null; this.fwOn = true; this.fw = null;
  }
  // napszak szerinti paletta az Env-ből
  setPalette(F, sunDir) {
    if (!this.fw) return; const u = this.fw.uniforms;
    u.fNear.value.copy(F.fNear); u.fMid.value.copy(F.fMid); u.fFar.value.copy(F.fFar); u.sunCol.value.copy(F.sc); u.sunDir.value.copy(sunDir);
    u.fDist.value = F.fd; u.shTint.value.set(...F.sh); u.hiTint.value.set(...F.hi);
  }
  setQuality(q) {
    if (this.q === q) return; this.q = q;
    if (this.composer) { this.composer.dispose(); this.composer = null; } this.fw = null;
    if (q === 'gyors') return;
    const size = this.r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q === 'szep' ? 4 : 2 });
    if (this.fwOn) { rt.depthTexture = new THREE.DepthTexture(size.x, size.y); rt.depthTexture.type = THREE.UnsignedIntType; }
    const c = new EffectComposer(this.r, rt);
    c.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), q === 'szep' ? 0.32 : 0.25, 0.55, 1.05); // küszöb: csak a fények (lámpák, ablakok, tűz) ragyognak
    c.addPass(this.bloom);
    if (this.fwOn) { this.fw = new FWPass(this.camera); c.addPass(this.fw); }
    c.addPass(new ShaderPass(Grade));
    c.addPass(new OutputPass());
    this.composer = c;
    this.resize();
  }
  resize() {
    if (!this.composer) return;
    this.composer.setPixelRatio(this.r.getPixelRatio());
    this.composer.setSize(innerWidth, innerHeight);
  }
  render() {
    if (this.composer) this.composer.render(); else this.r.render(this.scene, this.camera);
  }
}
