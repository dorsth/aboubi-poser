"""site/poses.json: how Aboubi stands, as the animator of the running game puts him (tools/capture), and where a weapon hangs on each hand. Give it the poses.json of a new capture, or it uses the kept one."""
import json,os,sys
H=os.path.dirname(os.path.abspath(__file__))+'/'; SITE=H+'../site/poses.json'
CAP=json.load(open(sys.argv[1] if len(sys.argv)>1 else H+'game/poses.json'))['poses']; OUT=json.load(open(SITE)); B=OUT['bones']
NAMES=dict(stand='idle'); ARMS=dict(none='armsDown',SingleHanded='gunRight',DoubleSingle='gunDouble',TwoHanded='gunTwo')
def turn(q): return [q[0],-q[1],-q[2],q[3]] # the x axis of Unity points the other way
def mul(a,b):
    x,y,z,w=a;X,Y,Z,W=b;return [w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z]
def bones(p):
    r=[]
    for n in B:
        t,q=p['bones'][n]; t=[-t[0]*100,t[1]*100,t[2]*100]; q=turn(q)
        if n=='Hips': t=[t[0],t[2],-t[1]]; q=mul([-.5**.5,0,0,.5**.5],q) # the skeleton lies on its back in the file
        r.append([round(x,5) for x in t+q])
    return r
by={}
for p in CAP: by.setdefault((p['pose'],p['arms'],p['v']),[]).append(p)
clips={'finger':OUT['clips']['finger']}
for (pose,arms,v),ps in by.items():
    if v: continue
    if arms=='none':
        # moving poses: 20 moments of one round
        near=lambda f: min(ps,key=lambda p: min(abs(p['t']-f),9) if pose=='jump' else abs((p['t']-f+.5)%1-.5))
        clips[NAMES.get(pose,pose)]=[bones(near(i/20)) for i in range(20)] if len(ps)>1 else [bones(ps[0])]
    if pose=='stand' and arms in ARMS: clips[ARMS[arms]]=[bones(ps[0])]
aim=[[v,[bones(ps[0])[B.index(n)][3:] for n in('Torso','Neck','Head')]] for (pose,arms,v),ps in sorted(by.items()) if pose=='stand' and arms=='none']
# SetItemPosition: a weapon copies Wrist_R_Col or Wrist_L_2_Col on the wrist (the public source has another turn for the right one)
HANG=[[[0,.059412,.013761],[-.14042,.62666,.76641,-.01378]],[[.001723,.058393,.002302],[-.086094,-.721074,-.685661,.050084]]]
grips=[[-x,y,z,*turn(q)] for (x,y,z),q in HANG]
json.dump(dict(bones=B,parents=OUT['parents'],clips=clips,aim=aim,grips=grips),open(SITE,'w'),separators=(',',':'))
print(len(clips),'clips',len(aim),'look angles')
