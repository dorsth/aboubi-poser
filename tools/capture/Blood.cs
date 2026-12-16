// Runs inside STRAFTAT: takes the pig and every blood effect out of the game, each drop as its own small picture. Start it with run.ps1 -Script Blood.cs, then run ../blood.py.
using System; using System.Collections; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Linq; using System.Text;
using BepInEx; using HarmonyLib; using UnityEngine;
[BepInPlugin("local.aboubi.blood", "AboubiBlood", "1.0.0")]
public sealed class Cap : BaseUnityPlugin
{
    const int L = 31; static string Out; readonly StringBuilder log = new StringBuilder(); RenderTexture rt, done; Texture2D tex; Camera cam; Transform world;
    static string F(float x) { return float.IsNaN(x) || float.IsInfinity(x) ? "0" : x.ToString("0.#####", CultureInfo.InvariantCulture); }
    static string V(Vector3 v) { return F(v.x) + "," + F(v.y) + "," + F(v.z); }
    static string V(Vector4 v) { return F(v.x) + "," + F(v.y) + "," + F(v.z) + "," + F(v.w); }
    static object Get(object o, string n) { var f = AccessTools.Field(o.GetType(), n); return f == null ? null : f.GetValue(o); }
    void Awake() { gameObject.hideFlags = HideFlags.HideAndDontSave; Out = Environment.GetEnvironmentVariable("CAP_OUT"); Application.runInBackground = true; StartCoroutine(Guard(Run())); }
    IEnumerator Guard(IEnumerator e)
    {
        while (true) { object c; try { if (!e.MoveNext()) break; c = e.Current; } catch (Exception x) { File.WriteAllText(Path.Combine(Out, "error.txt"), x.ToString()); break; } yield return c; }
        File.WriteAllText(Path.Combine(Out, "log.txt"), log.ToString()); yield return new WaitForSecondsRealtime(1f); Application.Quit();
    }
    static void Strip(GameObject g) { for (int k = 0; k < 8; k++) { var left = g.GetComponentsInChildren<Component>(true).Where(c => c != null && (c is MonoBehaviour || c is AudioSource || c is AudioListener || c is Camera || c is Collider || c is Rigidbody || c is Joint)).ToArray(); if (left.Length == 0) break; foreach (var c in left.Reverse()) if (c != null) try { DestroyImmediate(c); } catch { } } }
    static void Layer(GameObject g) { foreach (var t in g.GetComponentsInChildren<Transform>(true)) t.gameObject.layer = L; }
    void Shot(string name, Vector3 at, Vector3 look)
    {
        cam.transform.position = world.TransformPoint(at); cam.transform.LookAt(world.TransformPoint(look)); cam.Render(); Graphics.Blit(rt, done);
        var was = RenderTexture.active; RenderTexture.active = done; tex.ReadPixels(new Rect(0, 0, 720, 720), 0, 0); tex.Apply(); RenderTexture.active = was; File.WriteAllBytes(Path.Combine(Out, name + ".jpg"), ImageConversion.EncodeToJPG(tex, 93));
    }
    readonly HashSet<string> did = new HashSet<string>();
    void Save(Texture t)
    {
        if (t == null || !did.Add("t" + t.name)) return; bool s = UnityEngine.Experimental.Rendering.GraphicsFormatUtility.IsSRGBFormat(t.graphicsFormat);
        var r = RenderTexture.GetTemporary(t.width, t.height, 0, RenderTextureFormat.ARGB32, s ? RenderTextureReadWrite.sRGB : RenderTextureReadWrite.Linear); Graphics.Blit(t, r); var was = RenderTexture.active; RenderTexture.active = r;
        var o = new Texture2D(t.width, t.height, TextureFormat.RGBA32, false); o.ReadPixels(new Rect(0, 0, t.width, t.height), 0, 0); o.Apply(); RenderTexture.active = was; RenderTexture.ReleaseTemporary(r);
        File.WriteAllBytes(Path.Combine(Out, "tex_" + t.name + ".png"), ImageConversion.EncodeToPNG(o)); log.AppendLine("TEX " + t.name + " " + t.width + "x" + t.height + " srgb " + s + " " + t.graphicsFormat + " wrap " + t.wrapMode);
    }
    void Mat(Material m)
    {
        if (m == null || !did.Add("m" + m.name)) return; var s = m.shader; log.AppendLine("MAT " + m.name + " | " + s.name + " | queue " + m.renderQueue + " | " + string.Join(" ", m.shaderKeywords) + " | passes " + string.Join(",", Enumerable.Range(0, m.passCount).Select(i => m.GetPassName(i) + ":" + m.GetShaderPassEnabled(m.GetPassName(i)))));
        for (int i = 0; i < s.GetPropertyCount(); i++) { var n = s.GetPropertyName(i); var ty = s.GetPropertyType(i); string v = ty == UnityEngine.Rendering.ShaderPropertyType.Color ? V((Vector4)m.GetColor(n)) : ty == UnityEngine.Rendering.ShaderPropertyType.Vector ? V(m.GetVector(n)) : ty == UnityEngine.Rendering.ShaderPropertyType.Texture ? (m.GetTexture(n) ? m.GetTexture(n).name : "-") + " st " + V(new Vector4(m.GetTextureScale(n).x, m.GetTextureScale(n).y, m.GetTextureOffset(n).x, m.GetTextureOffset(n).y)) : F(m.GetFloat(n)); log.AppendLine("   " + n + " (" + s.GetPropertyDescription(i) + ") " + ty + " = " + v); if (ty == UnityEngine.Rendering.ShaderPropertyType.Texture) Save(m.GetTexture(n)); }
    }
    void Obj(string name, Mesh m)
    {
        if (m == null || !did.Add("o" + name)) return; if (!m.isReadable) { log.AppendLine("MESH " + name + " not readable " + m.vertexCount + " " + m.bounds); return; }
        var b = new StringBuilder(); foreach (var v in m.vertices) b.AppendLine("v " + V(v).Replace(',', ' ')); foreach (var v in m.uv) b.AppendLine("vt " + F(v.x) + " " + F(v.y)); foreach (var v in m.normals) b.AppendLine("vn " + V(v).Replace(',', ' ')); for (int s = 0; s < m.subMeshCount; s++) { var t = m.GetTriangles(s); for (int i = 0; i < t.Length; i += 3) b.AppendLine("f " + string.Join(" ", new[] { t[i], t[i + 1], t[i + 2] }.Select(x => (x + 1) + "/" + (x + 1) + "/" + (x + 1)))); }
        File.WriteAllText(Path.Combine(Out, "mesh_" + name + ".obj"), b.ToString());
    }
    IEnumerator Run()
    {
        yield return new WaitForSecondsRealtime(20f); AudioListener.volume = 0f;
        FirstPersonController fp = null; for (int i = 0; i < 90 && fp == null; i++) { if (i % 30 == 0) SteamLobby.Instance.EnterExplorationMap("PigFarm_00"); yield return new WaitForSecondsRealtime(1f); fp = FindObjectsOfType<FirstPersonController>().FirstOrDefault(f => f.IsOwner); }
        if (fp == null) throw new Exception("no player"); yield return new WaitForSecondsRealtime(3f); QualitySettings.SetQualityLevel(2, true); QualitySettings.pixelLightCount = 8;
        log.AppendLine("scene " + UnityEngine.SceneManagement.SceneManager.GetActiveScene().name);
        foreach (var l in FindObjectsOfType<Light>()) l.cullingMask &= ~(1 << L);
        world = new GameObject("rig").transform; world.position = new Vector3(0, 3000, 0); foreach (var d in new[] { (new Vector3(0, .503f, .864f), new Color(.877f, .717f, .675f)), (new Vector3(0, .262f, .965f), new Color(.877f, .717f, .675f)), (new Vector3(-.481f, .262f, .836f), new Color(.467f, .588f, .706f)), (new Vector3(.484f, .262f, .835f), new Color(.467f, .588f, .706f)) })
        { var g = new GameObject("l"); g.transform.SetParent(world, false); g.transform.rotation = Quaternion.LookRotation(-d.Item1); var l = g.AddComponent<Light>(); l.type = LightType.Directional; l.color = d.Item2; l.intensity = 1; l.shadows = LightShadows.None; l.renderMode = LightRenderMode.ForcePixel; l.cullingMask = 1 << L; }
        RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight; RenderSettings.ambientSkyColor = new Color(.35f, .35f, .33f); RenderSettings.ambientEquatorColor = new Color(.25f, .25f, .22f); RenderSettings.ambientGroundColor = new Color(.15f, .15f, .12f); RenderSettings.fog = false;
        var cg = new GameObject("cam"); cg.transform.SetParent(world, false); cam = cg.AddComponent<Camera>(); cam.enabled = false; cam.cullingMask = 1 << L; cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = new Color(.1647f, .1647f, .1647f, 1); cam.nearClipPlane = .05f; cam.farClipPlane = 100; cam.fieldOfView = 34; cam.allowHDR = true; cam.renderingPath = RenderingPath.Forward; cam.depthTextureMode = DepthTextureMode.Depth;
        rt = new RenderTexture(720, 720, 24, RenderTextureFormat.ARGBHalf) { antiAliasing = 4 }; done = new RenderTexture(720, 720, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB); tex = new Texture2D(720, 720, TextureFormat.RGB24, false); cam.targetTexture = rt; var off = new GameObject("off"); off.SetActive(false);
        // ---- the pig in each of its moves
        var pig = FindObjectsOfType<Pig>(); log.AppendLine("pigs " + pig.Length);
        if (pig.Length > 0)
        {
            log.AppendLine("pig scale " + V(pig[0].transform.lossyScale));
            var g = Instantiate(pig[0].gameObject, off.transform, false); Strip(g); Layer(g); g.transform.SetParent(world, false); g.transform.localPosition = Vector3.zero; g.transform.localRotation = Quaternion.identity; g.SetActive(true); var an = g.GetComponent<Animator>(); an.cullingMode = AnimatorCullingMode.AlwaysAnimate; an.applyRootMotion = false; foreach (var k in g.GetComponentsInChildren<SkinnedMeshRenderer>()) { k.updateWhenOffscreen = true; k.forceMatrixRecalculationPerRender = true; Mat(k.sharedMaterial); }
            yield return null; foreach (var c in an.runtimeAnimatorController.animationClips) { log.AppendLine("clip " + c.name + " " + F(c.length)); foreach (float f in new[] { 0f, .5f }) { an.enabled = false; c.SampleAnimation(g, c.length * f); yield return null; foreach (var k in g.GetComponentsInChildren<SkinnedMeshRenderer>()) { var m = new Mesh(); k.BakeMesh(m, true); var w = world.worldToLocalMatrix * k.transform.localToWorldMatrix; m.vertices = m.vertices.Select(v => w.MultiplyPoint3x4(v)).ToArray(); m.normals = m.normals.Select(v => w.MultiplyVector(v).normalized).ToArray(); Obj("pig_" + c.name.Split('|').Last() + (int)(f * 10), m); } Shot("pig_" + c.name.Split('|').Last() + (int)(f * 10), new Vector3(2.4f, 1.9f, 3.6f), new Vector3(0, .5f, 0)); } } DestroyImmediate(g);
        }
        // ---- blood
        foreach (var h in Resources.FindObjectsOfTypeAll<PlayerHealth>().Take(3)) log.AppendLine("bloodFX of " + h.name + " " + Get(h, "bloodFX"));
        var fx = new List<GameObject>(); foreach (var w in Resources.LoadAll<GameObject>("RandomWeapons")) { var wc = w.GetComponent<Weapon>(); if (!wc) continue; log.AppendLine("HIT " + w.name + " | " + wc.bodyImpact + " | " + wc.genericBodyImpact + " | " + wc.playGenericBodyImpactOnBody + " | " + Get(wc, "headImpact")); foreach (var o in new[] { wc.bodyImpact, wc.genericBodyImpact, Get(wc, "headImpact") as GameObject }) if (o && !fx.Contains(o)) fx.Add(o); }
        var js = new List<string>();
        foreach (var f in fx)
        {
            var g = Instantiate(f, off.transform, false); Strip(g); Layer(g); g.transform.SetParent(world, false); g.transform.localPosition = new Vector3(0, 1.3f, 0); g.transform.localRotation = Quaternion.identity; g.SetActive(true);
            var ps = g.GetComponentsInChildren<ParticleSystem>(true); log.AppendLine("FX " + f.name + " scale " + V(f.transform.localScale) + " systems " + ps.Length);
            foreach (var q in ps)
            {
                var r = q.GetComponent<ParticleSystemRenderer>(); var st = new List<ParticleSystemVertexStream>(); r.GetActiveVertexStreams(st); var ts = q.textureSheetAnimation;
                log.AppendLine("  " + q.name + " on " + q.gameObject.activeInHierarchy + " draw " + r.enabled + " mode " + r.renderMode + " align " + r.alignment + " vscale " + F(r.velocityScale) + " lscale " + F(r.lengthScale) + " pivot " + V(r.pivot) + " space " + q.main.simulationSpace + " streams " + string.Join(",", st) + " sheet " + ts.enabled + " " + ts.numTilesX + "x" + ts.numTilesY + " sort " + r.sortMode + " fudge " + F(r.sortingFudge) + " flip " + V(r.flip) + " roll " + r.allowRoll + " normal " + F(r.normalDirection) + " mesh " + (r.mesh ? r.mesh.name : "-") + " speed " + F(q.main.simulationSpeed) + " trails " + q.trails.enabled);
                Mat(r.sharedMaterial); if (q.trails.enabled) Mat(r.trailMaterial); if (r.renderMode == ParticleSystemRenderMode.Mesh) Obj(r.mesh ? r.mesh.name : "none", r.mesh);
                q.Stop(false, ParticleSystemStopBehavior.StopEmittingAndClear); q.useAutoRandomSeed = false; q.randomSeed = 7;
            }
            var tops = ps.Where(q => q.transform.parent.GetComponentInParent<ParticleSystem>() == null).ToArray(); foreach (var q in tops) q.Simulate(0, true, true, false);
            var steps = new[] { 5, 10, 15, 20, 25, 35, 45, 55, 65, 75, 90, 105 }; int now = 0; var frames = new List<string>();
            for (int fi = 0; fi < steps.Length; fi++)
            {
                for (; now < steps[fi]; now++) foreach (var q in tops) q.Simulate(.004f, true, false, false);
                yield return null; var sys = new List<string>();
                foreach (var q in ps)
                {
                    var r = q.GetComponent<ParticleSystemRenderer>(); if (!r.enabled || q.particleCount == 0) continue;
                    var a = new ParticleSystem.Particle[q.particleCount]; int n = q.GetParticles(a); bool local = q.main.simulationSpace == ParticleSystemSimulationSpace.Local; bool chunk = r.sharedMaterial.shader.name == "Standard", ring = r.sharedMaterial.name.StartsWith("WFXM"), big = q.name == "Burst" || q.name == "Spurt" || q.name == "Slice Plane"; bool xxl = f.name.EndsWith("XXL"); int T = ring ? 256 : big ? (xxl ? 640 : 384) : q.name == "Arcs" ? (xxl ? 400 : 256) : q.name == "Spray" ? (xxl ? 800 : 160) : xxl ? 64 : 40, cols = ring ? 1 : Math.Min(n, (T == 800 ? 3200 : 1600) / T), rows = ring ? 1 : (n + cols - 1) / cols; string name = f.name + "_" + fi + "_" + q.name.Replace("(Clone)", "").Replace(" ", "");
                    string dump = "";
                    if (!chunk && !q.trails.enabled)
                    {
                        cam.orthographic = true; cam.transform.SetPositionAndRotation(world.position + new Vector3(0, 0, -10), Quaternion.identity); var m = new Mesh(); r.BakeMesh(m, cam, true); int per = m.vertexCount / n; var uv = new List<Vector4>(); m.GetUVs(0, uv); var vs = m.vertices; if (vs.Length == 0) { log.AppendLine("empty " + name); continue; }
                        if (n > 0 && per == 4) dump = string.Join(",", Enumerable.Range(0, 4).Select(k => "[" + V(vs[k] - (world.position + new Vector3(0, 1.3f, 0))) + "," + F(uv[k].x) + "," + F(uv[k].y) + "]"));
                        if (ring) { var c0 = world.position + new Vector3(0, 1.3f, 0); float w = a.Take(n).Max(p => p.GetCurrentSize(q)) * 1.42f; for (int k = 0; k < vs.Length; k++) vs[k] = new Vector3((vs[k].x - c0.x) / w + .5f, (vs[k].y - c0.y) / w + .5f, 0); dump = F(w); }
                        else for (int k = 0; k < vs.Length; k++) { int i = k / per; vs[k] = new Vector3(i % cols + uv[k].x, rows - 1 - i / cols + uv[k].y, 0); }
                        m.vertices = vs; m.bounds = new Bounds(Vector3.zero, Vector3.one * 1000); var go = new GameObject("sheet"); go.layer = L; go.transform.SetParent(world, false); go.AddComponent<MeshFilter>().sharedMesh = m; go.AddComponent<MeshRenderer>().sharedMaterial = r.sharedMaterial; foreach (var x in ps) x.GetComponent<ParticleSystemRenderer>().forceRenderingOff = true;
                        cam.transform.position = world.position + new Vector3(cols / 2f, rows / 2f, -10); cam.orthographicSize = rows / 2f; var rb = new RenderTexture(cols * T, rows * T, 24, RenderTextureFormat.ARGBHalf); cam.targetTexture = rb; cam.aspect = cols / (float)rows; var px = new Color[3][]; var fl = new Texture2D(rb.width, rb.height, TextureFormat.RGBAHalf, false, true);
                        // this mist covers the whole screen in the game, so its grain must not be blurred for being drawn small here
                        var grain = T == 800 ? r.sharedMaterial.GetTexturePropertyNames().Select(x => r.sharedMaterial.GetTexture(x)).Where(x => x).ToArray() : new Texture[0]; foreach (var x in grain) x.mipMapBias = -1.5f;
                        for (int k = 0; k < 3; k++) { cam.backgroundColor = k == 0 ? Color.black : k == 1 ? Color.white : new Color(.7354f, .7354f, .7354f); cam.Render(); var was = RenderTexture.active; RenderTexture.active = rb; fl.ReadPixels(new Rect(0, 0, rb.width, rb.height), 0, 0); RenderTexture.active = was; px[k] = fl.GetPixels(); }
                        foreach (var x in grain) x.mipMapBias = 0; float odd = 0, bend = 0, top = 0; var o = new Color[px[0].Length]; var o2 = new Color[ring ? px[0].Length : 0]; for (int k = 0; k < o.Length; k++) { var C = px[0][k]; var D = px[1][k] - C; odd = Mathf.Max(odd, Mathf.Abs(D.r - D.b)); bend = Mathf.Max(bend, Mathf.Abs(px[2][k].g - C.g - D.g * .5f)); top = Mathf.Max(top, C.maxColorComponent); if (ring) { o[k] = new Color(C.r, C.g, C.b, 1).gamma; o2[k] = new Color(Mathf.Sqrt(D.r / 32), Mathf.Sqrt(D.g / 32), Mathf.Sqrt(D.b / 32), 1); } else { float al = Mathf.Clamp01(1 - (D.r + D.g + D.b) / 3); var c = al > 1e-4f ? new Color(C.r / al, C.g / al, C.b / al) : Color.black; c = c.gamma; c.a = al; o[k] = c; } }
                        var ot = new Texture2D(rb.width, rb.height, TextureFormat.RGBA32, false); ot.SetPixels(o); File.WriteAllBytes(Path.Combine(Out, name + ".png"), ImageConversion.EncodeToPNG(ot)); if (ring) { ot.SetPixels(o2); File.WriteAllBytes(Path.Combine(Out, name + "_through.png"), ImageConversion.EncodeToPNG(ot)); } DestroyImmediate(ot); DestroyImmediate(fl); DestroyImmediate(go); DestroyImmediate(m); cam.targetTexture = rt; cam.ResetAspect(); cam.orthographic = false; cam.backgroundColor = new Color(.1647f, .1647f, .1647f, 1); rb.Release(); foreach (var x in ps) x.GetComponent<ParticleSystemRenderer>().forceRenderingOff = false;
                        log.AppendLine("SHEET " + name + " n " + n + " per " + per + " odd " + F(odd) + " bend " + F(bend) + " top " + F(top));
                    }
                    sys.Add("\"" + q.name.Replace("(Clone)", "") + "\":{\"rot\":[" + V(new Vector4(q.transform.rotation.x, q.transform.rotation.y, q.transform.rotation.z, q.transform.rotation.w)) + "],\"tile\":" + T + ",\"cols\":" + cols + ",\"mode\":\"" + r.renderMode + "\",\"fudge\":" + F(r.sortingFudge) + ",\"pivot\":[" + V(r.pivot) + "],\"check\":[" + dump + "],\"p\":[" + string.Join(",", Enumerable.Range(0, n).Select(k => { var p = a[k]; var at = world.InverseTransformPoint(local ? q.transform.TransformPoint(p.position) : p.position) - new Vector3(0, 1.3f, 0); var ve = local ? q.transform.TransformVector(p.totalVelocity) : p.totalVelocity; return "[" + V(at) + "," + V(ve) + "," + V(p.GetCurrentSize3D(q)) + "," + V(p.rotation3D) + "]"; })) + "]}");
                }
                frames.Add("{" + string.Join(",\n", sys) + "}");
                if (fi % 2 == 1) { foreach (var v in new[] { ("a", new Vector3(2.6f, 1.9f, 2.6f)), ("b", new Vector3(3.6f, 1.3f, 0)), ("c", new Vector3(0, 1.3f, 3.6f)) }) Shot("see_" + f.name + "_" + fi + v.Item1, v.Item2, new Vector3(0, 1.3f, 0)); }
            }
            js.Add("\"" + f.name + "\":[" + string.Join(",\n", frames) + "]"); DestroyImmediate(g); File.WriteAllText(Path.Combine(Out, "log.txt"), log.ToString());
        }
        File.WriteAllText(Path.Combine(Out, "blood.json"), "{" + string.Join(",\n", js) + "}");
        log.AppendLine("done");
    }
}
