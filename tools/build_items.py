"""Blender: makes one GLB for each hat, smoke and weapon in spec.json. Meshes keep their place from the prefab, materials only their name."""
import bpy,sys,json,math,os
from mathutils import Matrix
spec,A,out=sys.argv[-3:]
C=Matrix.Rotation(-math.pi/2,4,'X')
for it in json.load(open(spec)):
    bpy.ops.wm.read_factory_settings(use_empty=True); made=[]
    for f in {p['fbx'] for p in it['parts']}:
        b=set(bpy.data.objects)
        if f: bpy.ops.import_scene.fbx(filepath=A+f,use_anim=False)
        else:
            # Unity's own cube and ball, both 1 wide
            bpy.ops.mesh.primitive_cube_add(size=1); bpy.context.object.name='cube'
            bpy.ops.mesh.primitive_uv_sphere_add(radius=.5,segments=24,ring_count=16); bpy.context.object.name='sphere'; bpy.ops.object.shade_smooth()
        new=[o for o in bpy.data.objects if o not in b]
        by={}
        for o in new: by.setdefault(o.name,o)
        for p in it['parts']:
            if p['fbx']!=f: continue
            s=by.get(p['mesh']) or next(o for o in new if o.name.rsplit('.',1)[0]==p['mesh'] or p['mesh'].rsplit('.',1)[0]==o.name.rsplit('.',1)[0])
            o=bpy.data.objects.new('part',s.data.copy()); used=list(dict.fromkeys(q.material_index for q in o.data.polygons)) # Unity's order: as they first appear
            mi=[q.material_index for q in o.data.polygons]; o.data.materials.clear()
            for k,u in enumerate(used):
                nm=(p['mats'][k] if k<len(p['mats']) else (p['mats'] or [None])[-1]) or 'none'; o.data.materials.append(bpy.data.materials.get(nm) or bpy.data.materials.new(nm))
            for q,x in zip(o.data.polygons,mi): q.material_index=used.index(x)
            for i,u in enumerate(o.data.uv_layers): u.name=f'uv{i}'
            o.matrix_world=C.inverted()@Matrix(p['m'])@Matrix.Scale(p['unit'],4); made.append(o)
        for o in new: bpy.data.objects.remove(o)
    for o in made: bpy.context.scene.collection.objects.link(o); 
    bpy.ops.export_scene.gltf(filepath=f"{out}/{it['id']}.glb",export_format='GLB',export_animations=False,export_yup=True,export_extras=False)
print('DONE')
