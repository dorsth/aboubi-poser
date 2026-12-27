// Draws Aboubi the way the game does: its meshes, its animation layers, its weapon spot in front of the
// camera and the shading formula of Unity's Standard shader. Unity's x axis is mirrored here.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Effects, Blood } from "./effects.js";
import { Creases, FULL } from "./creases.js";
import { GameMap, SHADE, FOG, heaven } from "./map.js";

const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4;
const ARM = /^(Shoulder|Arm|ForeArm|Wrist|RingFinger|Index|Thumb|Pinkie|Middle)/;
const gltf = new GLTFLoader(), texLoader = new THREE.TextureLoader();
export const MAXL = 4;

const VERT = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#ifndef USE_UV1
attribute vec2 uv1;
#endif
varying vec2 vUv0, vUv1; varying vec3 vW, vN; varying float vY;
void main() {
  vUv0 = uv; vUv1 = uv1; vY = position.y;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vN = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);
}`;

// BRDF1_Unity_PBS, the version the game ships with (GGX, linear colors, lights in linear intensity)
const FRAG = FOG + /* glsl */`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
uniform vec3 lampPos[6], lampCol[6]; uniform float lampRange[6];
varying vec2 vUv0, vUv1; varying vec3 vW, vN; varying float vY;
uniform sampler2D map, aoMap2, nMap, msMap, emitMap, cutMap; uniform vec3 lines, dirt; uniform float msScale, fade;
uniform vec4 st; uniform vec3 tint, flick, emit, amb[3], side[2], envTint; uniform float rim, metal, smoothV, aoPow, glow, opacity, cut;
uniform vec3 lightCol[${MAXL}], lightDir[${MAXL}];
uniform samplerCube env; uniform float envMips;
float p5(float x) { float a = 1.0 - x; return a * a * a * a * a; }
vec3 sky(vec3 d, float rough) {
  #if NUM_DIR_LIGHT_SHADOWS > 0
    return textureLod(env, vec3(-d.x, d.yz), rough * (1.7 - 0.7 * rough) * envMips).rgb * envTint; // on a map: its sky
  #else
    float k = mix(1.0, 0.35, rough);
    float y = clamp(d.y / k, -1.0, 1.0);
    return (y > 0.0 ? mix(amb[1], amb[0], y) : mix(amb[1], amb[2], -y));
  #endif
}
${SHADE}
vec3 bump(vec3 n, vec2 uv) {
  vec3 q0 = dFdx(vW), q1 = dFdy(vW); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 q1p = cross(q1, n), q0p = cross(n, q0);
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float m = max(dot(T, T), dot(B, B)); float s = m == 0.0 ? 0.0 : inversesqrt(m);
  vec3 t = texture2D(nMap, uv).xyz * 2.0 - 1.0;
  return normalize(T * t.x * s + B * t.y * s + n * t.z);
}
vec3 lit(vec3 N, vec3 V, vec3 L, float nv, float pr, float rough, vec3 diff, vec3 spec) {
  vec3 H = normalize(L + V);
  float nl = clamp(dot(N, L), 0.0, 1.0), nh = clamp(dot(N, H), 0.0, 1.0), lh = clamp(dot(L, H), 0.0, 1.0);
  float fd90 = 0.5 + 2.0 * lh * lh * pr;
  float d = (1.0 + (fd90 - 1.0) * p5(nl)) * (1.0 + (fd90 - 1.0) * p5(nv)) * nl;
  float a2 = rough * rough;
  float lv = nl * (nv * (1.0 - rough) + rough), ll = nv * (nl * (1.0 - rough) + rough);
  float vis = 0.5 / (lv + ll + 1e-5);
  float g = (nh * a2 - nh) * nh + 1.0; float D = a2 / (3.14159265 * (g * g + 1e-7));
  vec3 F = spec + (1.0 - spec) * p5(lh);
  return diff * d + max(0.0, vis * D * 3.14159265 * nl) * F;
}
void main() {
  vec2 uv = (UVSET == 1 ? vUv1 : vUv0) * st.xy + vec2(st.z, -st.w);
  vec4 tx = texture2D(map, uv);
  #ifdef CUT
    if (tx.a < cut) discard;
  #endif
  #ifdef CUTMAP
    if (texture2D(cutMap, vUv0).r < cut) discard;
  #endif
  #ifdef UNLIT
    gl_FragColor = vec4(mix(fog.rgb, tx.rgb * tint, clear(distance(vW, cameraPosition))), 1.0);
    #include <colorspace_fragment>
    return;
  #endif
  vec3 base = tx.rgb * tint;
  #ifdef AO
    base *= pow(texture2D(aoMap2, vUv1).r, aoPow);
  #endif
  float me = metal, sm = smoothV;
  #ifdef MSM
    if (MSM > 0) me = texture2D(msMap, uv).r;
  #endif
  #ifdef MSS
    if (MSS > 0) sm = texture2D(msMap, uv).a * msScale;
  #endif
  vec3 N = normalize(vN);
  if (!gl_FrontFacing && BACK == 0) discard;
  #ifdef BUMP
    N = bump(N, uv);
  #endif
  vec3 V = normalize(cameraPosition - vW);
  float omr = 0.96 * (1.0 - me);
  vec3 diff = base * omr, spec = mix(vec3(0.04), base, me);
  float pr = 1.0 - sm, rough = max(pr * pr, 0.002);
  float nv = abs(dot(N, V));
  vec3 col = vec3(0.0);
  for (int i = 0; i < ${MAXL}; i++) {
    if (dot(lightCol[i], lightCol[i]) == 0.0) continue;
    col += lit(N, V, lightDir[i], nv, pr, rough, diff, spec) * lightCol[i] * (i == 0 ? shade() : 1.0);
  }
  // not in the game: light from behind, seen on the edges and more from above
  col += rim * pow(1.0 - nv, 3.0) * (0.6 + 0.4 * N.y) * mix(diff, vec3(1.0), 0.4);
  // small lamps: the flash of a shot, the glow on a weapon. They fade like Unity's lamp texture.
  for (int i = 0; i < 6; i++) if (lampRange[i] > 0.0) {
    vec3 d = lampPos[i] - vW; float x = dot(d, d) / (lampRange[i] * lampRange[i]);
    if (x < 1.0) col += lit(N, V, normalize(d), nv, pr, rough, diff, spec) * lampCol[i] * min(1.0, (1.0 - x) / 0.36) / (1.0 + 25.0 * x);
  }
  // ambient light (a gradient standing in for the light probes) and the reflection
  float y = N.y; vec3 sh3 = y > 0.0 ? mix(amb[1], amb[0], y) : mix(amb[1], amb[2], -y); sh3 = max(sh3 + side[0] * N.x + side[1] * N.z, 0.0);
  col += diff * sh3;
  float red = 1.0 / (rough * rough + 1.0), gr = clamp(sm + (1.0 - omr), 0.0, 1.0);
  col += red * sky(reflect(-V, N), pr) * mix(spec, vec3(gr), p5(nv));
  // neon suits light up by themselves
  col += tx.rgb * (glow + flick * FLICK);
  #ifdef EMIT
    vec3 em = emit;
    #ifdef DIRT
      em *= clamp(pow(texture2D(emitMap, vUv0 * dirt.x).rgb, vec3(dirt.y)) + dirt.z, 0.0, 1.0) * tx.rgb * tint;
    #elif defined(LINES)
      float w = fract(vY * lines.x); em *= pow(clamp(1.0 - (1.0 - w) * w * lines.y, 0.0, 1.0), lines.z) * p5(nv);
    #else
      em *= texture2D(emitMap, uv).rgb;
      #ifdef EMITU
        em *= pow(vUv0.x, 6.88);
      #endif
    #endif
    col += em;
  #endif
  float al = opacity;
  #ifdef FADE
    al = clamp((1.0 - texture2D(cutMap, vUv0).r) * fade, 0.0, 1.0);
  #endif
  #ifdef PREMUL
    col -= diff * sh3 * (1.0 - al); al = 1.0 - omr + al * omr;
  #endif
  gl_FragColor = vec4(mix(fog.rgb, col, clear(distance(vW, cameraPosition))), al);
  #include <colorspace_fragment>
}`;

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); flat.needsUpdate = true;

// the game mixes all light in linear color and turns the finished picture to screen colors, so this does too. Like its camera it keeps what is brighter than white, and cuts that off at the end.
const SHOW = `varying vec2 v; uniform sampler2D src; void main() { vec4 c = texture2D(src, v); c.a = clamp(c.a, 0.0, 1.0); gl_FragColor = vec4(clamp(c.rgb / max(c.a, 1e-4), 0.0, 1.0), 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a); }`;
// one character: his body, what he wears and holds, his shots and smoke
class Man {
  constructor(st) {
    this.st = st; this.fig = new THREE.Group(); st.scene.add(this.fig); this.hold = new THREE.Group(); this.hold2 = new THREE.Group(); this.fig.add(this.hold, this.hold2);
    this.state = { base: "idle", frame: 0, arms: "armsDown", pitch: 0, stance: "stand" }; this.tweak = {}; this.plain = {}; this.gunTweak = {}; this.fx = new Effects(st, this);
    const body = clone(st.aboubi), key = (s) => s.replace(/[.\s]/g, ""); this.fig.add(body); this.bones = {}; this.bodyMesh = { suit: [], skin: [] };
    body.traverse((o) => {
      if (o.isBone) { const n = st.poses.bones.find((b) => key(b) === o.name); if (n) this.bones[n] = o; }
      if (o.isMesh) { o.frustumCulled = false; this.bodyMesh[o.material.name].push(o); }
    });
    // HatPivot under Head_Col under the head bone
    this.hat = new THREE.Group(); this.smoke = new THREE.Group(); for (const h of [this.hat, this.smoke]) { h.position.set(0.0057, 0.3385, 0.0254); this.bones.Head.add(h); }
    for (const m of this.bodyMesh.skin) m.material = st.face; for (const m of this.bodyMesh.suit) m.visible = false; this.pose();
  }
  gone() { this.st.scene.remove(this.fig); this.fx.gone(); }
  async wear(slot, id) {
    const g = { hat: [this.hat], smoke: [this.smoke], weapon: [this.hold], weaponLeft: [this.hold2] }[slot][0];
    const want = (g.userData.id = id); g.userData.item = this.st.data.items.find((i) => i.id === id); const m = id ? await this.st.model(id) : null;
    if (g.userData.id !== want) return; g.clear(); if (m) g.add(m);
  }
  async suit(id) {
    const s = this.st.data.suits.find((x) => x.id === id), m = await this.st.material(s.mat);
    for (const o of this.bodyMesh.suit) { o.material = m; o.visible = true; }
  }
  // what the animator of the running game gives: the body, the arms for the weapon, and the spine for where he looks
  pose(s = {}) {
    Object.assign(this.state, s); const st = this.state, { bones: B, clips: C, aim: A, grips } = this.st.poses, t = new Q();
    const clip = (c, f = 0) => C[c][Math.min(C[c].length - 1, Math.floor(f * C[c].length))], body = clip(st.base, st.frame), arms = clip(st.arms);
    const look = Math.max(-1, Math.min(1, st.pitch / 90 - (st.stance === "slide" ? 1 : 0))), hi = Math.max(1, A.findIndex((a) => a[0] >= look)), [lo, up] = [A[hi - 1], A[hi]];
    const bones = (hand) => B.forEach((b, i) => {
      const o = this.bones[b], a = ARM.test(b) ? arms[i] : body[i], k = ["Torso", "Neck", "Head"].indexOf(b); if (!o) return;
      o.position.fromArray(a); o.quaternion.fromArray(a, 3);
      if (k >= 0) o.quaternion.fromArray(lo[1][k]).slerp(t.fromArray(up[1][k]), (look - lo[0]) / (up[0] - lo[0]));
      (this.plain[b] ||= new Q()).copy(o.quaternion);
      if (st.limp) o.quaternion.fromArray(st.limp.q[b] || this.st.doll.rest[b]);
      if (hand && this.tweak[b]) o.quaternion.multiply(this.tweak[b]);
    });
    const one = new V(1, 1, 1), hang = () => { this.fig.updateMatrixWorld(true); const f = this.fig.matrixWorld.clone().invert(); return ["Wrist.R", "Wrist.L"].map((b, i) => f.clone().multiply(this.bones[b].matrixWorld).multiply(new M().compose(new V().fromArray(grips[i]), new Q().fromArray(grips[i], 3), one))); };
    bones(false); const was = hang(); bones(true); if (st.limp) this.bones.Hips.position.fromArray(st.limp.p); const now = hang();
    // every weapon hangs on the same point of the hand. The eyes say where the shot goes, and leaning swings them 30 degrees
    const side = /^leanR/.test(st.base) ? -1 : /^leanL/.test(st.base) ? 1 : 0, eye = new V(side * 1.125, { stand: 1.95, crouch: 1.07, slide: 0.75 }[st.stance] - (side ? 0.3014 : 0), 0);
    const dir = new Q().setFromAxisAngle(new V(1, 0, 0), -st.pitch * Math.PI / 180);
    [["weapon", this.hold], ["weaponLeft", this.hold2]].forEach(([n, h], i) => {
      const k = this.gunTweak[n]; now[i].decompose(h.position, h.quaternion, new V()); h.visible = st.arms !== "finger" && !st.limp;
      Object.assign(h.userData, { p: h.position.clone(), q: h.quaternion.clone() });
      if (k) { h.position.add(k.p); h.quaternion.multiply(k.q); }
      // a weapon turned by hand takes its shot along
      h.userData.shot = new M().compose(eye, dir, one).premultiply(was[i].invert()).premultiply(new M().compose(h.position, h.quaternion, one));
    });
  }
}
export class Studio {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.r.setClearColor(0, 0); this.r.autoClear = false; this.r.shadowMap.autoUpdate = false; this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
    this.men = []; this.things = []; this.time = 0; this.fxScene = new THREE.Scene(); this.fxMats = {}; this.fxShapes = {};
    this.shared = { fog: { value: new THREE.Vector4() }, haze: { value: 0 }, rim: { value: 0 }, amb: { value: [0, 0, 0].map(() => new THREE.Color(0)) }, lightCol: { value: Array.from({ length: MAXL }, () => new V()) }, lightDir: { value: Array.from({ length: MAXL }, () => new V(0, 1, 0)) }, env: { value: null }, envMips: { value: 6 }, envTint: { value: new V() }, side: { value: [new V(), new V()] }, lampPos: { value: Array.from({ length: 6 }, () => new V()) }, lampCol: { value: Array.from({ length: 6 }, () => new V()) }, lampRange: { value: [0, 0, 0, 0, 0, 0] } };
    this.tex = {}; this.mats = {}; this.glb = {}; this.creases = new Creases(this.shared.fog); this.back = null;
    this.show = new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: SHOW, uniforms: { src: { value: null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  }
  async load(root = "") {
    this.root = root;
    const j = async (f) => (await fetch(root + f)).json();
    [this.data, this.poses] = await Promise.all([j("data.json"), j("poses.json")]);
    // blood, skies and some smoke come from store packs. Without packs.json the page leaves them out
    this.packs = await fetch(root + "packs.json").then((r) => r.ok ? r.json() : null).catch(() => null); this.data.blood = this.packs?.blood || [];
    if (!this.packs) for (const i of this.data.items) if (i.puff && this.data.fx[this.data.flash[i.puff][0].mats.at(-1)].pack) delete i.smoke;
    this.doll = await fetch(root + "ragdoll.json").then((r) => r.json()); this.aboubi = (await gltf.loadAsync(root + "models/aboubi.glb")).scene; this.face = await this.material("Character/Aboubi/Materials/M_Aboubi_Face_00.mat");
  }
  // as many characters as asked for
  people(n) { while (this.men.length < n) this.men.push(new Man(this)); while (this.men.length > n) this.men.pop().gone(); }
  // props and blood: [{ id, p, q, f }], f is the frame of the blood
  async stuff(list) {
    while (this.things.length > list.length) { const t = this.things.pop(); this.scene.remove(t.g); t.blood?.gone(); }
    await Promise.all(list.map(async (x, i) => {
      let t = this.things[i]; if (!t) { t = this.things[i] = { g: new THREE.Group() }; this.scene.add(t.g); }
      t.g.position.set(x.p[0], x.p[1] + this.ground(x.p[0], x.p[2]), x.p[2]); t.g.quaternion.set(...x.q); const red = this.data.blood.some((b) => b.id === x.id);
      if (t.id !== x.id) { t.id = x.id; t.g.clear(); t.blood?.gone(); t.blood = red ? new Blood(this, t.g, x.id) : null; if (!red) { const m = await this.model(x.id); if (t.id === x.id) { t.g.clear(); t.g.add(m); } } }
      await t.blood?.show(x.f);
    }));
  }
  texture(f, srgb) {
    if (!f) return Promise.resolve(null);
    const k = f + (srgb ? "" : "|l");
    return this.tex[k] ||= texLoader.loadAsync(this.root + "tex/" + f).then((t) => { t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; });
  }
  material(p) {
    return this.mats[p] ||= (async () => {
      const m = this.data.mats[p] || { color: [1, 1, 1], metal: 0, smooth: 0.5 };
      const [map, ao, n, ms, em, cm] = await Promise.all([this.texture(m.map, true), this.texture(m.ao, !m.aoLin), this.texture(m.normal, false), this.texture(m.ms, !m.msLin), this.texture(m.emitMap, true), this.texture(m.cutMap, false)]);
      const def = { UVSET: m.uv || 0, BACK: m.cull ? 0 : 1, FLICK: "0.5" };
      if (ao) def.AO = 1; if (n) def.BUMP = 1; if (m.emit) def.EMIT = 1; if (m.cut && !cm) def.CUT = 1; if (m.cut && cm) def.CUTMAP = 1;
      if (m.unlit) def.UNLIT = 1; if (m.premul) def.PREMUL = 1; if (m.fade) def.FADE = 1; if (m.dirt) def.DIRT = 1; if (m.lines) def.LINES = 1; if (m.emitU) def.EMITU = 1;
      if (ms) { def.MSM = m.msUse[0] ? 1 : 0; def.MSS = m.msUse[1] ? 1 : 0; }
      const s = m.st || [1, 1, 0, 0];
      const mat = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, defines: def, lights: true, side: m.cull ? THREE.FrontSide : THREE.DoubleSide, transparent: m.alpha != null,
        uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), {
          map: { value: map || white }, aoMap2: { value: ao || white }, nMap: { value: n || flat }, msMap: { value: ms || white }, emitMap: { value: em || white }, cutMap: { value: cm || white }, lines: { value: new V(...(m.lines || [0, 0, 0])) }, dirt: { value: new V(...(m.dirt || [0, 0, 0])) }, msScale: { value: m.msScale ?? 1 }, fade: { value: m.fade || 0 }, st: { value: new THREE.Vector4(...s) },
          tint: { value: new V(...(m.color || [1, 1, 1])) }, emit: { value: new V(...(m.emit || [0, 0, 0])) }, flick: { value: new V(...(m.flick || [0, 0, 0])) },
          metal: { value: m.metal || 0 }, smoothV: { value: m.smooth || 0 }, aoPow: { value: m.aoPow || 1 }, glow: { value: m.glow || 0 }, opacity: { value: m.alpha ?? 1 }, cut: { value: m.cut || 0 },
        }, this.shared),
      });
      return mat;
    })();
  }
  async model(id, bare) {
    this.glb[id] ||= gltf.loadAsync(this.root + "models/" + id + ".glb");
    const s = (await this.glb[id]).scene.clone(true), todo = []; if (bare) return s;
    s.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; todo.push(this.material(o.material.userData.n || o.material.name).then((m) => (o.material = m))); } });
    await Promise.all(todo); return s;
  }
  // a map around them, standing at a place on it, or none
  async world(id, at) {
    this.want = id; this.maps ||= {}; const m = id ? await (this.maps[id] ||= new GameMap(this, id).load().catch((e) => { delete this.maps[id]; throw e; })) : undefined; if (this.want !== id) return; this.stand(m); m?.place(at);
  }
  // only a sky behind them, or none. It is turned so that its sun is in the picture from where the camera starts
  async sky(id) {
    this.wantSky = id; this.skies ||= {}; const dir = this.root + "maps/", k = id ? await (this.skies[id] ||= fetch(dir + id + ".json").then((r) => r.json()).then((d) => heaven(dir, id, { ...d, turn: d.alone ?? 209 }, true, this.shared)).catch((e) => { delete this.skies[id]; throw e; })) : null; if (this.wantSky === id) this.hang(k?.sky);
  }
  hang(o) { if (this.over) this.scene.remove(this.over); this.over = o; if (o) this.scene.add(o); }
  stand(m) {
    if (m === this.map) return; if (this.map) this.scene.remove(this.map.g, this.map.sky, this.map.sun); this.map = m; this.r.shadowMap.enabled = !!m; this.cam.far = m ? 3000 : 100; this.cam.updateProjectionMatrix();
    if (m) { this.scene.add(m.g, m.sky, m.sun); this.shared.env.value = m.cube; this.shared.envTint.value.copy(m.tint); } this.mist();
  }
  // the fog: linear color and thickness. Without any it is that of the map
  mist(f) { this.shared.haze.value = f ? 1 : 0; this.shared.fog.value.set(...(f || this.map?.d.fog || [0, 0, 0, 0])); }
  // how high the ground is there, against the place they stand at
  ground(x, z, from) { const y = this.map?.ground(x, z, from) ?? 0; return y > -3 ? y : 0; }
  // lights: [direction to the light, linear color]; yaw turns all light around him, power makes it stronger
  light({ lights, amb, side = [[0, 0, 0], [0, 0, 0]], yaw = 0, power = 1 }) {
    const a = yaw * Math.PI / 180, R = new Q().setFromAxisAngle(new V(0, 1, 0), a), [x, z] = side, cos = Math.cos(a), sin = Math.sin(a);
    for (let i = 0; i < MAXL; i++) {
      const l = lights[i], d = this.shared.lightDir.value[i], c = this.shared.lightCol.value[i];
      if (!l) { c.set(0, 0, 0); continue; }
      d.set(...l[0]).normalize().applyQuaternion(R); c.set(...l[1]).multiplyScalar(power);
    }
    amb.forEach((c, i) => this.shared.amb.value[i].setRGB(...c).multiplyScalar(power)); this.shared.side.value.forEach((v, i) => v.set(...x.map((c, k) => (i ? z[k] * cos - c * sin : c * cos + z[k] * sin) * power)));
    if (this.map) this.shared.envTint.value.copy(this.map.tint).multiplyScalar(power);
  }
  // before the picture is drawn: the shots go on the guns, and their light on everybody. There is room for six lamps
  lamps() {
    this.scene.updateMatrixWorld(); const sh = this.shared, all = this.men.flatMap((m) => m.fig.visible ? m.fx.ready() : []);
    sh.lampRange.value = sh.lampPos.value.map((p, i) => { const l = all[i]; if (l) { p.copy(l.p); sh.lampCol.value[i].set(...l.c); } return l ? l.r : 0; });
    for (const t of this.things) t.blood?.ready(this.cam);
  }
  size(w, h) {
    this.page?.dispose(); this.page = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType });
    this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  draw() {
    this.lamps(); this.r.setRenderTarget(this.page); if (this.back) this.r.setClearColor(this.back, 1); this.r.clear(); this.r.setClearColor(0, 0); this.cam.layers.set(0);
    if (this.map) { for (const o of [...this.men.map((m) => m.fig), ...this.things.filter((t) => !t.blood).map((t) => t.g)]) o.traverse((x) => { if (x.isMesh) x.castShadow = true; }); this.r.shadowMap.needsUpdate = true; this.map.ready(this.r, this.scene, this.cam); this.r.setRenderTarget(this.page); this.cam.layers.enable(2); }
    if (this.over) { this.over.position.copy(this.cam.position); this.cam.layers.enable(2); }
    this.r.render(this.scene, this.cam); this.cam.layers.set(0);
    this.creases.draw(this.r, this.scene, this.cam, this.page, this.map?.leaves);
    if (this.map) { this.cam.layers.set(4); this.r.setRenderTarget(this.page); this.r.render(this.scene, this.cam); } // flat water goes over the shade in the corners, as in the game
    this.cam.layers.set(1); this.r.render(this.fxScene, this.cam); this.cam.layers.set(0);
    this.show.uniforms.src.value = this.page.texture; this.r.setRenderTarget(null); this.r.clear(); this.creases.pass(this.r, this.show, null);
  }
}
export { THREE };
