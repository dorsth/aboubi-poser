P1,P2,P3,P4,P5=11400714785074694791,14029467366897019727,1609587929392839161,9650029242287828579,2870177450012600261
M=(1<<64)-1
rol=lambda x,r:((x<<r)|(x>>(64-r)))&M
def rnd(a,i): return rol((a+i*P2)&M,31)*P1&M
def xxh64(d,s=0):
    n=len(d);i=0
    if n>=32:
        v=[(s+P1+P2)&M,(s+P2)&M,s,(s-P1)&M]
        while i<=n-32:
            for k in range(4): v[k]=rnd(v[k],int.from_bytes(d[i+8*k:i+8*k+8],'little'))
            i+=32
        h=(rol(v[0],1)+rol(v[1],7)+rol(v[2],12)+rol(v[3],18))&M
        for k in range(4): h=((h^rnd(0,v[k]))*P1+P4)&M
    else: h=(s+P5)&M
    h=(h+n)&M
    while i<=n-8: h=(rol(h^rnd(0,int.from_bytes(d[i:i+8],'little')),27)*P1+P4)&M;i+=8
    if i<=n-4: h=(rol(h^(int.from_bytes(d[i:i+4],'little')*P1&M),23)*P2+P3)&M;i+=4
    while i<n: h=(rol(h^(d[i]*P5&M),11)*P1)&M;i+=1
    h^=h>>33;h=h*P2&M;h^=h>>29;h=h*P3&M;h^=h>>32
    return h
def uid(s):
    h=xxh64(s.encode());return h-(1<<64) if h>>63 else h
