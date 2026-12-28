import { Studio, THREE } from "./engine.js";
import { Ragdoll } from "./ragdoll.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";

const $ = (id) => document.getElementById(id), el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
const canvas = $("view"), frame = $("frame"), panel = $("panel"), touch = matchMedia("(pointer: coarse)").matches;
const S = new Studio(canvas); S.r.setPixelRatio(1);

// a saved picture keeps the number of its size, so a new size goes at the end
const SIZES = [["1280 × 720", 1280, 720], ["1920 × 1080", 1920, 1080], ["1080 × 1080", 1080, 1080], ["1080 × 1920", 1080, 1920], ["3840 × 2160", 3840, 2160], ["2160 × 3840", 2160, 3840]];
const gl = S.r.getContext(), room = Math.min(S.r.capabilities.maxTextureSize, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS)), fits = (i) => SIZES[i] && Math.max(...SIZES[i].slice(1)) <= room;
// [name, body clip, moment in it, how he stands]
const POSES = { stand: ["Stand", "idle", 0, "stand"], walk: ["Walk", "walk", 0.2, "stand"], run: ["Run", "run", 0.2, "stand"], jump: ["Jump", "jump", 0.89, "stand"], crouch: ["Crouch", "crouch", 0, "crouch"], sneak: ["Crouch walk", "crouchWalk", 0.2, "crouch"], slide: ["Slide", "slide", 0, "slide"],
  leanR: ["Lean right", "leanRight", 0, "stand"], leanL: ["Lean left", "leanLeft", 0, "stand"], leanRC: ["Low lean right", "leanRightCrouch", 0, "crouch"], leanLC: ["Low lean left", "leanLeftCrouch", 0, "crouch"], finger: ["Finger pistol", "idle", 0, "stand"] };
const VIEWS = { Front: [0, 5], Side: [-90, 3], Back: [180, 8], Face: [20, 4, true] };
const PART = { Hips: "Hips", Torso: "Chest", Neck: "Neck", Head: "Head", Shoulder: "shoulder", Arm: "upper arm", ForeArm: "forearm", Wrist: "hand", Leg: "thigh", Shin: "shin", Foot: "foot", Index_1: "index finger", Index_2: "index finger, tip", MiddleFinger_1: "middle finger", MiddleFinger_2: "middle finger, tip", Pinkie_1: "little finger", Pinkie_2: "little finger, tip", RingFinger_1: "ring finger", RingFinger_2: "ring finger, tip", Thumb_1: "thumb", Thumb_2: "thumb, tip" };
const partName = (b) => b === "weapon" ? "Weapon" : b === "weaponLeft" ? "Left weapon" : b.endsWith(".L") ? "Left " + PART[b.slice(0, -2)] : b.endsWith(".R") ? "Right " + PART[b.slice(0, -2)] : PART[b];

// one character, and the whole picture
const MAN = { suit: "jumpsuit", hat: null, smoke: "cigarette", gun: null, two: false, shoot: false, since: 0.01, fume: true, pose: "stand", aim: 0, parts: {}, guns: {}, limp: null, at: [0, 0, 0], turn: 0 };
const START = { men: [MAN], who: 0, things: [], cam: { p: [2.75, 1.85, 4.87], t: [0, 1.12, 0], f: 30 }, bg: null, map: null, sky: null, night: false, sun: 0, bright: 1, rim: 0, fog: { on: false, much: 0.5, tone: null }, size: 0, cams: [] };
// the maps there are, with a good place to stand and to look from
const MAPS = { "pigfarm-00": { name: "Pig farm", at: [0, 0.12, 10] }, "adobe-00": { name: "Adobe", at: [11, 2.96, 18] }, "garden-00": { name: "Garden", at: [-3, 0.5, 0.5] }, "lostcity-00": { name: "Lost City", at: [-17, -9.26, -10] }, "autobahn-00": { name: "Autobahn", at: [7.5, 0.03, -17] }, "backrooms-00": { name: "Backrooms", at: [21.5, 0, -6.5] }, "aquatic-00": { name: "Aquatic", at: [7.5, 5.17, 11] }, "westvillage-04": { name: "West Village", at: [-13.5, -1.79, 14.5] }, "dragonfly-adifferentplace-02": { name: "A Different Place 2", at: [1.02, 4.7, 3.54] }, "adobe-02": { name: "Adobe 2", at: [33.7, 36.72, 29.04] }, "arena-00": { name: "Arena", at: [-1.99, -0.16, 2.58] }, "barren-00": { name: "Barren", at: [105.46, 14.48, 12.46] }, "basket-00": { name: "Basket", at: [-10.24, -1.21, -0.85] }, "bazaar-00": { name: "Bazaar", at: [23.55, 11, 17.24] }, "bazaar-01": { name: "Bazaar 1", at: [14.96, 1.58, -36.26] }, "bazaar-marketplace": { name: "Bazaar Marketplace", at: [-105.73, 40.39, -22.19] }, "chateaux-06-nograss": { name: "Chateaux", at: [14.68, 1.58, -7.22] }, "dragonfly-abduction": { name: "Dragonfly Abduction", at: [11.4, 7.82, 0] }, "dragonfly-crusher": { name: "Dragonfly Crusher", at: [-6, 0, -10] }, "dragonfly-fracture": { name: "Dragonfly Fracture", at: [11.9, 0, 6.94] }, "dragonfly-helicopter": { name: "Dragonfly Helicopter", at: [-20, 17.75, 1.6] }, "dragonfly-pit": { name: "Dragonfly Pit", at: [14.01, 18, -5.42] }, "dragonfly-sewer": { name: "Dragonfly Sewer", at: [24.07, 3.51, 5.46] }, "dragonfly-shrine": { name: "Dragonfly Shrine", at: [7.6, 4.21, 7.69] }, "dragonfly-streets": { name: "Dragonfly Streets", at: [0, -0.2, 3.6] }, "dragonfly-xanthate": { name: "Dragonfly Xanthate", at: [-5.25, 2, 7.75] }, "drain-00": { name: "Drain", at: [-4.74, -0.33, -7.89] }, "factory-00": { name: "Factory", at: [8.36, 6.01, -1.11] }, "fortinayt-02": { name: "Fortinayt", at: [-18.18, 0, -2.46] }, "garden-02": { name: "Garden 2", at: [-24.94, 0, 2.99] }, "garden-03": { name: "Garden 3", at: [-29.35, 12.58, -16.59] }, "hinterland-00": { name: "Hinterland", at: [15.64, 1.38, 5.73] }, "hk-03": { name: "HK", at: [10.91, -0.06, -8.64] }, "ice-01": { name: "Ice", at: [-28.37, -10.73, 7.35] }, "impasse01": { name: "Impasse", at: [0.85, -0.16, 6.47] }, "neo-arena-00": { name: "Neo Arena", at: [0.41, 0, 11.44] }, "neo-arena-01": { name: "Neo Arena 1", at: [-3.63, 0.15, -14.63] }, "neo-arena-02": { name: "Neo Arena 2", at: [-12.04, 0.49, 10.88] }, "parking": { name: "Parking", at: [10.85, 0, -7.05] }, "plagetymoes-00": { name: "Plage Tymoes", at: [14.39, 3.56, 3.08] }, "jf-poolrooms-01": { name: "Poolrooms", at: [-1.56, 34.65, 17.82] }, "reeperbahn-00": { name: "Reeperbahn", at: [-2.51, -0.07, -15.79] }, "republic-00": { name: "Republic", at: [-11.04, 0, 4.66] }, "republic-02": { name: "Republic 2", at: [5, -0.04, 11.5] }, "jf-space": { name: "Space", at: [3.77, 63.24, 77.78] }, "stlucia-00": { name: "St Lucia", at: [-2.1, 4.66, -0.19] }, "stadium-00": { name: "Stadium", at: [9.5, 2.83, 4.14] }, "thesameplace-00": { name: "The Same Place", at: [1.61, 0, -2.27] }, "thesameplace-05": { name: "The Same Place 5", at: [2, 0.55, 18] }, "valhalla-03": { name: "Valhalla", at: [-7.51, 0.25, -12.41] } };
// skies to use without a map, by the map they come from
const SKIES = { "jf-poolrooms-01": "Blue sky", "lostcity-00": "Cloudy", "westvillage-04": "Sunset", "bazaar-00": "Dark clouds", "pigfarm-00": "Overcast", "sky-aboveday": "Above the clouds", "sky-peakclear": "Clear blue", "sky-epichigh": "Blue clouds", "sky-pink": "Pink", "sky-mammatussunset": "Golden clouds", "sky-deepstorm": "Red storm", "sky-skycross": "Yellow sunset", "sky-planet": "Planet", "sky-nebula": "Nebula", "sky-moonburst": "Moonlight", "sky-moonlow": "Blue night", "sky-skyglow": "Green night", "sky-stormymid": "Thunderclouds", "sky-horizonrich": "Sun rays", "sky-mammatusdark": "Cloud ceiling", "sky-warmrain": "Rain clouds", "sky-stormycumulus": "Beige clouds", "sky-cedar": "Pale green", "sky-snow": "Cold haze", "sky-cloudslayer": "Evening clouds" };
const copy = (x) => JSON.parse(JSON.stringify(x));
let s = copy(START), past = [], next = [], tab = "Character", part = "Outfit", picked = null, moving = false, fingers = false;
try { const old = JSON.parse(localStorage.poser || "{}"); s = { ...s, ...old }; if (!old.men) { const m = copy(MAN); for (const k in m) if (k in s) { m[k] = s[k]; delete s[k]; } s.men = [m]; } } catch { }
// the character that is being changed: what is known about him, and his body
const me = () => s.men[s.who], man = () => S.men[s.who];

