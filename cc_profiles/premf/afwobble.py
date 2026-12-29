# how often a probe of +-A pulses points to the subject, from the camera's curves and noise; time = moves at 192 a frame + n readings at each end
import random,statistics as st
from rules import W,sweep,val,FL
peak={k:max(q,key=lambda a:a[1])[0] for k,q in W.items()}
def rd(q,x,sc,nz,r): return (FL[0]+(val(q,x,0)-FL[0])*sc)*(1+nz*r.gauss(0,1))
for nm,sc,nz in (('clear',1,.007),('faint',.1,.025),('very faint',.03,.03)):
    r=random.Random(2); T=[]
    while len(T)<4000:
        k=r.choice(list(W)); x=r.uniform(4077,8154)
        if abs(x-peak[k])>800: T.append((W[k],peak[k],x))
    print(nm,'| start 4077-8154, subject at least 800 away')
    for A,n in ((25,2),(50,2),(100,2),(200,2),(200,4),(400,2),(400,4),(800,2)):
        ok=un=0
        for q,p,x in T:
            lo=sum(rd(q,x-A,sc,nz,r) for _ in range(n))/n; hi=sum(rd(q,x+A,sc,nz,r) for _ in range(n))/n
            d=(hi-lo)/((hi+lo)/2); lim=2.5*nz*(2/n)**.5
            if abs(d)<lim: un+=1
            elif (d>0)==(p>x): ok+=1
        N=len(T); f=2*n+max(1,A/192)+max(1,2*A/192)
        print(f'   +-{A:3} x{n}: sure and right {100*ok/N:4.0f} %  sure and wrong {100*(N-ok-un)/N:4.1f} %  cannot tell {100*un/N:4.0f} %   takes about {f*8.33:4.0f} ms')
