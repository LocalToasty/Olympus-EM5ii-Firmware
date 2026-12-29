# notes/61: rules for "this is the wrong way", compared on the camera's curves and noise. Run in the folder with heap_H.bin, heap_I.bin and replay.py (build/focus-L16a, not in git)
import sys,random,bisect,math; sys.path.insert(0,'.')
from replay import load
ALL=[s for l in 'HI' for s in load(l)[1]]
W={s[0][0]:sorted((x[3],x[4],x[5],x[6]) for x in s if x[3]>0) for s in ALL if len(s)>=26 and s[0][0]!=333}
FL=(23500,26800,29800)
def val(q,x,c):
    p=[a[0] for a in q]; i=bisect.bisect(p,x)
    if i==0 or i==len(q):
        e=q[0] if i==0 else q[-1]; k=max(q,key=lambda a:a[1])[0]
        return FL[c]+max(0,e[1+c]-FL[c])*min(1,abs(e[0]-k)/max(1,abs(x-k)))**1.5
    a,b=q[i-1],q[i]; return a[1+c]+(b[1+c]-a[1+c])*(x-a[0])/(b[0]-a[0])
def sweep(q,x,d,n,sc,nz,rnd,stop=None):
    out=[]
    for i in range(n):
        g=rnd.gauss(0,1); r=[]
        for c in range(3): r.append((FL[c]+(val(q,x,c)-FL[c])*sc)*(1+nz*(.75*g+.66*rnd.gauss(0,1))))
        out.append(r); x+=192*d
        if stop is not None and (x-stop)*d>=0: break
        if not 1100<x<16309: break
    return out
def avg(f,use): 
    return [sum(r[c]/f[0][c] for c in use) for r in f]
def fixed(t,use=(0,),m=8):
    def r(f):
        y=avg(f,use)
        for i in range(m-1,len(y)):
            if sum(y[i-3:i+1])<sum(y[:4])*(1-t): return i+1
    return r
def slope(k,mn,use=(0,1,2),m=6):   # straight line through all frames so far; its fall against the noise seen in the same frames
    def r(f):
        y=avg(f,use)
        for n in range(m,len(y)+1):
            z=y[:n]; mx=(n-1)/2; my=sum(z)/n; sxx=n*(n*n-1)/12; b=sum((i-mx)*(v-my) for i,v in enumerate(z))/sxx
            sg=math.sqrt(sum((z[i-1]-2*z[i]+z[i+1])**2 for i in range(1,n-1))/(n-2)/6)
            if b<0 and -b*(n-1)>mn*my and -b*math.sqrt(sxx)>k*max(sg,.004*my): return n
    return r
RULES={'L16a 1/32':fixed(1/32),'L16b 1/16':fixed(1/16),'3 filters 1/32':fixed(1/32,(0,1,2)),'3 filters 1/20':fixed(1/20,(0,1,2)),'3 filters 1/16':fixed(1/16,(0,1,2)),
 'line k3 3%':slope(3,.03),'line k4 3%':slope(4,.03),'line k4 5%':slope(4,.05),'line k5 4%':slope(5,.04),'line f0 k4 4%':slope(4,.04,(0,))}
if __name__=='__main__':
    peak={k:max(q,key=lambda a:a[1])[0] for k,q in W.items()}; print('curves, peaks',peak)
    N=250
    for nm,sc,nz in (('clear',1,.007),('faint',.1,.025),('very faint',.03,.03)):
        rnd=random.Random(1); wrong=[];right=[]
        for _ in range(N):
            k=rnd.choice(list(W)); q=W[k]; p=peak[k]; far=p<6000
            x=p+rnd.uniform(2500,6000)*(1 if far else -1); x=min(max(x,1300),13000); wrong.append(sweep(q,x,1 if x>p else -1,40,sc,nz,rnd))
            x=p+rnd.uniform(4000,11000)*(1 if far else -1); x=min(max(x,1300),16000); right.append(sweep(q,x,-1 if x>p else 1,60,sc,nz,rnd,p-(384 if x<p else -384)))
        wrong=[w for w in wrong if len(w)>=12]
        print(f'\n{nm}: wrong-way {len(wrong)}, right-way {len(right)}')
        for n,r in RULES.items():
            a=[r(w) for w in wrong]; hit=sorted(x for x in a if x); b=sum(1 for w in right if r(w))
            print(f'  {n:16} turns {100*len(hit)/len(a):4.0f}%  median frame {hit[len(hit)//2] if hit else 0:3}  mean incl. misses {sum(x or len(w) for x,w in zip(a,wrong))/len(a):5.1f}  false turns {100*b/len(right):5.1f}%')
    print('\nrecorded sweeps, each rule where it turns (only while the camera was undecided):')
    for n,r in RULES.items():
        o=[]
        for s in ALL:
            if s[0][2]!=0 or (s[0][7]&255)!=0x20: continue
            u=next((i for i,x in enumerate(s) if (x[7]&255)!=0x20),len(s)); u+= 1 if u<len(s) and s[u][8]&0x8000 else 0
            t=r([x[4:7] for x in s[:u]]) if u>5 else None
            if t: o.append((s[0][0],t))
        print(f'  {n:16}',o)
