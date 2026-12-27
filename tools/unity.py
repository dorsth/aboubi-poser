"""Reads meshes out of the installed game's data.unity3d (Unity 2021.3). It only opens the file for reading."""
import lzma,re,struct
def lz4(b,n):
    o=bytearray(); i=0
    while i<len(b):
        t=b[i]; i+=1; l=t>>4
        if l==15:
            while True:
                x=b[i]; i+=1; l+=x
                if x!=255: break
        o+=b[i:i+l]; i+=l
        if i>=len(b): break
        d=b[i]|b[i+1]<<8; i+=2; l=t&15
        if l==15:
            while True:
                x=b[i]; i+=1; l+=x
                if x!=255: break
        l+=4; s=len(o)-d
        if d>=l: o+=o[s:s+l]
        else: o+=(o[s:]*(l//d+1))[:l]
    return bytes(o)
def unpack(b,n,kind): 
    if kind==0: return b
    if kind==1: p=b[0]; return lzma.decompress(b[5:],lzma.FORMAT_RAW,None,[dict(id=lzma.FILTER_LZMA1,dict_size=struct.unpack('<I',b[1:5])[0],lc=p%9,lp=p//9%5,pb=p//45)])
    return lz4(b,n)
class Bundle:
    def __init__(s,path):
        s.f=open(path,'rb'); h=s.f.read(200); p=h.index(0)+1+4; p=h.index(0,p)+1; p=h.index(0,p)+1; size,c,u,flags=struct.unpack('>qIII',h[p:p+20]); p+=20; p=(p+15)//16*16
        if flags&0x80: s.f.seek(size-c); start=p
        else: s.f.seek(p); start=p+c
        m=unpack(s.f.read(c),u,flags&63)
        if flags&0x200: start=(start+15)//16*16
        n=struct.unpack('>I',m[16:20])[0]; q=20; s.blocks=[]; at=start; raw=0
        for _ in range(n): U,C,F=struct.unpack('>IIH',m[q:q+10]); q+=10; s.blocks.append((raw,U,at,C,F&63)); raw+=U; at+=C
        n=struct.unpack('>I',m[q:q+4])[0]; q+=4; s.files={}
        for _ in range(n): a,b,_f=struct.unpack('>qqI',m[q:q+20]); q+=20; e=m.index(0,q); s.files[m[q:e].decode()]=(a,b); q=e+1
        s.cache={}; s.own=None
    def read(s,name,at=0,n=None):
        if name=='unity default resources': # comes with Unity, next to the bundle
            if not s.own: s.own=open(s.f.name.replace('data.unity3d','Resources/'+name),'rb').read()
            return s.own[at:None if n is None else at+n]
        a,size=s.files[name]; n=size-at if n is None else n; a+=at; o=bytearray()
        lo,hi=0,len(s.blocks)
        while hi-lo>1:
            mid=(lo+hi)//2
            if s.blocks[mid][0]<=a: lo=mid
            else: hi=mid
        while len(o)<n:
            raw,U,off,C,k=s.blocks[lo]
            if lo not in s.cache: s.f.seek(off); s.cache[lo]=unpack(s.f.read(C),U,k)
            b=s.cache[lo]; i=a+len(o)-raw; o+=b[i:i+n-len(o)]; lo+=1
        return bytes(o)
def objects(b,name):
    """(class, start, size) of everything in one file of the game"""
    h=b.read(name,0,48); ms,fs,data=struct.unpack('>I',h[20:24])[0],*struct.unpack('>qq',h[24:40]); little=h[16]==0; m=b.read(name,48,ms); p=m.index(0)+1; p+=4; tree=m[p]; p+=1; n,=struct.unpack('<i',m[p:p+4]); p+=4; types=[]
    assert not tree
    for _ in range(n):
        c,st,si=struct.unpack('<iBh',m[p:p+7]); p+=7; types.append(c); p+=32 if c==114 else 16
    n,=struct.unpack('<i',m[p:p+4]); p+=4; out={}
    for _ in range(n):
        p=(p+48+3)//4*4-48; i,off,size,t=struct.unpack('<qqIi',m[p:p+24]); p+=24; out[i]=(types[t],data+off,size)
    return out
KIND={0:('f',4),1:('e',2),2:('B',1),3:('b',1),4:('H',2),5:('h',2),6:('B',1),7:('b',1),8:('H',2),9:('h',2),10:('I',4),11:('i',4)}
def mesh(b,name,at,size):
    """name, vertices per channel (0 place, 1 normal, 3 color, 4 uv, 5 second uv), triangles per part"""
    d=b.read(name,at,size); p=0
    def i(f='i'):
        nonlocal p; n=struct.calcsize('<'+f); v=struct.unpack('<'+f,d[p:p+n]); p+=n; return v[0] if len(v)==1 else v
    def up():
        nonlocal p; p=(p+3)//4*4
    def skip(n):
        nonlocal p; p+=n; up()
    n=i(); title=d[p:p+n].decode(); skip(n); subs=[i('IIiIII6f') for _ in range(i())]
    for _ in range(3): # blend shapes: vertices, shapes, channels
        n=i(); assert n==0,(title,'has blend shapes')
    n=i(); assert n==0
    skip(64*i()); skip(4*i()); i(); skip(24*i()); skip(4*i()); skip(4); wide=i(); n=i(); ib=d[p:p+n]; skip(n)
    count=i(); ch=[i('BBBB') for _ in range(i())]; n=i(); vb=d[p:p+n]; skip(n)
    # what Unity packs is not used here; the stream at the very end says where the vertices are when they are not in here
    if not vb:
        tail=d[-400:]; m=re.search(rb'(CAB-[0-9a-f]+|sharedassets\d+\.assets|level\d+|resources\.assets)\.resS',tail)
        if not m: return None # a shape with nothing in it
        s=m.group(0).decode(); e=len(d)-400+m.start()-4; off,n=struct.unpack('<QI',d[e-12:e]); vb=b.read(s,off,n)
    start={}; at=0
    for st in range(max(c[0] for c in ch if c[3]&15)+1):
        w=sum(KIND[c[2]][1]*(c[3]&15) for c in ch if c[0]==st); start[st]=(at,w); at+=w*count; at=(at+15)//16*16
    out={}
    for k,(st,off,f,dim) in enumerate(ch):
        dim&=15
        if dim: t,w=KIND[f]; a,step=start[st]; out[k]=([struct.unpack_from(f'<{dim}{t}',vb,a+off+v*step) for v in range(count)],{2:255,3:127,4:65535,5:32767}.get(f,1))
    tri=[]
    for first,n,top,base,*_ in subs: t='H' if wide==0 else 'I'; w=2 if wide==0 else 4; tri.append([x+base for x in struct.unpack_from(f'<{n}{t}',ib,first)] if top==0 else [])
    return title,out,tri
