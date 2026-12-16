"""Turns the log of tools/capture/Ragdoll.cs into site/ragdoll.json: the weights, shapes and joints of the ragdoll in the game, in meters and mirrored for the page."""
import json,sys
f=lambda s:[float(x) for x in s.split(',')]; r=lambda v:[round(x,5) for x in v]
def mul(a,b): x,y,z,w=a; i,j,k,l=b; return [w*i+x*l+y*k-z*j,w*j-x*k+y*l+z*i,w*k+x*j-y*i+z*l,w*l-x*i-y*j-z*k]
def turn(q,v): a=mul(mul(q,[*v,0]),[-q[0],-q[1],-q[2],q[3]]); return a[:3]
point=lambda v:[-v[0],v[1],v[2]]; spin=lambda q:[q[0],-q[1],-q[2],*q[3:]]
rest={}; up={}; bodies={}; names=set(json.load(open('../site/poses.json'))['bones'])
for l in open(sys.argv[1]+'/log.txt'):
    k,_,t=l.strip().partition(' '); t=t.split('|'); n=t[0]; b=bodies.get(n)
    if k=='REST' and n in names: up[n]=t[1]; rest[n]=(point(f(t[2])),spin(f(t[3])))
    elif k=='BODY': bodies[n]=dict(name=n,mass=float(t[1]))
    elif k=='CAPSULE': b.update(r=float(t[1])/10,h=float(t[2])/10,c=r([x/10 for x in point(f(t[4]))]))
    elif k=='SPHERE': b.update(r=float(t[1])/10,c=r([x/10 for x in point(f(t[2]))]))
    elif k=='BOX' and t[3]=='False': b.update(box=r([x/10 for x in f(t[1])]),c=r([x/10 for x in point(f(t[2]))]))
    elif k=='JOINT': b.update(to=t[1],axis=spin(f(t[2])),swing=spin(f(t[3])),limit=f(t[4]))
for b in bodies.values():
    if 'to' not in b: continue
    p,q,n=[0,0,0],[0,0,0,1],b['name']
    while n!=b['to']: a,c=rest[n]; p=[x+y for x,y in zip(a,turn(c,p))]; q=mul(c,q); n=up[n]
    lo,hi,one,two=b['limit']; b.update(at=r(p),turn=r(q),limit=[-hi,-lo,one,two]) # the game counts the twist the other way round
json.dump(dict(bodies=list(bodies.values()),rest={n:r(q) for n,(p,q) in rest.items() if n not in bodies}),open('../site/ragdoll.json','w'),separators=(',',':'))
