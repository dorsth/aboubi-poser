// Runs inside STRAFTAT: takes a whole map out of the game as it stands there, with its materials, lights, fog and sky, and a few pictures to compare with. Start it with run.ps1 -Script Map.cs, then run ../map.py. The maps are named in CAP_MAPS, with a * after a map only its sky is taken.
using System; using System.Collections; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Linq; using System.Text;
using BepInEx; using HarmonyLib; using UnityEngine;
[BepInPlugin("local.aboubi.map", "AboubiMap", "1.0.0")]
public sealed class Cap : BaseUnityPlugin
{
    static string Out; readonly StringBuilder log = new StringBuilder(); RenderTexture rt, done; Texture2D tex;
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
    static string M(Matrix4x4 m) { return V(m.GetRow(0)) + "," + V(m.GetRow(1)) + "," + V(m.GetRow(2)); }
    IEnumerator Run()
    {
        yield return new WaitForSecondsRealtime(20f); AudioListener.volume = 0f;
        bool inside = false;
        foreach (var name in (Environment.GetEnvironmentVariable("CAP_MAPS") ?? "PigFarm_00").Split(','))
        {
            var map = name.TrimEnd('*');
            FirstPersonController fp = null; string at = null; for (int i = 0; i < 90 && (fp == null || at != map); i++) { if (i % 30 == 0) { if (!inside) SteamLobby.Instance.EnterExplorationMap(map); else FishNet.InstanceFinder.SceneManager.LoadGlobalScenes(new FishNet.Managing.Scened.SceneLoadData(map) { ReplaceScenes = FishNet.Managing.Scened.ReplaceOption.All }); } yield return new WaitForSecondsRealtime(1f); fp = FindObjectsOfType<FirstPersonController>().FirstOrDefault(f => f.IsOwner); at = UnityEngine.SceneManagement.SceneManager.GetActiveScene().name; }
            if (fp == null || at != map) { File.AppendAllText(Path.Combine(Out, "missed.txt"), map + " opened " + at + "\n"); continue; } yield return new WaitForSecondsRealtime(4f); QualitySettings.SetQualityLevel(2, true); yield return new WaitForSecondsRealtime(1f); did.Clear(); inside = true;
            var dir = Directory.CreateDirectory(Path.Combine(Out, map)).FullName; string top = Out; Out = dir; log.Clear();
            log.AppendLine("SCENE " + at); log.AppendLine("PLAYER " + V(fp.transform.position) + "|" + F(fp.transform.eulerAngles.y));
            for (int i = 0; i < UnityEngine.SceneManagement.SceneManager.sceneCount; i++) log.AppendLine("OPEN " + UnityEngine.SceneManagement.SceneManager.GetSceneAt(i).name);
            foreach (var g in GameObject.FindGameObjectsWithTag("Spawnpoints")) log.AppendLine("SPAWN " + V(g.transform.position) + "|" + F(g.transform.eulerAngles.y));
            log.AppendLine("AMBIENT " + RenderSettings.ambientMode + "|" + V((Vector4)RenderSettings.ambientSkyColor) + "|" + V((Vector4)RenderSettings.ambientEquatorColor) + "|" + V((Vector4)RenderSettings.ambientGroundColor) + "|" + F(RenderSettings.ambientIntensity)); var sh = RenderSettings.ambientProbe; log.AppendLine("PROBE " + string.Join(",", Enumerable.Range(0, 27).Select(k => F(sh[k / 9, k % 9]))));
            log.AppendLine("FOG " + RenderSettings.fog + "|" + RenderSettings.fogMode + "|" + V((Vector4)RenderSettings.fogColor) + "|" + RenderSettings.fogDensity.ToString("0.########", CultureInfo.InvariantCulture) + "|" + F(RenderSettings.fogStartDistance) + "|" + F(RenderSettings.fogEndDistance));
            log.AppendLine("SHADOWS " + QualitySettings.shadows + "|" + QualitySettings.shadowDistance + "|" + QualitySettings.shadowResolution + "|" + QualitySettings.shadowCascades + "|" + QualitySettings.pixelLightCount); if (RenderSettings.skybox && RenderSettings.skybox.HasProperty("_Tex") && RenderSettings.skybox.GetTexture("_Tex") is Cubemap cube) { for (int k = 0; k < 6; k++) { var h = new RenderTexture(1024, 1024, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB); var small = new Texture2D(cube.width, cube.height, cube.graphicsFormat, UnityEngine.Experimental.Rendering.TextureCreationFlags.None); Graphics.CopyTexture(cube, k, 0, small, 0, 0); Graphics.Blit(small, h); var was = RenderTexture.active; RenderTexture.active = h; var o = new Texture2D(1024, 1024, TextureFormat.RGB24, false); o.ReadPixels(new Rect(0, 0, 1024, 1024), 0, 0); o.Apply(); RenderTexture.active = was; File.WriteAllBytes(Path.Combine(dir, "sky" + k + ".jpg"), ImageConversion.EncodeToJPG(o, 95)); } log.AppendLine("CUBE " + cube.name + " " + cube.width + " " + cube.graphicsFormat); }
            if (RenderSettings.skybox) { log.AppendLine("SKY " + RenderSettings.skybox.name); Mat(RenderSettings.skybox); }
            if (name.EndsWith("*")) { log.AppendLine("done"); File.WriteAllText(Path.Combine(dir, "log.txt"), log.ToString()); Out = top; continue; }
            foreach (var l in FindObjectsOfType<Light>()) if (l.isActiveAndEnabled && l.gameObject.scene.name == map && !l.GetComponentInParent<Weapon>() && !l.GetComponentInParent<ItemBehaviour>() && (l.cullingMask & 1) != 0) log.AppendLine("LIGHT " + l.name + "|" + l.type + "|" + V(l.transform.position) + "|" + V(l.transform.forward) + "|" + V((Vector4)l.color) + "|" + F(l.intensity) + "|" + F(l.range) + "|" + F(l.spotAngle) + "|" + l.shadows + "|" + F(l.shadowStrength) + "|" + l.renderMode + "|" + l.cullingMask + "|" + (l.cookie ? l.cookie.name : "-") + "|" + l.useColorTemperature + "|" + F(l.colorTemperature) + "|" + l.bakingOutput.lightmapBakeType + "|" + l.bakingOutput.isBaked + "|" + l.bakingOutput.mixedLightingMode + "|" + l.bakingOutput.occlusionMaskChannel);
            log.AppendLine("LIGHTMODE " + LightmapSettings.lightmapsMode); int li = 0; var used = new HashSet<int>(FindObjectsOfType<MeshRenderer>().Where(x => x.enabled && x.gameObject.scene.name == map).Select(x => x.lightmapIndex));
            foreach (var t in LightmapSettings.lightmaps)
            {
                log.AppendLine("LIGHTMAP " + li + "|" + string.Join("|", new[] { t.lightmapColor, t.lightmapDir, t.shadowMask }.Select(x => x ? x.name + " " + x.width + "x" + x.height + " " + x.graphicsFormat : "-")));
                if (t.lightmapColor && used.Contains(li)) { var c = t.lightmapColor; var h = RenderTexture.GetTemporary(c.width, c.height, 0, RenderTextureFormat.ARGBHalf, RenderTextureReadWrite.Linear); Graphics.Blit(c, h); var was = RenderTexture.active; RenderTexture.active = h; var o = new Texture2D(c.width, c.height, TextureFormat.RGBAHalf, false, true); o.ReadPixels(new Rect(0, 0, c.width, c.height), 0, 0); o.Apply(); RenderTexture.active = was; RenderTexture.ReleaseTemporary(h); File.WriteAllBytes(Path.Combine(dir, "light" + li + ".half"), o.GetRawTextureData()); }
                li++;
            }
            foreach (var c in fp.GetComponentsInChildren<MonoBehaviour>().Concat(Camera.allCameras.SelectMany(c => c.GetComponents<MonoBehaviour>())).Distinct()) if (c.GetType().Name is "ColorfulFog" or "BabbdiPostProcess") foreach (var f in c.GetType().GetFields(System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic)) log.AppendLine("EFFECT " + c.GetType().Name + " on " + c.enabled + " " + f.Name + " = " + f.GetValue(c));
            foreach (var vol in FindObjectsOfType<UnityEngine.Rendering.PostProcessing.PostProcessVolume>()) { log.AppendLine("VOLUME " + vol.name + " on " + vol.isActiveAndEnabled + " global " + vol.isGlobal + " weight " + F(vol.weight)); foreach (var e in vol.profile.settings) if (e.active) foreach (var f in e.GetType().GetFields()) if (f.GetValue(e) is UnityEngine.Rendering.PostProcessing.ParameterOverride po && po.overrideState) log.AppendLine("  " + e.GetType().Name + "." + f.Name + " = " + (f.FieldType.GetField("value") ?? f.FieldType.BaseType.GetField("value")).GetValue(po)); }
            foreach (var c in Camera.allCameras) log.AppendLine("CAMERA " + c.name + "|" + F(c.fieldOfView) + "|" + c.allowHDR + "|" + c.renderingPath + "|" + c.cullingMask + "|" + c.depth + "|" + V(c.transform.position) + "|" + string.Join(" ", c.GetComponents<Component>().Select(x => x.GetType().Name)));
            int n = 0; var known = new Dictionary<string, int>(); var mine = new HashSet<Transform>(fp.transform.root.GetComponentsInChildren<Transform>(true));
            foreach (var r in FindObjectsOfType<Renderer>())
            {
                if (!r.enabled || mine.Contains(r.transform) || r.gameObject.scene.name != map || r.GetComponentInParent<Weapon>() || r.GetComponentInParent<ItemBehaviour>() || r.shadowCastingMode == UnityEngine.Rendering.ShadowCastingMode.ShadowsOnly) continue; Mesh m = null; var mr = r as MeshRenderer; int first = 0;
                if (mr) { var mf = r.GetComponent<MeshFilter>(); m = mf ? mf.sharedMesh : null; first = r.isPartOfStaticBatch ? mr.subMeshStartIndex : 0; } else if (r is SkinnedMeshRenderer sk) { m = new Mesh(); sk.BakeMesh(m, true); }
                if (m == null) { log.AppendLine("SKIP " + r.GetType().Name + " " + r.name); continue; }
                string id = mr ? m.GetInstanceID() + "" : "s" + r.GetInstanceID(); var raw = new byte[4][]; int w; if (!known.TryGetValue(id, out w))
                {
                    w = known[id] = n++;
                    log.AppendLine("MESH " + w + "|" + m.name + "|" + m.vertexCount + "|" + m.subMeshCount + "|" + string.Join(" ", new[] { UnityEngine.Rendering.VertexAttribute.Normal, UnityEngine.Rendering.VertexAttribute.TexCoord0, UnityEngine.Rendering.VertexAttribute.TexCoord1, UnityEngine.Rendering.VertexAttribute.Color }.Where(x => m.HasVertexAttribute(x))));
                }
                var mats = r.sharedMaterials; foreach (var x in mats) Mat(x); var bl = new MaterialPropertyBlock(); r.GetPropertyBlock(bl);
                log.AppendLine("DRAW " + r.name + "|" + w + "|" + first + "|" + string.Join("~", mats.Select(x => x ? x.name : "-")) + "|" + M(r.isPartOfStaticBatch ? Matrix4x4.identity : r.localToWorldMatrix) + "|" + r.gameObject.layer + "|" + r.shadowCastingMode + "|" + r.receiveShadows + "|" + r.lightmapIndex + "|" + V(r.lightmapScaleOffset) + "|" + (r.lightProbeUsage) + "|" + !bl.isEmpty + "|" + r.gameObject.scene.name + "|" + V(r.bounds.center) + "|" + V(r.bounds.size) + "|" + r.GetType().Name);
                if (n % 20 == 0) yield return null;
            }
            // where the light on a character comes from: the light probes
            log.AppendLine("REFLECTION " + F(RenderSettings.reflectionIntensity) + "|" + RenderSettings.defaultReflectionMode + "|" + FindObjectsOfType<ReflectionProbe>().Length); var probes = LightmapSettings.lightProbes; log.AppendLine("PROBES " + (probes ? probes.count : 0));
            if (probes) { var ps = probes.positions; var qs = probes.bakedProbes; for (int i = 0; i < ps.Length; i++) { var k0 = i; log.AppendLine("SPOT " + V(ps[i]) + "|" + string.Join(",", Enumerable.Range(0, 27).Select(k => F(qs[k0][k / 9, k % 9])))); } }
            foreach (var t in FindObjectsOfType<Terrain>()) log.AppendLine("TERRAIN " + t.name + "|" + V(t.transform.position) + "|" + V(t.terrainData.size));
            // pictures: the plain view of my own camera, and the view of the game with everything it puts over it
            var own = new GameObject("cam").AddComponent<Camera>(); var main = Camera.allCameras.OrderBy(c => c.depth).First(c => c.name.IndexOf("ui", StringComparison.OrdinalIgnoreCase) < 0); own.CopyFrom(main); own.enabled = false; log.AppendLine("MAIN " + main.name + " msaa " + QualitySettings.antiAliasing); own.fieldOfView = 50; own.allowHDR = true; own.aspect = 16f / 9; own.cullingMask = ~0 & ~(1 << 5);
            rt = new RenderTexture(1280, 720, 24, RenderTextureFormat.ARGBHalf) { antiAliasing = 4 }; done = new RenderTexture(1280, 720, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB); tex = new Texture2D(1280, 720, TextureFormat.RGB24, false); foreach (var r in fp.transform.root.GetComponentsInChildren<Renderer>()) r.enabled = false;
            int s = 0; var foot = fp.transform.position; Action<Camera, string> take = (c, pic) => { var t = c.targetTexture; c.targetTexture = rt; c.Render(); c.targetTexture = t; Graphics.Blit(rt, done); var was = RenderTexture.active; RenderTexture.active = done; tex.ReadPixels(new Rect(0, 0, 1280, 720), 0, 0); tex.Apply(); RenderTexture.active = was; File.WriteAllBytes(Path.Combine(dir, pic + ".jpg"), ImageConversion.EncodeToJPG(tex, 93)); log.AppendLine("VIEW " + pic + "|" + V(c.transform.position) + "|" + V(c.transform.forward) + "|" + F(c.fieldOfView)); };
            foreach (float yaw in new[] { 0f, 90f, 180f, 270f }) { own.transform.SetPositionAndRotation(foot + Vector3.up * 1.6f, Quaternion.Euler(8, fp.transform.eulerAngles.y + yaw, 0)); yield return null; take(own, "view" + s++); }
            foreach (var g in GameObject.FindGameObjectsWithTag("Spawnpoints").Take(4)) { var p = g.transform.position; RaycastHit hit; if (Physics.Raycast(p + Vector3.up, Vector3.down, out hit, 30f, 1)) p = hit.point; own.transform.SetPositionAndRotation(p + Vector3.up * 1.7f, Quaternion.Euler(5, g.transform.eulerAngles.y, 0)); yield return null; take(own, "view" + s++); }
            own.transform.position = new Vector3(35, 22, 35); own.transform.LookAt(Vector3.zero); yield return null; take(own, "view" + s++); own.transform.SetPositionAndRotation(main.transform.position, main.transform.rotation); own.fieldOfView = main.fieldOfView; yield return null; take(own, "plain"); take(main, "full");
            Destroy(own.gameObject); log.AppendLine("done"); File.WriteAllText(Path.Combine(dir, "log.txt"), log.ToString()); Out = top;
        }
    }
}
