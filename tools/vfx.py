"""Reads the game's particle effects into the few numbers the page needs."""
from unity import *
def tree(b):
    root={};st=[(-1,root,0)]
    for l in b.splitlines()[2:]:
        if not l.strip(): continue
        n=len(l)-len(l.lstrip()); k=l.strip()
        if k.startswith('- '):
            while st[-1][0]>n or (st[-1][0]==n and st[-1][2]): st.pop()
            x={}; st[-1][1].setdefault('[]',[]).append(x); st.append((n,x,1)); k=k[2:]; n+=2
        else:
            while st[-1][0]>=n: st.pop()
        m=re.match(r'([\w. ]+): ?(.*)',k)
        if not m: continue
        if m[2]=='': y={}; st[-1][1][m[1]]=y; st.append((n,y,0))
        else: st[-1][1][m[1]]=m[2]
    return root
num=lambda s:[float(x) for x in re.findall(r'-?\d+\.?\d*(?:e-?\d+)?',re.sub(r'\w+:','',s))]
def curve(v):
    s=v['minMaxState']; a=float(v['scalar']); b=float(v.get('minScalar',a))
    keys=lambda q:[[float(k['time']),float(k['value']),*(float(k[z]) if 'nf' not in k[z] else 0 for z in('inSlope','outSlope'))] for k in v[q]['m_Curve'].get('[]',[])] if isinstance(v[q].get('m_Curve'),dict) else []
    if s=='0': return a
    if s=='3': return [b,a]
    return dict(k=a,c=keys('maxCurve'),**({'d':keys('minCurve')} if s=='2' else {}))
def grad(g):
    nc=int(g['m_NumColorKeys']); na=int(g['m_NumAlphaKeys']); K=[num(g[f'key{i}']) for i in range(8)]
    return dict(c=[[round(int(g[f'ctime{i}'])/65535,4)]+K[i][:3] for i in range(nc)],a=[[round(int(g[f'atime{i}'])/65535,4),K[i][3]] for i in range(na)])
def color(v):
    s=v['minMaxState']
    if s=='0': return num(v['maxColor'])
    if s=='2': return [num(v['minColor']),num(v['maxColor'])]
    return grad(v['maxGradient']) if s in'1' else [grad(v['minGradient']),grad(v['maxGradient'])] if s=='3' else grad(v['maxGradient'])
