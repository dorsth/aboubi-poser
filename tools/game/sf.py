# reads a Unity 2021 serialized file (no type trees): objects, GameObjects, Transforms
import struct,os
X=os.path.join(os.path.dirname(os.path.abspath(__file__)),'x')
class SF:
    def __init__(s,name):
        s.name=name;b=s.b=open(os.path.join(X,name),'rb').read()
        ver=struct.unpack('>I',b[8:12])[0];s.ver=ver;s.data=struct.unpack('>q',b[32:40])[0];p=48
        e=b.index(0,p);s.unity=b[p:e];p=e+1;s.plat,s.tree=struct.unpack_from('<IB',b,p);p+=5
        n,=struct.unpack_from('<I',b,p);p+=4;s.types=[]
        for i in range(n):
            c,st,si=struct.unpack_from('<iBh',b,p);p+=7
            if c==114 or si>=0 : p+=16
            p+=16;s.types.append((c,si))
            if s.tree:
                a,z=struct.unpack_from('<II',b,p);p+=8+a*32+z;k,=struct.unpack_from('<I',b,p);p+=4+4*k
        n,=struct.unpack_from('<I',b,p);p+=4;s.o={}
        for i in range(n):
            p=(p+3)&~3;i_,st,sz,t=struct.unpack_from('<qqII',b,p);p+=24;s.o[i_]=(s.types[t][0],s.data+st,sz,s.types[t][1])
        n,=struct.unpack_from('<I',b,p);p+=4;s.scripts=[]
        for i in range(n):
            f,=struct.unpack_from('<I',b,p);p+=4;p=(p+3)&~3;q,=struct.unpack_from('<q',b,p);p+=8;s.scripts.append((f,q))
        n,=struct.unpack_from('<I',b,p);p+=4;s.ext=['']
        for i in range(n):
            e=b.index(0,p);p=e+1+20;e=b.index(0,p);s.ext.append(b[p:e].decode());p=e+1
    def raw(s,i): c,a,z,_=s.o[i];return s.b[a:a+z]
    def go(s,i):
        d=s.raw(i);n,=struct.unpack_from('<I',d,0);c=[struct.unpack_from('<iq',d,4+12*k) for k in range(n)];p=4+12*n;l,z=struct.unpack_from('<II',d,p);return c,d[p+8:p+8+z].decode('utf8','replace'),l
    def tr(s,i):
        d=s.raw(i);g=struct.unpack_from('<iq',d,0);v=struct.unpack_from('<10f',d,12);n,=struct.unpack_from('<I',d,52);ch=[struct.unpack_from('<iq',d,56+12*k)[1] for k in range(n)];f=struct.unpack_from('<iq',d,56+12*n)[1];return g[1],v[:4],v[4:7],v[7:],ch,f
