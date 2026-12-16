"""Blender: Aboubi as the player prefab puts him together (body from SK_Aboubi_01, hands from SK_Aboubi_00), and the finger pistol ("Doigt" in the game). Run poses.py after it."""
import bpy,sys,json,math,os
from mathutils import Matrix
CH,out=sys.argv[-2:]
keep={'00':['SK_Aboubi00_Hand_Left00','SK_Aboubi00_Hand_Right00'],'01':['SM_Aboubi00_Torso','SM_Aboubi_Head00','SK_Aboubi00_Arm_Left00','SK_Aboubi00_Arm_Right00','SK_Aboubi00_Leg_Left00','SK_Aboubi00_Leg_Right00']}
# all other poses come from the running game (poses.py)
CLIPS={'finger':('01',380,380)}
bpy.ops.wm.read_factory_settings(use_empty=True)
arm={};objs=[]
for n in('00','01'):
    before=set(bpy.data.objects); ba=set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=f'{CH}/Aboubi/SK_Aboubi_{n}.fbx')
    new=[o for o in bpy.data.objects if o not in before]
    a=[o for o in new if o.type=='ARMATURE'][0]; arm[n]=a
    act=[x for x in bpy.data.actions if x not in ba and 'SK_Aboubi_00Action' in x.name][0]
    a.animation_data.action=act
    if not a.animation_data.action_slot: a.animation_data.action_slot=act.slots[0]
    a['act']=act.name
    for o in new:
        base=o.name.split('.')[0]
        if o.type=='MESH' and base in keep[n]: o['part']=base; objs.append(o)
B=[b.name for b in arm['00'].data.bones]; par={b.name:b.parent and b.parent.name for b in arm['00'].data.bones}
C=Matrix.Rotation(-math.pi/2,4,'X')
def local(a):
    r=[]
    for b in B:
        p=a.pose.bones[b]; m=(a.pose.bones[par[b]].matrix.inverted() if par[b] else C)@p.matrix
        t,q,s=m.decompose(); r.append([round(x,5) for x in (*t,q.x,q.y,q.z,q.w)])
    return r
clips={}
for k,(n,f0,f1) in CLIPS.items():
    a=arm[n]; fr=range(f0,f1+1,2) if f1>f0 else [f0]; clips[k]=[]
    for f in fr: bpy.context.scene.frame_set(f+1); clips[k].append(local(a))
for a in arm.values(): a.animation_data_clear(); a.matrix_world=Matrix.Identity(4); [setattr(p,'matrix_basis',Matrix.Identity(4)) for p in a.pose.bones]
bpy.context.view_layer.update()
main=arm['00']; mats={}
for o in objs:
    mn='skin' if 'Hand' in o['part'] or 'Head' in o['part'] else 'suit'
    m=mats.setdefault(mn,bpy.data.materials.new(mn)); o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.material_index=0
    for i,u in enumerate(o.data.uv_layers): u.name=f'uv{i}'
    if len(o.data.uv_layers)==1: o.data.uv_layers.new(name='uv1')
    for md in o.modifiers:
        if md.type=='ARMATURE': md.object=main
    w=o.matrix_world.copy(); o.parent=main; o.matrix_world=w; o.name=o['part']+'_x'
for o in list(bpy.data.objects):
    if o not in objs and o is not main: bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=out+'/models/aboubi.glb',export_format='GLB',export_animations=False,export_skins=True,export_yup=True,export_texcoords=True,export_normals=True,export_all_influences=False,export_morph=False,export_extras=False)
json.dump(dict(bones=B,parents=[B.index(par[b]) if par[b] else -1 for b in B],clips=clips),open(out+'/poses.json','w'),separators=(',',':'))
print('OK',len(objs),len(B))