const item = (id) => S.data.items.find((i) => i.id === id);
const orbit = new OrbitControls(S.cam, canvas); orbit.minDistance = 0.5; orbit.maxDistance = 14; orbit.screenSpacePanning = true;
const gizmo = new TransformControls(S.cam, canvas), over = new THREE.Scene(); over.add(gizmo); gizmo.setMode("rotate"); gizmo.setSpace("local"); gizmo.setSize(touch ? 1.1 : 0.8);

// ---- drawing: only when something changed, or while smoke runs
let asked = false, last = 0;
const draw = () => { if (!asked && S.men.length) { asked = true; requestAnimationFrame(paint); } };
function paint(t) {
  asked = false; const runs = smokes() || falling.length, dt = Math.min(0.05, (t - last) / 1000); if (runs) S.time += dt; last = t; if (flying()) soar(dt);
  if (falling.length) { const done = falling.filter((r) => r.step(dt)); if (done.length) { falling = falling.filter((r) => !done.includes(r)); lay(done); keepState(); } }
  S.draw(); if (picked !== null) S.r.render(over, S.cam); overIt(); if ((runs || flying()) && !document.hidden) draw();
}
document.addEventListener("visibilitychange", draw);
const smokes = () => s.men.some((m) => m.fume && item(m.smoke)?.smoke);

// ---- the state on him
// fog needs a map or a sky behind him to fade. Until a tone is picked it has the color of that sky
const foggy = () => s.map || s.sky, tone = () => s.fog.tone || (S.map?.sky || S.over)?.userData.plain || "#9a9a9a";
// plain: the game's own light, whatever the sliders say
function light(plain) {
  const sun = plain ? 0 : s.sun, power = plain ? 1 : s.bright; S.shared.rim.value = plain ? 0 : s.rim;
  S.mist(!plain && foggy() && s.fog.on ? [...new THREE.Color(tone()).toArray(), -0.1 * s.fog.much ** 1.3] : null); if ($("tone")) $("tone").value = tone();
  if (S.map) {
    const l = S.map.light(), [dir, color] = l.lights[0]; if (!sun) return S.light({ ...l, power });
    // turned, the sun no longer fits the shadows of the map, so it goes in a place that has none. A map without a sun gets part of its own soft light from that side
    if (color.some((c) => c)) return S.light({ ...l, lights: [[dir, [0, 0, 0]], [dir, color]], yaw: sun, power });
    const k = Math.min(1, Math.abs(sun) / 30); return S.light({ ...l, amb: l.amb.map((a) => a.map((c) => c * (1 - 0.5 * k))), lights: [[dir, [0, 0, 0]], [[0, 0.5, 0.87], l.amb[1].map((c) => c * 1.5 * k)]], yaw: sun, power });
  }
  const lin = (c, k) => new THREE.Color().setRGB(...c, "srgb").multiplyScalar(k).toArray(), n = s.night, a = lin([0.877, 0.717, 0.675], n ? 0.705 : 1), b = lin([0.467, 0.588, 0.706], n ? 0.705 : 1);
  const amb = n ? [[0, 0, 0.01], [0.27, 0.28, 0.31], [0.6, 0.53, 0.64]] : [[0.35, 0.35, 0.33], [0.25, 0.25, 0.22], [0.15, 0.15, 0.12]];
  S.light({ yaw: (n ? -20 : 0) + sun, power, amb, lights: [[[0, 0.503, 0.864], a], [[0, 0.262, 0.965], a], [[0.481, 0.262, 0.836], b], [[-0.484, 0.262, 0.835], b]] });
}
// ragdolls that are moving now. Where they are goes into the state when they lie still, or when something else changes
let falling = [];
const lay = (list) => { s.men = s.men.map((m, i) => { const r = list.find((x) => x.man === S.men[i]); return r ? { ...m, limp: r.read() } : m; }); };
const keepState = () => { localStorage.poser = JSON.stringify(s); };
function fall(m = man()) {
  falling = falling.filter((x) => x.man !== m); S.scene.updateMatrixWorld(true); const solid = [];
  for (const t of S.things) if (!t.blood) t.g.traverse((o) => { if (!o.isMesh) return; const g = o.geometry, p = g.attributes.position, n = g.index ? g.index.count : p.count; for (let i = 0; i < n; i++) solid.push(new THREE.Vector3().fromBufferAttribute(p, g.index ? g.index.getX(i) : i).applyMatrix4(o.matrixWorld)); });
  if (S.map) solid.push(...S.map.around(m.fig.position, 5));
  const r = new Ragdoll(S.doll, m, solid, S.map ? (S.map.water?.position.y ?? -1000) - S.map.at.y : 0); falling.push(r); last = performance.now(); draw(); return r;
}
function stance(m = me(), b = man()) {
  const [, base, f, st] = POSES[m.pose], g = item(m.gun);
  b.pose({ limp: m.limp, base, frame: f, stance: st, pitch: m.aim, arms: m.pose === "finger" ? "finger" : !g ? "armsDown" : g.both ? "gunTwo" : m.two ? "gunDouble" : "gunRight" });
}
let turn = 0;
const seat = (b, m) => { b.fig.position.set(m.at[0], m.at[1] + S.ground(m.at[0], m.at[2]), m.at[2]); b.fig.rotation.set(0, m.turn * Math.PI / 180, 0); };
// where something stands, as it is kept: its height is the height above the ground
const spot = (p) => [p.x, p.y - S.ground(p.x, p.z), p.z];
function dress(m, b) {
  const g = item(m.gun), two = m.two && g && !g.both, shots = m.shoot && m.pose !== "finger" && !m.limp;
  b.tweak = Object.fromEntries(Object.entries(m.parts).map(([k, q]) => [k, new THREE.Quaternion(...q)]));
  b.gunTweak = Object.fromEntries(Object.entries(m.guns).map(([k, v]) => [k, { p: new THREE.Vector3(...v.p), q: new THREE.Quaternion(...v.q) }]));
  seat(b, m); stance(m, b); b.fx.smokeOn = m.fume; b.fx.since = m.since;
  return [b.suit(m.suit), b.wear("hat", m.hat), b.wear("smoke", m.smoke), b.wear("weapon", m.gun), b.wear("weaponLeft", two ? m.gun : null), b.fx.smoke(item(m.smoke)), b.fx.shoot("weapon", shots ? g : null, 1), b.fx.shoot("weaponLeft", shots && two ? g : null, 2)];
}
let sky = null;
async function apply() {
  const now = ++turn; S.people(s.men.length); frame.className = s.bg || s.map || s.sky ? "" : "clear"; S.back = s.bg || null; orbit.maxDistance = s.map ? 60 : 14;
  $("wait").hidden = false;
  if (s.map?.id !== S.map?.id) { try { await S.world(s.map?.id, s.map?.at); } catch (e) { if (now === turn) { $("wait").textContent = "The map did not load. Check the connection and reload."; console.error(e); } return; } if (now !== turn) return; }
  if (s.sky !== sky) { try { await S.sky(s.sky); sky = s.sky; } catch (e) { if (now === turn) { $("wait").textContent = "The sky did not load. Check the connection and reload."; console.error(e); } return; } if (now !== turn) return; }
  S.map?.place(s.map.at); light();
  S.map?.g.updateMatrixWorld(true); S.cam.position.set(...free(new THREE.Vector3(...s.cam.t), new THREE.Vector3(...s.cam.p))); orbit.target.set(...s.cam.t); S.cam.fov = s.cam.f; fit(); orbit.update();
  const jobs = [...s.men.flatMap((m, i) => dress(m, S.men[i])), S.stuff(s.things)];
  if (picked !== null) pick(pickable(picked) ? picked : null, true);
  $("undo").disabled = !past.length; $("redo").disabled = !next.length; $("size").value = s.size;
  if (s.size !== fitted) fit();
  keepState(); draw();
  try { await Promise.all(jobs); if (now === turn) { s.men.forEach((m, i) => stance(m, S.men[i])); $("wait").textContent = "Loading"; $("wait").hidden = true; } }
  catch (e) { if (now === turn) $("wait").textContent = "Something did not load. Check the connection and reload."; console.error(e); }
  draw();
}
// every change goes through here, so undo knows it
function set(change, join) {
  if (falling.length) { const men = s.men; lay(falling); if (change.men) change.men = change.men.map((m) => { const i = men.findIndex((x) => x.limp && m.limp === x.limp); return i < 0 ? m : { ...m, limp: s.men[i].limp }; }); if (change.men && change.men.length !== men.length) falling = []; }
  const now = copy(s); if (!join || set.join !== join) { past.push(now); if (past.length > 100) past.shift(); } set.join = join; next = [];
  Object.assign(s, change); return apply();
}
// the same for what belongs to the character or the thing that is being changed
const setMe = (change, join) => set({ men: s.men.map((m, i) => i === s.who ? { ...m, ...change } : m) }, join);
const setThing = (i, change, join) => set({ things: s.things.map((t, k) => k === i ? { ...t, ...change } : t) }, join);
function step(from, to) { if (!from.length) return; lay(falling); falling = []; to.push(copy(s)); s = from.pop(); set.join = null; apply(); show(); }
const undo = () => step(past, next), redo = () => step(next, past);

