"""Reads a whole map out of the installed game, without starting it: python scene.py <name of the map> <folder>. Writes the same log.txt and pictures as capture/Map.cs
(without the pictures to compare with), so map.py goes on from there. The baked light is written as it lies in the game (light<n>.bc6), lights.mjs turns it into pictures for map.py"""
import json,math,os,re,struct,sys,io
from PIL import Image
from unity import Bundle,objects,mesh
from shapes import GAME
from skies import dds
class Read:
    def __init__(s,d): s.d=d; s.p=0
    def __call__(s,f='i'):
        n=struct.calcsize('<'+f); v=struct.unpack_from('<'+f,s.d,s.p); s.p+=n; return v[0] if len(v)==1 else v
    def up(s): s.p=(s.p+3)//4*4
    def text(s): n=s(); t=s.d[s.p:s.p+n].decode('utf8','replace'); s.p+=n; s.up(); return t
    def ref(s): return s('iq')
    def list(s,f): return [f() for _ in range(s())]
F=lambda x:('%.5f'%x).rstrip('0').rstrip('.') if x else '0'
V=lambda a:','.join(F(x) for x in a)
def mul(a,b): return [sum(a[r*4+k]*b[k*4+c] for k in range(4)) for r in range(4) for c in range(4)]
def trs(q,t,s):
    x,y,z,w=q; R=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]
    return [R[0]*s[0],R[1]*s[1],R[2]*s[2],t[0],R[3]*s[0],R[4]*s[1],R[5]*s[2],t[1],R[6]*s[0],R[7]*s[1],R[8]*s[2],t[2],0,0,0,1]
class Game:
    def __init__(s): s.b=Bundle(GAME); s.known={}; s.out={}; s.names=json.load(open('cache/shaders.json')) if os.path.exists('cache/shaders.json') else {}
    def all(s,f): return s.known.setdefault(f,None) or s.known.__setitem__(f,objects(s.b,f)) or s.known[f]
    def others(s,f):
        """the files that a file points to, in their order"""
        if f not in s.out:
            h=s.b.read(f,0,48); m=s.b.read(f,48,struct.unpack('>I',h[20:24])[0]); s.out[f]=[x.decode() if x.startswith(b'Resources') else x.decode().split('/')[-1] for x in re.findall(rb'(?:Resources/unity_builtin_extra|[Ll]ibrary/unity default resources|[\w]+\.assets|level\d+)(?=\x00)',m)]
        return s.out[f]
    def at(s,f,ref):
        """file and number of what is pointed to"""
        n,i=ref; return None if not i else (f if n==0 else s.others(f)[n-1],i)
    def data(s,o): c,at,size=s.all(o[0])[o[1]]; return c,s.b.read(o[0],at,size)
def materials(g,o,log,OUT,done):
    if o in done: return done[o]
    c,d=g.data(o); r=Read(d); name=done[o]=r.text(); sh=g.at(o[0],r.ref()); keys=r.list(r.text); r.list(r.text); r('I'); r('BB'); r.up(); r(); r.list(lambda:(r.text(),r.text())); r.list(r.text)
    tex=dict(r.list(lambda:(r.text(),(r.ref(),r('4f'))))); ints=dict(r.list(lambda:(r.text(),r()))); fl=dict(r.list(lambda:(r.text(),r('f')))); col=dict(r.list(lambda:(r.text(),r('4f'))))
    sname,props=shader(g,sh); log.append(f'MAT {name} | {sname} | queue 0 | {" ".join(keys)} | passes ')
    for p,kind,default in props:
        if kind==4:
            if p in tex and tex[p][0][1]:
                t=g.at(o[0],tex[p][0]); st=tex[p][1]; n=picture(g,t,OUT,done); log.append(f'   {p} () Texture = {n} st {V(st)}')
            else: log.append(f'   {p} () Texture = - st {V(tex[p][1] if p in tex else (1,1,0,0))}')
        elif kind==0: log.append(f'   {p} () Color = {V(col.get(p,default))}')
        elif kind in(2,3): log.append(f'   {p} () Float = {F(fl.get(p,default[0]))}')
    return name
