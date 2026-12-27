"""Takes skies straight out of the installed game, for the skies without a map: python skies.py <folder for the pictures> [id ...]
skies.json says for each: id and name on the page, how it is turned behind them, and where its material and its cube picture are in the game (file, start, size).
Without a cube picture it is made of six flat ones. Writes <id>-sky0 to 5.webp and <id>.json, as map.py does. After a game update the places can be different"""
import io,json,os,re,struct,sys
from PIL import Image
from unity import Bundle,objects
from shapes import GAME
lin=lambda c:[round(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4,5) for x in c[:3]]
def dds(raw,w,h,kind):
    """one picture as the graphics card has it (Unity: 10 DXT1, 12 DXT5, 25 BC7)"""
    head=b'DDS '+struct.pack('<7I44x',124,0x1007,h,w,0,0,1)+struct.pack('<2I4s5I',32,4,b'DX10',0,0,0,0,0)+struct.pack('<5I',0x1000,0,0,0,0)+struct.pack('<5I',{10:71,12:77,25:98}[kind],3,0,1,0)
    return Image.open(io.BytesIO(head+raw)).convert('RGB')
def picture(b,file,at,size,cube):
    """the six sides of a cube picture, or one flat picture"""
    d=b.read(file,at,size); p=0
    def i(f='i'):
        nonlocal p; n=struct.calcsize('<'+f); v=struct.unpack('<'+f,d[p:p+n]); p+=n; return v[0] if len(v)==1 else v
    n=i(); name=d[p:p+n].decode(); p+=n; p=(p+3)//4*4; i(); i('??'); p=(p+3)//4*4; w,h,whole,_,kind,mips=i(),i(),i('I'),i(),i(),i()
    m=re.search(rb'([\w-]+\.(?:assets\.resS|resS))',d[p:]); e=p+m.start()-4; off,n=struct.unpack('<QI',d[e-12:e]); raw=b.read(m.group(1).decode(),off,n); unit=8 if kind==10 else 16; one=n//(6 if cube else 1); need=(w//4)*(h//4)*unit
    if kind==3: return name,[Image.frombytes("RGB",(w,h),raw[k*one:k*one+w*h*3]) for k in range(6 if cube else 1)]
    return name,[dds(raw[k*one:k*one+need],w,h,kind) for k in range(6 if cube else 1)]
def number(d,k,n=1,no=None):
    q=struct.pack('<i',len(k))+k.encode(); j=d.find(q)
    if j<0: return no
    j+=len(q)+(-len(k))%4; v=struct.unpack(f'<{n}f',d[j:j+4*n]); return v[0] if n==1 else v
def six(b,file,d):
    """a sky of six flat pictures, as the sides of a cube"""
    own=objects(b,file); h=b.read(file,0,48); out=[x.decode() for x in re.findall(rb'(?:Resources/unity_builtin_extra|Library/unity default resources|[\w]+\.assets)(?=\x00)',b.read(file,48,struct.unpack('>I',h[20:24])[0]))]; L=[]
    for k in ('_LeftTex','_RightTex','_UpTex','_DownTex','_FrontTex','_BackTex'):
        q=struct.pack('<i',len(k))+k.encode(); j=d.find(q)+len(q)+(-len(k))%4; n,i=struct.unpack('<iq',d[j:j+12]); f=out[n-1] if n else file; _,at,size=(objects(b,f) if n else own)[i]; L.append(picture(b,f,at,size,False)[1][0].transpose(Image.FLIP_TOP_BOTTOM))
    return L
if __name__=='__main__':
    L=json.load(open('skies.json')); OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True); b=Bundle(GAME)
    for s in L:
        if sys.argv[2:] and s['id'] not in sys.argv[2:]: continue
        file,at,size=s['mat']; d=b.read(file,at,size); t=number(d,'_Tint',4,(.5,.5,.5,.5)); e=number(d,'_Exposure',1,1)
        sides=picture(b,*s['cube'],True)[1] if 'cube' in s else six(b,file,d); b.cache.clear()
        for k,x in enumerate(sides): x.thumbnail((1024,1024)); x.save(f"{OUT}/{s['id']}-sky{k}.webp",quality=86)
        around=[x.crop((0,0,x.width,x.height//2)).resize((1,1),Image.BOX).getpixel((0,0)) for x in (sides[0],sides[1],sides[4],sides[5])]
        json.dump(dict(sky=[round(x*4.59479*e,4) for x in lin(t)],alone=s['turn'],plain='#%02x%02x%02x'%tuple(round(sum(p[c] for p in around)/4) for c in range(3))),open(f"{OUT}/{s['id']}.json",'w'),separators=(',',':')); print(s['id'],sides[0].size,t,e,flush=True)
