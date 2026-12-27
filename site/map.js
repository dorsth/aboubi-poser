import * as THREE from "three";
// A map of the game around the characters: its shapes, textures and baked light, its sun with shadows, its sky, fog and water.
// tools/map.py makes the files. The map is moved so that the place where they stand is at 0, 0, 0
const V = THREE.Vector3, M = THREE.Matrix4;
// one fog for all that is drawn: its color and how thick it is. Below zero it is the squared kind, which starts later
export const FOG = `
uniform vec4 fog;
float clear(float m) { float d = fog.a * m; return exp(fog.a < 0.0 ? -d * d : -d); }`;
const PARS = FOG + /* glsl */`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
varying vec2 vUv0, vUv1; varying vec3 vW, vN, vP;
vec3 far(vec3 c) { return mix(fog.rgb, c, clear(distance(vW, cameraPosition))); }`;
export const SHADE = /* glsl */`
float shade() {
  #if NUM_DIR_LIGHT_SHADOWS > 0
    return mix(getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]), 1.0, clamp(distance(vW, cameraPosition) / 8.0 - 4.0, 0.0, 1.0));
  #else
    return 1.0;
  #endif
}`;
const VERT = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
#ifndef USE_UV1
attribute vec2 uv1;
#endif
varying vec2 vUv0, vUv1; varying vec3 vW, vN, vP;
void main() {
  vUv0 = uv; vUv1 = uv1;
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vN = normal; vP = position;
}`;
// Unity's Standard shader for a surface that is neither metal nor smooth, as all of them are here
const WALL = PARS + SHADE + /* glsl */`
uniform sampler2D map, light; uniform float range, cut, glow; uniform vec2 tile; uniform sampler2D top, under; uniform vec3 tint, emit, sunCol, sunDir, round, sh[4];
float p5(float x) { float a = 1.0 - x; return a * a * a * a * a; }
void main() {
  #ifdef TRI
    // rock and sand: a picture for the top, the sides and below, laid on by where it is on the map
    vec3 q = normalize(vN) * vec3(-1.0, 1.0, 1.0), s = sign(q), w = pow(abs(q), vec3(tile.y)), p = vP * vec3(-1.0, 1.0, 1.0) * tile.x; w /= w.x + w.y + w.z + 0.00001;
    vec4 c = vec4(texture2D(map, vec2(p.z * s.x, -p.y)).rgb * w.x + texture2D(map, vec2(-p.x * s.z, -p.y)).rgb * w.z + (s.y > 0.0 ? texture2D(top, vec2(p.x, -p.z)).rgb : texture2D(under, vec2(-p.x, -p.z)).rgb) * w.y, 1.0);
  #else
    vec4 c = texture2D(map, vUv0); if (c.a < cut) discard;
  #endif
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), H = normalize(sunDir + V), base = c.rgb * tint, baked = texture2D(light, vUv1).rgb; baked *= baked * range;
  #ifdef PROBE
    baked = max(sh[0] + sh[1] * N.y + sh[2] * N.z + sh[3] * N.x, 0.0);
  #endif
  float nl = max(dot(N, sunDir), 0.0), nv = abs(dot(N, V)), lh = max(dot(sunDir, H), 0.0), fd = 0.5 + 2.0 * lh * lh;
  vec3 col = base * 0.96 * baked + 0.02 * round;
  if (nl > 0.0) col += (base * 0.96 * (1.0 + (fd - 1.0) * p5(nl)) * (1.0 + (fd - 1.0) * p5(nv)) + 0.5 * (0.04 + 0.96 * p5(lh))) * nl * sunCol * shade();
  gl_FragColor = vec4(far(col + emit + c.rgb * (tint.r + tint.g + tint.b > 0.0 ? tint : vec3(1.0)) * glow), SEEN);
  #include <colorspace_fragment>
}`;
// where the sky is seen: x is mirrored here, and some skies are turned. The fog of a map leaves its sky clear, as in the game. Fog that was set (haze) hides it too, most at the horizon
const SKY = FOG + /* glsl */`
varying vec3 vW; uniform samplerCube sky; uniform vec3 skyTint; uniform float turn, haze;
void main() {
  vec3 d = normalize(vW - cameraPosition); float c = cos(turn), s = sin(turn);
  vec3 up = textureLod(sky, vec3(-d.x * c + d.z * s, d.y, d.x * s + d.z * c), 0.0).rgb * skyTint;
  gl_FragColor = vec4(mix(fog.rgb, up, haze > 0.0 ? clear(6.0 / (abs(d.y) + 0.03)) : 1.0), 1.0);
}`;
// flat water: only the sun shines on it, as in the game. The game adds its two wave pictures without turning them into directions first, so this does too
const SEA = PARS + SHADE + /* glsl */`
uniform sampler2D map; uniform vec3 tint, sunCol, sunDir, sh[4]; uniform vec4 sea;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), a = texture2D(map, vUv0 * sea.x).rgb, b = texture2D(map, vUv0 * sea.y).rgb, n = normalize(vec3(a.xy + b.xy, a.z * b.z));
  vec3 px = dFdx(vW), py = dFdy(vW); vec2 ux = dFdx(vUv0), uy = dFdy(vUv0); float q = sign(ux.x * uy.y - uy.x * ux.y); vec3 T = normalize((px * uy.y - py * ux.y) * q), B = -normalize((py * ux.x - px * uy.x) * q);
  N = normalize(T * n.x + B * n.y + N * n.z); vec3 H = normalize(sunDir + V); float nh = max(dot(N, H), 0.0), nl = max(dot(N, sunDir), 0.0), lh = max(dot(sunDir, H), 0.0), r = 0.02, d = nh * nh * (r * r - 1.0) + 1.0;
  vec3 lit = max(sh[0] + sh[1] * N.y + sh[2] * N.z + sh[3] * N.x, 0.0) + nl * sunCol * shade();
  gl_FragColor = vec4(far(tint * 0.96 * lit + r * r / (d * d) * 0.25 / max(lh * lh, 0.1) * 0.04 * nl * sunCol), sea.z);
  #include <colorspace_fragment>
}`;
const WATER = PARS + /* glsl */`
uniform sampler2D bump, fresnel, mirror; uniform vec4 wave; uniform vec3 place; uniform float bend, under; varying vec4 vC;
void main() {
  vec3 p = vW - place; vec4 t = vec4(-p.x, p.z, -p.x, p.z) * wave.x * vec4(1.0, 1.0, 0.4, 0.45) + wave.y * vec4(9.0, 4.5, -8.0, -3.5);
  vec3 b = (texture2D(bump, t.xy).rgb + texture2D(bump, t.wz).rgb) - 1.0, e = normalize(cameraPosition - vW);
  float f = texture2D(fresnel, vec2(dot(vec3(-e.x, e.z, e.y), b))).r;
  vec2 uv = vC.xy / vC.w * 0.5 + 0.5 + vec2(-b.x, b.y) * bend / vC.w;
  vec3 c = texture2D(mirror, vec2(uv.x, 1.0 - uv.y)).rgb * f; float k = clear(distance(vW, cameraPosition));
  gl_FragColor = vec4(c * k + fog.rgb * (1.0 - k), (1.0 - f) * under * k);
}`;
const loader = new THREE.TextureLoader();
// the shapes as tools/pack.py made them small, back to ten numbers for each corner and then the triangles
async function unpack(r, parts) {
  const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()), size = Math.max(...parts.map((p) => p.i[0] + p.i[1])), out = new ArrayBuffer(size * 4), f = new Float32Array(out), n = new Uint32Array(out); let at = 0;
  for (const { v: [o, c], i: [s, m] } of parts) {
    for (const k of [0, 1, 2, 6, 7]) { for (let i = 0; i < c; i++) n[o + i * 10 + k] = b[at + i] | b[at + c + i] << 8 | b[at + 2 * c + i] << 16 | b[at + 3 * c + i] << 24; at += 4 * c; }
    for (const k of [3, 4, 5]) { for (let i = 0; i < c; i++) f[o + i * 10 + k] = (b[at + i] << 24 >> 24) / 127; at += c; }
    for (const k of [8, 9]) { for (let i = 0; i < c; i++) f[o + i * 10 + k] = (b[at + i] | b[at + c + i] << 8) / 65535; at += 2 * c; }
    let last = 0; for (let i = 0; i < m; i++) n[s + i] = last = last + (b[at + i] | b[at + m + i] << 8 | b[at + 2 * m + i] << 16 | b[at + 3 * m + i] << 24) | 0; at += 4 * m;
  }
  return out;
}
// the sky of a map, also used alone behind them. Without the sky pictures it is one color
export async function heaven(dir, id, d, packs, { fog, haze }) {
  const one = () => { const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = c.height = 4; g.fillStyle = d.plain; g.fillRect(0, 0, 4, 4); const t = new THREE.CubeTexture(Array(6).fill(c)); t.needsUpdate = true; return t; };
  const cube = packs ? await new THREE.CubeTextureLoader().loadAsync([0, 1, 2, 3, 4, 5].map((i) => `${dir}${id}-sky${i}.webp`)) : one(); cube.colorSpace = THREE.SRGBColorSpace; cube.generateMipmaps = true; cube.minFilter = THREE.LinearMipmapLinearFilter;
  const tint = new V(...d.sky), sky = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), new THREE.ShaderMaterial({ vertexShader: "varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = (projectionMatrix * viewMatrix * vec4(vW, 1.0)).xyww; }", fragmentShader: SKY, side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { fog, haze, sky: { value: cube }, skyTint: { value: tint }, turn: { value: d.turn * Math.PI / 180 } } }));
  sky.renderOrder = -1; sky.frustumCulled = false; sky.layers.set(2); sky.userData.plain = d.plain; return { cube, tint, sky };
}
// leaves and fences in the picture that the shadows in the corners are made from
const CUT = "uniform sampler2D map; uniform float cut; varying vec2 vUv0; varying vec3 vN; void main() { if (texture2D(map, vUv0).a < cut) discard; gl_FragColor = vec4(normalize(mat3(viewMatrix) * vN) * (gl_FrontFacing ? 0.5 : -0.5) + 0.5, 1.0); }";
export class GameMap {
  constructor(studio, id) { this.s = studio; this.id = id; this.g = new THREE.Group(); this.at = new V(); }
  async load() {
    const dir = this.s.root + "maps/", d = this.d = await fetch(dir + this.id + ".json").then((r) => r.json()), bin = await fetch(dir + this.id + (d.pack ? ".pack" : ".bin")).then((r) => { if (!r.ok) throw Error(r.status); return d.pack ? unpack(r, d.parts) : r.arrayBuffer(); });
    const pic = async (f, srgb) => { const t = await loader.loadAsync(dir + f); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const lights = Object.fromEntries(await Promise.all(Object.entries(d.lights).map(async ([k, [f, r]]) => [k, [await pic(f), r]]))), black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true; const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
    Object.assign(this, await heaven(dir, this.id, d, this.s.packs, this.s.shared));
    const { fog } = this.s.shared, sun = new V(...d.sun.dir), own = (u) => Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), { fog, ...u }), round = d.round ? new V(...d.round) : d.spots.length ? d.spots.reduce((a, x) => a.add(new V(...x.sh[0])), new V()).divideScalar(d.spots.length) : new V();
    this.walls = await Promise.all(d.parts.map(async (p) => {
      const g = new THREE.BufferGeometry(), over = p.sea || p.soft, b = new THREE.InterleavedBuffer(new Float32Array(bin, p.v[0] * 4, p.v[1] * 10), 10), [light, r] = lights[p.light] || [black, 0];
      for (const [n, w, o] of [["position", 3, 0], ["normal", 3, 3], ["uv", 2, 6], ["uv1", 2, 8]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, w, o)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, p.i[0] * 4, p.i[1]), 1));
      const sh = { value: (p.sh || d.spots[0]?.sh || [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]).map((x) => new V(...x)) }, set = p.sea ? { fragmentShader: SEA, transparent: true, depthWrite: false } : { fragmentShader: WALL, defines: { SEEN: p.soft ? "c.a" : "1.0", ...(p.sh && { PROBE: 1 }), ...(p.tri && { TRI: 1 }) }, side: p.both ? THREE.DoubleSide : THREE.FrontSide, ...(p.soft && { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }) };
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, ...set, lights: true, shadowSide: THREE.DoubleSide, uniforms: own({ sh, sea: { value: new THREE.Vector4(...(p.sea?.size || [0, 0]), p.sea?.alpha, 0) }, cut: { value: p.cut || 0 }, glow: { value: p.glow || 0 },  map: { value: p.map || p.tri ? await pic(p.map || p.tri[1], true) : white }, top: { value: p.tri ? await pic(p.tri[0], true) : white }, under: { value: p.tri ? await pic(p.tri[2], true) : white }, tile: { value: new THREE.Vector2(...(p.tile || [1, 1])) }, light: { value: light }, range: { value: r }, tint: { value: new V(...(p.color || [1, 1, 1])) }, emit: { value: new V(...(p.emit || [0, 0, 0])) }, sunCol: { value: new V(...d.sun.color) }, sunDir: { value: sun }, round: { value: p.flat ? new V() : round } }) })); m.castShadow = !over; m.receiveShadow = true; if (over) m.layers.set(4); if (p.cut) m.layers.set(2); if (p.cut) m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.material.uniforms.map.value, alphaTest: p.cut, side: THREE.DoubleSide }); if (p.cut) m.userData.flat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: CUT, side: m.material.side, uniforms: m.material.uniforms }); this.g.add(m); return m;
    }));
    if (d.water) {
      const [bump, fresnel] = await Promise.all([pic(d.water.bump), pic(d.water.fresnel)]); fresnel.wrapS = fresnel.wrapT = THREE.ClampToEdgeWrapping; this.mirror = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
      this.water = new THREE.Mesh(new THREE.PlaneGeometry(2560, 2560).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: "varying vec3 vW, vN; varying vec2 vUv0, vUv1; varying vec4 vC; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = vC = projectionMatrix * viewMatrix * vec4(vW, 1.0); }", fragmentShader: WATER, lights: true, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        uniforms: own({ bump: { value: bump }, fresnel: { value: fresnel }, mirror: { value: this.mirror.texture }, wave: { value: new THREE.Vector4(d.water.scale, 0, 0, 0) }, place: { value: this.g.position }, bend: { value: d.water.reflect }, under: { value: d.water.under[0] } }) })); this.water.position.y = d.water.y; this.water.layers.set(2); this.g.add(this.water);
    }
    // one sun with one shadow picture around the place they stand
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; this.sun.layers.enable(4); const c = this.sun.shadow; c.mapSize.set(4096, 4096); Object.assign(c.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 200 }); c.bias = -0.0004; c.normalBias = 0.03; this.sun.position.copy(sun).multiplyScalar(100);
    // nobody stands on leaves or water
    this.leaves = this.walls.filter((m) => m.userData.flat); const firm = this.walls.filter((m) => m.layers.mask === 1), n = firm.reduce((a, m) => a + m.geometry.index.count, 0); this.tri = new Float32Array(n * 3); let o = 0; for (const m of firm) { const p = m.geometry.attributes.position, ix = m.geometry.index.array; for (const i of ix) { this.tri[o++] = p.getX(i); this.tri[o++] = p.getY(i); this.tri[o++] = p.getZ(i); } }
    return this;
  }
  // at: the place on the map where they stand
  place(at) { this.at.set(...at); this.g.position.copy(this.at).negate(); }
  // the light that reaches somebody who stands there, from the nearest place it was measured. Places without any light are inside a wall
  light() { const t = new V(), lit = this.d.spots.filter((x) => x.sh[0][0] + x.sh[0][1] + x.sh[0][2] > 0.02), x = (lit.length ? lit : this.d.spots).reduce((a, b) => t.set(...b.at).distanceTo(this.at) < t.set(...a.at).distanceTo(this.at) ? b : a).sh, [c, y, z, w] = x, k = (f) => c.map((v, i) => Math.max(0, v + f * y[i])); return { amb: [k(1), k(0), k(-1)], side: [w, z], lights: [[this.d.sun.dir, this.d.sun.color]] }; }
  // how high the ground is at x, z, not looking higher than from
  ground(x, z, from = 1) {
    const a = this.tri, { x: X, y: Y, z: Z } = this.at; x += X; z += Z; let best = null;
    for (let i = 0; i < a.length; i += 9) {
      const x0 = a[i] - x, z0 = a[i + 2] - z, x1 = a[i + 3] - x, z1 = a[i + 5] - z, x2 = a[i + 6] - x, z2 = a[i + 8] - z, u = x1 * z2 - x2 * z1, v = x2 * z0 - x0 * z2, w = x0 * z1 - x1 * z0, s = u + v + w;
      if (s === 0 || (u < 0 || v < 0 || w < 0) && (u > 0 || v > 0 || w > 0)) continue; const y = (u * a[i + 1] + v * a[i + 4] + w * a[i + 7]) / s - Y; if (y <= from && (best === null || y > best)) best = y;
    }
    return best;
  }
  // the triangles around a place, for a ragdoll to land on
  around(p, r) { const a = this.tri, o = [], c = [p.x + this.at.x, p.y + this.at.y, p.z + this.at.z]; for (let i = 0; i < a.length; i += 9) if ([0, 1, 2].every((k) => Math.min(a[i + k], a[i + 3 + k], a[i + 6 + k]) < c[k] + r && Math.max(a[i + k], a[i + 3 + k], a[i + 6 + k]) > c[k] - r)) for (let k = 0; k < 9; k += 3) o.push(new V(a[i + k], a[i + 1 + k], a[i + 2 + k]).sub(this.at)); return o; }
  // before the picture: what the water mirrors
  ready(r, scene, cam) {
    this.sky.position.setFromMatrixPosition(cam.matrixWorld); if (!this.water) return;
    const h = this.water.position.y + this.g.position.y, e = this.eye ||= new THREE.PerspectiveCamera(), below = cam.matrixWorld.elements[13] < h; e.matrixAutoUpdate = false; if (below) return;
    e.matrix.set(1, 0, 0, 0, 0, -1, 0, 2 * h, 0, 0, 1, 0, 0, 0, 0, 1).multiply(cam.matrixWorld).multiply(new M().makeScale(1, -1, 1)); e.updateMatrixWorld(true);
    // nothing below the water comes into the mirror picture (Lengyel's oblique near plane)
    const P = e.projectionMatrix.copy(cam.projectionMatrix), m = P.elements, n = new THREE.Plane(new V(0, 1, 0), -h - 0.02).applyMatrix4(e.matrixWorldInverse), c = new THREE.Vector4(n.normal.x, n.normal.y, n.normal.z, n.constant), q = new THREE.Vector4((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    c.multiplyScalar(2 / c.dot(q)); m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w; e.projectionMatrixInverse.copy(P).invert(); e.layers.enable(2);
    this.sky.position.y = 2 * h - this.sky.position.y; this.water.visible = false; r.setRenderTarget(this.mirror); r.clear(); r.render(scene, e); this.water.visible = true; this.sky.position.y = 2 * h - this.sky.position.y;
  }
}