on=lambda y,k: y.get(k,{}).get('enabled')=='1'
def systems(p):
    """Every particle system of a prefab with its place inside it."""
    nodes,own=flat(p); out=[]
    def world(g):
        n=nodes[g]; m=trs(n.T if n.parent in nodes else [0,0,0],n.R if n.parent in nodes else [0,0,0,1],n.S); return mul(world(n.parent),m) if n.parent in nodes else m
    def shown(g):
        while g in nodes:
            if not nodes[g].active: return False
            g=nodes[g].parent
        return True
    o=load(p); R={}; born={} # systems that start when a particle of another one dies
    for i,(c,b,s) in o.items():
        if c==199 and not s: R[ref(b,'m_GameObject')[0]]=b
    for i,(c,b,s) in o.items():
        if c!=198 or s: continue
        g=ref(b,'m_GameObject')[0]; r=R.get(g)
        if not r or fld(r,'m_Enabled')=='0' or not shown(g): continue
        y=tree(b); I=y['InitialModule']; e=dict(name=nodes[g].name,m=world(g),len=float(y['lengthInSec']),delay=curve(y['startDelay']),loop=int(y['looping']),speed=float(y['simulationSpeed']),raw=int(fld(r,'m_ApplyActiveColorSpace')=='0'),scaling=int(y['scalingMode']))
        e.update(life=curve(I['startLifetime']),vel=curve(I['startSpeed']),size=curve(I['startSize']),rot=curve(I['startRotation']),color=color(I['startColor']),grav=curve(I['gravityModifier']))
        if I['rotation3D']=='1': e['rot3']=[curve(I['startRotationX']),curve(I['startRotationY']),curve(I['startRotation'])]
        if I['size3D']=='1': e['size3']=[curve(I['startSize']),curve(I['startSizeY']),curve(I['startSizeZ'])]
        E=y['EmissionModule']; e['rate']=curve(E['rateOverTime']) if on(y,'EmissionModule') else 0
        e['bursts']=[[float(q['time']),curve(q['countCurve'])] for q in (E['m_Bursts'].get('[]',[]) if isinstance(E.get('m_Bursts'),dict) else [])] if on(y,'EmissionModule') else []
        if on(y,'ShapeModule'): S=y['ShapeModule']; e['shape']=dict(type=int(S['type']),angle=float(S['angle']),radius=float(S['radius']['value']),pos=num(S['m_Position']),rot=num(S['m_Rotation']),scale=num(S['m_Scale']))
        if on(y,'SizeModule'): Z=y['SizeModule']; e['sizeLife']=[curve(Z[k]) for k in('curve','y','z')] if Z['separateAxes']=='1' else curve(Z['curve'])
        if on(y,'ColorModule'): e['colorLife']=color(y['ColorModule']['gradient'])
        if on(y,'UVModule'): U=y['UVModule']; e['sheet']=dict(x=int(U['tilesX']),y=int(U['tilesY']),anim=int(U['animationType']),frame=curve(U['frameOverTime']),start=curve(U['startFrame']),cycles=float(U['cycles']),row=int(U['rowMode']))
        if on(y,'ForceModule'): e['force']=[curve(y['ForceModule'][k]) for k in'xyz']
        if on(y,'ClampVelocityModule'): e['clamp']=[curve(y['ClampVelocityModule']['magnitude']),float(y['ClampVelocityModule']['dampen'])]
        if on(y,'RotationModule'): e['spin']=curve(y['RotationModule']['curve'])
        if on(y,'NoiseModule'): e['noise']=[curve(y['NoiseModule']['strength']),float(y['NoiseModule']['frequency'])]
        if on(y,'TrailModule'): T=y['TrailModule']; e['trail']=dict(mode=int(T['mode']),life=color(T['colorOverLifetime']),width=curve(T['widthOverTrail']),time=curve(T['lifetime']),color=color(T['colorOverTrail']))
        if on(y,'LightsModule'): L=y['LightsModule']; l=o.get(int(re.search(r'-?\d+',L['light'])[0])) if 'fileID: 0' not in L['light'] else None; e['lamp']=dict(power=curve(L['intensityCurve']),reach=curve(L['rangeCurve']),tint=int(L['color']),size=int(L['range']),alpha=int(L['intensity']),max=int(L['maxLights']),color=num(re.search(r'm_Color: (.*)',l[1])[1])[:3],range=float(fld(l[1],'m_Range'))) if l and float(L['ratio']) else None
        e['others']=[k for k in y if k.endswith('Module') and on(y,k) and k not in('InitialModule','EmissionModule','ShapeModule','SizeModule','ColorModule','UVModule','ForceModule','ClampVelocityModule','RotationModule','NoiseModule','TrailModule')]
        mm=re.search(r'\n  m_Materials:\n((?:  - .*\n)*)',r); e['mats']=[G.get((re.search(r'guid: (\w+)',l) or [0,''])[1]) for l in mm[1].splitlines()]
        e['mode']=int(fld(r,'m_RenderMode')); e['align']=int(fld(r,'m_RenderAlignment')); p_=num(fld(r,'m_Pivot')); e['pivot']=p_ if any(p_) else None; e['fudge']=float(fld(r,'m_SortingFudge')) or None; e['stretch']=[float(fld(r,'m_VelocityScale')),float(fld(r,'m_LengthScale'))]; e['mesh']=mesh_ref(*ref(r,'m_Mesh'))
        if on(y,'SubModule') and isinstance(y['SubModule']['subEmitters'],dict):
            for q in y['SubModule']['subEmitters'].get('[]',[]):
                if q['type']=='2' and 'fileID: 0' not in q['emitter']: born[ref(o[int(re.search(r'-?\d+',q['emitter'])[0])][1],'m_GameObject')[0]]=e['delay']+e['life']
        e['g']=g; out.append({k:v for k,v in e.items() if v is not None})
    for e in out:
        if (g:=e.pop('g')) in born: e['delay']+=born[g]
    return out
