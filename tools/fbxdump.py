"""Blender: lists the nodes of each FBX (name, parent, matrix, materials used) as JSON, in the space of the FBX."""
import bpy,sys,json,mathutils,struct,math
src,out=sys.argv[-2:]
C=mathutils.Matrix.Rotation(-math.pi/2,4,'X')
res={}
for f in json.load(open(src)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try: bpy.ops.import_scene.fbx(filepath=f,use_anim=False)
    except Exception as e: print('FAIL',f,e); continue
    d=open(f,'rb').read(); i=d.find(b'UnitScaleFactor'); unit=1.0
    if i>0:
        j=d.find(b'D',d.find(b'Number',i)); k=d.find(b'P',i)
        # P: name, type, label, flags, then the double
        p=i+15
        for _ in range(3):
            n=struct.unpack('<I',d[p+1:p+5])[0]; p+=5+n
        if d[p:p+1]==b'D': unit=struct.unpack('<d',d[p+1:p+9])[0]
    fb=unit/100; nodes=[]
    for o in bpy.data.objects:
        if o.type not in('MESH','EMPTY','ARMATURE'): continue
        m=o.matrix_world if not o.parent else o.parent.matrix_world.inverted()@o.matrix_world
        if not o.parent: m=mathutils.Matrix.Scale(1/fb,4)@C@m
        e=dict(name=o.name,parent=o.parent and o.parent.name,m=[list(r) for r in m],type=o.type)
        if o.type=='MESH':
            e['used']=list(dict.fromkeys(p.material_index for p in o.data.polygons)); e['mats']=[s.material.name if s.material else None for s in o.material_slots]; e['mesh']=o.data.name; e['uvs']=len(o.data.uv_layers)
        nodes.append(e)
    res[f]=dict(unit=unit,nodes=nodes)
json.dump(res,open(out,'w'))
