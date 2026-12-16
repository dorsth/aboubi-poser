// Runs inside STRAFTAT: writes down how Aboubi, his weapons, shots and smoke look, then closes the game. Start it with run.ps1.
using System; using System.Collections; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Linq; using System.Reflection; using System.Text;
using BepInEx; using HarmonyLib; using UnityEngine;

[BepInPlugin("local.aboubi.capture", "AboubiCapture", "1.0.0")]
public sealed class Cap : BaseUnityPlugin
{
    const int L = 31; static string Out; Transform world; GameObject man; Animator anim; Transform[] online = new Transform[2]; Camera cam; RenderTexture rt, done; Texture2D tex;
    static string F(float x) { return x.ToString("0.#####", CultureInfo.InvariantCulture); }
    static string Vs(Vector3 v) { return "[" + F(v.x) + "," + F(v.y) + "," + F(v.z) + "]"; }
    static string Qs(Quaternion q) { return "[" + F(q.x) + "," + F(q.y) + "," + F(q.z) + "," + F(q.w) + "]"; }
    static string J(string s) { return "\"" + (s ?? "").Replace("\\", "/").Replace("\"", "'") + "\""; }
    static object Get(object o, string n) { var f = AccessTools.Field(o.GetType(), n); return f == null ? null : f.GetValue(o); }
    void Awake() { gameObject.hideFlags = HideFlags.HideAndDontSave; Out = Environment.GetEnvironmentVariable("CAP_OUT"); StartCoroutine(Guard(Run())); }
    string Baked(ParticleSystem q, Camera c) {
        var m = new Mesh(); q.GetComponent<ParticleSystemRenderer>().BakeMesh(m, c, true); m.RecalculateBounds(); var b = m.bounds;
        return " baked" + Vs(b.min) + Vs(b.max) + " mode " + q.GetComponent<ParticleSystemRenderer>().renderMode + " align " + q.GetComponent<ParticleSystemRenderer>().alignment + " queue " + (q.GetComponent<ParticleSystemRenderer>().sharedMaterial ? q.GetComponent<ParticleSystemRenderer>().sharedMaterial.renderQueue : 0);
    }
    IEnumerator Guard(IEnumerator e)
    {
        while (true) { object c; try { if (!e.MoveNext()) break; c = e.Current; } catch (Exception x) { Logger.LogError(x); File.WriteAllText(Path.Combine(Out, "error.txt"), x.ToString()); break; } yield return c; }
        Logger.LogMessage("capture finished"); yield return new WaitForSecondsRealtime(1f); Application.Quit();
    }
    static string PathOf(Transform t, Transform top) { var s = t.name; while (t.parent != null && t != top) { t = t.parent; s = t.name + "/" + s; } return s; }
    static void Strip(GameObject g, bool keepAnim)
    {
        for (int k = 0; k < 8; k++)
        {
            var left = g.GetComponentsInChildren<Component>(true).Where(c => c != null && (c is MonoBehaviour || c is AudioSource || c is AudioListener || c is Camera || c is Collider || c is Rigidbody || c is Joint)).ToArray();
            if (left.Length == 0) break;
            foreach (var c in left.Reverse()) { if (c != null) try { DestroyImmediate(c); } catch { } }
        }
    }
    static void Layer(GameObject g) { foreach (var t in g.GetComponentsInChildren<Transform>(true)) t.gameObject.layer = L; }
    IEnumerator Run()
    {
        yield return new WaitForSecondsRealtime(14f); AudioListener.volume = 0f; QualitySettings.SetQualityLevel(2, true); QualitySettings.pixelLightCount = 8; // High: on Low the flash hardly lights him
        PlayerSetup prefab = null; for (int i = 0; i < 60 && prefab == null; i++) { prefab = Resources.FindObjectsOfTypeAll<PlayerSetup>().FirstOrDefault(p => !p.gameObject.scene.IsValid()); if (prefab == null) yield return new WaitForSecondsRealtime(1f); }
        if (prefab == null) throw new Exception("no player prefab");
        var hold = new GameObject("cap"); hold.SetActive(false); DontDestroyOnLoad(hold); world = hold.transform; world.position = new Vector3(0, 3000, 0);
        man = Instantiate(prefab.gameObject, world, false); man.transform.localPosition = Vector3.zero; man.transform.localRotation = Quaternion.identity;
        var su = man.GetComponent<PlayerSetup>(); var pp = man.GetComponent<PlayerPickup>(); var fp = man.GetComponent<FirstPersonController>(); var cc = man.GetComponent<CharacterController>();
        var log = new StringBuilder();
        log.AppendLine("prefab " + prefab.name);
        foreach (var n in new[] { "standHeight", "crouchHeight", "slideHeight", "leanLimit", "leanSpeed", "offset", "constrainSphereRadius", "crouchingSpeed" }) log.AppendLine(n + " " + Convert.ToString(Get(fp, n), CultureInfo.InvariantCulture));
        log.AppendLine("cc height " + F(cc.height) + " center " + Vs(cc.center) + " skin " + F(cc.skinWidth) + " radius " + F(cc.radius));
        anim = (Animator)Get(pp, "globalAnimator"); var gfx = (GameObject)Get(su, "graphics"); var op = (GameObject)Get(pp, "OnlinePositions"); var lean = (Transform)Get(fp, "leanCamera");
        var ips = op.GetComponentsInChildren<ItemPosition>(); online[0] = ips[0].transform; online[1] = ips[1].transform; for (int i = 0; i < 2; i++) foreach (var m in online[i].GetComponents<MonoBehaviour>()) if (m != null && (Get(m, "reference") is GameObject go ? go.transform : Get(m, "reference") as Transform) is Transform rf) { online[i] = rf; log.AppendLine("REF " + m.GetType().Name + " " + PathOf(rf, man.transform) + " p" + Vs(rf.localPosition) + " r" + Qs(rf.localRotation) + " s" + Vs(rf.localScale)); break; }
        foreach (var t in new[] { gfx.transform, anim.transform, lean, op.transform, online[0], online[1] }) { var a = t; log.AppendLine("PATH " + PathOf(t, man.transform)); while (a != null && a != world) { log.AppendLine("    " + a.name + " p" + Vs(a.localPosition) + " r" + Qs(a.localRotation) + " s" + Vs(a.localScale) + " " + a.gameObject.activeSelf); a = a.parent; } }
        foreach (var c in (Array)Get(su, "componentsToDisableForEnemy")) log.AppendLine("enemy off component " + c);
        foreach (GameObject g in (Array)Get(su, "gameObjectToDisableForEnemy")) if (g != null) { log.AppendLine("enemy off object " + PathOf(g.transform, man.transform)); g.SetActive(false); }
        foreach (var nt in man.GetComponentsInChildren<Component>(true).Where(c => c != null && (c.GetType().Name.StartsWith("Network") || c.GetType().Name.Contains("Rig") || c.GetType().Name.Contains("IK")))) log.AppendLine("has " + nt.GetType().Name + " on " + PathOf(nt.transform, man.transform));
        log.AppendLine("animator controller " + (anim.runtimeAnimatorController ? anim.runtimeAnimatorController.name : "none") + " rootMotion " + anim.applyRootMotion + " avatar " + (anim.avatar ? anim.avatar.name + " human " + anim.avatar.isHuman : "none"));
        Strip(man, true);
        anim.cullingMode = AnimatorCullingMode.AlwaysAnimate; anim.applyRootMotion = false;
        foreach (var r in man.GetComponentsInChildren<Renderer>(true)) { bool body = r.transform.IsChildOf(gfx.transform) || r.transform.IsChildOf(anim.transform); if (!body) r.enabled = false; if (r is SkinnedMeshRenderer s) { s.updateWhenOffscreen = true; s.forceMatrixRecalculationPerRender = true; } if (body) log.AppendLine("renderer " + PathOf(r.transform, man.transform) + " on " + (r.enabled && r.gameObject.activeSelf)); }
        foreach (var a in man.GetComponentsInChildren<Animator>(true)) if (a != anim) a.enabled = false;
        Layer(man); lean.localPosition = new Vector3(0, liveY, 0);
        foreach (var l in FindObjectsOfType<Light>()) l.enabled = false;
        foreach (var d in new[] { (new Vector3(0, .503f, .864f), new Color(.877f, .717f, .675f)), (new Vector3(0, .262f, .965f), new Color(.877f, .717f, .675f)), (new Vector3(-.481f, .262f, .836f), new Color(.467f, .588f, .706f)), (new Vector3(.484f, .262f, .835f), new Color(.467f, .588f, .706f)) })
        { var g = new GameObject("l"); g.transform.SetParent(world, false); g.transform.rotation = Quaternion.LookRotation(-d.Item1); var l = g.AddComponent<Light>(); l.type = LightType.Directional; l.color = d.Item2; l.intensity = 1; l.shadows = LightShadows.None; l.renderMode = LightRenderMode.ForcePixel; suns.Add(l); }
        RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight; RenderSettings.ambientSkyColor = new Color(.35f, .35f, .33f); RenderSettings.ambientEquatorColor = new Color(.25f, .25f, .22f); RenderSettings.ambientGroundColor = new Color(.15f, .15f, .12f); RenderSettings.fog = false;
        var cg = new GameObject("cam"); cg.transform.SetParent(world, false); cam = cg.AddComponent<Camera>(); cam.enabled = false; cam.cullingMask = 1 << L; cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = new Color(.1647f, .1647f, .1647f, 1); cam.nearClipPlane = .05f; cam.farClipPlane = 100; cam.fieldOfView = 34; cam.allowHDR = true; /* like the game: cut off at white only when the picture is done */ cam.allowMSAA = true; cam.renderingPath = RenderingPath.Forward;
        rt = new RenderTexture(720, 720, 24, RenderTextureFormat.ARGBHalf) { antiAliasing = 4 }; done = new RenderTexture(720, 720, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB); tex = new Texture2D(720, 720, TextureFormat.RGB24, false); cam.targetTexture = rt;
        world.gameObject.SetActive(true); man.SetActive(true); anim.gameObject.SetActive(true); gfx.SetActive(true); anim.enabled = true;
        yield return null;
        log.AppendLine("layers " + string.Join(", ", Enumerable.Range(0, anim.layerCount).Select(i => anim.GetLayerName(i) + "=" + F(anim.GetLayerWeight(i)))));
        log.AppendLine("params " + string.Join(", ", anim.parameters.Select(p => p.name + ":" + p.type + "=" + (p.type == AnimatorControllerParameterType.Float ? F(p.defaultFloat) : p.defaultBool.ToString()))));
        foreach (var c in anim.runtimeAnimatorController.animationClips) log.AppendLine("clip " + c.name + " " + F(c.length));
        File.WriteAllText(Path.Combine(Out, "facts.txt"), log.ToString());
        // ---- poses
        var bones = anim.GetComponentsInChildren<Transform>(true); var js = new StringBuilder("{\"poses\":[\n"); bool first = true;
        var poses = new (string n, bool cr, bool gr, bool sl, float cm, float ms, bool lr, bool ll)[] { ("stand", false, true, false, 0, 0, false, false), ("walk", false, true, false, 1, .5f, false, false), ("run", false, true, false, 1, 1, false, false), ("crouch", true, true, false, 0, 0, false, false), ("crouchWalk", true, true, false, 1, .5f, false, false), ("slide", true, true, true, 0, 0, false, false), ("jump", false, false, false, 0, 0, false, false), ("leanRight", false, true, false, 0, 0, true, false), ("leanLeft", false, true, false, 0, 0, false, true), ("leanRightCrouch", true, true, false, 0, 0, true, false), ("leanLeftCrouch", true, true, false, 0, 0, false, true) };
        foreach (var p in poses) foreach (var arms in new[] { "none", "TwoHanded", "SingleHanded", "DoubleSingle", "LeftHanded" }) foreach (float v in p.n == "stand" && arms == "none" ? Enumerable.Range(-8, 17).OrderBy(i => Math.Abs(i)).Select(i => i / 8f).ToArray() : new[] { 0f })
        {
            Pose(p, arms, v); if (p.n == "jump") anim.SetTrigger("Jump"); int steps = (p.n == "walk" || p.n == "run" || p.n == "crouchWalk" || p.n == "jump") && arms == "none" ? 24 : 1;
            for (int k = 0; k < steps; k++)
            {
                if (k > 0) anim.Update(1f / 24);
                var st = anim.GetCurrentAnimatorStateInfo(0); js.Append(first ? "" : ",\n").Append("{\"pose\":\"" + p.n + "\",\"arms\":\"" + arms + "\",\"v\":" + F(v) + ",\"t\":" + F(st.normalizedTime) + ",\"bones\":{"); first = false;
                js.Append(string.Join(",", bones.Where(b => b != null && b.GetComponent<Renderer>() == null).GroupBy(b => b.name).Select(g => g.First()).Select(b => J(b.name) + ":[" + Vs(b.localPosition) + "," + Qs(b.localRotation) + "]"))); js.Append("}}");
            }
            if (v == 0) Shot("pose_" + p.n + "_" + arms, new Vector3(2.4f, 1.9f, 3.6f), new Vector3(0, 1f, .2f));
            yield return null;
        }
        js.Append("]}"); File.WriteAllText(Path.Combine(Out, "poses.json"), js.ToString());
        // ---- weapons
        var ws = new StringBuilder(); var off = new GameObject("off"); off.SetActive(false); off.transform.SetParent(world, false);
        foreach (var w in Resources.LoadAll<GameObject>("RandomWeapons"))
        {
            GameObject g = null; string err = null; GameObject flash = null, trail = null; Transform sp = null, mp = null; bool both = false; float li = 0; Component wc = null; float fade = 0;
            try
            {
                g = Instantiate(w, off.transform, false); wc = g.GetComponent<Weapon>();
                if (wc != null) { both = (bool)(Get(wc, "requireBothHands") ?? false); flash = Get(wc, "muzzleFlash") as GameObject; var bt = Get(wc, "bulletTrailLocal"); trail = bt is Component bc ? bc.gameObject : bt as GameObject; sp = Get(wc, "shootPoint") as Transform; mp = Get(wc, "muzzleFlashPoint") as Transform; li = Convert.ToSingle(Get(wc, "lightIntensity") ?? 0f); 
                  if (sp == null) { var q = g.GetComponentsInChildren<MonoBehaviour>(true).FirstOrDefault(m => m != null && m.GetType().Name == "ShootPointObject"); if (q) sp = q.transform; } if (mp == null) { var q = g.GetComponentsInChildren<MonoBehaviour>(true).FirstOrDefault(m => m != null && m.GetType().Name == "FlashPointObject"); mp = q ? q.transform : sp; } }
                var piv = g.GetComponentsInChildren<MonoBehaviour>(true).FirstOrDefault(m => m != null && m.GetType().Name == "AimStrafePivot");
                if (trail) { var lf = trail.GetComponent("LineFade"); if (lf) fade = Convert.ToSingle(Get(lf, "speed")); }
                ws.AppendLine(w.name + " type " + (wc ? wc.GetType().Name : "none") + " both " + both + " flash " + (flash ? flash.name : "-") + " trail " + (trail ? trail.name : "-") + " fade " + F(fade) + " light " + F(li) + " pivot " + (piv ? Qs(piv.transform.localRotation) : "-") + " vfxOnGun " + Get(g.GetComponent<ItemBehaviour>(), "vfxAttachedOnGun"));
                Strip(g, true); Layer(g); g.transform.SetParent(man.transform, false); g.transform.localScale = Vector3.one; g.transform.SetPositionAndRotation(online[0].position, online[0].rotation); g.SetActive(true);
            }
            catch (Exception x) { err = x.Message; }
            if (err != null) { ws.AppendLine("   ERROR " + w.name + " " + err); continue; }
            yield return null; foreach (var a in g.GetComponentsInChildren<Animator>()) for (int i = 0; i < 60; i++) a.Update(.02f);
            var A = new Vector3(2.6f, 1.9f, 2.6f); var T = new Vector3(.1f, 1.45f, .75f);
            if (sp) ws.AppendLine("   shoot " + Vs(man.transform.InverseTransformPoint(sp.position)) + " flash " + Vs(man.transform.InverseTransformPoint(mp.position)));
            Pose(poses[0], both ? "TwoHanded" : "SingleHanded", 0); g.transform.SetPositionAndRotation(online[0].position, online[0].rotation); Shot("gun_" + w.name, A, T); Shot("gunfront_" + w.name, new Vector3(-.5f, 1.9f, 2.6f), new Vector3(0, 1.5f, .4f));
            if (!both) { var g2 = Instantiate(g, man.transform, false); g2.transform.SetPositionAndRotation(online[1].position, online[1].rotation); yield return null; Pose(poses[0], "DoubleSingle", 0); g.transform.SetPositionAndRotation(online[0].position, online[0].rotation); g2.transform.SetPositionAndRotation(online[1].position, online[1].rotation); Shot("dual_" + w.name, A, T); DestroyImmediate(g2); yield return null; Pose(poses[0], "SingleHanded", 0); g.transform.SetPositionAndRotation(online[0].position, online[0].rotation); }
            if (w.name == "AR15" || w.name == "Revolver") foreach (var p in poses) { Pose(p, both ? "TwoHanded" : "SingleHanded", 0); g.transform.SetPositionAndRotation(online[0].position, online[0].rotation); Shot("held_" + p.n + "_" + w.name, new Vector3(2.4f, 1.9f, 3.6f), new Vector3(0, 1f, .2f)); yield return null; }
            Pose(poses[0], both ? "TwoHanded" : "SingleHanded", 0); g.transform.SetPositionAndRotation(online[0].position, online[0].rotation);
            if (flash && sp)
            {
                var fl = Instantiate(flash, off.transform, false); Strip(fl, true); Layer(fl); fl.transform.SetParent(world, false); fl.transform.SetPositionAndRotation(mp.position, sp.rotation); foreach (var l in fl.GetComponentsInChildren<Light>(true)) { if (li > 0) l.intensity = li; l.cullingMask = -1; }
                var ps = fl.GetComponentsInChildren<ParticleSystem>(true); foreach (var q in ps) { q.Stop(false, ParticleSystemStopBehavior.StopEmittingAndClear); q.useAutoRandomSeed = false; q.randomSeed = 7; }
                LineRenderer lr = null; float a0 = 1; if (trail) { var tg = Instantiate(trail, off.transform, false); lr = tg.GetComponent<LineRenderer>(); var lf = tg.GetComponent("LineFade"); var col = lf ? (Color)Get(lf, "color") : lr.startColor; a0 = col.a; Strip(tg, true); Layer(tg); tg.transform.SetParent(world, false); lr.useWorldSpace = true; lr.SetPosition(0, sp.position); lr.SetPosition(1, sp.position + man.transform.forward * 25); lr.startColor = lr.endColor = col; }
                float load = wc is object && flash.name.Contains("BeamLoad") ? 1.564f : flash.name.Contains("ChargingRay") ? 2.03f : 0f;
                foreach (float t in new[] { .01f, .03f, .07f, .12f })
                {
                    foreach (var q in ps) if (q != null) { var par = q.transform.parent ? q.transform.parent.GetComponentInParent<ParticleSystem>() : null; if (par == null) { q.Simulate(0, true, true, false); for (float left = load + t; left > 1e-5f; left -= 1f / 240) q.Simulate(Mathf.Min(left, 1f / 240), true, false, false); } }
                    if (lr) { var c = lr.startColor; c.a = a0 * Mathf.Exp(-fade * t); lr.enabled = true; lr.startColor = lr.endColor = c; }
                    yield return new WaitForEndOfFrame(); Shot("shot_" + w.name + "_" + (int)(t * 1000 + .5f), A, T); if (t == .03f) { foreach (var l in suns) l.enabled = false; Shot("lamp_" + w.name, A, T); foreach (var l in suns) l.enabled = true; }
                    if (t < .04f) foreach (var q in ps) { var arr = new ParticleSystem.Particle[Math.Max(1, q.particleCount)]; int n = q.GetParticles(arr); ws.AppendLine("   ps " + (int)(t * 1000 + .5f) + " " + q.name + " n " + n + " scale " + q.main.scalingMode + (n > 0 ? " p0 pos" + Vs(arr[0].position) + " size" + Vs(arr[0].GetCurrentSize3D(q)) + " rot" + Vs(arr[0].rotation3D) + " col " + arr[0].GetCurrentColor(q) + " axis" + Vs(arr[0].axisOfRotation) + Baked(q, cam) + " age " + F(arr[0].startLifetime - arr[0].remainingLifetime) + " life " + F(arr[0].startLifetime) : "")); }
                }
                if (lr) DestroyImmediate(lr.gameObject); DestroyImmediate(fl);
            }
            DestroyImmediate(g); File.WriteAllText(Path.Combine(Out, "weapons.txt"), ws.ToString());
        }
        // ---- paths of sparks that the game shakes with noise, one point each 0.02 s of their own time
        var sj = new List<string>();
        foreach (var fx in Resources.FindObjectsOfTypeAll<ParticleSystem>().Where(q => !q.gameObject.scene.IsValid() && (q.transform.root.name == "VFX_BlankState_01" || q.transform.root.name == "VFX_ChargingRay_03")).Select(q => q.transform.root.gameObject).Distinct().ToArray())
        {
            var g = Instantiate(fx, off.transform, false); Strip(g, true); Layer(g); g.transform.SetParent(world, false);
            foreach (var q in g.GetComponentsInChildren<ParticleSystem>(true).Where(x => x.noise.enabled && x.trails.enabled))
            {
                var way = new Dictionary<uint, List<string>>(); var from = new Dictionary<uint, Vector3>(); q.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear); q.useAutoRandomSeed = false; q.randomSeed = 7; q.Simulate(0, false, true, false); float step = .02f / q.main.simulationSpeed, wait = q.main.startDelay.constantMax / q.main.simulationSpeed; if (wait > 0) q.Simulate(wait, false, false, false);
                for (int i = 0; i < 60; i++) { for (int k = 0; k < 10; k++) q.Simulate(step / 10, false, false, false); var arr = new ParticleSystem.Particle[Math.Max(1, q.particleCount)]; int n = q.GetParticles(arr); for (int k = 0; k < n; k++) { var id = arr[k].randomSeed; if (id % 5 != 0) continue; if (!way.ContainsKey(id)) { if (i > 30) continue; way[id] = new List<string> { F(arr[k].startLifetime) }; from[id] = arr[k].position; } way[id].Add(Vs(arr[k].position - from[id])); } }
                sj.Add(J(fx.name + "/" + q.name) + ":[" + string.Join(",\n", way.Values.Where(x => x.Count > 4).OrderByDescending(x => x.Count).Take(60).Select(x => "[" + string.Join(",", x) + "]")) + "]");
            }
            DestroyImmediate(g);
        }
        File.WriteAllText(Path.Combine(Out, "sparks.json"), "{" + string.Join(",\n", sj) + "}");
        // ---- smoke of cigar and pipe
        var sm = Resources.FindObjectsOfTypeAll<ParticleSystem>().Where(q => q.name.Contains("Fumet") && !q.gameObject.scene.IsValid()).GroupBy(q => q.name).Select(x => x.First()).ToArray(); man.SetActive(false);
        foreach (var s0 in sm)
        {
            var g = Instantiate(s0.gameObject, off.transform, false); Strip(g, true); Layer(g); g.transform.SetParent(world, false); g.transform.localPosition = new Vector3(0, 1, 0); g.transform.rotation = Quaternion.identity; var q = g.GetComponent<ParticleSystem>(); var sb = new StringBuilder();
            foreach (uint seed in new uint[] { 1, 2, 3 }) { q.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear); q.useAutoRandomSeed = false; q.randomSeed = seed; for (int i = 0; i < 40; i++) { q.Simulate(i == 0 ? 6f : 1f / 12, true, i == 0, false); var arr = new ParticleSystem.Particle[Math.Max(1, q.particleCount)]; int n = q.GetParticles(arr); sb.AppendLine(seed + " " + i + " " + string.Join(" ", arr.Take(n).OrderBy(x => x.remainingLifetime).Select(x => Vs(q.main.simulationSpace == ParticleSystemSimulationSpace.Local ? q.transform.TransformPoint(x.position) - g.transform.position : x.position - g.transform.position) + "@" + F(x.startLifetime - x.remainingLifetime)))); } yield return new WaitForEndOfFrame(); Shot("smoke_" + s0.name + "_" + seed, new Vector3(0, 1.3f, 2f), new Vector3(0, 1.3f, 0)); }
            File.WriteAllText(Path.Combine(Out, "smoke_" + s0.name + ".txt"), sb.ToString()); DestroyImmediate(g);
        }
        File.WriteAllText(Path.Combine(Out, "done.txt"), "ok");
    }
    float liveY = -.5f; readonly List<Light> suns = new List<Light>();
    void Pose((string n, bool cr, bool gr, bool sl, float cm, float ms, bool lr, bool ll) p, string arms, float v)
    {
        anim.Rebind(); anim.SetBool("Crouch", p.cr); anim.SetBool("Grounded", p.gr); anim.SetBool("Slide", p.sl); anim.SetFloat("crouchMove", p.cm); anim.SetFloat("MovementSpeed", p.ms); anim.SetBool("LeanRight", p.lr); anim.SetBool("LeanLeft", p.ll); anim.SetFloat("Vertical", p.sl ? v - 1 : v);
        foreach (var a in new[] { "TwoHanded", "SingleHanded", "DoubleSingle", "LeftHanded" }) anim.SetBool(a, a == arms);
        for (int i = 0; i < 120; i++) anim.Update(1f / 60);
    }
    void Shot(string name, Vector3 at, Vector3 look)
    {
        cam.transform.position = man.transform.TransformPoint(at); cam.transform.LookAt(man.transform.TransformPoint(look)); cam.Render();
        Graphics.Blit(rt, done); var was = RenderTexture.active; RenderTexture.active = done; tex.ReadPixels(new Rect(0, 0, 720, 720), 0, 0); tex.Apply(); RenderTexture.active = was;
        foreach (var c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '_'); File.WriteAllBytes(Path.Combine(Out, name + ".jpg"), ImageConversion.EncodeToJPG(tex, 92));
    }
}
