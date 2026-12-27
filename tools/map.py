"""Turns what tools/capture/Map.cs saw in the game into site/maps, with the shapes from the installed game: python map.py <capture folder> <name of the map> <name on the page>. With sky at the end it only takes the sky"""
import json,math,os,re,struct,sys
from array import array
from PIL import Image,ImageChops
from unity import Bundle,objects,mesh
from shapes import index
from pack import pack
IN,MAP,NAME,SKY=sys.argv[1]+'/'+sys.argv[2]+'/',sys.argv[2],sys.argv[3],'sky' in sys.argv[4:]; ID=MAP.lower().replace('_','-'); OUT='../site/maps/'; os.makedirs(OUT,exist_ok=True)
f=lambda s:[float(x) for x in s.split(',')]; lin=lambda c:[round(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4,5) for x in c[:3]]
log=open(IN+'log.txt',encoding='utf8').read().split('\n'); get=lambda k:[l[len(k)+1:].split('|') for l in log if l.startswith(k+' ')]
mats={}; now=None
for l in log:
    if l.startswith('MAT '): now=mats.setdefault(l[4:].split(' | ')[0],{'shader':l.split(' | ')[1].replace('Bakery/Standard','Standard'),'keys':l.split(' | ')[3].split()})
    elif l.startswith('   ') and now is not None and ' = ' in l: k,v=l.strip().split(' = ',1); k=k.split(' ')[0]; v=v.split(' st '); now[k]=v[0].strip(); now[k+'_ST']=f(v[1]) if len(v)>1 else None
def picture(name,size=1024,mask=None,alpha=False):
    o=f'{ID}-{name}.webp'.lower().replace(' ','-'); im=Image.open(IN+f'tex_{name}.png').convert('RGBA')
    if mask: im.putalpha(Image.open(IN+f'tex_{mask}.png').convert('RGB').split()[0].resize(im.size))
    if not(mask or alpha): im=im.convert('RGB')
    im.thumbnail((size,size)); im.save(OUT+o,quality=86,exact=True); return o
def number(m,k,d=0):
    try: return float(m.get(k,d))
    except ValueError: return d
sky=mats[get('SKY')[0][0]] if get('SKY') else {}; sides=['_LeftTex','_RightTex','_UpTex','_DownTex','_FrontTex','_BackTex']
for k in range(6):
    if '_Tex' in sky: im=Image.open(IN+f'sky{k}.jpg').transpose(Image.FLIP_TOP_BOTTOM)
    elif '_FrontTex' in sky: im=Image.open(IN+f'tex_{sky[sides[k]]}.png').convert('RGB'); im.thumbnail((1024,1024))
    else: c=get('FOG')[0]; im=Image.new('RGB',(4,4),tuple(round(255*x) for x in f(c[2])[:3]) if c[0]=='True' else 0) # no sky: the fog, where there is some
    im.save(OUT+f'{ID}-sky{k}.webp',quality=86)
