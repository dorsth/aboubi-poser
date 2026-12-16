import * as THREE from "three";
// The ragdoll he turns into in the game, with its weights, shapes and joint limits (ragdoll.json), on a small solver of position based dynamics
const V = THREE.Vector3, Q = THREE.Quaternion, PARTS = 16, H = 1 / 60 / PARTS, RAD = Math.PI / 180;
const t1 = new V(), t2 = new V(), t3 = new V(), tq = new Q();
// how much a body gives way when it is turned around n
const spin = (b, n, out) => out.copy(n).applyQuaternion(tq.copy(b.q).conjugate()).multiply(b.ease).applyQuaternion(b.q);
function rotate(b, v) { const q = b.q, d = tq.set(v.x / 2, v.y / 2, v.z / 2, 0).multiply(q); q.set(q.x + d.x, q.y + d.y, q.z + d.z, q.w + d.w).normalize(); }
// moves the point ra of a and the point rb of b towards each other by c; b can be missing: the world does not move
function push(a, ra, b, rb, c, soft = 0) {
  const len = c.length(); if (len < 1e-9) return 0; const n = c.clone().divideScalar(len), w = (o, r) => { t1.crossVectors(r, n); return 1 / o.mass + t1.dot(spin(o, t1, t2)); };
  const k = len / (w(a, ra) + (b ? w(b, rb) : 0) + soft / (H * H)), p = n.multiplyScalar(k);
  a.x.addScaledVector(p, 1 / a.mass); rotate(a, spin(a, t1.crossVectors(ra, p), t3)); if (b) { b.x.addScaledVector(p, -1 / b.mass); rotate(b, spin(b, t1.crossVectors(rb, p), t3).negate()); } return k;
}
function twist(a, b, c) {
  const len = c.length(); if (len < 1e-7) return; const n = c.clone().divideScalar(len), k = len / (n.dot(spin(a, n, t2)) + n.dot(spin(b, n, t3)));
  rotate(a, spin(a, n, t2).multiplyScalar(k)); rotate(b, spin(b, n, t3).multiplyScalar(-k));
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export class Ragdoll {
  // solid: triangles in the world he can land on, [a, b, c, a, b, c ...]. floor: how high the flat ground under it all is
  constructor(data, man, solid = [], floor = 0) {
    this.floor = floor; this.man = man; this.data = data; this.solid = solid; this.time = 0; this.calm = 0; this.hand = null; man.fig.updateWorldMatrix(true, true);
    this.bodies = data.bodies.map((d) => {
      const q = new Q(), o = new V(); man.bones[d.name].matrixWorld.decompose(o, q, new V()); const c = new V(...d.c), s = d.box || (d.h ? [d.r * 1.75, d.h, d.r * 1.75] : [d.r * 1.55, d.r * 1.55, d.r * 1.55]), I = [s[1] ** 2 + s[2] ** 2, s[0] ** 2 + s[2] ** 2, s[0] ** 2 + s[1] ** 2].map((x) => x * d.mass / 12);
      const at = d.box ? [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => new V(x * d.box[0] / 2, y * d.box[1] / 2, z * d.box[2] / 2)))) : d.h ? [-1, 1].map((y) => new V(0, y * (d.h / 2 - d.r), 0)) : [new V()];
      // for bumping into his own parts a box counts as a rounded bar
      const r = d.box ? Math.min(d.box[1], d.box[2]) / 2 : d.r, bar = d.box ? [new V(d.box[0] / 2 - r, 0, 0), new V(r - d.box[0] / 2, 0, 0)] : d.h ? at : [new V(), new V()];
      return { d, mass: d.mass, c, q, x: c.clone().applyQuaternion(q).add(o), v: new V(), w: new V(), ease: new V(...I.map((x) => 1 / x)), at, r: d.box ? 0 : d.r, bar, fat: r, rub: d.h ? 0.5 : 0.6, px: new V(), pq: new Q(), planes: [] };
    });
    const by = Object.fromEntries(this.bodies.map((b) => [b.d.name, b])), one = (a) => new V(...a);
    this.joints = this.bodies.filter((b) => b.d.to).map((b) => { const a = by[b.d.to], n = one(b.d.axis), s = one(b.d.swing); return { a, b, ra: one(b.d.at).sub(a.c), rb: b.c.clone().negate(), rest: new Q(...b.d.turn), n, s, z: n.clone().cross(s), limit: b.d.limit.map((x, i) => (i > 1 ? Math.max(x, 3) : x) * RAD) }; });
    this.pairs = []; this.bodies.forEach((a, i) => this.bodies.slice(i + 1).forEach((b) => { if (a.d.to !== b.d.name && b.d.to !== a.d.name) this.pairs.push([a, b, Math.min(a.fat + b.fat, this.gap(a, b).length() * 1.1)]); }));
  }
  gap(a, b) {
    const [p1, q1] = a.bar.map((x) => x.clone().applyQuaternion(a.q).add(a.x)), [p2, q2] = b.bar.map((x) => x.clone().applyQuaternion(b.q).add(b.x)), d1 = q1.sub(p1), d2 = q2.sub(p2), r = p1.clone().sub(p2), A = d1.lengthSq(), E = d2.lengthSq(), f = d2.dot(r), c = d1.dot(r), B = d1.dot(d2), D = A * E - B * B;
    let s = A < 1e-9 ? 0 : D > 1e-9 ? clamp((B * f - c * E) / D, 0, 1) : 0, t = E < 1e-9 ? 0 : (B * s + f) / E; t = clamp(t, 0, 1); if (A > 1e-9) s = clamp((B * t - c) / A, 0, 1);
    this.pa = p1.addScaledVector(d1, s); this.pb = p2.addScaledVector(d2, t); return this.pa.clone().sub(this.pb);
  }
  grab(name, at) { const up = { Neck: "Head", Shoulder: "Torso", Wrist: "ForeArm", Foot: "Shin" }, side = name.slice(-2), k = name.replace(/\.[LR]$/, ""), n = up[k] ? up[k] + (/^(ForeArm|Shin)$/.test(up[k]) ? side : "") : name, b = this.bodies.find((x) => x.d.name === n) || this.bodies[0]; this.hand = { b, r: at.clone().sub(b.x).applyQuaternion(b.q.clone().conjugate()), to: at.clone() }; this.calm = 0; }
  // the planes of what lies near each point, once for every picture
  near() {
    const T = new THREE.Triangle(), c = new V(), close = []; for (let i = 0; i < this.solid.length; i += 3) { const p = this.solid[i], far = 0.4 + Math.max(p.distanceTo(this.solid[i + 1]), p.distanceTo(this.solid[i + 2])); if (this.bodies.some((b) => b.x.distanceTo(p) < far + 0.3)) close.push(i); }
    for (const b of this.bodies) {
      b.planes = []; if (!close.length) continue;
      for (const at of b.at) { const p = at.clone().applyQuaternion(b.q).add(b.x); let best = 0.3; let hit = null; for (const i of close) { T.set(this.solid[i], this.solid[i + 1], this.solid[i + 2]); T.closestPointToPoint(p, c); const d = c.distanceTo(p); if (d < best) { const n = T.getNormal(new V()); if (p.clone().sub(c).dot(n) > -0.12) { best = d; hit = { n, p: c.clone(), at }; } } } if (hit) b.planes.push(hit); }
    }
  }
  step(dt) {
    this.late = Math.min((this.late || 0) + dt, 1 / 20); while (this.late >= 1 / 60) { this.late -= 1 / 60; this.near(); for (let i = 0; i < PARTS; i++) this.part(); this.time += 1 / 60; this.rest(); }
    this.show(); return this.calm >= 30 || (!this.hand && this.time > 12);
  }
  // he lies still when nothing got further than a centimeter in a quarter of a second
  rest() {
    if (++this.calm % 15) return; const at = this.bodies.map((b) => b.x.clone().add(t1.set(0, 0.2, 0).applyQuaternion(b.q))), was = this.was; this.was = at; if (this.hand || !was || at.some((p, i) => p.distanceTo(was[i]) > 0.01)) this.calm = 0;
  }
  part() {
    for (const b of this.bodies) { b.px.copy(b.x); b.pq.copy(b.q); b.v.y -= 9.81 * H; b.w.multiplyScalar(1 - 0.05 * H).clampLength(0, 7); b.x.addScaledVector(b.v, H); rotate(b, t3.copy(b.w).multiplyScalar(H)); }
    if (this.hand) { const { b, r, to } = this.hand, w = r.clone().applyQuaternion(b.q); push(b, w, null, null, to.clone().sub(w).sub(b.x), 2e-5); }
    for (const j of this.joints) {
      // how he is turned against how he stands at rest: the twist around the bone and the two swings, each kept within its limit
      const d = j.rest.clone().conjugate().multiply(j.a.q.clone().conjugate()).multiply(j.b.q); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
      const tw = 2 * Math.atan2(d.x * j.n.x + d.y * j.n.y + d.z * j.n.z, d.w), sw = d.clone().multiply(new Q().setFromAxisAngle(j.n, -tw)), y = 4 * Math.atan2(sw.x * j.s.x + sw.y * j.s.y + sw.z * j.s.z, 1 + sw.w), z = 4 * Math.atan2(sw.x * j.z.x + sw.y * j.z.y + sw.z * j.z.z, 1 + sw.w), [lo, hi, m, n] = j.limit;
      const T = clamp(tw, lo, hi), Y = clamp(y, -m, m), Z = clamp(z, -n, n);
      if (T !== tw || Y !== y || Z !== z) {
        const k = Math.hypot(Y, Z), want = new Q().setFromAxisAngle(k > 1e-6 ? j.s.clone().multiplyScalar(Y / k).addScaledVector(j.z, Z / k) : j.s, k).multiply(new Q().setFromAxisAngle(j.n, T)), e = j.a.q.clone().multiply(j.rest).multiply(want).multiply(j.b.q.clone().conjugate()); if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w); twist(j.b, j.a, new V(e.x, e.y, e.z).multiplyScalar(2));
      }
      const ra = j.ra.clone().applyQuaternion(j.a.q), rb = j.rb.clone().applyQuaternion(j.b.q); push(j.b, rb, j.a, ra, ra.clone().add(j.a.x).sub(rb).sub(j.b.x));
    }
    for (const [a, b, far] of this.pairs) { if (a.x.distanceToSquared(b.x) > 0.5) continue; const g = this.gap(a, b), l = g.length(); if (l < far && l > 1e-5) push(a, this.pa.clone().sub(a.x), b, this.pb.clone().sub(b.x), g.multiplyScalar(Math.min(far - l, 0.0008) / l)); }
    for (const b of this.bodies) { for (const at of b.at) this.touch(b, at, t1.set(0, 1, 0).clone(), this.floor); for (const p of b.planes) this.touch(b, p.at, p.n, p.n.dot(p.p)); }
    const down = !this.hand && this.bodies.some((b) => b.hit); // lying on something, so he comes to rest
    for (const b of this.bodies) { b.hit = false; b.v.subVectors(b.x, b.px).divideScalar(H); tq.copy(b.q).multiply(b.pq.conjugate()); b.w.set(tq.x, tq.y, tq.z).multiplyScalar((tq.w < 0 ? -2 : 2) / H); if (down) { b.v.multiplyScalar(1 - H); b.w.multiplyScalar(1 - 2 * H); } b.pq.copy(b.q); }
  }
  touch(b, at, n, d) {
    const r = at.clone().applyQuaternion(b.q).addScaledVector(n, -b.r), deep = d - n.dot(r) - n.dot(b.x); if (deep <= 0 || deep > 0.25) return; b.hit = true;
    const slid = r.clone().applyQuaternion(b.q.clone().conjugate()).applyQuaternion(b.pq).add(b.px).sub(r).sub(b.x), into = slid.dot(n); slid.addScaledVector(n, -into);
    // stopped at once, but what was inside already comes out slowly. Then what it slid since the last moment is held back as far as the weight on it allows
    const k = push(b, r, null, null, n.clone().multiplyScalar(Math.min(deep, Math.max(0, into) + 0.0006))), l = slid.length();
    if (l > 1e-7) { const w = t1.crossVectors(r, t2.copy(slid).divideScalar(l)).dot(spin(b, t1, t3)) + 1 / b.mass; push(b, r, null, null, slid.multiplyScalar(Math.min(1, b.rub * k * w / l))); }
  }
  // the bodies back on his bones
  show() {
    const B = this.man.bones, q = new Q(); for (const n in this.data.rest) B[n].quaternion.fromArray(this.data.rest[n]);
    for (const b of this.bodies) { const o = B[b.d.name]; o.parent.updateWorldMatrix(true, false); if (b.d.name === "Hips") { const p = b.c.clone().negate().applyQuaternion(b.q).add(b.x); o.position.copy(o.parent.worldToLocal(p)); } o.quaternion.copy(o.parent.getWorldQuaternion(q).conjugate().multiply(b.q)); o.updateMatrixWorld(true); }
  }
  read() { const B = this.man.bones, r = (a) => a.map((x) => +x.toFixed(5)); return { p: r(B.Hips.position.toArray()), q: Object.fromEntries(this.bodies.map((b) => [b.d.name, r(B[b.d.name].quaternion.toArray())])) }; }
}
