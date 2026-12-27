// Shots and smoke, from the numbers of the game's own particle systems. A shot is frozen a chosen
// time after it was fired, the smoke runs.
import * as THREE from "three";
import { FOG } from "./map.js";
const V = THREE.Vector3, M = THREE.Matrix4;
const VERT = /* glsl */`
attribute vec4 tone; attribute vec3 along; attribute vec3 side; varying vec2 v; varying vec4 vC; varying float vD;
void main() {
  v = uv; vC = tone; vec4 p = modelViewMatrix * vec4(position, 1.0);
  // a line turns its flat side to the camera, a picture without direction faces it
  if (dot(along, along) > 0.0) { vec3 d = (modelViewMatrix * vec4(along, 0.0)).xyz; p.xyz += normalize(cross(d, p.xyz)) * side.x; }
  else p.xyz += side;
  vD = length(p.xyz);
  gl_Position = projectionMatrix * p;
}`;
const FRAG = FOG + /* glsl */`
varying float vD; varying vec2 v; varying vec4 vC; uniform sampler2D map; uniform vec4 tint; uniform float add;
void main() {
  vec4 t = texture2D(map, v); vec3 c = vC.rgb * tint.rgb; float a = vC.a * tint.a;
  #if KIND == 0
    a *= t.r;
  #elif KIND == 1
    c *= vC.a; a *= t.r;
  #elif KIND == 2
    c *= t.rgb * vC.a; a *= t.r;
  #elif KIND == 4
    // smoke that only darkens what is behind it, by m - m * m
    a *= t.a; c = vec3(0.0); a *= 1.0 - a;
  #else
    c *= t.rgb; a *= t.a;
  #endif
  a = clamp(a, 0.0, 1.0); gl_FragColor.rgb = add > 0.5 ? c * a * clear(vD) : mix(fog.rgb * a, c * a, clear(vD));
  // added light gets its own strength as see-through, so it also shows on a picture without background
  gl_FragColor.a = add > 0.5 ? min(1.0, max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b))) : a;
}`;
const KIND = { flat: 0, fade: 1, color: 2, tex: 3, dark: 4 };
const lin = (c) => c.map((x, i) => (i > 2 ? x : x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
// a few systems are set to hand their color over as it is
const paint = (e, c) => (e.raw ? c : lin(c));
const mix = (a, b, t) => a + (b - a) * t;
function keys(k, t) {
  if (!k.length) return 1; if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
    const [a, b] = [k[i - 1], k[i]], d = b[0] - a[0], s = (t - a[0]) / d, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * a[1] + (s3 - 2 * s2 + s) * d * a[3] + (-2 * s3 + 3 * s2) * b[1] + (s3 - s2) * d * b[2];
  }
  return k.at(-1)[1];
}
const val = (c, t, r) => c == null ? 0 : typeof c === "number" ? c : Array.isArray(c) ? mix(c[0], c[1], r) : c.k * (c.d ? mix(keys(c.d, t), keys(c.c, t), r) : keys(c.c, t));
const step = (k, t, n) => { if (t <= k[0][0]) return k[0].slice(1); for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const s = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0] || 1); return k[i].slice(1).map((x, j) => mix(k[i - 1][j + 1], x, s)); } return k.at(-1).slice(1); };
const color = (c, t, r) => !c ? [1, 1, 1, 1] : Array.isArray(c) ? (typeof c[0] === "number" ? c : color(c[0], t, r).map((x, i) => mix(x, color(c[1], t, r)[i], r))) : [...step(c.c, t), ...step(c.a, t)];
const matrix = (m) => new M().set(...m.flat());
// these two load up first; the shot itself comes this many seconds into the effect
const LOAD = { VFX_BeamLoad_00_Full: 1.564, VFX_ChargingRay_03: 2.03 };
// the place of a shot: where the flash sits, turned like the barrel
const place = (at, start) => { const p = matrix(at), s = matrix(start), q = new THREE.Quaternion(); s.decompose(new V(), q, new V()); return new M().compose(new V().setFromMatrixPosition(p), q, new V(1, 1, 1)); };
// a steady row of chance for each shot, so the picture does not jump while the camera turns
const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