# 4.59 is what Unity doubles a color with
light=[x*4.59479*number(sky,'_Exposure',1) for x in lin(f(sky['_Tint']))] if '_Tint' in sky else [1,1,1]
# one color for the page without the sky pictures: the upper half of the four sides
sides=[Image.open(OUT+f'{ID}-sky{k}.webp').convert('RGB') for k in (0,1,4,5)]; sides=[x.crop((0,0,x.width,x.height//2)).resize((1,1),Image.BOX).getpixel((0,0)) for x in sides]
heaven=dict(sky=[round(x,4) for x in light],turn=number(sky,'_Rotation'),plain='#%02x%02x%02x'%tuple(round(sum(p[c] for p in sides)/4) for c in range(3)))
if SKY: json.dump(dict(name=NAME,**heaven),open(OUT+ID+'.json','w'),separators=(',',':')); sys.exit()
COLOR={'S_Surfaces_00':'_TextureSample0','S_Surfaces_00_NoFog':'_TextureSample0','S_EnviroSurface00':'_BC','S_EnviroSurface01_DoubleSided':'_BC','S_Car_00':'_BC','Standard':'_MainTex','S_MaskedSurface_01':'_MainTex','S_Foliage00':'_Albedo','S_Foliage01_BCA':'_MainTex','S_Foliage01_BCA_DoubleSided':'_MainTex','S_Lava':'_emissive','S_Lava_BC':'_emissive','S_Emissive_Mask_00':'_TextureSample0','S_EmissiveColor':'_TextureSample0','S_Ocean00':'_Normal1','S_FogCard02':'-','S_EnviroSurface01':'_BC','S_Roughness_BC_00':'_BC','S_MaskedSurface_00':'_BC','S_FlickeringLight_00':'_EmissionMap','S_EmissiveBG00':'_TextureSample0','S_TransparentWindows_00':'_BC','S_Windows_00':'_Opacity','S_Triplanar_01':'_SideTex','S_ICE_00':'_BC','Easy Decal/Legacy/Transparent Bumped Specular':'_MainTex','Easy Decal/Legacy/Alpha Edge Bleed':'_MainTex','Easy Decal/Legacy/Transparent Simple':'_MainTex','Easy Decal/Unlit/ED Alpha':'_MainTex'}
LAMP='S_FlickeringLight_00'
left=set()
# the light probes: where, and the light there as one part from everywhere and three directions
spots=[]
for at,sh in get('SPOT'):
    c=f(sh); p=f(at); spots.append(dict(at=[-p[0],p[1],p[2]],sh=[[round(c[k*9+j]-(c[k*9+6] if j==0 else 0),4)*(-1 if j==3 else 1) for k in range(3)] for j in(0,1,2,3)]))
game=Bundle('C:/Program Files (x86)/Steam/steamapps/common/STRAFTAT/STRAFTAT_Data/data.unity3d')
level=[m.group(1).decode() for m in re.finditer(rb'(Assets/[ -~]*?\.unity)',game.read('globalgamemanagers'))].index(next(m.group(1).decode() for m in re.finditer(rb'(Assets/[ -~]*?\.unity)',game.read('globalgamemanagers')) if m.group(1).endswith(b'/'+MAP.encode()+b'.unity')))
shapes={}; seen={}; objects_of=lambda n:seen.get(n) or seen.setdefault(n,objects(game,n))
info={int(l[0]):(l[1],int(l[2]),*l[5:]) for l in get('MESH') if len(l)>5 or int(l[2])}; parts={}; water=None
# the shapes this map draws, from the list that shapes.py made. Its own files come first, then those of the other maps
where=index(); need={info[int(l[1])] for l in get('DRAW') if int(l[1]) in info and l[15]=='MeshRenderer'}; own=f'sharedassets{level}.assets'
if any(len(k)>2 for k in need): # scene.py knows where each one is
    for k in need:
        m=mesh(game,k[2],*objects_of(k[2])[int(k[3])][1:])
        if m: shapes[k]=m[1:]
    need=set(shapes)
if ('Plane',121) in need: # comes with Unity
    P=[(5-x,0,5-z) for z in range(11) for x in range(11)]; shapes['Plane',121]=({0:(P,1),1:([(0,1,0)]*121,1),4:([((5-x)/10,(5-z)/10) for x,_,z in P],1)},[[q for z in range(10) for x in range(10) for q in (z*11+x,z*11+x+11,z*11+x+1,z*11+x+1,z*11+x+11,z*11+x+12)]])
def gather(part,them):
    names={k[0] for k in need-shapes.keys()}
    for n,at,size in them:
        if n in names:
            m=mesh(game,part,at,size)
            if m and (m[0],len(m[1][0][0])) in need: shapes.setdefault((m[0],len(m[1][0][0])),m[1:])
inside=[]
for c,at,size in objects(game,f'level{level}').values():
    if c==43: k,=struct.unpack('<i',game.read(f'level{level}',at,4)); inside.append([game.read(f'level{level}',at+4,k).decode(),at,size])
gather(f'level{level}',inside)
for part in sorted(where,key=lambda n:(n!=own,int(re.sub(r'\D','',n) or 9999))):
    if need<=shapes.keys(): break
    gather(part,where[part])
for name,i,first,ms,m,layer,cast,_,lm,st,_,_,_,mid,_,kind in get('DRAW'):
    i,first,lm,m,st=int(i),int(first),int(lm),f(m),f(st)
    if i not in info or kind!='MeshRenderer': continue # the animals can be added as props
    if 'WaterProDaytime' in ms: water=dict(y=m[7]); continue
    if info[i] not in shapes: print('no shape for',name,info[i]); continue
    a,subs=shapes[info[i]]
    if info[i][0].startswith('Combined Mesh'): st=[1,1,0,0] # Unity has already put these where they belong in the baked light
    spot=None
    if lm<0: mid=f(mid); spot=min([n for n,x in enumerate(spots) if sum(x['sh'][0])>.02] or range(len(spots)),key=lambda n:(spots[n]['at'][0]+mid[0])**2+(spots[n]['at'][1]-mid[1])**2+(spots[n]['at'][2]-mid[2])**2) # what has no baked light is lit by the nearest probe that is not inside a wall
    turned=m[0]*(m[5]*m[10]-m[6]*m[9])-m[1]*(m[4]*m[10]-m[6]*m[8])+m[2]*(m[4]*m[9]-m[5]*m[8])<0
    for k,mat in enumerate(ms.split('~')):
        if first+k>=len(subs) or mat not in mats: continue
        if mats[mat]['shader']=='Standard' and {'_ALPHABLEND_ON','_ALPHAPREMULTIPLY_ON'}&set(mats[mat]['keys']) and f(mats[mat]['_Color'])[3]<.02: continue # cannot be seen
        if mats[mat]['shader'] not in COLOR: left.add((name,mat,mats[mat]['shader'])); continue
        uv0=a.get(4) or ([(0,0)]*len(a[0][0]),1); uv1=a.get(5) or uv0; s=mats[mat].get(COLOR[mats[mat]['shader']]+'_ST') or [1,1,0,0]; s=[1,1,0,0] if mats[mat]['shader']=='S_Ocean00' else [number(mats[mat],'_tilingdirt',1)]*2+[0,0] if mats[mat]['shader']=='S_EmissiveColor' else [number(mats[mat],'_Float0',1) or 1]*2+[0,0] if mats[mat]['shader']==LAMP else s; q=parts.setdefault((mat,lm,spot),dict(v=array('f'),i=array('I'),at={}))
        for t in range(0,len(subs[first+k]),3):
            for x in (subs[first+k][t:t+3] if turned else reversed(subs[first+k][t:t+3])): # x is mirrored, so the corners go round the other way
                key=(i,x,tuple(st),tuple(m)); j=q['at'].get(key)
                if j is None:
                    j=q['at'][key]=len(q['at']); p=a[0][0][x]; n=a[1][0][x] if 1 in a else (0,1,0); u=uv0[0][x]; w=uv1[0][x]
                    P=[sum(m[r*4+c]*p[c] for c in range(3))+m[r*4+3] for r in range(3)]; N=[sum(m[r*4+c]*n[c] for c in range(3)) for r in range(3)]; l=math.sqrt(sum(c*c for c in N)) or 1
                    q['v'].extend([-P[0],P[1],P[2],-N[0]/l,N[1]/l,N[2]/l,u[0]*s[0]+s[2],1-(u[1]*s[1]+s[3]),w[0]*st[0]+st[2],1-(w[1]*st[1]+st[3])])
                q['i'].append(j)
out=[]; blob=b''; top=1
for (mat,lm,spot),q in parts.items():
    m=mats[mat]; kind=m['shader']; t=m.get(COLOR[kind],'-'); d=dict(v=[len(blob)//4,len(q['v'])//10]); blob+=q['v'].tobytes(); d['i']=[len(blob)//4,len(q['i'])]; blob+=q['i'].tobytes()
    if kind=='S_EmissiveColor': # the dirt on the glow is taken as one middle value
        small=lambda n:Image.open(IN+f'tex_{n}.png').convert('RGB').resize((64,64)).tobytes(); own=[sum(lin([x/255]*3)[0] for x in small(t)[c::3])/4096 for c in range(3)]
        dirt=sum(min(1,max(0,lin([x/255]*3)[0]**number(m,'_Power')+number(m,'_NoiseValue'))) for x in small(m['_DirtTex'])[::3])/4096; d['map']=picture(t,256); d['emit']=[round(x*number(m,'_EmissiveBoost')*dirt*y,4) for x,y in zip(lin(f(m['_Color0'])),own)]
    elif kind=='S_FogCard02': d['color']=[0,0,0]; d['emit']=lin(f(m['_Color0'])); d['both']=1; d['flat']=1
    elif kind=='S_Ocean00': d['sea']=dict(size=[number(m,'_Tiling1'),number(m,'_Tiling2')],alpha=min(1,number(m,'_OpacityMult'))); d['map']=picture(t); d['color']=lin(f(m['_Color']))
    elif kind=='S_Emissive_Mask_00':
        o=f'{ID}-{t}-glow.webp'.lower(); im=Image.open(IN+f'tex_{t}.png').convert('RGB').split()[0]; im.thumbnail((512,512)); im.point([round(255*min(1,(lin([x/255]*3)[0]**number(m,'_Power')))**(1/2.2)) for x in range(256)]).convert('RGB').save(OUT+o,quality=86); d['map']=o; d['color']=[0,0,0]; d['glow']=number(m,'_EmissiveBoost')
    elif kind==LAMP: # the picture of the lamp and the dirt over it become one
        size=lambda n:Image.open(IN+f'tex_{n}.png').convert('RGB'); dirt=size(m['_DirtTex']); dirt.thumbnail((1024,1024)); k=max(1,round((number(m,'_tilingdirt',1) or 1)/(number(m,'_Float0',1) or 1))) if t!='-' else 1
        own=Image.new('RGB',dirt.size,(255,255,255)) if t=='-' else size(t).resize((max(1,dirt.width//k),max(1,dirt.height//k)))
        if k>1: tile=own; own=Image.new('RGB',dirt.size); [own.paste(tile,(x,y)) for x in range(0,own.width,tile.width) for y in range(0,own.height,tile.height)]
        c=lin(f(m['_Color0'])); tint=lin(f(m['_Tint'])) if '_USETINT_ON' in m['keys'] else [1,1,1]; top_=max(max(a*b for a,b in zip(c,tint)),1e-5); bands=[]
        for D,O,a,b in zip(dirt.split(),own.split(),c,tint):
            D=D.point([round(255*min(1,max(0,lin([x/255]*3)[0]**number(m,'_Power')+number(m,'_NoiseValue')))**(1/2.2)) for x in range(256)]); w=(a*b/top_)**(1/2.2); bands.append(ImageChops.multiply(D,O).point([round(x*w) for x in range(256)]))
        o=f'{ID}-{mat}-lamp.webp'.lower().replace(' ','-'); Image.merge('RGB',bands).save(OUT+o,quality=86); d['map']=o; d['color']=[0,0,0]; d['glow']=round(number(m,'_EmissiveBoost')*top_,4)
    elif kind=='S_EmissiveBG00': # the glitter over the city as one middle value
        g=Image.open(IN+f"tex_{m['_TextureSample1']}.png").convert('RGB').resize((64,64)).tobytes(); d['map']=picture(t,2048); d['color']=[0,0,0]; d['glow']=round(sum(lin([x/255]*3)[0] for x in g)/len(g)*number(m,'_GlitterStrength'),4)
    elif kind in('S_Triplanar_01','S_ICE_00'):
        ice=kind=='S_ICE_00'; d['tri']=[picture(m[k]) for k in (['_BC']*3 if ice else ['_TopTex','_SideTex','_BottomTex'])]; d['tile']=[number(m,'_BCTiling',1)/10 if ice else number(m,'_Tiling',1),1 if ice else number(m,'_Falloff',1)]
    elif kind=='S_Windows_00': # glass: one color, and the picture says how much of it there is
        a=Image.open(IN+f'tex_{t}.png').convert('RGB').split()[0]; a.thumbnail((1024,1024)); inv='_INVERTOPACITY_ON' in m['keys']; a=a.point([round(min(1,(1-x/255 if inv else x/255)*number(m,'_OpacityMult'))*255) for x in range(256)]); im=Image.new('RGB',a.size,(255,255,255)); im.putalpha(a)
        o=f'{ID}-{mat}-glass.webp'.lower().replace(' ','-'); im.save(OUT+o,quality=86,exact=True); d['map']=o; d['color']=lin(f(m['_Color'])); d['soft']=1; d['both']=1
    elif kind=='S_TransparentWindows_00': d['map']=picture(t,mask=m['_Opacity']); d['soft']=1; d['both']=1
    elif kind.startswith('Easy Decal'): d['map']=picture(t,alpha=True); d['soft']=1; d['color']=lin(f(m['_Color'])) if '_Color' in m else [1,1,1]
    elif kind=='Standard' and {'_ALPHABLEND_ON','_ALPHAPREMULTIPLY_ON'}&set(m['keys']): # see-through: how much is in the color and in the picture
        a=f(m['_Color'])[3]; im=Image.new('RGBA',(4,4),(255,255,255,255)) if t=='-' else Image.open(IN+f'tex_{t}.png').convert('RGBA'); im.thumbnail((1024,1024)); im.putalpha(im.split()[3].point([round(x*a) for x in range(256)]))
        o=f'{ID}-{mat}-clear.webp'.lower().replace(' ','-'); im.save(OUT+o,quality=86,exact=True); d['map']=o; d['soft']=1; d['both']=1
    elif t!='-':
        if kind=='S_Foliage00': d['map']=picture(t,mask=m['_OpacityMask'])
        elif 'BCA' in kind or {'_RGBA_ON','_ALPHATEST_ON'}&set(m['keys']): d['map']=picture(t,alpha=True)
        elif 'MaskedSurface' in kind: d['map']=picture(t,mask=m['_O'])
        else: d['map']=picture(t)
        if 'Foliage' in kind or 'Masked' in kind or '_ALPHATEST_ON' in m['keys']: d['cut']=number(m,'_Cutoff',.5)
    if kind=='Standard':
        d['color']=lin(f(m['_Color']))
        if '_EMISSION' in m['keys'] and m.get('_EmissionMap','-')=='-': d['emit']=[round(x,4) for x in lin(f(m['_EmissionColor']))]
    if kind.startswith('S_Lava'): d['color']=[number(m,'_boost')*x for x in lin(f(m['_Color0']))]; d['glow']=1 if kind=='S_Lava' else 0
    if 'DoubleSided' in kind or kind in('S_MaskedSurface_00','S_MaskedSurface_01','S_Car_00','S_EnviroSurface01'): d['both']=1
    if lm>=0: d['light']=lm
    if spot is not None: d['sh']=spots[spot]['sh']
    out.append(d)
for x in sorted(left): print('left out:',*x)
open(OUT+ID+'.pack','wb').write(pack(blob,out)); size={int(r[0].split('|')[0]):r for r in get('LIGHTMAP')}
lights={}
for lm in {d['light'] for d in out if 'light' in d}:
    if os.path.exists(IN+f'light{lm}.png'): r=float(open(IN+f'light{lm}.txt').read()); im=Image.open(IN+f'light{lm}.png').convert('RGB') # from lights.mjs
    else:
        w=int(size[lm][1].split(' ')[1].split('x')[0]); h=array('H',open(IN+f'light{lm}.half','rb').read()); v=struct.unpack(f'<{len(h)}e',h.tobytes()); r=max(v[::4]+v[1::4]+v[2::4]); b=bytearray(w*w*3)
        for c in range(3): b[c::3]=bytes(round(255*math.sqrt(max(0,x)/r)) for x in v[c::4])
        im=Image.frombytes('RGB',(w,w),bytes(b)).transpose(Image.FLIP_TOP_BOTTOM); im.thumbnail((2048,2048))
    lights[lm]=[f'{ID}-light{lm}.webp',round(r,4)]; im.save(OUT+lights[lm][0],quality=90)
fog=get('FOG')[0]; sun=([l for l in get('LIGHT') if l[1]=='Directional']+[['','','','0,-1,0','0,0,0,1','0']])[0]; d=f(sun[3])
if water: 
    b=Image.open(IN+'tex_WaterBump.png').convert('RGBA').split(); Image.merge('RGB',(b[3],b[1],b[1].point(lambda _:255))).save(OUT+ID+'-water.webp',quality=92); Image.open(IN+'tex_WaterFresnel.png').convert('RGBA').split()[3].resize((256,1)).convert('RGB').save(OUT+ID+'-fresnel.webp',lossless=True)
    water.update(bump=ID+'-water.webp',fresnel=ID+'-fresnel.webp',scale=number(mats['WaterProDaytime'],'_WaveScale'),reflect=number(mats['WaterProDaytime'],'_ReflDistort'),under=lin(f(mats['WaterProDaytime']['_RefrColor'])))
json.dump(dict(name=NAME,pack=1,parts=out,lights=lights,**heaven,fog=[*lin(f(fog[2])),float(fog[3])*(-1 if fog[1]=='ExponentialSquared' else 1) if fog[0]=='True' else 0],sun=dict(dir=[d[0],-d[1],-d[2]],color=[round(x*float(sun[5]),4) for x in lin(f(sun[4]))]),water=water,spots=spots),open(OUT+ID+'.json','w'),separators=(',',':'))
print(len(out),'parts',len(blob)//1024,'KB',sum(d['i'][1] for d in out)//3,'triangles')
