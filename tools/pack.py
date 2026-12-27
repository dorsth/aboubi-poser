"""Makes the shapes of a map small: python pack.py <id> ... turns site/maps/<id>.bin into <id>.pack. map.py does it by itself; site/map.js reads both"""
import gzip,json,os,sys
from array import array
def pack(d,parts):
    """each kind of number together and bytes of the same weight together, which gzip likes. Normals get 8 bits and places in the baked light 16"""
    out=bytearray(); split=lambda b,n:b''.join(b[x::n] for x in range(n))
    for p in parts:
        (o,c),(s,n)=p['v'],p['i']; v=array('f',d[o*4:(o+c*10)*4]); i=array('I',d[s*4:(s+n)*4])
        for k in (0,1,2,6,7): out+=split(v[k::10].tobytes(),4)
        for k in (3,4,5): out+=array('b',[max(-127,min(127,round(x*127))) for x in v[k::10]]).tobytes()
        for k in (8,9): out+=split(array('H',[max(0,min(65535,round(x*65535))) for x in v[k::10]]).tobytes(),2)
        out+=split(array('I',[(a-b)&0xffffffff for a,b in zip(i,[0]+list(i[:-1]))]).tobytes(),4)
    return gzip.compress(bytes(out),9,mtime=0)
if __name__=='__main__':
    for i in sys.argv[1:]:
        f='../site/maps/'+i; j=json.load(open(f+'.json')); b=pack(open(f+'.bin','rb').read(),j['parts']); open(f+'.pack','wb').write(b); j['pack']=1; json.dump(j,open(f+'.json','w'),separators=(',',':')); print(i,os.path.getsize(f+'.bin')>>10,'->',len(b)>>10,'KB'); os.remove(f+'.bin')