class Mesh {
  constructor() { this.p = []; this.u = []; this.c = []; this.a = []; this.s = []; this.i = []; }
  add(p, u, c, a = [0, 0, 0], s = [0, 0, 0]) { this.p.push(...p); this.u.push(...u); this.c.push(...c); this.a.push(...a); this.s.push(...s); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  line(pts, cols, width) {
    let l, r; pts.forEach((p, i) => {
      const t = new V().subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).toArray(), k = i / (pts.length - 1), w = width / 2;
      const x = this.add(p.toArray(), [k, 0], cols[i], t, [w, 0, 0]), y = this.add(p.toArray(), [k, 1], cols[i], t, [-w, 0, 0]); if (i) this.quad(l, r, y, x); l = x; r = y;
    });
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const [n, a, k] of [["position", this.p, 3], ["uv", this.u, 2], ["tone", this.c, 4], ["along", this.a, 3], ["side", this.s, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(this.i); return g; }
}

export class Effects {
  constructor(studio, man) { this.st = studio; this.man = man; this.scene = new THREE.Group(); studio.fxScene.add(this.scene); this.guns = { weapon: null, weaponLeft: null }; this.puff = null; this.smokeOn = false; this.since = 0.01; }
  async material(p) {
    return this.st.fxMats[p] ||= (async () => {
      const f = this.st.data.fx[p], gone = f.pack && !this.st.packs; let map = null;
      if (f.map && !gone) map = await this.st.texture(f.map, true);
      return new THREE.ShaderMaterial({ visible: !gone, vertexShader: VERT, fragmentShader: FRAG, defines: { KIND: KIND[f.a] }, side: f.front ? THREE.FrontSide : THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { map: { value: map || WHITE }, fog: this.st.shared.fog, tint: { value: new THREE.Vector4(...f.tint) }, add: { value: f.add } },
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: f.add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    })();
  }
  async shape(n) {
    return this.st.fxShapes[n] ||= (async () => {
      if (n === "cube") return new THREE.BoxGeometry(1, 1, 1); if (n === "sphere") return new THREE.SphereGeometry(0.5, 24, 16); if (n === "cylinder") return new THREE.CylinderGeometry(0.5, 0.5, 2, 24);
      const s = await this.st.model(n, true); let g; s.updateMatrixWorld(true); s.traverse((o) => { if (o.isMesh) g = o.geometry.clone().applyMatrix4(o.matrixWorld); }); return g;
    })();
  }
  // one shot of a weapon: the flash and the line of each bullet
  async shoot(slot, item, seed = 1) {
    const old = this.guns[slot]; const want = (this.want ||= {}); const me = (want[slot] = {});
    if (!item?.shot) { if (old) this.drop(slot); return; }
    const s = item.shot, group = new THREE.Group(), R = dice(seed * 7919), at = s.at || s.start, rays = [];
    for (let i = 0; i < s.pellets; i++) { const k = () => mix(s.spread, -s.spread, R()); rays.push([k(), k()]); }
    const pm = s.flash && s.flash !== "" ? await this.burst(s.flash, R) : null;
    if (pm) { pm.applyMatrix4(place(at, s.start)); group.add(pm); }
    const tm = new THREE.Mesh(new THREE.BufferGeometry(), await this.material(s.trail.mat)); tm.frustumCulled = false; group.add(tm);
    if (want[slot] !== me) return; this.drop(slot);
    group.traverse((o) => o.layers.set(1)); this.guns[slot] = { group, rays, tm, s, lamps: pm ? pm.userData.lamps : [], at: place(at, s.start) }; this.scene.add(group);
  }
  drop(slot) { const g = this.guns[slot]; if (!g) return; this.scene.remove(g.group); g.group.traverse((o) => o.geometry?.dispose()); this.guns[slot] = null; }
  async burst(name, R) {
    const systems = this.st.data.flash[name];
    const g = new THREE.Group(), now = this.since + (LOAD[name] || 0); g.userData.lamps = [];
    for (const e of systems) {
      const w = new Mesh(), m = matrix(e.m), age0 = now * e.speed - val(e.delay, 0, 0); if (age0 <= 0) continue;
      const L = e.lamp, sum = { p: new V(), c: [0, 0, 0], r: 0, n: 0, w: 0 };
      let n = e.bursts.reduce((a, b) => a + (b[0] <= age0 ? Math.round(val(b[1], 0, R())) : 0), 0); const births = Array(Math.min(n, 400)).fill(0);
      const rate = val(e.rate, Math.min(1, age0 / e.len), 0); for (let i = 1; i <= Math.min(Math.floor(rate * Math.min(age0, e.len)), 300); i++) births.push(i / rate);
      const form = e.mesh && await this.shape(e.mesh);
      for (const b of births) {
        const r = R(), z = (b / e.len) % 1, life = val(e.life, z, R()), age = age0 - b, t = age / life; if (t >= 1) continue;
        const grow = [0, 1, 2].map((i) => e.sizeLife ? val(Array.isArray(e.sizeLife) ? e.sizeLife[i] : e.sizeLife, t, r) : 1), size = (e.size3 ? e.size3.map((x) => val(x, z, R())) : Array(3).fill(val(e.size, z, r))).map((x, i) => x * grow[i]);
        const c0 = color(e.color, z, R()), c1 = color(e.colorLife, t, r), c = paint(e, c0.map((x, i) => x * c1[i])), sh = e.shape;
        const dir = new V(0, 0, 1), pos = new V();
        if (sh) {
          const a = R() * 6.2832, q = Math.sqrt(R());
          if (sh.type === 0) { dir.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); pos.copy(dir).multiplyScalar(sh.radius); }
          else if (sh.type === 2) { dir.set(R() - 0.5, R() - 0.5, R()).normalize(); pos.copy(dir).multiplyScalar(sh.radius); }
          else if (sh.type === 4) { const k = Math.tan(sh.angle * Math.PI / 180) * q; dir.set(Math.cos(a) * k, Math.sin(a) * k, 1).normalize(); pos.set(Math.cos(a) * q * sh.radius, Math.sin(a) * q * sh.radius, 0); }
          else if (sh.type === 5) pos.set(R() - 0.5, R() - 0.5, R() - 0.5);
          const E = new THREE.Euler(sh.rot[0] * Math.PI / 180, -sh.rot[1] * Math.PI / 180, -sh.rot[2] * Math.PI / 180, "YXZ"); pos.multiply(new V(...sh.scale)).applyEuler(E).add(new V(-sh.pos[0], sh.pos[1], sh.pos[2])); dir.applyEuler(E);
        }
        const v = val(e.vel, z, r), from = pos.clone(); pos.addScaledVector(dir, v * age);
        // a flash particle carries a lamp in its own color, and fading dims it
        if (L && sum.n < L.max) {
          const k = Math.min(1, val(L.power, t, r)) * (L.alpha ? c[3] : 1) + 1e-6; sum.n++; sum.w += k; sum.p.addScaledVector(pos.clone().applyMatrix4(m), k);
          lin(L.color).forEach((x, i) => { sum.c[i] += x * k * (L.tint ? c[i] : 1); }); sum.r = Math.max(sum.r, L.range * Math.min(1, val(L.reach, t, r)) * (L.size ? size[0] : 1));
        }
        if (!e.mats.length) continue;
        if (e.trail) { // sparks that draw a line behind them, on paths the game's noise gave them
          const way = e.paths[Math.floor(R() * e.paths.length)], spot = (a) => { const f = Math.min(a / 0.02, way.length - 1.001), i = Math.floor(f); return new V(-mix(way[i][0], way[i + 1][0], f - i), mix(way[i][1], way[i + 1][1], f - i), mix(way[i][2], way[i + 1][2], f - i)); };
          const tail = Math.min(age, val(e.trail.time, z, R()) * life), n = Math.max(1, Math.ceil(tail / 0.02)), pts = []; for (let i = 0; i <= n; i++) pts.push(spot(age - tail * (1 - i / n)).add(from).applyMatrix4(m));
          w.line(pts, pts.map((_, i) => paint(e, color(e.trail.color, 1 - i / n, r)).map((x, j) => x * c[j])), size[0]); continue;
        }
        // one angle turns a picture in its own plane, but a mesh around its up axis (logged in the game)
        const one = val(e.rot, z, R()), turn = e.rot3 ? e.rot3.map((x) => val(x, z, R())) : form ? [0, one, 0] : [0, 0, one], P = e.pivot || [0, 0, 0];
        const spin = new M().makeRotationFromEuler(new THREE.Euler(turn[0], -turn[1], -turn[2], "YXZ"));
        if (e.align === 4) spin.premultiply(new M().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 0, 1), dir))); // shards lie along their flight
        if (form) {
          const k = new M().makeTranslation(pos.x, pos.y, pos.z).premultiply(m).multiply(spin).multiply(new M().makeScale(...size)), off = w.p.length / 3, a = form.attributes, x = new V(), B = (form.boundingBox || (form.computeBoundingBox(), form.boundingBox)).getSize(new V());
          for (let i = 0; i < a.position.count; i++) { x.fromBufferAttribute(a.position, i); x.x -= P[0] * B.x; x.y += P[1] * B.y; x.z += P[2] * B.z; x.applyMatrix4(k); w.add(x.toArray(), a.uv ? [a.uv.getX(i), a.uv.getY(i)] : [0, 0], c); }
          for (const i of form.index ? form.index.array : a.position.array.keys()) if (form.index || i < a.position.count) w.i.push(i + off);
        } else {
          const C = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], ids = C.map(([x, y]) => {
            const o = new V((x - P[0]) * size[0], (y + P[1]) * size[1], 0).applyMatrix4(spin), uv = [x + 0.5, 0.5 - y];
            return e.align === 2 || e.align === 4 ? w.add(pos.clone().add(o).applyMatrix4(m).toArray(), uv, c) : w.add(pos.clone().applyMatrix4(m).toArray(), uv, c, [0, 0, 0], [o.x, o.y, 0]);
          }); w.quad(...ids);
        }
      }
      if (sum.w > 1e-5) g.userData.lamps.push({ p: sum.p.divideScalar(sum.w), c: sum.c, r: sum.r });
      if (w.i.length) { const o = new THREE.Mesh(w.geometry(), await this.material(e.mats.at(e.trail ? -1 : 0))); o.frustumCulled = false; o.geometry.computeBoundingBox(); o.userData.fudge = e.fudge || 0; g.add(o); }
    }
    return g;
  }
  // cigar and pipe: the game draws one band through all the little smoke points
  async smoke(item) {
    this.smokeItem = item; if (this.puff) { this.scene.remove(this.puff.mesh); this.puff = null; }
    if (!item?.smoke) return; const e = this.st.data.flash[item.puff][0], mat = await this.material(e.mats.at(-1)); if (this.smokeItem !== item) return;
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.frustumCulled = false; mesh.layers.set(1); this.scene.add(mesh); this.puff = { mesh, e, at: matrix(item.smoke) };
  }
  band() {
    const { mesh, e, at } = this.puff, life = e.life, n = Math.round(life * e.rate), w = new Mesh(), pts = [], cols = [];
    const m = at.clone().premultiply(this.man.smoke.matrixWorld), up = new V(...e.force.map((f, i) => (i ? f : -f))).transformDirection(m), from = new V().setFromMatrixPosition(m), T = this.st.time;
    // sway measured in the game: 1.4 cm to the sides, 0.9 cm in depth; the bends stay at their height and slowly change
    const wave = (x, o) => Math.sin(x + o) + 0.5 * Math.sin(2.1 * x - 1.7 * o) + 0.25 * Math.sin(4.3 * x + 2.9 * o);
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * life, p = from.clone().addScaledVector(up, 0.5 * Math.hypot(...e.force) * t * t), k = Math.min(1, t * 6);
      p.x += wave(p.y * 14, 0.3 + T * 1.2) * 0.0173 * k; p.z += wave(p.y * 10, 4.1 - T * 1.2) * 0.011 * k; pts.push(p);
      const a = color(e.trail.life, t / life, 0), b = color(e.trail.color, i / n, 0); cols.push(paint(e, a.map((x, j) => x * b[j])));
    }
    w.line(pts, cols, e.size * val(e.trail.width, 0.5, 0)); mesh.geometry.dispose(); mesh.geometry = w.geometry();
  }
  lines(g, hold) {
    // the bullet goes where the camera of the player points, the line starts at the barrel
    const s = g.s, shot = hold.userData.shot.clone().premultiply(hold.parent.matrixWorld), from = new V().setFromMatrixPosition(matrix(s.start)).applyMatrix4(hold.matrixWorld), w = new Mesh();
    const far = this.st.data.fx[s.trail.mat].map ? 6 : 25; // a line with a picture on it is only bright in its middle, so that one hits a wall close by
    const tone = [...s.trail.color.slice(0, 3), s.trail.color[3] * Math.exp(-s.trail.fade * this.since)];
    for (const [x, y] of g.rays) { const end = new V(x * far, y * far, far).applyMatrix4(shot); w.line([from, end], [tone, tone], s.trail.width); }
    g.tm.geometry.dispose(); g.tm.geometry = w.geometry();
  }
  // before the figure is drawn: puts the shots on the guns and their light on him
  ready() {
    const lamps = [];
    for (const [slot, hold] of [["weapon", this.man.hold], ["weaponLeft", this.man.hold2]]) {
      const g = this.guns[slot], at = (p) => p.applyMatrix4(hold.matrixWorld);
      if (hold.visible) for (const l of hold.userData.item?.glow || []) lamps.push({ p: at(new V(...l.at)), c: lin(l.color).map((x) => x * l.power), r: l.range });
      if (!g) continue;
      for (const o of g.group.children) if (o !== g.tm) { o.matrixAutoUpdate = false; o.userData.own ||= o.matrix.clone(); o.matrix.copy(hold.matrixWorld).multiply(o.userData.own); }
      this.lines(g, hold); g.tm.geometry.computeBoundingBox(); g.group.updateMatrixWorld(true);
      // like the game: what has its middle farther away is drawn first
      g.group.traverse((o) => { if (o.isMesh) o.renderOrder = -o.geometry.boundingBox.getCenter(new V()).applyMatrix4(o.matrixWorld).distanceTo(this.st.cam.position) - (o.userData.fudge || 0); });
      for (const l of g.lamps) lamps.push({ p: at(l.p.clone().applyMatrix4(g.at)), c: l.c.map((x) => x * g.s.light), r: l.r });
    }
    if (this.puff) { this.puff.mesh.visible = this.smokeOn; if (this.smokeOn) this.band(); }
    return lamps;
  }
  gone() { for (const s of ["weapon", "weaponLeft"]) { (this.want ||= {})[s] = {}; this.drop(s); } this.st.fxScene.remove(this.scene); }
}