def shader(g,o):
    """its name, and its settings with what they are when a material says nothing"""
    k=f'{o[0]}:{o[1]}'
    if k not in g.names:
        c,d=g.data(o); r=Read(d); r.text(); props=[]
        for _ in range(r()):
            n=r.text(); r.text(); r.list(r.text); kind=r(); r('I'); df=r('4f'); r.text(); r(); props.append((n,kind,df))
        words=[]
        for m in re.finditer(rb'[A-Z][\w /()\-.]{2,70}',d):
            n=struct.unpack_from('<i',d,m.start()-4)[0] if m.start()>=4 else 0
            if 2<n<=len(m.group(0)): words.append(m.group(0)[:n].decode())
        found=next((x for x in words if x in KNOWN),None) or next((x for x in words if '/' in x),None)
        g.names[k]=[found or '?'+str(o),props]; json.dump(g.names,open('cache/shaders.json','w'))
    return g.names[k]
def picture(g,o,OUT,done):
    if o in done: return done[o]
    c,at,size=g.all(o[0])[o[1]]; d=g.b.read(o[0],at,min(size,4096)); r=Read(d); name=r.text()
    if c==89 or c!=28: done[o]=name; return name
    r(); r('??'); r.up(); w,h,whole,_,kind,mips=r(),r(),r('I'),r(),r(),r(); done[o]=name; p=OUT+f'tex_{name}.png'
    if os.path.exists(p): return name
    m=re.search(rb'([\w-]+\.(?:assets\.resS|resS))',d[r.p:])
    if m: e=r.p+m.start()-4; off,n=struct.unpack('<QI',d[e-12:e]); raw=g.b.read(m.group(1).decode(),off,min(n,w*h*4))
    else: raw=g.b.read(o[0],at,size); n=struct.unpack('<I',raw[r.p+40:r.p+44])[0]; raw=raw[-whole-16:] if whole else b''
    if kind in(10,12,25):
        head=b'DDS '+struct.pack('<7I44x',124,0x1007,h,w,0,0,1)+struct.pack('<2I4s5I',32,4,b'DX10',0,0,0,0,0)+struct.pack('<5I',0x1000,0,0,0,0)+struct.pack('<5I',{10:71,12:77,25:98}[kind],3,0,1,0); im=Image.open(io.BytesIO(head+raw)); im.load(); im=im.convert('RGBA' if kind!=10 else 'RGB')
    elif kind in(3,4,5): n={3:3,4:4,5:4}[kind]; im=Image.frombytes('RGB' if n==3 else 'RGBA',(w,h),raw[:w*h*n]); im=Image.merge('RGBA',[im.split()[k] for k in (1,2,3,0)]) if kind==5 else im
    else: print('picture',name,'of kind',kind,'left out'); return name
    im.transpose(Image.FLIP_TOP_BOTTOM).save(p,compress_level=1); return name