// ---- size of the picture on the page
let fitted = null;   // the size that is on screen
function fit() {
  fitted = s.size; const [, w, h] = SIZES[s.size], b = $("stage"); document.body.style.setProperty("--tall", h / w); const c = getComputedStyle(b), W = b.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), H = b.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom);
  const k = Math.min(W / w, H / h), d = Math.min(devicePixelRatio, 2), x = Math.max(1, Math.round(w * k)), y = Math.max(1, Math.round(h * k));
  canvas.style.width = x + "px"; canvas.style.height = y + "px"; S.size(Math.round(x * d), Math.round(y * d));
}
new ResizeObserver(() => { if (S.men.length) { fit(); S.draw(); draw(); } }).observe($("stage"));

// one color all over
const empty = () => { const g = el("canvas", { width: 64, height: 64 }).getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(canvas, 0, 0, 64, 64); return new Uint32Array(g.getImageData(0, 0, 64, 64).data.buffer).every((x, _, all) => x === all[0]); };
const tooBig = (i) => alert(`This device has no room for a picture of ${SIZES[i][0]}. Pick a smaller size.`);
async function save() {
  const i = s.size, [, w, h] = SIZES[i]; $("png").disabled = true; localStorage.poserSaving = i; S.size(w, h); S.draw();
  // out of memory, the browser gives an error, a smaller picture or one with nothing on it
  let whole = gl.getError() !== gl.OUT_OF_MEMORY && gl.drawingBufferWidth === w && gl.drawingBufferHeight === h; const bare = empty(), job = new Promise((r) => canvas.toBlob(r, "image/png"));
  fit(); S.draw(); if (bare && !empty()) whole = false; draw();
  const blob = await job; delete localStorage.poserSaving; $("png").disabled = false; if (!whole || !blob || gl.isContextLost()) return tooBig(i);
  const a = el("a", { href: URL.createObjectURL(blob), download: "aboubi.png" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
canvas.addEventListener("webglcontextrestored", () => { fit(); draw(); });

// ---- moving parts by hand
// what can be picked: a body part, "weapon", "weaponLeft", "man" for all of him, or the number of a prop or blood
const pickable = (n) => typeof n === "number" ? n < s.things.length : me().limp && n !== "man" ? false : n === "weapon" ? me().gun && me().pose !== "finger" : n === "weaponLeft" ? me().two && me().gun && !item(me().gun).both && me().pose !== "finger" : true;
const target = (n) => typeof n === "number" ? S.things[n].g : n === "man" ? man().fig : n === "weapon" ? man().hold : n === "weaponLeft" ? man().hold2 : man().bones[n];
const movable = (n) => typeof n === "number" || /^weapon|^man/.test(n);
function pick(n, quiet) {
  picked = n; if (n === null) gizmo.detach(); else { gizmo.setMode(moving && movable(n) ? "translate" : "rotate"); gizmo.setSpace(typeof n === "number" || n === "man" ? "world" : "local"); gizmo.showX = gizmo.showZ = n !== "man" || moving; gizmo.attach(target(n)); }
  hint(); if (!quiet) { if (tab === "Pose" || tab === "Add") show(true); draw(); }
}
// everything that can be picked can be taken away, except a body part and the last character
const removable = (n) => typeof n === "number" || n === "man" && s.men.length > 1 || /^weapon/.test(n);
function remove(n, who = s.who) {
  pick(null, true);
  if (typeof n === "number") set({ things: s.things.filter((_, i) => i !== n) }); else if (n === "man") set({ men: s.men.filter((_, i) => i !== who), who: who < s.who ? s.who - 1 : who === s.who ? 0 : s.who }); else setMe(n === "weapon" ? { gun: null } : { two: false });
  show(true); draw();
}
$("remove").onclick = () => remove(picked);
// the button stands above what is picked
function overIt() {
  const b = $("remove"); if (b.hidden = picked === null || gizmo.dragging || !removable(picked)) return;
  const o = target(picked), p = o.getWorldPosition(new THREE.Vector3()), box = picked === "man" || !o.isObject3D ? null : new THREE.Box3().setFromObject(o); p.y = picked === "man" ? p.y + 2 : box.isEmpty() ? p.y : box.max.y; p.project(S.cam);
  const c = canvas.getBoundingClientRect(), f = frame.parentElement.getBoundingClientRect(), w = b.offsetWidth / 2 + 8, hold = (x, a, z) => Math.min(z, Math.max(a, x));
  b.style.left = hold(c.left + (p.x + 1) / 2 * c.width, c.left + w, c.right - w) - f.left + "px"; b.style.top = hold(c.top + (1 - p.y) / 2 * c.height - 50, c.top + 8, c.bottom - 50) - f.top + "px";
}
gizmo.addEventListener("change", draw);
gizmo.addEventListener("dragging-changed", (e) => { orbit.enabled = !e.value; if (!e.value) set.join = null; });
gizmo.addEventListener("objectChange", () => {
  const o = target(picked);
  if (typeof picked === "number") setThing(picked, { p: spot(o.position), q: o.quaternion.toArray() }, "drag");
  else if (picked === "man") { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion); setMe({ at: spot(o.position), turn: Math.atan2(f.x, f.z) * 180 / Math.PI }, "drag"); }
  else if (/^weapon/.test(picked)) { const q = o.userData.q.clone().invert().multiply(o.quaternion); setMe({ guns: { ...me().guns, [picked]: { p: o.position.clone().sub(o.userData.p).toArray(), q: q.toArray() } } }, "drag"); }
  else setMe({ parts: { ...me().parts, [picked]: man().plain[picked].clone().invert().multiply(o.quaternion).toArray() } }, "drag");
});
const ray = new THREE.Raycaster();
// what is under the pointer: which character and part, or which prop
function partAt(e) {
  const b = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), S.cam);
  S.scene.updateMatrixWorld(true); for (const m of S.men) for (const x of [...m.bodyMesh.suit, ...m.bodyMesh.skin]) x.boundingSphere = null;
  const h = ray.intersectObjects([...S.men.map((m) => m.fig), ...S.things.filter((t) => !t.blood).map((t) => t.g)], true).filter((x) => { for (let o = x.object; o; o = o.parent) if (!o.visible) return false; return true; })[0]; if (!h) return null;
  const up = []; for (let o = h.object; o; o = o.parent) up.push(o); const thing = S.things.findIndex((t) => up.includes(t.g)); if (thing >= 0) return { thing, at: h.point };
  const who = S.men.findIndex((m) => up.includes(m.fig)), m = S.men[who], [A, B, C] = [h.face.a, h.face.b, h.face.c].map((i) => h.object.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(h.object.matrixWorld)), n = B.sub(A).cross(C.sub(A)).normalize(), hit = { who, at: h.point, n };
  if (up.includes(m.hold)) return { ...hit, part: "weapon" }; if (up.includes(m.hold2)) return { ...hit, part: "weaponLeft" }; if (up.includes(m.hat) || up.includes(m.smoke)) return { ...hit, part: "Head" };
  const a = h.object.geometry.attributes, i = h.face.a; let best = 0; for (let k = 1; k < 4; k++) if (a.skinWeight.getComponent(i, k) > a.skinWeight.getComponent(i, best)) best = k;
  const bone = h.object.skeleton.bones[a.skinIndex.getComponent(i, best)], name = Object.keys(m.bones).find((k) => m.bones[k] === bone);
  // with Fingers on, a finger joint can be turned by itself. Dragging him by a finger always takes the hand
  const finger = /^(Ring|Index|Thumb|Pinkie|Middle)/.test(name); return { ...hit, part: finger ? "Wrist" + name.slice(-2) : name, finger: finger ? name : null };
}
// blood has no shape to hit, so a click close to its middle picks it
const stain = (e) => { const b = canvas.getBoundingClientRect(); return tab !== "Add" ? -1 : s.things.findIndex((t, i) => { if (!blood(t.id)) return false; const p = S.things[i].g.getWorldPosition(new THREE.Vector3()).project(S.cam); return Math.hypot((p.x + 1) / 2 * b.width + b.left - e.clientX, (1 - p.y) / 2 * b.height + b.top - e.clientY) < 24; }); };
// on a map: the next click is the place to stand
let going = false;
const groundAt = (e) => { aim(e.clientX, e.clientY); return ray.intersectObjects(S.map.walls)[0]?.point; };
// a double click or double tap: the camera turns to that spot and goes around it from then on. What the first click opened or picked is put back
let tapped = null;
const near = (e) => tapped && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < (e.pointerType === "mouse" ? 6 : 24);
frame.addEventListener("pointermove", (e) => { if (!near(e)) tapped = null; }, true);
frame.addEventListener("pointerdown", (e) => {
  const was = near(e) && e.timeStamp - tapped.time < 350 ? tapped : null; tapped = null;
  if (!e.isPrimary || e.button || going || typeof picked === "number" && blood(s.things[picked].id)) return;
  if (!was || !focus(e)) { tapped = { x: e.clientX, y: e.clientY, time: e.timeStamp, tab, picked, moving, who: s.who, down: panel.scrollTop }; return; }
  e.stopImmediatePropagation(); tab = was.tab; moving = was.moving; pick(was.who === s.who && was.picked !== null && pickable(was.picked) ? was.picked : null, true); show(); panel.scrollTop = was.down;
}, true);
const spotAt = (e) => [partAt(e)?.at, S.map && groundAt(e)].filter(Boolean).sort((a, b) => a.distanceTo(S.cam.position) - b.distanceTo(S.cam.position))[0];
function focus(e) {
  const eye = S.cam.position, spot = spotAt(e); if (!spot) return false;
  // a little before the spot, or the wall it is on would count as in the way. Only what is too far off brings the camera closer
  const way = spot.clone().sub(eye), t = spot.addScaledVector(way.normalize(), -0.05), p = t.clone().addScaledVector(way, -Math.min(orbit.maxDistance, t.distanceTo(eye)));
  set({ cam: { ...s.cam, t: t.toArray(), p: p.toArray() } }); return true;
}
// a ragdoll is pulled along by the part that is held
let held = null;
const pulled = (e) => { const b = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), S.cam); const p = ray.ray.intersectPlane(held.plane, new THREE.Vector3()); if (p) { p.y = Math.max(p.y, S.ground(p.x, p.z, p.y + 1) + 0.02); held.r.hand.to.copy(p); } };
frame.addEventListener("pointerdown", (e) => {
  if (held || e.button || tab === "Add" || tab === "Scene" || !s.men.some((m) => m.limp)) return; const h = partAt(e); if (!h || h.thing >= 0 || !s.men[h.who].limp) return; e.stopPropagation(); pick(null);
  if (h.who !== s.who) { set({ who: h.who }); show(true); } else set({}); const m = S.men[h.who], r = falling.find((x) => x.man === m) || fall(m); r.grab(h.part, h.at); r.time = 0;
  held = { r, id: e.pointerId, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(S.cam.getWorldDirection(new THREE.Vector3()), h.at) }; try { frame.setPointerCapture(e.pointerId); } catch { }
}, true);
frame.addEventListener("pointermove", (e) => { if (held?.id === e.pointerId) pulled(e); });
for (const n of ["pointerup", "pointercancel"]) frame.addEventListener(n, (e) => { if (held?.id !== e.pointerId) return; const r = held.r; r.hand = null; held = null; if (still) { falling = falling.filter((x) => x !== r); lay([r]); keepState(); } });
// in Add and Scene a character or prop is dragged over the ground. The ray goes past the pointer, to where its feet were when it was taken
let carried = null;
const aim = (x, y) => { const b = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), S.cam); };
frame.addEventListener("pointerdown", (e) => {
  // a second finger before the first one moved: they are there for the camera, so it gets the first one too. With button 1 nothing else takes it
  if (carried && !carried.on && !e.isPrimary && !e.button) { canvas.dispatchEvent(new PointerEvent("pointerdown", { pointerId: carried.id, pointerType: "touch", button: 1, clientX: carried.x, clientY: carried.y })); carried = null; return; }
  if (held || carried || going || e.button || !["Add", "Scene"].includes(tab) || (typeof picked === "number" && blood(s.things[picked].id))) return;
  if (picked !== null) { gizmo.pointerHover(gizmo._getPointer(e)); if (gizmo.axis) return; }
  const h = partAt(e); if (!h) return; const o = h.thing >= 0 ? S.things[h.thing].g : S.men[h.who].fig, b = canvas.getBoundingClientRect(), f = o.position.clone().project(S.cam);
  e.stopPropagation(); carried = { h, id: e.pointerId, x: e.clientX, y: e.clientY, dx: b.left + (f.x + 1) / 2 * b.width - e.clientX, dy: b.top + (1 - f.y) / 2 * b.height - e.clientY, feet: o.position.y, up: h.thing >= 0 ? s.things[h.thing].p[1] : 0 }; try { frame.setPointerCapture(e.pointerId); } catch { }
}, true);
frame.addEventListener("pointermove", (e) => {
  const c = carried; if (c?.id !== e.pointerId) return; if (!c.on) { if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < 5) return; c.on = true; pick(null); if (c.h.who >= 0 && c.h.who !== s.who) set({ who: c.h.who }); set.join = null; }
  aim(e.clientX + c.dx, e.clientY + c.dy); const p = S.map ? ray.intersectObjects(S.map.walls).find((x) => x.face.normal.y > 0.5)?.point : ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -c.feet), new THREE.Vector3()); if (!p || p.distanceTo(S.cam.position) > 80) return;
  const at = spot(p); if (!S.map) at[1] = c.feet; else at[1] += c.up; if (c.h.thing >= 0) setThing(c.h.thing, { p: at }, "carry"); else setMe({ at }, "carry");
});
for (const n of ["pointerup", "pointercancel"]) frame.addEventListener(n, (e) => {
  const c = carried; if (c?.id !== e.pointerId) return; carried = null; set.join = null;
  if (!c.on) { const red = stain(e); if (red >= 0) { moving = true; return pick(red); } if (c.h.who >= 0 && c.h.who !== s.who) set({ who: c.h.who }); tab = "Add"; moving = true; pick(c.h.thing >= 0 ? c.h.thing : "man"); } else if (c.h.who >= 0 && me().limp && !still) fall(); else show(true);
});
let down = null;
canvas.addEventListener("pointerdown", (e) => { down = gizmo.axis || !e.isPrimary ? null : [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; down = null;
  if (going) { going = false; hint(); const p = groundAt(e); if (p) set({ map: { ...s.map, at: p.add(S.map.at).toArray() } }); show(true); return; }
  const h = partAt(e), t = s.things[picked];
  if (!h) { const red = stain(e); moving ||= red >= 0; return pick(red >= 0 ? red : null); }
  if (h.thing >= 0) { if (tab !== "Add") { tab = "Add"; } moving = true; return pick(h.thing); }
  // blood comes out where he is hit, away from the body. A headshot goes every way, so that one is not turned
  if (tab === "Add" && t && blood(t.id)) { setThing(picked, { p: spot(h.at), q: blood(t.id).head ? [0, 0, 0, 1] : facing(h.n) }); return; }
  const other = h.who !== s.who; if (other) { pick(null); set({ who: h.who }); }
  if (other && tab !== "Pose") show(); else { if (tab !== "Pose") { tab = "Pose"; show(); } pick(fingers && h.finger || h.part); }
});
const blood = (id) => S.data.blood.find((b) => b.id === id), facing = (n) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(n, new THREE.Vector3(), new THREE.Vector3(0, 1, 0))).toArray();
orbit.addEventListener("change", draw);
// the camera was moved by hand: where it is now is kept
const moved = () => { if (flew) ahead(); const p = S.cam.position.toArray(), t = orbit.target.toArray(); if (p.some((x, i) => Math.abs(x - s.cam.p[i]) > 1e-4) || t.some((x, i) => Math.abs(x - s.cam.t[i]) > 1e-4)) set({ cam: { ...s.cam, p, t } }, "orbit"); };
orbit.addEventListener("end", moved);
// ---- free cam: the keys fly, dragging looks around from where the camera is
let fly = false, flew = false, fast = false, looking = null; const keys = new Set(), speed = new THREE.Vector3(), flying = () => keys.size > 0 || speed.lengthSq() > 0;
function freeCam(on) { fly = on; keys.clear(); orbit.mouseButtons.LEFT = on ? null : THREE.MOUSE.ROTATE; orbit.touches.ONE = on ? null : THREE.TOUCH.ROTATE; hint(); }
function soar(dt) {
  const k = (a, b) => keys.has("Key" + a) - keys.has("Key" + b), way = new THREE.Vector3(k("D", "A"), 0, k("S", "W")).applyQuaternion(S.cam.quaternion); way.y += k("E", "Q");
  speed.lerp(way.normalize().multiplyScalar(fast ? 12 : 4), 1 - Math.exp(-10 * dt)); if (!keys.size && speed.length() < 0.05) { speed.set(0, 0, 0); return moved(); }
  flew = true; for (const v of [S.cam.position, orbit.target]) v.addScaledVector(speed, dt); orbit.update();
}
// what the camera looks at now is what it zooms to, and turns around once free cam is off
function ahead() {
  flew = false; S.cam.updateMatrixWorld(); const b = canvas.getBoundingClientRect(), eye = S.cam.position, spot = spotAt({ clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 });
  orbit.target.copy(eye).addScaledVector(S.cam.getWorldDirection(new THREE.Vector3()), spot ? Math.min(orbit.maxDistance, Math.max(0.5, spot.distanceTo(eye) - 0.05)) : 5);
}
orbit.addEventListener("start", () => { flew = fly; });
canvas.addEventListener("pointerdown", (e) => { looking = fly && !gizmo.axis && e.isPrimary && !e.button ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
canvas.addEventListener("pointermove", (e) => {
  if (looking?.id !== e.pointerId) return; const k = Math.PI / 2 / canvas.clientHeight, way = orbit.target.clone().sub(S.cam.position), a = new THREE.Spherical().setFromVector3(way);
  a.theta -= (e.clientX - looking.x) * k; a.phi = Math.min(3.1, Math.max(0.04, a.phi + (e.clientY - looking.y) * k)); looking.x = e.clientX; looking.y = e.clientY;
  flew = true; orbit.target.copy(S.cam.position).add(way.setFromSpherical(a)); orbit.update();
});
for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => { looking = null; });
addEventListener("keydown", (e) => {
  fast = e.shiftKey; if (!fly || e.ctrlKey || e.metaKey || e.altKey || /^(search|text)$/.test(e.target.type) || !/^Key[WASDQE]$/.test(e.code)) return;
  e.preventDefault(); if (!flying()) last = performance.now(); keys.add(e.code); draw();
});
addEventListener("keyup", (e) => { fast = e.shiftKey; keys.delete(e.code); }); addEventListener("blur", () => keys.clear());
const nameOf = (n) => typeof n === "number" ? (blood(s.things[n].id) || S.data.props.find((p) => p.id === s.things[n].id)).name : n === "man" ? "Character " + (s.who + 1) : partName(n);
const hint = () => { $("hint").textContent = going ? `${touch ? "Tap" : "Click"} where to stand` : picked === null && s.men.some((m) => m.limp) && tab !== "Add" ? "Drag him by any part" : picked !== null ? typeof picked === "number" && blood(s.things[picked].id) ? `${touch ? "Tap" : "Click"} where he is hit, or drag the ${moving ? "arrows" : "rings"}` : `Drag ${gizmo.mode === "translate" ? "the arrows to move" : "the rings to turn"} ${picked === "man" ? "" : "the "}${nameOf(picked).toLowerCase()}` : fly ? touch ? "Drag to look around. Two fingers move the camera" : innerWidth < 600 ? "WASD to fly, drag to look around" : "WASD to fly, E and Q for up and down, shift for faster. Drag to look around" : ["Add", "Scene"].includes(tab) ? touch ? "Drag a character. Two fingers move the camera" : innerWidth < 600 ? "Drag a character. Right drag moves the camera" : "Drag a character to move it. Right drag to move the camera, scroll to zoom" : touch ? "Tap a body part to turn it. Pinch to zoom" : innerWidth < 600 ? "Click a body part to turn it. Scroll to zoom" : "Click a body part to turn it. Drag to turn the camera, scroll to zoom, right drag to move"; };

// ---- the panel
const TABS = {
  Character: () => [el("div", { className: "row even" }, ...Object.keys(WEAR).map((n) => el("button", { className: part === n ? "on" : "", onclick: () => { part = n; show(); } }, n))), ...WEAR[part]()],
  Weapon: () => { const g = item(me().gun); return cards(S.data.items.filter((i) => i.kind === "weapon").sort((a, b) => a.name.localeCompare(b.name)), "gun", true, [...(g?.shot ? [toggle("Shoot", "shoot"), ...(me().shoot ? [slide("Time after the shot", 0, 0.15, me().since, (v, n) => setMe({ since: v }, n), 0.005)] : [])] : []), ...(g && !g.both ? [toggle("Dual wield", "two")] : [])]); },
  Pose: poses, Add: add, Scene: () => [...camera(), ...background()], Presets: presets,
};
const WEAR = {
  Outfit: () => cards(S.data.suits, "suit", false),
  Hat: () => cards(S.data.items.filter((i) => i.kind === "hat"), "hat", true),
  Mouth: () => cards(S.data.items.filter((i) => i.kind === "smoke"), "smoke", "last", item(me().smoke)?.smoke ? [toggle("Smoke", "fume")] : []),
};
const toggle = (name, key) => { const i = el("input", { type: "checkbox", checked: me()[key] }); i.onchange = () => { setMe({ [key]: i.checked }); if (key === "shoot") show(true); }; return el("label", { className: "switch" }, name, i); };
const slide = (name, min, max, value, done, stepBy = 1) => { const i = el("input", { type: "range", min, max, step: stepBy, value }); i.oninput = () => done(+i.value, name); i.onchange = () => { set.join = null; }; return el("label", { className: "slide" }, name, i); };
function cards(list, key, none, switches = []) {
  const grid = el("div", { className: "cards" }), no = { id: null, name: "None" }, all = none === "last" ? [...list, no] : none ? [no, ...list] : list;
  for (const i of all) {
    const b = el("button", { className: me()[key] === i.id ? "on" : "" }, i.icon ? el("img", { src: "icons/" + i.icon, alt: "" }) : el("i"), i.name);
    b.onclick = () => { const was = item(me()[key]); setMe({ [key]: i.id }); for (const c of grid.children) c.classList.toggle("on", c === b); if (key === "gun" || key === "smoke") { const n = item(i.id); if (!was !== !n || was?.both !== n?.both || !was?.shot !== !n?.shot || !was?.smoke !== !n?.smoke) show(true); } };
    b.dataset.n = i.name.toLowerCase(); grid.append(b);
  }
  if (list.length < 12) return [...switches, grid];
  const q = el("input", { className: "search", type: "search", placeholder: "Search" }); q.oninput = () => { for (const c of grid.children) c.hidden = !c.dataset.n.includes(q.value.trim().toLowerCase()); };
  return [el("div", { className: "top" }, ...switches, q), grid];
}
// presets: whole pictures. The ready ones come with the page, the saved ones stay in this browser. On strafth.com a
// signed in player can share one of theirs: everyone sees it under Shared, with who made it (S.posted, null elsewhere)
let mine = [], own = null, gone = null; try { mine = JSON.parse(localStorage.presets || "[]"); } catch { }
const keep = () => { try { localStorage.presets = JSON.stringify(mine); } catch { alert("This browser has no room left for presets. Remove one first."); } };
function presets() {
  const now = () => { const { size, cams, ...rest } = copy(s); return { s: rest, img: picture() }; }, use = (p) => { pick(null); set({ ...copy(START), ...copy(p), men: p.men.map((m) => ({ ...copy(MAN), ...copy(m) })), who: 0, size: s.size, cams: s.cams }); };
  const add = () => { let n = 1; while (mine.some((p) => p.name === "Preset " + n)) n++; mine.unshift({ name: "Preset " + n, ...now() }); own = mine[0]; gone = null; keep(); show(); };
  const share = async (p) => {
    p.sharing = true; show(true);
    try {
      const r = await fetch("/api/poser/presets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: p.name, s: p.s, img: p.img }) }), d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "it did not go through");
      p.shared = d.id; keep(); await shared();
    } catch (e) { alert("Not shared: " + e.message); }
    p.sharing = false; show(true);
  };
  const unshare = async (p) => {
    const r = await fetch("/api/poser/presets/" + p.id, { method: "DELETE" }).catch(() => null);
    if (!r || !r.ok) return alert("It could not be taken off. Try again in a moment.");
    for (const m of mine) if (m.shared === p.id) delete m.shared;
    keep(); own = null; await shared(); show(true);
  };
  const out = [el("button", { className: "wide", onclick: add }, "Save as preset")];
  if (gone) out.push(el("div", { className: "part line" }, el("span", {}, gone[0].name + " is removed"), el("button", { onclick: () => { mine.splice(gone[1], 0, gone[0]); gone = null; keep(); show(); } }, "Put back")));
  if (own) {
    const p = own, name = el("input", { className: "search", value: p.name, maxLength: 40, ariaLabel: "Name of the preset" }); name.oninput = () => { p.name = name.value.trim() || "Preset"; keep(); const b = panel.querySelector(".wide .on"); if (b) b.lastChild.textContent = p.name; };
    const sharing = !S.posted ? [] : p.shared ? [el("button", { disabled: true }, "Shared")] : S.signedIn ? [el("button", { disabled: !!p.sharing, onclick: () => share(p) }, p.sharing ? "Sharing" : "Share")]
      : [el("a", { className: "button", href: "/auth/steam?back=" + encodeURIComponent(location.pathname) }, "Sign in to share")];
    if (mine.includes(p)) out.push(el("div", { className: "part line" }, name, ...sharing, el("button", { onclick: () => { gone = [p, mine.indexOf(p)]; mine.splice(gone[1], 1); own = null; keep(); show(); } }, "Remove")));
    else if (p.mine) out.push(el("div", { className: "part line" }, el("span", {}, p.name), el("button", { onclick: () => unshare(p) }, "Take off")));
  }
  const grid = (list, done) => el("div", { className: "cards wide" }, ...list.map((p) => el("button", { className: p === own ? "on" : "", onclick: () => { use(p.s); own = done(p); gone = null; show(true); } },
    el("img", { src: p.img, alt: "" }), p.name, ...(p.by ? [el("small", {}, "by " + p.by)] : []))));
  if (mine.length) out.push(el("h2", {}, "Yours"), grid(mine, (p) => p));
  if (S.posted && S.posted.length) out.push(el("h2", {}, "Shared"), grid(S.posted, (p) => (p.mine ? p : null)));
  out.push(el("h2", {}, "Ready made"), grid(S.ready, () => null)); return out;
}
// the shared presets, leaving out any with a part this poser doesn't have
async function shared() {
  const known = (t) => blood(t.id) || S.data.props.some((p) => p.id === t.id), has = (id) => id == null || !!item(id);
  const fits = (p) => p.s && Array.isArray(p.s.men) && p.s.men.every((m) => S.data.suits.some((x) => x.id === (m.suit || MAN.suit)) && has(m.hat) && has(m.gun) && has(m.smoke) && (!m.pose || POSES[m.pose])) && (p.s.things || []).every(known);
  try { const d = await (await fetch("/api/poser/presets")).json(); S.posted = d.presets.filter(fits); S.signedIn = d.signedIn; } catch { S.posted = null; }
}
// a small copy of the picture as it is now
function picture() {
  const [, w, h] = SIZES[s.size], k = Math.min(288 / w, 162 / h), x = Math.round(w * k), y = Math.round(h * k), c = el("canvas", { width: 288, height: 162 });
  S.size(x, y); S.draw(); c.getContext("2d").drawImage(canvas, (288 - x) / 2, (162 - y) / 2); fit(); draw(); return c.toDataURL("image/webp", 0.85);
}
// what is picked, with what can be done to it
function box(...more) {
  const row = el("div", { className: "row even" }); if (movable(picked)) for (const [n, m] of [["Move", true], ["Turn", false]]) row.append(el("button", { className: moving === m ? "on" : "", onclick: () => { moving = m; pick(picked); } }, n));
  row.append(...more, el("button", { onclick: () => pick(null) }, "Done")); return el("div", { className: "part" }, el("p", {}, nameOf(picked)), row);
}
// a button with a cross that takes it away
const chip = (name, on, go, cross) => el("span", { className: "chip" + (on ? " on" : "") }, el("button", { onclick: go }, name), ...(cross ? [el("button", { title: "Remove", ariaLabel: "Remove " + name, onclick: cross }, "×")] : []));
function add() {
  const out = [], t = typeof picked === "number" ? s.things[picked] : null;
  if (t) {
    out.push(box()); if (blood(t.id)) out.push(slide("Time after the hit", 0, 11, t.f, (v, n) => setThing(picked, { f: v }, n)));
  } else if (picked === "man") out.push(box());
  out.push(el("h2", {}, "In the picture"), el("div", { className: "chips" },
    ...s.men.map((_, i) => chip("Character " + (i + 1), picked === "man" && i === s.who, () => { moving = true; set({ who: i }); pick("man"); }, s.men.length > 1 && (() => remove("man", i)))),
    ...s.things.map((_, i) => chip(nameOf(i), picked === i, () => { moving = true; pick(i); }, () => remove(i)))), el("button", { className: "wide", disabled: s.men.length > 7, onclick: newMan }, "Add character"));
  const put = (list, grid) => { for (const i of list) { const b = el("button", {}, i.icon ? el("img", { src: "icons/" + i.icon, alt: "" }) : el("canvas", { width: 144, height: 144 }), i.name); b.dataset.id = i.id; b.onclick = () => newThing(i); grid.append(b); } return grid; };
  const props = put(S.data.props, el("div", { className: "cards" })); requestAnimationFrame(() => propThumbs(props));
  out.push(el("h2", {}, "Props"), props); if (S.packs) out.push(el("h2", {}, "Blood, hit by"), put(S.data.blood, el("div", { className: "cards" }))); return out;
}
// a new one stands next to the others, and the camera steps back to show everybody
function newMan() {
  const xs = s.men.map((m) => m.at[0]), right = Math.max(...xs), left = Math.min(...xs), x = right <= -left ? right + 1.2 : left - 1.2;
  set({ men: [...s.men, { ...copy(MAN), at: [x, 0, 0] }], who: s.men.length }); moving = true; pick("man"); all();
}
async function newThing(i) {
  const at = man().fig, red = blood(i.id), p = new THREE.Vector3(...(red ? red.head ? [0, 1.75, 0.1] : [0, 1.35, 0.17] : [-1.1, 0, 0.3])).applyAxisAngle(new THREE.Vector3(0, 1, 0), at.rotation.y).add(at.position), q = red?.head ? [0, 0, 0, 1] : at.quaternion.clone().multiply(away(i.id)).toArray();
  if (!red) { const b = new THREE.Box3().setFromObject(await S.model(i.id)); p.y -= b.min.y; while (s.things.some((t) => Math.hypot(t.p[0] - p.x, t.p[2] - p.z) < 0.3)) p.x -= 1; }
  set({ things: [...s.things, { id: i.id, p: red ? spot(p) : [p.x, p.y - at.position.y, p.z], q, ...(red ? { f: 4 } : {}) }] }); moving = true; pick(s.things.length - 1);
}
// the game's pig looks the other way than he does
const away = (id) => new THREE.Quaternion(0, id.startsWith("pig") ? 1 : 0, 0, id.startsWith("pig") ? 0 : 1);
let drawn = null;
async function propThumbs(grid) {
  drawn ||= (async () => { const out = {}; for (const i of S.data.props) out[i.id] = await S.model(i.id); return out; })(); const m = await drawn; if (!grid.isConnected) return;
  const shown = [...S.men.map((x) => x.fig), ...S.things.map((x) => x.g)].filter((x) => x.visible), k = small(); for (const x of shown) x.visible = false;
  for (const b of grid.children) { const o = m[b.dataset.id], B = new THREE.Box3().setFromObject(o), c = B.getCenter(new THREE.Vector3()), d = B.getSize(new THREE.Vector3()).length() * 0.48 / Math.tan(S.cam.fov * Math.PI / 360), z = b.dataset.id.startsWith("pig") ? -1 : 1; S.cam.position.set(c.x + z * d * 0.62, c.y + d * 0.28, c.z + z * d * 0.73); S.cam.lookAt(c); S.scene.add(o); S.draw(); S.scene.remove(o); b.querySelector("canvas").getContext("2d").drawImage(canvas, 0, 0); }
  for (const x of shown) x.visible = true; k();
}
// the page's canvas draws a few small pictures; what it gives back puts everything as it was
function small() {
  const t = [S.cam.position.clone(), S.cam.quaternion.clone(), S.cam.fov, S.back], on = S.fxScene.visible, m = S.map, o = S.over; S.stand(null); S.hang(null); light(true); S.back = null; S.fxScene.visible = false; S.size(144, 144); S.cam.fov = 26; S.cam.updateProjectionMatrix();
  return () => { S.stand(m); S.hang(o); light(); S.fxScene.visible = on; S.back = t[3]; S.cam.position.copy(t[0]); S.cam.quaternion.copy(t[1]); S.cam.fov = t[2]; fit(); draw(); };
}
function poses() {
  const out = [];
  if (typeof picked === "string" && picked !== "man") {
    const k = /^weapon/.test(picked) ? "guns" : "parts";
    out.push(box(el("button", { onclick: () => { const v = { ...me()[k] }; delete v[picked]; setMe({ [k]: v }); show(true); } }, "Put back")));
  }
  const grid = el("div", { className: "cards" });
  for (const [id, p] of Object.entries(POSES)) { const c = el("canvas", { width: 144, height: 144 }), b = el("button", { className: me().pose === id && !me().limp ? "on" : "" }, c, p[0]); b.onclick = () => { const was = me().limp || typeof picked === "string" && picked !== "man"; pick(null); falling = falling.filter((x) => x.man !== man()); setMe({ pose: id, parts: {}, guns: {}, limp: null }); if (was) return show(true); for (const x of grid.children) x.classList.toggle("on", x === b); }; b.dataset.id = id; grid.append(b); }
  const doll = el("input", { type: "checkbox", checked: !!me().limp }); doll.onchange = () => { pick(null); if (doll.checked) { const r = new Ragdoll(S.doll, man()); r.show(); setMe({ limp: r.read(), parts: {}, guns: {} }); if (!still) fall(); } else { falling = falling.filter((x) => x.man !== man()); setMe({ limp: null }); } show(true); };
  const fing = el("input", { type: "checkbox", checked: fingers }); fing.onchange = () => { fingers = fing.checked; if (!fingers && /^(Ring|Index|Thumb|Pinkie|Middle)/.test(picked)) pick(null); };
  out.push(el("label", { className: "switch" }, "Fingers", fing));
  out.push(el("label", { className: "switch" }, "Ragdoll", doll));
  if (me().limp) { const hold = el("input", { type: "checkbox", checked: still }); hold.onchange = () => { still = hold.checked; if (still) { lay(falling); falling = []; keepState(); } else fall(); }; out.push(el("label", { className: "switch" }, "Stay in the air", hold)); }
  else out.push(slide("Aim up and down", -80, 80, me().aim, (v, n) => setMe({ aim: v }, n))); out.push(grid);
  requestAnimationFrame(() => thumbs(grid)); return out;
}
// whether a ragdoll hangs where it was let go
let still = false;
// small pictures of each pose with what he wears now
function thumbs(grid) {
  if (!grid.isConnected) return; const b = man(), m = me(), t = [b.tweak, b.gunTweak], others = [...S.men.filter((x) => x !== b).map((x) => x.fig), ...S.things.map((x) => x.g)]; b.tweak = {}; b.gunTweak = {}; for (const x of others) x.visible = false;
  const back = small(); b.fig.position.set(0, 0, 0); b.fig.rotation.set(0, 0, 0); S.cam.position.set(2.8, 1.6, 4.4); S.cam.lookAt(0, 1.05, 0);
  for (const c of grid.children) { stance({ ...m, limp: null, pose: c.dataset.id }); S.draw(); c.querySelector("canvas").getContext("2d").drawImage(canvas, 0, 0); }
  [b.tweak, b.gunTweak] = t; for (const x of others) x.visible = true; back(); seat(b, m); stance();
}
// on a map the camera stops at a wall. When it turns around a spot on that wall or the ground, it goes along it instead
const free = (t, p, slid) => {
  if (!S.map) return p.toArray(); const way = p.clone().sub(t), far = way.length(); ray.set(t, way.normalize()); const h = ray.intersectObjects(S.map.walls)[0]; if (!h || h.distance >= far) return p.toArray();
  if (h.distance < 0.5 && !slid) { const n = h.face.normal.clone(); if (n.dot(way) > 0) n.negate(); return free(t, p.clone().addScaledVector(n, 0.3 - p.clone().sub(h.point).dot(n)), true); }
  return t.clone().addScaledVector(way, Math.max(0.5, h.distance - 0.3)).toArray();
};
function camera() {
  const look = (yaw, up, close) => { const a = yaw * Math.PI / 180, b = up * Math.PI / 180, top = height(), low = man().fig.position.y, t = close ? head() : new THREE.Vector3(me().at[0], (low + top) / 2, me().at[2]), d = (close ? 0.62 : (top - low) / 2 + 0.25) / Math.min(1, SIZES[s.size][1] / SIZES[s.size][2] * 1.25) / Math.tan(s.cam.f * Math.PI / 360); set({ cam: { ...s.cam, t: t.toArray(), p: free(t, new THREE.Vector3(t.x + Math.sin(a) * Math.cos(b) * d, t.y + Math.sin(b) * d, t.z + Math.cos(a) * Math.cos(b) * d)) } }); };
  const store = () => { let n = 1; while (s.cams.some((c) => c.name === "Camera " + n)) n++; set({ cams: [...s.cams, { name: "Camera " + n, cam: copy(s.cam) }] }); show(true); };
  const spots = s.cams.map((c) => chip(c.name, false, () => set({ cam: copy(c.cam) }), () => { set({ cams: s.cams.filter((x) => x !== c) }); show(true); })), wings = el("input", { type: "checkbox", checked: fly }); wings.onchange = () => freeCam(wings.checked);
  return [el("h2", {}, "Camera"), el("div", { className: "row even" }, ...Object.entries(VIEWS).map(([n, v]) => el("button", { onclick: () => look(...v) }, n)), ...(s.men.length + s.things.length > 1 ? [el("button", { onclick: all }, "All")] : [])), ...(spots.length ? [el("div", { className: "chips" }, ...spots)] : []), el("button", { className: "wide", onclick: store }, "Save this camera"), el("label", { className: "switch" }, "Free cam", wings), el("p", {}, `Double ${touch ? "tap" : "click"} anything to turn around it`)];
}
// the camera keeps its side and steps back until all of it fits
function all() {
  S.scene.updateMatrixWorld(true); const b = new THREE.Box3(); for (const { fig: { position: p } } of S.men) { b.expandByPoint(new THREE.Vector3(p.x - 0.6, p.y, p.z - 0.6)); b.expandByPoint(new THREE.Vector3(p.x + 0.6, p.y + 2.2, p.z + 0.6)); } for (const t of S.things) if (!t.blood) b.expandByObject(t.g);
  const c = b.getCenter(new THREE.Vector3()), n = b.getSize(new THREE.Vector3()), k = SIZES[s.size][1] / SIZES[s.size][2], d = Math.max(n.y, Math.hypot(n.x, n.z) / k) / 2 / Math.tan(s.cam.f * Math.PI / 360) * 1.1, v = S.cam.position.clone().sub(orbit.target).normalize().multiplyScalar(d).add(c); set({ cam: { ...s.cam, t: c.toArray(), p: free(c, v) } });
}
const head = () => { man().fig.updateMatrixWorld(true); return man().bones.Head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.16, 0)); };
// how high he reaches, hat included
const height = () => { const b = new THREE.Box3().setFromObject(man().hat); return Math.max(head().y + 0.25, b.isEmpty() ? 0 : b.max.y); };
// what is searched for among the maps and skies, and which of the two shows all
let seek = "", whole = {};
function background() {
  const row = (list, is, done) => el("div", { className: "row even" }, ...list.map(([n, v]) => el("button", { className: is === v ? "on" : "", onclick: () => { done(v); show(true); } }, n)));
  const own = el("input", { type: "color", value: s.bg || "#7d8b6a", ariaLabel: "Color of the background" }); own.oninput = () => set({ bg: own.value }, "own color"); own.onchange = () => show(true);
  const put = (change) => { going = false; set({ bg: null, map: null, sky: null, ...change }); show(true); };
  const back = row([["See-through", null], ["Color", own.value]], s.map || s.sky ? "" : s.bg, (v) => put({ bg: v })); if (s.bg) back.append(own);
  // the first few, the one in use and a button for all of them. Searching looks through all
  const lists = [], cards = (what, list, few, is, end, go) => {
    const grid = el("div", { className: "cards wide" }), title = el("h2", {}, what), more = el("button", { className: "wide", onclick: () => { whole[what] = !whole[what]; fill(); } });
    const fill = () => { const q = seek.trim().toLowerCase(), l = q ? list.filter(([id, name]) => (name + " " + id.replace(/-/g, " ")).toLowerCase().includes(q)) : whole[what] ? list : list.filter(([id], i) => i < few || id === is); more.textContent = whole[what] ? "Show fewer" : `All ${list.length} ${what.toLowerCase()}`; more.hidden = !!q; title.hidden = grid.hidden = !l.length;
      grid.replaceChildren(...l.map(([id, name]) => el("button", { className: is === id ? "on" : "", onclick: () => go(id) }, el("img", { src: `maps/${id}-small${end}.webp`, alt: "", loading: "lazy" }), name))); };
    fill(); lists.push(fill); return [title, grid, more];
  };
  const q = el("input", { className: "search", type: "search", placeholder: "Search maps and skies", value: seek }); q.oninput = () => { seek = q.value; for (const f of lists) f(); };
  const out = [el("h2", {}, "Light")]; if (!s.map) out.push(row([["Day", false], ["Night", true]], s.night, (v) => set({ night: v })));
  const lamps = [slide("Direction", -180, 180, s.sun, (v, n) => set({ sun: v }, n), 5), slide("Intensity", 0, 2, s.bright, (v, n) => set({ bright: v }, n), 0.05), slide("Rim light", 0, 2, s.rim, (v, n) => set({ rim: v }, n), 0.05)]; for (const l of lamps) l.addEventListener("change", () => show(true)); out.push(...lamps);
  if (s.sun || s.bright !== 1 || s.rim) out.push(el("button", { className: "wide", onclick: () => { set({ sun: 0, bright: 1, rim: 0 }); show(true); } }, "Put light back"));
  if (foggy()) {
    const fog = (change, join) => set({ fog: { ...s.fog, ...change } }, join), on = el("input", { type: "checkbox", checked: s.fog.on }); on.onchange = () => { fog({ on: on.checked }); show(true); }; out.push(el("label", { className: "switch" }, "Fog", on));
    if (s.fog.on) { const pickTone = el("input", { id: "tone", type: "color", value: tone() }); pickTone.oninput = () => fog({ tone: pickTone.value }, "fog tone"); pickTone.onchange = () => { set.join = null; }; out.push(slide("Fog intensity", 0, 1, s.fog.much, (v, n) => fog({ much: v }, n), 0.05), el("label", { className: "part line" }, el("span", {}, "Fog tone"), pickTone)); }
  }
  out.push(el("h2", {}, "Background"), back);
  if (s.map) out.push(el("button", { className: "wide" + (going ? " on" : ""), onclick: () => { going = !going; pick(null); show(true); } }, "Stand somewhere else"));
  out.push(q, ...cards("Maps", Object.entries(MAPS).map(([id, m]) => [id, m.name]), 8, s.map?.id, "", (id) => put({ map: { id, at: MAPS[id].at } })));
  if (S.packs) out.push(...cards("Skies", Object.entries(SKIES), 6, s.sky, "-sky", (id) => put({ sky: id })));
  return out;
}
function show(keep) {
  hint(); for (const b of $("tabs").children) b.classList.toggle("on", b.textContent === tab); const y = keep ? panel.scrollTop : 0;
  const many = s.men.length > 1 && ["Character", "Weapon", "Pose"].includes(tab) ? [el("h2", {}, "Character"), el("div", { className: "row even" }, ...s.men.map((_, i) => el("button", { className: i === s.who ? "on" : "", ariaLabel: "Character " + (i + 1), onclick: () => { pick(null); set({ who: i }); show(); } }, "" + (i + 1))))] : [];
  panel.replaceChildren(...many, ...TABS[tab]()); panel.scrollTop = y;
}
for (const t of Object.keys(TABS)) $("tabs").append(el("button", { onclick: () => { tab = t; going = false; own = null; gone = null; if (picked !== null) pick(null); show(); } }, t));
SIZES.forEach(([n], i) => { if (fits(i)) $("size").append(el("option", { value: i }, n)); });
$("size").onchange = (e) => set({ size: +e.target.value }); $("png").onclick = save; $("undo").onclick = undo; $("redo").onclick = redo;
addEventListener("keydown", (e) => {
  if (e.key === "Escape") pick(null); if (["Delete", "Backspace"].includes(e.key) && !/^(search|text)$/.test(e.target.type) && picked !== null && removable(picked)) { e.preventDefault(); remove(picked); } if (!(e.ctrlKey || e.metaKey) || e.target.type === "search") return; const k = e.key.toLowerCase();
  if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === "y" || k === "z") { e.preventDefault(); redo(); }
});

try { await S.load(); const known = (t) => blood(t.id) || S.data.props.some((p) => p.id === t.id); S.ready = (await fetch("presets.json").then((r) => r.json())).filter((p) => (p.s.things || []).every(known)); s.things = s.things.filter(known); if (!S.packs) s.sky = null; if (!s.men.every((m) => S.data.suits.some((x) => x.id === m.suit))) s = copy(START); s.size = fits(s.size) ? s.size : 0; for (const m of s.men) if (!POSES[m.pose]) m.pose = "stand"; hint(); show(); await apply(); if (localStorage.poserSaving) { const i = localStorage.poserSaving; delete localStorage.poserSaving; tooBig(i); } shared().then(() => { if (tab === "Presets") show(true); }); }
catch (e) { $("wait").textContent = "It did not load. Check the connection and reload."; console.error(e); }
