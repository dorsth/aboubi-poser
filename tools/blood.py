"""Turns what capture/Blood.cs wrote into files for the page: python blood.py <folder of the capture>. Run it before build.py."""
import sys,json,math,struct,glob,os
from array import array
from PIL import Image,ImageFilter,ImageChops
from unity import HERE,euler
IN=sys.argv[1].replace('\\','/')+'/'; SITE=HERE+'../site/'
# what the game puts on a body: [effect, ring around it]. A shot in the head also gets the ring
KINDS={'shot-small':('VFX_Blood_Burst_Directional_M',None),'shot-big':('VFX_Blood_Burst_Directional_L',None),'sword':('VFX_StyleBlood_Slice_Omni_L',None),'head-medium':('VFX_StyleGore_Explosion_Omni_M','M'),'bayshore':('VFX_StyleGore_Explosion_Omni_XXL','XXL')}

def glb(src,out,mat):
    """An .obj in Unity's space to a .glb, x mirrored."""
    v,t,n,f=[],[],[],[]
    for l in open(src):
        k,*x=l.split()
        if k=='f': a,b,c=[int(y.split('/')[0])-1 for y in x]; f+=[a,c,b]
        else: {'v':v,'vt':t,'vn':n}[k].append([float(y) for y in x])
    v=[[-x,y,z] for x,y,z in v]; n=[[-x,y,z] for x,y,z in n]; t=[[x,1-y] for x,y in t]
    parts=[array('f',sum(x,[])).tobytes() for x in(v,n,t)]+[array('I',f).tobytes()]; off=[sum(len(p) for p in parts[:i]) for i in range(5)]
    j=json.dumps(dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],materials=[dict(name=mat)],meshes=[dict(primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,TEXCOORD_0=2),indices=3,material=0)])],buffers=[dict(byteLength=off[-1])],
        bufferViews=[dict(buffer=0,byteOffset=off[i],byteLength=len(p)) for i,p in enumerate(parts)],accessors=[dict(bufferView=0,componentType=5126,count=len(v),type='VEC3',min=[min(x) for x in zip(*v)],max=[max(x) for x in zip(*v)]),dict(bufferView=1,componentType=5126,count=len(n),type='VEC3'),dict(bufferView=2,componentType=5126,count=len(t),type='VEC2'),dict(bufferView=3,componentType=5125,count=len(f),type='SCALAR')])).encode()
    j+=b' '*(-len(j)%4); body=b''.join(parts); open(SITE+'models/'+out+'.glb','wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(body))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(body),0x004E4942)+body)

def spread(im):
    """Gives see-through pixels the color next to them, so no dark edge shows."""
    A=im.getchannel('A'); out=im.convert('RGB'); hole=A.point(lambda x:255*(x<6)); pre=im.convert('RGBa')
    for r in(2,6):
        b=pre.filter(ImageFilter.BoxBlur(r)).convert('RGBA'); ok=ImageChops.darker(hole,b.getchannel('A').point(lambda x:255*(x>0))); out.paste(b.convert('RGB'),mask=ok); hole=ImageChops.subtract(hole,ok)
    out.putalpha(A); return out
def turn(r,top):
    """A particle with a shape is turned with its system; mirrored."""
    (x,y,z,w),(a,b,c,d)=euler(*r),top; return [d*x+a*w+b*z-c*y,-(d*y-a*z+b*w+c*x),-(d*z+a*y-b*x+c*w),d*w-a*x-b*y-c*z]
R=lambda q: [round(x,4) for x in q]

if __name__=='__main__':
    os.makedirs(SITE+'blood',exist_ok=True); D=json.load(open(IN+'blood.json'))
    for kind,(fx,ring) in KINDS.items():
        out=[]
        for i,fr in enumerate(D[fx]):
            sheets=[];sys_=[];chunks=[]
            for n,e in fr.items():
                P=[dict(p=p[:3],v=p[3:6],s=p[6:9],r=p[9:]) for p in e['p']]
                if n in('Gibs','Chunks'): chunks+=[[int(n=='Chunks')]+R([-q['p'][0],*q['p'][1:]]+turn(q['r'],e['rot'])+q['s']) for q in P]; continue
                im=Image.open(IN+f'{fx}_{i}_{n.replace(" ","")}.png')
                if not im.getchannel('A').getbbox(): continue
                T=e['tile']
                if T==800: T=400; im=im.convert('RGBa').resize((im.width//2,im.height//2),Image.BOX).convert('RGBA')
                y=sum(s.height for s in sheets); sheets.append(im); Q=[]
                for k,q in enumerate(P):
                    c=[k%e['cols']*T,y+k//e['cols']*T,T]; x=[-q['p'][0],*q['p'][1:]]; v=[-q['v'][0],*q['v'][1:]]; L=math.hypot(*v) or 1
                    if e['mode']=='Stretch': # a strip along its flight; the pivot of these effects shifts it along
                        l=q['s'][1]; m=(2*e['pivot'][1]-.5)*l; Q.append([0]+R([x[j]+v[j]/L*(m+l/2) for j in range(3)]+[x[j]+v[j]/L*(m-l/2) for j in range(3)]+[q['s'][0]])+c)
                    elif e['mode']=='Billboard': Q.append([1]+R(x+[q['s'][0],math.radians(q['r'][2]),e['pivot'][2]*q['s'][0]])+c)
                    else: Q.append([2]+R(x+turn(q['r'],e['rot'])+q['s'])+c)
                sys_.append(dict(fudge=e['fudge'],q=Q))
            W=max([s.width for s in sheets],default=0); H=sum(s.height for s in sheets); f=dict(w=W,h=H,sys=sys_,chunks=chunks)
            if sheets:
                page=Image.new('RGBA',(W,H)); y=0
                for s in sheets: page.paste(s,(0,y)); y+=s.height
                spread(page).save(SITE+f'blood/{kind}-{i}.webp',quality=86,method=5,exact=True)
            rf=ring and D['VFX_Blood_RondRouge_00_'+ring]; r=rf and i<len(rf) and rf[i].get('VFX_Blood_RondRouge_00_'+ring)
            if r: f['ring']=r['check'][0]; Image.open(IN+f'VFX_Blood_RondRouge_00_{ring}_{i}_VFX_Blood_RondRouge_00_{ring}_through.png').convert('RGB').save(SITE+f'blood/ring-{ring}-{i}.webp',lossless=True); f['ringMap']=f'ring-{ring}-{i}'
            out.append(f)
        json.dump(out,open(SITE+f'blood/{kind}.json','w'),separators=(',',':'))
        im=Image.open(IN+f'see_{fx}_5a.jpg'); w=720 if kind=='bayshore' else 300 if kind=='shot-small' else 460; im.crop((360-w//2,360-w//2,360+w//2,360+w//2)).resize((160,160),Image.LANCZOS).save(SITE+f'icons/blood-{kind}.webp',quality=88)
    glb(IN+'mesh_SM_GibChunk_02.obj','gib-meat','gib-meat'); glb(IN+'mesh_SM_GibChunk_Skull.obj','gib-bone','gib-bone'); glb(IN+'mesh_curved_doubleSided_plane.obj','blood-slice','fx')
    for n,m in dict(pig='Idle0',sniff='SniffGround5',angry='Rage5').items(): glb(IN+f'mesh_pig_{m}.obj','pig' if n=='pig' else 'pig-'+n,'Character/NPCs/Cochin/M_Cochin_00.mat')
    for n,o in(('T_CellString_Noise_H','gib-meat'),('T_GibSkull_Diff','gib-bone')): Image.open(IN+f'tex_{n}.png').convert('RGB').save(SITE+f'tex/{o}.webp',quality=90)
    for n,o in(('T_CellString_Noise_N','gib-meat-n'),('T_Gib_Red_N','gib-bone-n')): # Unity keeps x of a normal map in the alpha channel
        im=Image.open(IN+f'tex_{n}.png').convert('RGBA').resize((512,512)); o2=Image.new('RGB',im.size); o2.putdata([(p[3],p[1],round(127.5+127.5*math.sqrt(max(0,1-(p[3]/127.5-1)**2-(p[1]/127.5-1)**2)))) for p in im.getdata()]); o2.save(SITE+f'tex/{o}.webp',quality=92)
    print('blood',sum(os.path.getsize(f) for f in glob.glob(SITE+'blood/*'))//1024,'KB')