// Blood: every drop and its place as the running game drew them, twelve moments of each effect (tools/blood.py)
const RED = FOG + /* glsl */`
varying float vD; varying vec2 v; uniform sampler2D map;
void main() {
  vec4 t = texture2D(map, v);
  #ifdef RING
    // the ring around a hit only colors what is behind it
    gl_FragColor = vec4(mix(vec3(1.0), t.rgb * t.rgb * 32.0, clear(vD)), 1.0);
  #else
    gl_FragColor = vec4(mix(fog.rgb, t.rgb, clear(vD)) * t.a, t.a);
  #endif
}`;
export class Blood {
  constructor(studio, at, id) { this.st = studio; this.at = at; this.id = id; this.set = new THREE.Group(); this.bits = new THREE.Group(); this.set.matrixAutoUpdate = false; studio.fxScene.add(this.set); }
  async show(i) {
    if (this.i === i) return; this.i = i; const st = this.st;
    const all = await (st.glb["blood/" + this.id] ||= fetch(st.root + "blood/" + this.id + ".json").then((r) => r.json())), f = all[i], set = [], bits = new THREE.Group();
    const paint = async (file, ring) => { const map = await st.texture("../blood/" + file + ".webp", !ring); return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: RED, defines: ring ? { RING: 1 } : {}, uniforms: { fog: st.shared.fog, map: { value: map } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: ring ? THREE.ZeroFactor : THREE.OneFactor, blendDst: ring ? THREE.SrcColorFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: ring ? THREE.ZeroFactor : THREE.OneFactor, blendDstAlpha: ring ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor }); };
    const put = (w, mat, fudge = 0) => { const o = new THREE.Mesh(w.geometry(), mat); o.frustumCulled = false; o.layers.set(1); o.userData.fudge = fudge; set.push(o); }, one = [1, 1, 1, 1];
    const face = (w, p, size, a, near, uv) => { const c = Math.cos(a), s = Math.sin(a); w.quad(...[[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([x, y]) => w.add(p, uv(x + 0.5, y + 0.5), one, [0, 0, 0], [(x * c + y * s) * size, (y * c - x * s) * size, near]))); };
    if (f.sys.length) {
      const mat = await paint(this.id + "-" + i), slice = await (st.fxShapes.slice ||= st.model("blood-slice", true).then((m) => { let g; m.traverse((o) => { if (o.isMesh) g = o.geometry; }); return g; }));
      for (const e of f.sys) {
        const w = new Mesh();
        for (const q of e.q) {
          const [tx, ty, T] = q.slice(-3), uv = (x, y) => [(tx + x * T) / f.w, (ty + (1 - y) * T) / f.h];
          if (q[0] === 0) { const a = q.slice(1, 4), b = q.slice(4, 7), d = a.map((x, k) => x - b[k]), h = q[7] / 2; w.quad(w.add(a, uv(0, 1), one, d, [-h, 0, 0]), w.add(b, uv(1, 1), one, d, [-h, 0, 0]), w.add(b, uv(1, 0), one, d, [h, 0, 0]), w.add(a, uv(0, 0), one, d, [h, 0, 0])); }
          else if (q[0] === 1) face(w, q.slice(1, 4), q[4], q[5], q[6], uv);
          else {
            const m = new M().compose(new V(...q.slice(1, 4)), new THREE.Quaternion(...q.slice(4, 8)), new V(...q.slice(8, 11))), g = slice.attributes, off = w.p.length / 3, x = new V();
            for (let k = 0; k < g.position.count; k++) w.add(x.fromBufferAttribute(g.position, k).applyMatrix4(m).toArray(), uv(g.uv.getX(k), 1 - g.uv.getY(k)), one); for (const k of slice.index.array) w.i.push(k + off);
          }
        }
        put(w, mat, e.fudge);
      }
    }
    if (f.ring) { const w = new Mesh(); face(w, [0, 0, 0], f.ring, 0, 0, (x, y) => [x, 1 - y]); put(w, await paint(f.ringMap, true)); }
    for (const c of f.chunks) { const m = await st.model(c[0] ? "gib-bone" : "gib-meat"); m.position.set(...c.slice(1, 4)); m.quaternion.set(...c.slice(4, 8)); m.scale.set(...c.slice(8)); bits.add(m); }
    if (this.i !== i) return; this.clear(); if (set.length) this.set.add(...set); this.bits = bits; this.at.add(bits);
  }
  clear() { for (const o of this.set.children) { o.geometry.dispose(); o.material.dispose(); } this.set.clear(); this.at.remove(this.bits); }
  gone() { this.i = null; this.clear(); this.st.fxScene.remove(this.set); }
  ready(cam) { this.set.visible = this.at.visible; this.set.matrix.copy(this.at.matrixWorld); this.set.updateMatrixWorld(true); const far = new V().setFromMatrixPosition(this.set.matrix).distanceTo(cam.position); this.set.children.forEach((o, i) => { o.renderOrder = -far - o.userData.fudge - i * 1e-4; }); }
}
const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); WHITE.needsUpdate = true;