KNOWN=set(open('cache/shadernames.txt').read().split('\n')) if os.path.exists('cache/shadernames.txt') else set()
def main(MAP,OUT):
    OUT=f'{OUT}/{MAP}/'; os.makedirs(OUT,exist_ok=True); g=Game(); b=g.b; levels=[m.group(1).decode() for m in re.finditer(rb'(Assets/[ -~]*?\.unity)',b.read('globalgamemanagers'))]; L=f'level{levels.index(next(x for x in levels if x.endswith("/"+MAP+".unity")))}'
    O=g.all(L); log=['SCENE '+MAP]; done={}; go={}; tr={}; filt={}; rend=[]; lights=[]; kinds={}
    for i,(c,at,size) in O.items(): kinds.setdefault(c,[]).append(i)
    d={c:{i:Read(b.read(L,O[i][1],O[i][2])) for i in kinds.get(c,[])} for c in (1,4,224,33,23,108,104,157)}
    for i,r in d[1].items(): r.list(r.ref); layer=r('I'); name=r.text(); r('H'); go[i]=(name,layer,r('B'))
    own={}
    for i,r in [*d[4].items(),*d[224].items()]: who=r.ref()[1]; q,t,s=r('4f'),r('3f'),r('3f'); r.list(r.ref); tr[i]=(who,trs(q,t,s),r.ref()[1]); own[who]=i
    world={}
    def place(i):
        if i not in world: who,m,up=tr[i]; a,on=place(up) if up in tr else (None,1); world[i]=(mul(a,m) if a else m,on and go[who][2])
        return world[i]
    r=next(iter(d[104].values())); fog=r('B'); r.up(); color=r('4f'); mode=r(); dens,start,end=r('3f'); sky,eq,ground=r('4f'),r('4f'),r('4f'); power=r('f'); amode=r(); r('4f'); box=g.at(L,r.ref())
    log.append(f'AMBIENT {amode}|{V(sky)}|{V(eq)}|{V(ground)}|{F(power)}'); log.append(f"FOG {bool(fog)}|{['','Linear','Exponential','ExponentialSquared'][mode]}|{V(color)}|{dens:.8f}|{F(start)}|{F(end)}")
    if box: log_sky=len(log); n=materials(g,box,log,OUT,done); log.insert(log_sky,'SKY '+n); cube(g,box,OUT)
    for i,r in d[108].items():
        who=r.ref()[1]; on=r('B'); r.up(); kind,shape=r('2i'); col=r('4f'); inten,rng,spot,inner,cook=r('5f'); shad=r(); r.p=len(r.d)-56; cull,_,baked=r('3i') # baked: 1 mixed, 2 baked in, 4 real time
        if not(on and baked!=2 and cull&1 and own.get(who) in tr and place(own[who])[1]): continue
        m=world[own[who]][0]; z=[m[2],m[6],m[10]]; n=math.sqrt(sum(x*x for x in z)) or 1; log.append(f"LIGHT {go[who][0]}|{['Spot','Directional','Point','Area'][kind] if kind<4 else kind}|{V((m[3],m[7],m[11]))}|{V([x/n for x in z])}|{V(col)}|{F(inten)}|{F(rng)}|{F(spot)}|{shad}")
    r=next(iter(d[157].values())); lm,probes=lightmaps(g,L,r)
    log.append('LIGHTMODE NonDirectional')
    meshes={}; pend=[]
    for i,r in d[33].items(): who=r.ref()[1]; filt[who]=g.at(L,r.ref())
    n=0; used=set()
    for i,r in d[23].items():
        who=r.ref()[1]; on,cast,recv=r('BBB'); r('7B'); r.up(); r('Ii'); idx,_=r('HH'); st=r('4f'); r('4f'); mats=[g.at(L,x) for x in r.list(r.ref)]; first,count=r('HH')
        if not on or own.get(who) not in tr or cast==3: continue
        m,vis=place(own[who])
        if not vis or not filt.get(who): continue
        me=filt[who]
        if me not in meshes: meshes[me]=(n,)+head(g,me); a=meshes[me]; log.append(f'MESH {n}|{a[1]}|{a[2]}|{a[3]}||{me[0]}|{me[1]}'); n+=1
        a=meshes[me]; names=[materials(g,x,log,OUT,done) if x else '-' for x in mats]; batch=count>0; idx=-1 if idx>=65534 else idx; used.add(idx); w=[1,0,0,0,0,1,0,0,0,0,1,0] if batch else m[:12]; c,e=a[4],a[5]
        if not batch: c=[sum(m[k*4+j]*a[4][j] for j in range(3))+m[k*4+3] for k in range(3)]
        log.append(f"DRAW {go[who][0]}|{a[0]}|{first if batch else 0}|{'~'.join(names)}|{V(w)}|{go[who][1]}|{['Off','On','TwoSided','ShadowsOnly'][cast]}|{bool(recv)}|{idx}|{V(st)}|-|-|{MAP}|{V(c)}|{V(e)}|MeshRenderer")
    for k,o in enumerate(lm):
        if not o: log.append(f'LIGHTMAP {k}|-|-|-'); continue
        c,at,size=g.all(o[0])[o[1]]; q=b.read(o[0],at,size); r=Read(q); name=r.text(); r(); r('??'); r.up(); w,h,_,_,kind,_=r(),r(),r('I'),r(),r(),r(); m=re.search(rb'([\w-]+\.(?:assets\.resS|resS))',q[r.p:]); e=r.p+m.start()-4; off,_n=struct.unpack('<QI',q[e-12:e]); log.append(f'LIGHTMAP {k}|{name} {w}x{h} kind {kind}|-|-')
        if k in used:
            assert kind==24,(name,kind); open(OUT+f'light{k}.bc6','wb').write(struct.pack('<2I',w,h)+b.read(m.group(1).decode(),off,w*h))
    log.append(f'PROBES {len(probes)}'); log+=[f'SPOT {V(p)}|{V(s)}' for p,s in probes]; log.append('done')
    if kinds.get(218): log.append('TERRAIN 0')
    open(OUT+'log.txt','w',encoding='utf8').write('\n'.join(log)); print(MAP,L,len(d[23]),'renderers',sum(x.startswith('DRAW') for x in log),'drawn',len(probes),'probes',len([x for x in lm if x]),'light pictures','TERRAIN' if kinds.get(218) else '')
