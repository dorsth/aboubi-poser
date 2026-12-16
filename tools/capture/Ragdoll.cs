// Runs inside STRAFTAT: the numbers of the ragdoll he turns into when he dies, and where it ends up after a few falls. Start it with run.ps1 -Script Ragdoll.cs, then run ../ragdoll.py.
using System; using System.Collections; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Linq; using System.Text;
using BepInEx; using HarmonyLib; using UnityEngine;
[BepInPlugin("local.aboubi.ragdoll", "AboubiRagdoll", "1.0.0")]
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
    static void Layer(GameObject g) { foreach (var t in g.GetComponentsInChildren<Transform>(true)) t.gameObject.layer = L; }
    void Shot(string name, Vector3 at, Vector3 look)
    {
        cam.transform.position = world.TransformPoint(at); cam.transform.LookAt(world.TransformPoint(look)); cam.Render(); Graphics.Blit(rt, done);
        var was = RenderTexture.active; RenderTexture.active = done; tex.ReadPixels(new Rect(0, 0, 720, 720), 0, 0); tex.Apply(); RenderTexture.active = was; File.WriteAllBytes(Path.Combine(Out, name + ".jpg"), ImageConversion.EncodeToJPG(tex, 93));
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
        // ---- the ragdoll as the player has it
        var doll = Get(fp.GetComponentInChildren<PlayerHealth>(true), "aboubiRagdoll") as GameObject; log.AppendLine("DOLL " + doll.name); float fx0 = Time.fixedDeltaTime; log.AppendLine("STEP " + F(fx0) + " solver " + Physics.defaultSolverIterations + " maxspin " + F(Physics.defaultMaxAngularSpeed));
        foreach (var b in doll.GetComponentsInChildren<Rigidbody>(true)) log.AppendLine("BODY " + b.name + "|" + F(b.mass) + "|" + F(b.drag) + "|" + F(b.angularDrag));
        foreach (var c in doll.GetComponentsInChildren<Collider>(true)) { float k = 1000; var m = c.sharedMaterial ? F(c.sharedMaterial.dynamicFriction) : "-"; if (c is CapsuleCollider p) log.AppendLine("CAPSULE " + c.name + "|" + F(p.radius * k) + "|" + F(p.height * k) + "|" + p.direction + "|" + V(p.center * k) + "|" + m); else if (c is BoxCollider q) log.AppendLine("BOX " + c.name + "|" + V(q.size * k) + "|" + V(q.center * k) + "|" + q.isTrigger + "|" + m); else if (c is SphereCollider s) log.AppendLine("SPHERE " + c.name + "|" + F(s.radius * k) + "|" + V(s.center * k) + "|" + m); }
        foreach (var j in doll.GetComponentsInChildren<CharacterJoint>(true)) log.AppendLine("JOINT " + j.name + "|" + j.connectedBody.name + "|" + V(j.axis) + "|" + V(j.swingAxis) + "|" + F(j.lowTwistLimit.limit) + "," + F(j.highTwistLimit.limit) + "," + F(j.swing1Limit.limit) + "," + F(j.swing2Limit.limit) + "|" + j.enableCollision + "|" + j.enableProjection);
        foreach (var t in doll.GetComponentsInChildren<Transform>(true)) log.AppendLine("REST " + t.name + "|" + (t.parent ? t.parent.name : "") + "|" + V(t.localPosition * 100) + "|" + V(new Vector4(t.localRotation.x, t.localRotation.y, t.localRotation.z, t.localRotation.w)));
        var floor = GameObject.CreatePrimitive(PrimitiveType.Cube); floor.transform.SetParent(world, false); floor.transform.localScale = new Vector3(40, 1, 40); floor.transform.localPosition = new Vector3(0, -.5f, 0); floor.GetComponent<Renderer>().enabled = false;
        for (int n = 0; n < 8; n++)
        {
            var g = Instantiate(doll, world.position, Quaternion.identity); foreach (var r in g.GetComponentsInChildren<SkinnedMeshRenderer>()) r.updateWhenOffscreen = true; var bodies = g.GetComponentsInChildren<Rigidbody>(); var dir = Quaternion.Euler(0, n * 45, 0) * Vector3.forward; foreach (var b in bodies) b.AddExplosionForce(n == 0 ? 0 : 6 + n * 4, world.position + Vector3.up * (.4f + n * .2f) - dir * 1.5f, 100f, 0f, ForceMode.Impulse);
            var all = g.GetComponentsInChildren<Transform>();
            for (int k = 0; k <= 5; k++)
            {
                yield return new WaitForSeconds(k == 0 ? .3f : 1f); foreach (var t in all) if (t.GetComponent<Rigidbody>()) log.AppendLine("POSE " + n + "|" + k + "|" + t.name + "|" + V(world.InverseTransformPoint(t.position)) + "|" + V(new Vector4(t.rotation.x, t.rotation.y, t.rotation.z, t.rotation.w)));
                if (k == 0 || k == 5) { var was = all.Select(t => t.gameObject.layer).ToArray(); Layer(g); var c = world.InverseTransformPoint(bodies[0].position); yield return null; Shot("fall" + n + "_" + k, c + new Vector3(2.4f, 1.9f, 3.6f), c); for (int i = 0; i < all.Length; i++) all[i].gameObject.layer = was[i]; }
            }
            Destroy(g);
        }
        log.AppendLine("done");
    }
}
