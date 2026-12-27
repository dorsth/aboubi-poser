"""Where every shape of the game is: python shapes.py <part> <parts>, then map.py finds them at once. Writes cache/shapes-<part>.json"""
import json,os,re,struct,sys
from unity import Bundle,objects
GAME='C:/Program Files (x86)/Steam/steamapps/common/STRAFTAT/STRAFTAT_Data/data.unity3d'
def index():
    out={}
    for n in sorted(os.listdir('cache')):
        if re.match(r'shapes-\d+\.json$',n): out.update(json.load(open('cache/'+n)))
    return out
if __name__=='__main__':
    me,all_=int(sys.argv[1]),int(sys.argv[2]); g=Bundle(GAME); out={}; path=f'cache/shapes-{me}.json'
    if os.path.exists(path): out=json.load(open(path))
    names=sorted((n for n in g.files if re.match(r'(sharedassets\d+|resources)\.assets$',n)),key=lambda n:g.files[n][1])
    for n in names[me::all_]:
        if n in out: continue
        a=[]
        for c,at,size in sorted(objects(g,n).values(),key=lambda o:o[1]):
            if c==43:
                k,=struct.unpack('<i',g.read(n,at,4)); a.append([g.read(n,at+4,k).decode(),at,size])
            if len(g.cache)>400: g.cache.clear()
        out[n]=a; json.dump(out,open(path+'.new','w')); os.replace(path+'.new',path)
    print('done',len(out),'files',sum(map(len,out.values())),'shapes')