def head(g,o):
    """name, corners, parts and the middle and size of a shape"""
    c,at,size=g.all(o[0])[o[1]]; r=Read(g.b.read(o[0],at,size)); name=r.text(); subs=[r('IIiIII6f') for _ in range(r())]
    v=max((s[4]+s[5] for s in subs),default=0); lo=[min((s[6+k]-s[9+k] for s in subs),default=0) for k in range(3)]; hi=[max((s[6+k]+s[9+k] for s in subs),default=0) for k in range(3)]
    try: v=count(r)
    except Exception: v=0
    return name,v,len(subs),[(a+b)/2 for a,b in zip(lo,hi)],[b-a for a,b in zip(lo,hi)]
def count(r):
    for _ in range(4): r()
    r.p+=64*r(); r.up(); r.p+=4*r(); r.up(); r(); r.p+=24*r(); r.up(); r.p+=4*r(); r.up(); r.p+=4; r(); n=r(); r.p+=n; r.up(); return r()
def lightmaps(g,L,r):
    d=r.d; zero=[r() for _ in range(5)]; assert zero==[0]*5,zero
    pr=g.at(L,r.ref()); lm=[(g.at(L,r.ref()),r.ref(),r.ref())[0] for _ in range(r())]; P=[]
    if pr:
        q=g.data(pr)[1]; I=lambda k:struct.unpack_from('<i',q,k)[0] if 0<=k<=len(q)-4 else -1
        # places, a table of 20 bytes a line, light (27 numbers), what is in the way: each list starts with the same count
        for k in range(0,len(q)-3,4):
            n=I(k); m=I(k+4+12*n) if 3<n<20000 else -1; e=k+8+12*n+20*m
            if 0<=m<1000 and I(e)==n and I(e+4+108*n)==n: P=[(struct.unpack_from('<3f',q,k+4+12*x),struct.unpack_from('<27f',q,e+4+108*x)) for x in range(n)]; break
        else: print('no light probes found in',pr)
    return lm,P
def cube(g,o,OUT):
    c,d=g.data(o); r=Read(d); r.text(); r.ref(); r.list(r.text); r.list(r.text); r('I'); r('BB'); r.up(); r(); r.list(lambda:(r.text(),r.text())); r.list(r.text); tex=dict(r.list(lambda:(r.text(),(r.ref(),r('4f')))))
    t=g.at(o[0],tex['_Tex'][0]) if '_Tex' in tex and tex['_Tex'][0][1] else None
    if t and g.all(t[0])[t[1]][0]==89:
        from skies import picture as sides
        for k,x in enumerate(sides(g.b,t[0],*g.all(t[0])[t[1]][1:],True)[1]): x.resize((1024,1024)).transpose(Image.FLIP_TOP_BOTTOM).save(OUT+f'sky{k}.jpg',quality=95)
if __name__=='__main__': main(sys.argv[1],sys.argv[2])
