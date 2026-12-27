// The soft shade in corners and folds: the ambient occlusion of Unity's post processing (radius 0.25,
// strength 0.97, as the game sets it), laid over the finished picture.
import * as THREE from "three";
import { FOG } from "./map.js";

export const FULL = `varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FIND = FOG + /* glsl */`
varying vec2 v; uniform sampler2D dep, nor; uniform mat4 proj, inv; const float R = 0.25, STRENGTH = 0.97; const int N = 20;
vec3 at(vec2 p, float d) { vec4 q = inv * vec4(vec3(p, d) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
void main() {
  float d = texture2D(dep, v).r; vec3 n = normalize(texture2D(nor, v).xyz * 2.0 - 1.0);
  if (d >= 1.0) { gl_FragColor = vec4(0.0, 0.5, 0.5, 1.0); return; }
  vec3 o = at(v, d); float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), ao = 0.0;
  for (int i = 0; i < N; i++) {
    float f = float(i), u = fract(g + f * 0.61803) * 2.0 - 1.0, t = (f * 2.39996 + g * 6.2832), k = sqrt(1.0 - u * u);
    vec3 s = vec3(cos(t) * k, sin(t) * k, u) * sqrt((f + 1.0) / float(N)) * R; if (dot(s, n) < 0.0) s = -s;
    vec4 c = proj * vec4(o + s, 1.0); vec2 p = c.xy / c.w * 0.5 + 0.5; float e = texture2D(dep, p).r; if (e >= 1.0) continue;
    vec3 w = at(p, e) - o; ao += max(dot(w, n) + 0.002 * o.z, 0.0) / (dot(w, w) + 1e-4);
  }
  gl_FragColor = vec4(pow(clamp(ao * R * STRENGTH / float(N), 0.0, 1.0), 0.6) * clear(length(o)), n.xy * 0.5 + 0.5, 1.0);
}`;
const SOFT = /* glsl */`
varying vec2 v; uniform sampler2D src; uniform vec2 px;
void main() {
  vec3 c = texture2D(src, v).rgb; float s = c.r * 0.2270, w = 0.2270;
  for (int i = 1; i < 5; i++) for (int j = -1; j < 2; j += 2) {
    vec3 q = texture2D(src, v + px * float(i * j)).rgb; float k = (i == 1 ? 0.1946 : i == 2 ? 0.1216 : i == 3 ? 0.0541 : 0.0162) * smoothstep(0.8, 1.0, 1.0 - 2.0 * distance(q.gb, c.gb)); s += q.r * k; w += k;
  }
  gl_FragColor = vec4(s / w, c.gb, 1.0);
}`;
const LAY = `varying vec2 v; uniform sampler2D src; void main() { gl_FragColor = vec4(vec3(1.0 - texture2D(src, v).r), 1.0); }`;

export class Creases {
  constructor(fog) {
    const m = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...o });
    this.normals = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }); this.front = new THREE.MeshNormalMaterial(); // walls of a map are not seen from behind
    this.find = m(FIND, { fog, dep: { value: null }, nor: { value: null }, proj: { value: null }, inv: { value: null } });
    this.soft = m(SOFT, { src: { value: null }, px: { value: new THREE.Vector2() } });
    this.lay = m(LAY, { src: { value: null } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.eye = new THREE.Camera(); this.box = new THREE.Vector2();
  }
  size(w, h) {
    if (this.w === w && this.h === h) return; this.w = w; this.h = h;
    for (const t of [this.a, this.b, this.c]) { t?.depthTexture?.dispose(); t?.dispose(); }
    this.a = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.b = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); this.c = this.b.clone();
  }
  pass(r, mat, to) { this.quad.material = mat; r.setRenderTarget(to); r.render(this.quad, this.eye); }
  draw(r, scene, cam, page, leaves) {
    r.getDrawingBufferSize(this.box); this.size(this.box.x, this.box.y);
    scene.overrideMaterial = leaves ? this.front : this.normals;
    r.setRenderTarget(this.a); r.clear(); r.render(scene, cam); scene.overrideMaterial = null;
    if (leaves?.length) { const was = leaves.map((m) => m.material); for (const m of leaves) { m.material = m.userData.flat; m.layers.enable(3); } cam.layers.set(3); const a = r.autoClear; r.autoClear = false; r.render(scene, cam); r.autoClear = a; cam.layers.set(0); leaves.forEach((m, i) => { m.material = was[i]; m.layers.disable(3); }); }
    const f = this.find.uniforms; f.dep.value = this.a.depthTexture; f.nor.value = this.a.texture; f.proj.value = cam.projectionMatrix; f.inv.value = cam.projectionMatrixInverse;
    this.pass(r, this.find, this.b);
    const s = this.soft.uniforms, k = Math.max(1, this.h / 1080); // never finer than a pixel, or the grain stays
    s.src.value = this.b.texture; s.px.value.set(k / this.w, 0); this.pass(r, this.soft, this.c);
    s.src.value = this.c.texture; s.px.value.set(0, k / this.h); this.pass(r, this.soft, this.b);
    this.lay.uniforms.src.value = this.b.texture; this.pass(r, this.lay, page);
  }
}
