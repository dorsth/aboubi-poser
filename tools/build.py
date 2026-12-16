"""Makes site/ from the public source: python build.py [models]. Needs Blender 5.3 and Pillow. Without "models" only data, pictures and effects are made."""
import sys,subprocess,json,hashlib
from PIL import Image
from unity import *
from vfx import systems,num
from lists import everything,slug
BLENDER="C:/Program Files/Blender Foundation/Blender 5.3/blender.exe"
SITE=HERE+'../site/'

def picture(src,key,size,folder='tex',q=90):
    n=slug(os.path.basename(src).rsplit('.',1)[0])+'-'+hashlib.md5(key.encode()).hexdigest()[:4]+'.webp'
    if not os.path.exists(SITE+folder+'/'+n):
        os.makedirs(SITE+folder,exist_ok=True); im=Image.open(src)
        if im.mode.startswith('I;16'): im=im.point(lambda x:x/256).convert('L')
        im=im.convert('RGBA' if im.mode in('RGBA','LA','P') else 'RGB')
        if max(im.size)>size: im.thumbnail((size,size),Image.LANCZOS)
        im.save(SITE+folder+'/'+n,quality=q,method=5,exact=True)
    return n
def texture(p):
    if not p or p.startswith('missing') or not os.path.exists(A+p): return None
    m=re.search(r'maxTextureSize: (\d+)',open(A+p+'.meta',encoding='utf8').read()); return picture(A+p,p,min(2048,int(m[1]) if m else 2048))
def srgb(p):
    m=re.search(r'sRGBTexture: (\d)',open(A+p+'.meta',encoding='utf8').read()); return not m or m[1]=='1'
