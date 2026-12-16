# pictures of effects that only the installed game has: python tex.py <out folder>, next to ufs.exe and x/
import sys,struct,subprocess,io,os
from PIL import Image
from sf import SF
s=SF('sharedassets0.assets')
WANT=dict(DustParticles=742,WFX_T_SmokeLoopAlpha=1070,DefaultParticle=547,ParticleCloudWhite=861,ParticleFirecloud=1159)
for n,i in WANT.items():
    d=s.raw(i); l,=struct.unpack_from('<I',d,0); p=(4+l+3)&~3; _,_,w,h,_,_,f=struct.unpack_from('<7I',d,p)
    e=d.rindex(b'sharedassets0.assets.resS'); off,size=struct.unpack_from('<QI',d,e-16)
    print(n,d[4:4+l],w,h,f,off,size)
    if len(sys.argv)<2: continue
    t='raw.bin'; subprocess.run([os.path.join('out','ufs.exe'),'cut','sharedassets0.assets.resS',str(off),str(size),t],check=True); b=open(t,'rb').read(); os.remove(t)
    if f in(10,12):
        fourcc=b'DXT1' if f==10 else b'DXT5'
        hd=b'DDS '+struct.pack('<7I',124,0x1007,h,w,len(b),0,1)+b'\0'*44+struct.pack('<2I4s5I',32,4,fourcc,0,0,0,0,0)+struct.pack('<5I',0x1000,0,0,0,0)
        im=Image.open(io.BytesIO(hd+b)).convert('RGBA')
    elif f==4: im=Image.frombytes('RGBA',(w,h),b[:w*h*4])
    elif f==5: im=Image.frombytes('RGBA',(w,h),b[:w*h*4]); a,r,g,bb=im.split(); im=Image.merge('RGBA',(r,g,bb,a))
    else: print('format',f); continue
    im.transpose(Image.FLIP_TOP_BOTTOM).save(os.path.join(sys.argv[1],n+'.png'))