def lin(c): return [((x/12.92) if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c[:3]]
def material(p):
    """The numbers the game's shader would use for this material."""
    m=mat(p); s=m['shader']; f=m['f']; t=m['tex']; kw=m['kw']; r={}; C=m['c']
    tx=lambda k: texture(t[k][0]) if k in t else None
    col=lambda k,d=(1,1,1): lin(C.get(k,d))
    def main(k,**o):
        if k in t: r['map']=tx(k); r['st']=t[k][1]+t[k][2]
        r.update(o)
    def plain(metal='_Metallic',smooth='_Smoothness'): r['metal']=f.get(metal,0); r['smooth']=min(1,f.get(smooth,0))
    if 'S_WeaponOutline' in s:
        main('_BC',cull=1); plain()
        if '_USEAO_ON' in kw and '_AO' in t: r['ao']=tx('_AO'); r['aoPow']=f.get('_AO_Power',1); r['aoLin']=not srgb(t['_AO'][0])
        if '_USETINT_ON' in kw: r['color']=col('_Tint')
        if '_USENORMAL_ON' in kw: r['normal']=tx('_Normal')
        if '_USEMETALLIC_ON' in kw or '_USESMOOTHNESS_ON' in kw: r['ms']=tx('_MS'); r['msLin']='_MS' in t and not srgb(t['_MS'][0]); r['msUse']=['_USEMETALLIC_ON' in kw,'_USESMOOTHNESS_ON' in kw]
        if 'Special' in s: r['lines']=[f['_lines1_number']*f['_wavelength'],f['_Float1'],f['_specialPower']]; r['emit']=[x*f['_emissiveBoost'] for x in col('_special')]
        if 'Emissive' in s: r['emitMap']=tx('_Emissive'); r['emit']=[0,.5*f['_EmissiveBoost'],0]; r['emitU']=1
    elif 'S_Hats_00' in s: main('_BC'if'_BC'in t else'_MainTex'); plain()
    elif 'MULTISUITS' in s:
        main('_BC'if'_BC'in t else'_MainTex',uv=1); plain(); r['glow']=f.get('_AmissiveBoostSuit',0) if 'NEON' in s else 0
        if 'NEON' in s: r['flick']=[x*f.get('_EmissiveBoost1',0) for x in col('_EmissiveColor1',[0,0,0])]
        if '_normal' in t: r['normal']=tx('_normal')
    elif 'S_StunnedAboubi' in s: main('_BC'if'_BC'in t else'_MainTex',metal=0,smooth=0)
    elif 'S_MaskedSurface' in s: main('_MainTex',metal=0,smooth=0,cut=f['_Cutoff'],cutMap=tx('_O'))
    elif 'S_Surfaces_00' in s: main('_TextureSample0',cull=1); plain('_Smoothness','_Metallic')   # the game swaps these two itself
    elif 'S_EnviroSurface' in s: main('_BC',cull=1); plain()
    elif 'S_FlickeringLight' in s or 'S_EmissiveColor' in s:
        k='_EmissionMap' if 'Flick' in s else '_TextureSample0'; main(k,cull=1,metal=0,smooth=0); r['st']=[f['_tilingdirt']]*2+[0,0]
        if '_USETINT_ON' in kw: r['color']=col('_Tint')
        r['emit']=[x*f['_EmissiveBoost']*(.55 if '_FLICKER_ON' in kw else 1) for x in col('_Color0')]; r['dirt']=[f['_Float0'],f['_Power'],f['_NoiseValue']]; r['emitMap']=tx('_DirtTex')
    elif 'S_Emissive00' in s: r.update(cull=1,color=[0,0,0],metal=0,smooth=f.get('_Smoothness',0),emit=[f['_EmissiveBoost']]*3,emitMap=tx('_TextureSample0'))
    elif 'S_Emissive_Mask' in s: r.update(cull=1,color=[0,0,0],metal=0,smooth=0,emit=[x*f['_EmissiveBoost'] for x in col('_LightColor')],emitMap=tx('_TextureSample0'))
    elif 'S_Windows' in s: r.update(color=col('_Color'),metal=0,smooth=min(1,f['_Smoothness']*.5+f['_AddSmoothness']),alpha=1,cutMap=tx('_Opacity'),fade=f['_OpacityMult'])
    elif 'Liquid' in s: r.update(color=col('_SideColour'),metal=0,smooth=.5)
    elif s in('builtin211','builtin10752'): main('_MainTex',unlit=1,cull=1,color=col('_Color') if s=='builtin211' else [1,1,1])
    else:
        main('_MainTex',cull=1,color=col('_Color')); plain(smooth='_Glossiness'); mode=f.get('_Mode',0)
        if mode==1: r['cut']=f.get('_Cutoff',.5)
        if mode>1: r['alpha']=C.get('_Color',[1,1,1,1])[3]; r['premul']=int(mode==3)
        if '_METALLICGLOSSMAP' in kw: r['ms']=tx('_MetallicGlossMap'); r['msLin']=not srgb(t['_MetallicGlossMap'][0]); r['msUse']=[True,True]; r['msScale']=f.get('_GlossMapScale',1)
        elif '_SMOOTHNESS_TEXTURE_ALBEDO_CHANNEL_A' in kw: r['ms']=r['map']; r['msLin']=False; r['msUse']=[False,True]; r['msScale']=f.get('_GlossMapScale',1)
        if '_BumpMap' in t and '_NORMALMAP' in kw: r['normal']=tx('_BumpMap')
        if '_EMISSION' in kw: r['emit']=col('_EmissionColor',[0,0,0]); r['emitMap']=tx('_EmissionMap')
    r['shader']=os.path.basename(s); return r

# ---- shots and smoke
GAME={'DustParticles':('DustParticles',0,[2,2,2,2]),'WFX_M_ExplosiveSmoke':('WFX_T_SmokeLoopAlpha',0,[1,1,1,1]),'ParticleAfterburner':('DefaultParticle',1,[2,2,2,2]),'ParticleSmokeMobile':('ParticleCloudWhite',1,[1,1,1,1]),'ParticleFirecloud 1':('ParticleFirecloud',1,[.837,.837,.837,1.357])}
def fxmat(p):
    """How an effect is painted: picture, mix (0 over, 1 added) and strength. "a" says which way the shader uses the picture."""
    n=os.path.basename(p)[:-4]
    if n in GAME: f,add,tint=GAME[n]; return dict(map=picture(HERE+'game/tex/'+f+'.png',f,512),add=add,tint=tint,a='dark' if 'Smoke' in n and 'WFX' in n else 'tex')
    front=0; m=mat(p); t=m['tex']; f=m['f']; s=os.path.basename(m['shader']); b=f.get('_EmissiveBoost',1)
    if 'S_ParticleAdditive' in s: b=f['_EmisiveBoost']; k='_Opacity'; a='flat'; add=1
    elif 'S_Particle_Trail' in s: b=f.get('_EmissiveBoost',1); k=None; a='fade'; add=0; front=1
    elif 'depthfade' in s: b=1; k='_TextureSample0'; a='flat'; add=0
    else: k='_Emissive'; a={'S_Particle_00.shader':'flat','S_Particle_03.shader':'fade','S_Particle_04.shader':'color'}[s]; add=0
    return dict(map=texture(t[k][0]) if k in t else None,add=add,tint=[b,b,b,1],a=a,**({'front':1} if front else {}))
def mirror(w): return [[-w[i][j] if (i==0)!=(j==0) else w[i][j] for j in range(4)] for i in range(4)]
def spots(p):
    n,_=flat(p); r={}
    def world(g): q=n[g]; top=q.parent not in n; m=trs([0,0,0] if top else q.T,[0,0,0,1] if top else q.R,held(p,q) if top else q.S); return m if top else mul(world(q.parent),m)
    for g,q in n.items():
        for k in('ShootPointObject','FlashPointObject'):
            if any(k in x for x in q.scripts): r.setdefault(k,mirror(world(g)))
        if 'VFX_Fumet' in q.name: r['smoke']=mirror(world(g))
    # lamps that are part of a weapon, like the green one in the hand canon
    r['glow']=[dict(at=[row[3] for row in mirror(world(ref(b,'m_GameObject')[0]))[:3]],color=num(re.search(r'm_Color: (.*)',b)[1])[:3],power=float(fld(b,'m_Intensity')),range=float(fld(b,'m_Range'))) for i,(c,b,s) in load(p).items() if c==108 and fld(b,'m_Type')=='2' and ref(b,'m_GameObject')[0] in n]
    return r
SPARKS=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/game/sparks.json'))
class Shots:
    def __init__(s): s.flash={};s.mats={};s.meshes={}
    def use(s,p):
        if p and p not in s.mats: s.mats[p]=fxmat(p)
        return p
    def line(s,p):
        for c,b,_ in load(p).values():
            if c==120: w=float(re.search(r'widthMultiplier: (.*)',b)[1])*float(re.search(r'widthCurve:[\s\S]*?value: (.*)',b)[1]); m=G[re.search(r'm_Materials:\n  - \{fileID: \d+, guid: (\w+)',b)[1]]
            if c==114: v=float(re.search(r'\n  speed: (.*)',b)[1]); k=[float(x) for x in re.search(r'  color: \{r: (.*), g: (.*), b: (.*), a: (.*)\}',b).groups()]
        return dict(width=w,mat=s.use(m),color=k,fade=v) # Unity takes the color of a line as it is, without turning it linear
    def effect(s,p):
        n=os.path.basename(p)[:-7]
        if n not in s.flash:
            s.flash[n]=[]
            for e in systems(p):
                e['mats']=[s.use(x) for x in e['mats'] if x] if 'size' in e and e['mats'] and e['mats'][0] else []
                if not e['mats'] and 'lamp' not in e: continue
                e['m']=mirror(e['m']); e.pop('others'); w=SPARKS.get(n+'/'+e['name']) # paths of sparks, recorded in the game by tools/capture
                if w: e['paths']=[t[1:] for t in w]; e.pop('noise')
                q=e.get('mesh')
                if q and e['mode']==4:
                    if q[0]=='missing' and q[2]==10206: e['mesh']='cylinder'
                    elif q[0]=='': e['mesh']=q[1]
                    else: k='fx-'+slug(os.path.basename(q[0])[:-4]); s.meshes[k]=dict(id=k,parts=[dict(name='fx',fbx=q[0],mesh=q[1],unit=q[2],m=trs([0,0,0],[0,0,0,1],[1,1,1]),mats=['fx'])]); e['mesh']=k
                else: e.pop('mesh',None)
                s.flash[n].append(e)
        return n
    def weapon(s,p):
        for c,b,_ in load(p).values():
            if c!=114 or 'bulletTrailLocal:' not in b: continue
            tr=G.get(ref(b,'bulletTrailLocal')[1]); fl=G.get(ref(b,'muzzleFlash')[1])
            if not tr: return None
            q=spots(p); num=lambda k,d: float(fld(b,k) or d)
            one=s.line(tr); a=q.get('ShootPointObject')
            return dict(trail=one,pellets=int(num('bulletAmount',1)) if 'bulletAmount: ' in b else 1,spread=num('spread',0),start=a,light=num('lightIntensity',0),flash=s.effect(fl) if fl and os.path.exists(A+fl) else None,at=q.get('FlashPointObject') or a)

def main():
    items,suits=everything(); data=dict(items=[],suits=[],mats={}); spec=[]; S=Shots()
    def use(p):
        if p and p not in data['mats'] and os.path.exists(A+p): data['mats'][p]=material(p)
    for it in items:
        ps,miss=parts(it['prefab'])
        for m in miss: print('missing',it['id'],m)
        for q in ps:
            for m in q['mats']: use(m)
        spec.append(dict(id=it['id'],parts=ps)); e={k:it[k] for k in('id','kind','name','both') if k in it}
        if it.get('icon'): e['icon']=picture(A+it['icon'],it['icon'],160,'icons',88)
        if it['kind']=='weapon':
            # the game has no pictures of its weapons: these were drawn once with site/engine.js
            if os.path.exists(SITE+'icons/'+it['id']+'.webp'): e['icon']=it['id']+'.webp'
            x=S.weapon(it['prefab'])
            if x: e['shot']=x
            glow=spots(it['prefab'])['glow']
            if glow: e['glow']=glow
        if it['kind']=='smoke' and 'smoke' in spots(it['prefab']): e['smoke']=spots(it['prefab'])['smoke']; e['puff']=S.effect('Character/Cosmetics/Hats/Prefabs/Ciggies/VFX_Fumet_Pipe.prefab')
        data['items'].append(e)
    for x in suits: use(x['mat']); data['suits'].append(dict(id=x['id'],name=x['name'],mat=x['mat'],icon=picture(A+x['icon'],x['icon'],160,'icons',88)))
    use('Character/Aboubi/Materials/M_Aboubi_Face_00.mat')
    # things to put next to him: the pig as tools/blood.py took it from the game, and the barrel with two of its dents
    PIG='Character/NPCs/Cochin/M_Cochin_00.mat'; BARREL='Materials/Surfaces/Metal/M_Barrel_00.mat'; use(PIG); use(BARREL)
    data['props']=[dict(id=i,name=n) for i,n in(('pig','Pig'),('pig-sniff','Sniffing pig'),('pig-angry','Angry pig'),('barrel','Barrel'),('barrel-2','Dented barrel'),('barrel-5','Crushed barrel'))]
    spec+=[dict(id='barrel'+(f'-{k}' if k else ''),parts=[dict(name='barrel',fbx='Environment/Props/SM_Barrel_00.fbx',mesh=f'SM_Barrel_00.00{k}',unit=.01,m=trs([0,0,0],[0,0,0,1],[1,1,1]),mats=[BARREL])]) for k in(0,2,5)]
    packs=[dict(id=i,name=n,icon=f'blood-{i}.webp',**({'head':1} if 'ead' in n else {})) for i,n in(('shot-small','Shot'),('shot-big','Big shot'),('sword','Slash'),('head-medium','Headshot'),('bayshore','Huge headshot'))]
    data['mats'].update({'gib-meat':dict(map='gib-meat.webp',color=lin([1,.03676,.03676]),metal=0,smooth=0,ms='gib-meat.webp',msUse=[True,False],normal='gib-meat-n.webp',emit=[.15,0,0],cull=1),'gib-bone':dict(map='gib-bone.webp',color=[1,1,1],metal=0,smooth=.294,normal='gib-bone-n.webp',emit=[.15,.05276,0],cull=1)})
    # pictures from store packs stay out of the public files. The page leaves out what needs them when packs.json is missing
    for k,v in S.mats.items():
        if k.startswith(('VFX/WarFX','Plugins/VolumetricLightBeam','Gameplay/Standard Assets')) and v.get('map') and not v['map'].startswith('defaultparticle'): v['pack']=1
    json.dump(dict(blood=packs),open(SITE+'packs.json','w'),separators=(',',':'))
    data.update(flash=S.flash,fx=S.mats); spec+=S.meshes.values()
    json.dump(spec,open(CACHE+'spec.json','w')); json.dump(data,open(SITE+'data.json','w',encoding='utf8'),separators=(',',':'),ensure_ascii=False)
    print(len(data['items']),'items',len(data['suits']),'outfits',len(data['mats']),'materials',sum('shot' in x for x in data['items']),'shoot')
    if 'models' in sys.argv:
        r=subprocess.run([BLENDER,'-b','-P',HERE+'build_items.py','--',CACHE+'spec.json',A,SITE+'models'],capture_output=True,text=True,encoding='utf8',errors='replace')
        print('\n'.join(l for l in (r.stdout+r.stderr).splitlines() if 'Error' in l or 'File "' in l or l.startswith('DONE')))
main()
