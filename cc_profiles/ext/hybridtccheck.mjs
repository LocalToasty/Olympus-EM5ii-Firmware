#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// hybridtccheck.mjs TOKEN BASE [SHOTDIR|- [PART]]: Custom Features' Hybrid Digital TC (id 2366, bit 3 of property 0x919 element 3; notes/71): its row by the keys, then the
// factor against a model of its own. om-emu sends no lens statuses, so zoom positions are planted and the stub is called. Fresh om-emu: the menu opens on the row used last.
// PART: 0 to 4 = one lens and factor of the sweeps, 5 = the rest, 6 = the converter's button, none = all; each part on an om-emu of its own, side by side.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B,D0,PART]=process.argv.slice(2),DIR=D0==='-'?'':D0,part=n=>PART===undefined||+PART===n,H={'X-Token':T,'Content-Type':'application/json'},sleep=await labTime(T,B);
const {block:S,image:I}=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url)));
const post=async(p,q)=>{const r=await(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();if(r.ok===false||r.result?.error)throw Error(JSON.stringify([q,r]).slice(0,400));return r;};
const dbg=q=>post('/api/debug?sync=1',q),hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),call=(fn,frame,regs)=>dbg({op:'call',fn:N(fn),frame,regs});
const rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex'),u32=async a=>(await rd(a,4)).readUInt32LE(0),wr=(a,b)=>dbg({op:'write',addr:hx(a),hex:Buffer.from(b).toString('hex')});
const prop=async(id,i=0)=>+(await call(0x60076bc6,[0xc0,12],{d0:id,d1:i,a0:0})).regs.d0&0xffff,put=(id,i,v)=>call(0x60076c9d,[0x80,28],{d0:id,d1:i,a0:0,a1:v});
const get=async id=>+(await call(0x602d6bc4,[0,4],{d0:id})).regs.d0|0,set=(id,v)=>call(0x602a6050,[0xc0,12],{d0:id,d1:v});
const key=async(id,ms=350)=>{for(const action of ['down','up'])await post('/api/input?sync=1',{type:'key',id,action});await sleep(ms);};
const shot=async n=>{if(DIR)fs.writeFileSync(`${DIR}/hybrid-${n}.png`,Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer()));};
let bad=0;const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`${ok?'PASS':'FAIL'} ${n}${ok?'':`: ${JSON.stringify(g)} (want ${JSON.stringify(w)})`}`);};
const HYB=2366,TELE=2318,ROW=5;if(await u32(0xa1c18af4)<3)await key('s1',2500);

// the row
const B2=await u32(await u32(0xa1c18af4)+S.big_ptr),text=async a=>(await rd(a,48)).toString('latin1').replace(/\0.*$/s,'');
eq('name',await text(await u32(B2+S.cf_names+12*ROW+8)),'Hybrid Digital TC');eq('blank camera: Off',[await get(HYB),await prop(0x9192,3)],[0,0]);
await set(571,34);await set(TELE,4);await key('shortcut',500);eq('the converter on, 1.5x',[await get(34),await get(33)],[1,150]);
await key('menu',1200);for(let i=0;i<5;i++)await key('down');await key('right',500);for(let i=0;i<ROW;i++)await key('down');await shot('row');
await key('right',600);await shot('picker');await key('down');await key('ok',700);await shot('on');eq('On by the keys',[await get(HYB),await prop(0x9192,3),await get(TELE)],[1,0x5308,4]);
await put(33650,0,113);await key('right',600);await key('up');await key('ok',700);eq('Off by the keys: the whole factor again at once',[await get(HYB),await prop(0x9192,3),await get(33)],[0,0x5300,150]);
await key('menu',900);await key('s1',500);await key('shortcut',500);eq('the converter off',[await get(34),await get(33)],[0,100]);

// the factor
const REC=await u32(0xa1c00608),AT={step:[8,1],enc:[18,1],n:[614,1],tab:[33116,32],has:[34142,1]},keep={};for(const [k,[o,n]] of Object.entries(AT))keep[k]=await rd(REC+o,n);
const plant=async r=>{for(const k in r)await wr(REC+AT[k][0],k==='tab'?r.tab.concat(Array(32-r.tab.length).fill(0)):[r[k]]);};
const run=()=>call(I.t_zoom,[0,4],{d2:0x22222222,d3:0x33333333,a2:0xaaaa2222,a3:0xaaaa3333});
// The rule, written apart from the stub, in exact fractions: {g: the factor - 100, held, p: the place counted, last: what was written}. See notes/71
const line=(a,z,n)=>Array.from({length:n},(_,i)=>Math.round(a+(z-a)*i/(n-1))),fresh=()=>({g:0,held:false,p:0,last:0}),start=()=>({...fresh(),start:true});
const model=(m,r,now,F)=>{const n=r.n-1,K=F-100;m.once=false;if(n<0)return now;if(n<1){m.start=true;m.once=true;return F;}
  let den=Math.abs(r.tab[n]-r.tab[0]),x,play=0,D;if(r.has&&den>=8){if(r.step>=n)x=den;else if(!r.enc){if(r.step)return now;x=0;}else x=Math.max(0,(r.enc-r.tab[0])*Math.sign(r.tab[n]-r.tab[0]));
    play=1;den-=den>>5;x=Math.min(x,den);D=den-1;}else{D=n;x=Math.min(r.step,n);}
  if(m.start){m.start=false;m.once=true;m.p=Math.min(x,D);m.held=false;m.g=0;x=m.p;}else if(now!==m.last){m.p=Math.min(x,D);m.held=now>=F;m.g=Math.max(0,Math.min(K,now-100));x=m.p;}else{m.g=Math.min(m.g,K);if(x>m.p)x-=play;}
  x=Math.min(x,D);const c=Math.max(0,Math.min(K,3*K*x/D-2*K));if(m.held&&c>0){m.held=false;m.g=K;}
  if(!m.held)m.g=Math.max(c,m.g-6*K*Math.max(0,m.p-x)/D);m.p=x;
  const t=100+(m.held?K:m.g);if(now<100||now>200)return m.last=Math.round(t);return t;};
const LENS=[['40-150',line(10,250,19)],['counts down',line(240,20,24)],['20 values',line(40,60,15)]];
let M=fresh();const ZERO=async()=>{await wr(0xa1c18afc,[0,0,0,0]);M=start();};   // as after power-on
// one status: the factor after it. The smoothing (half the way, rounded up) is the stub's; the model's target must be what it goes to
let off1=[];const at=async(r,F)=>{const now=await prop(33650);await plant(r);await run();const g=await prop(33650),t=model(M,r,now,F);
  if(t!==now){const lo=Math.floor(t-.02),hi=Math.ceil(t+.02),step=w=>now+Math.sign(w-now)*Math.ceil(Math.abs(w-now)/2);if(!M.once&&now>=100&&now<=200?![step(lo),step(hi)].includes(g)&&!(g===now&&Math.abs(t-now)<=.52):Math.abs(g-t)>1)off1.push([r.enc,r.step,now,g,t]);}else if(g!==now)off1.push([r.enc,r.step,now,g,t]);
  if(r.n>1&&!(r.has&&!r.enc&&r.step&&r.step<r.n-1))M.last=g;return g;};
const rec=(tab,f)=>{const s=Math.sign(tab.at(-1)-tab[0]),e=Math.round(tab[0]+f*(tab.at(-1)-tab[0]));return {tab,n:tab.length,has:1,enc:e,step:tab.filter(t=>s*t<=s*e).length-1};};
const turn=async(tab,F,from,to,stepf=.02)=>{const o=[],k=Math.max(1,Math.round(Math.abs(to-from)/stepf));for(let i=0;i<=k;i++)o.push(await at(rec(tab,from+(to-from)*i/k),F));return o;};
const still=async(tab,F,f,n=10)=>{const o=[];for(let i=0;i<n;i++)o.push(await at(rec(tab,f),F));return o;};
const all=(o,v)=>o.every(y=>y===v),falls=o=>o.every((y,i)=>!i||y<=o[i-1]),rises=o=>o.every((y,i)=>!i||y>=o[i-1]),near=(g,w,t)=>Math.abs(g-w)<=t;
const button=()=>key('shortcut',400),anew=async(tab,f)=>{while(await get(34))await button();await at0(rec(tab,f));await button();M=fresh();};
const at0=async r=>{await plant(r);await run();};   // with the converter off
await set(HYB,1);
for(const [i,[l,v]] of [[0,9],[0,3],[0,0],[1,4],[2,4]].entries()){if(!part(i))continue;const [name,tab]=LENS[l],F=110+10*v,K=F-100,n=`${name}, ${F/100}x`,q=name==='20 values'?K*.35:K*.04+1.5;await set(TELE,v);off1=[];
  await anew(tab,.3);eq(`${n}: on below the last third: whole at once and stays there`,[all(await still(tab,F,.3),F),all([...await turn(tab,F,.3,.6),...await turn(tab,F,.6,.05),...await turn(tab,F,.05,.6)],F)],[true,true]);
  eq(`${n}: zooming in: never falls`,all(await turn(tab,F,.6,.83),F),true);
  const o=await turn(tab,F,.83,.6,.01),s=await still(tab,F,.6);eq(`${n}: turned back at 83 %: falls only with the ring, 1x soon after 67 %`,[falls(o),near(await prop(33650),100,q),near(o[8],100+K*.49,q+K*.12)],[true,true,true]);
  await anew(tab,.3);await turn(tab,F,.3,.83);await turn(tab,F,.83,.78,.01);const h=await still(tab,F,.78,12);eq(`${n}: the ring rests on the way: so does the picture, and short of its place on the ring`,[all(h.slice(7),h[7]),h[7]>100+K*.34+q/3||name==='20 values'],[true,true]);
  const u=await turn(tab,F,.78,1,.01);eq(`${n}: in again from there: never falls, whole at the long end`,[rises(u),(await still(tab,F,1)).at(-1)],[true,F]);
  const w=await turn(tab,F,1,.5,.01);eq(`${n}: and out from the long end: with the ring, 1x below 67 %`,[falls(w),near(w[16],100+K*.52,q+K*.12),w.at(-1)],[true,true,100]);
  const y=await turn(tab,F,.5,1,.01);eq(`${n}: in and out as ever`,[all(y.slice(0,12),100),rises(y),(await still(tab,F,1)).at(-1)],[true,true,F]);
  for(const [what,e] of [['at the long end (150 mm)',1],['where the lens stops a little short of its last value',name==='20 values'?1:.985]]){await anew(tab,e);const a=await still(tab,F,e),b=await turn(tab,F,e,.5,.01);
    await ZERO();await put(33650,0,F);await at(rec(tab,1),F);await still(tab,F,1);const c=await turn(tab,F,1,.5,.01);      // the same turn, followed from the end
    const same=b.every((g,i)=>near(g,c[i+b.length>c.length?Math.min(c.length-1,i+(c.length-b.length)):i],q));eq(`${n}: on ${what}: no jump, then the ring's own way out`,[all(a,F),falls(b),same,b.at(-1)],[true,true,true,100]);}
  await anew(tab,.75);const z=await still(tab,F,.75),z1=await turn(tab,F,.75,.9),z2=await turn(tab,F,.9,.4,.01);eq(`${n}: on inside the last third: whole, in: whole, out: falls with the ring to 1x`,[all(z,F),all(z1.slice(0,7),F),falls(z2),z2.at(-1)],[true,true,true,100]);
  eq(`${n}: every status as the model`,off1.slice(0,3),[]);}
if(part(5)){const [,tab]=LENS[0],F=200;await set(TELE,9);
  // one encoder value at a time, with statuses in between: a slow turn must not lose anything, and trembling must not add up
  await anew(tab,.3);await turn(tab,F,.3,.7);const slow=[];for(let e=178;e>=100;e--)for(let i=0;i<4;i++)slow.push(await at({...rec(tab,0),enc:e,step:tab.filter(t=>t<=e).length-1},F));eq('a very slow turn out, from 70 %: met the ring\'s own by 53 %',[falls(slow),slow[4*(178-130)]<=104,slow.at(-1)],[true,true,100]);
  await anew(tab,.3);await turn(tab,F,.3,.83);const e0=await turn(tab,F,.83,.78,.01),t=[];await still(tab,F,.78);for(let i=0;i<40;i++)t.push(await at({...rec(tab,.78),enc:197+i%2},F));eq('a trembling encoder on the way: the picture rests',new Set(t.slice(8)).size,1);
  // power-on: .bss is 0, the saved factor is whatever it was. The ring's own at once, in one status; a prime keeps the row's
  for(const [n,f,v,w] of [['off at the long end, on at the wide end: 1x',0,200,100],['the same at 30 %',.3,200,100],['off at 1x, on at the long end: whole',1,100,200],['left in the last third, same place: the same',.8,148,148],['off in between, on at the wide end: 1x',0,160,100]]){
    await put(33650,0,v);await ZERO();const first=await at(rec(tab,f),F),o=await still(tab,F,f);eq(`power-on with the converter on, ${n}`,[near(first,w,2),all(o,first)],[true,true]);}
  await put(33650,0,200);await ZERO();eq('power-on with a prime: the row\'s factor stays',[await at({tab:[5],n:1,has:1,enc:9,step:0},F),await at({tab:[5],n:1,has:1,enc:9,step:0},F)],[200,200]);
  {const st=await rd(0xa1c18af4,4);await put(33650,0,200);await ZERO();await wr(0xa1c18af4,[0,0,0,0]);const g=await at(rec(tab,0),F);await wr(0xa1c18af4,st);eq('  and before the feature block is loaded: 1x',g,100);}
  {const none={tab:[],n:0,has:0,enc:0,step:0};await put(33650,0,200);await ZERO();const g=[await at(none,F),await at(rec(tab,0),F)];eq('  and a status before the lens has told its zoom steps: waits, then 1x',g,[200,100]);}
  await at({tab:[5],n:1,has:1,enc:9,step:0},F);eq('  a zoom after a prime: the ring\'s own',await at(rec(tab,0),F),100);
  await put(33650,0,200);await ZERO();await still(tab,F,1);await put(0x9192,2,0x5501);eq('  the row\'s factor made smaller without setting the converter\'s: no more than it',(await still(tab,150,1)).at(-1),150);await put(0x9192,2,0x5001);await ZERO();
  await turn(tab,F,0,1);eq('  then in: follows as ever',(await still(tab,F,1)).at(-1),200);
  // the menu: only the two rows of the converter set the factor anew
  await put(33650,0,137);await ZERO();await set(2308,2);await set(2317,1);await set(2317,0);await set(2308,0);eq('other rows leave the factor alone',await prop(33650),137);
  await anew(tab,.3);await still(tab,F,.3);await set(TELE,4);eq('a new factor while it is held: whole at once, and held',all(await still(tab,150,.3),150),true);await set(TELE,9);
  await turn(tab,F,.3,1);await turn(tab,F,1,.3);await set(TELE,4);eq('  while it follows: the same',all(await still(tab,150,.3),150),true);
  await set(TELE,9);await set(HYB,0);await at0(rec(tab,.3));await set(HYB,1);eq('the option switched on while the converter is on: held',all(await still(tab,F,.3),200),true);}
// the converter's button always shows: on -> the whole factor; off when that shows, else the whole factor again, held
if(part(6)){const [,tab]=LENS[0],see=async()=>[await get(34),await prop(33650)];for(const v of [9,3,0]){const F=110+10*v,n=`the button, ${F/100}x`;await set(TELE,v);
    await anew(tab,0);eq(`${n}: on at the wide end`,[...await see(),all(await still(tab,F,0),F)],[1,F,true]);await button();eq('  and off',await see(),[0,100]);
    await anew(tab,1);await turn(tab,F,1,.3);eq('  in and out again: on, at 1x',await see(),[1,100]);await button();
    eq('  the button then: the whole factor, still on, and it stays',[...await see(),all([...await still(tab,F,.3),...await turn(tab,F,.3,.6),...await turn(tab,F,.6,.1)],F)],[1,F,true]);
    await button();eq('  and again: off',await see(),[0,100]);
    await anew(tab,1);await turn(tab,F,1,.73);await still(tab,F,.73);const low=await prop(33650);await button();eq('  nearer to 1x: the whole factor',[low<100+(F-100)/2,...await see()],[true,1,F]);
    await turn(tab,F,.73,1);await turn(tab,F,1,.95);await still(tab,F,.95);const high=await prop(33650);await button();eq('  nearer to the whole: off',[high>=100+(F-100)/2,...await see()],[true,0,100]);}
  await set(TELE,3);await anew(tab,1);await turn(tab,140,1,.2);{const st=await rd(0xa1c18af4,4);await wr(0xa1c18af4,[0,0,0,0]);await button();M=fresh();const o=[];for(let i=0;i<10;i++){await plant(rec(tab,.2));await run();o.push(await prop(33650));}await wr(0xa1c18af4,st);eq('the button before the feature block is loaded (Olympus sets 2x then): the whole factor',[await get(34),o.at(-1)],[1,140]);M.last=140;M.held=true;M.g=40;}
  await turn(tab,140,.2,1);await turn(tab,140,1,.2);eq('at 1x',await see(),[1,100]);await call(0x602a60f9,[0xe0,16],{d0:34,d1:0});await sleep(300);eq('switched off elsewhere than by the button: off',(await see())[0],0);
  await anew(tab,0);await at({tab:[5],n:1,has:1,enc:9,step:0},140);await button();eq('a prime: off',await see(),[0,100]);
  await button();await set(HYB,0);await put(33650,0,100);await button();eq('the option off: the button is Olympus\'s',await see(),[0,100]);await set(HYB,1);await button();}
off1=[];let x=5;const R=m=>(x=(x*1103515245+12345)&0x7fffffff)%m;   // steps only, short ranges, any place, any factor; each lens for 12 statuses
for(let i=0;i<25;i++){const n=1+R(32),tab=line(R(256),R(256),Math.max(2,n)).slice(0,n),has=+(R(4)>0),v=R(10);await put(0x9192,2,0x5001+((v+1)%10<<8));await ZERO();await put(33650,0,R(6)?100+R(101):R(400));
  for(let k=0;k<12;k++)await at({tab,n,has,enc:R(256),step:R(n+1)},110+10*v);}
eq('25 random lenses, 12 places each: as the model',off1.slice(0,2),[]);
await put(0x9192,2,0x5001);const tab=line(10,250,19),long={tab,n:19,has:1,enc:230,step:16};
const stays=async(n,after,r=long)=>{await plant(r);await put(33650,0,137);await wr(0xa1c18afc,[7,0,0,0]);await run();eq(n,[await prop(33650),await u32(0xa1c18afc)],[137,after]);};   // where it stays out it leaves its state (7), or notes that the converter was off (256)
await stays('a short status (encoder 0): stays',7,{...long,enc:0});
await set(HYB,0);await stays('Hybrid off: nothing',7);await put(0x9192,3,8);await stays('the bit without our tag: nothing',7);await set(HYB,1);
await put(33729,0,0);await stays('converter off: nothing',256);await put(33729,0,1);
const st=await rd(0xa1c18af4,4);await wr(0xa1c18af4,[1,0,0,0]);await stays('no feature block: nothing',7);await wr(0xa1c18af4,st);
await wr(0xa1c00608,[0,0,0,0]);await stays('no lens: nothing',7);await wr(0xa1c00608,Buffer.from(Uint32Array.of(REC).buffer));
await plant({tab:[5],n:1,has:1,enc:9,step:0});await put(33650,0,143);await run();eq('a prime: the row\'s factor, also after a zoom',await prop(33650),200);
const a=(await call(0x60175f8f,[0,4],{d2:0x22222222,d3:0x33333333,a2:0xaaaa2222,a3:0xaaaa3333})).regs,b=(await run()).regs,k=['d2','d3','a2','a3','sp'];eq('the caller\'s registers',k.map(r=>b[r]),k.map(r=>a[r]));
await plant(long);await put(33650,0,100);await wr(0xa1c18afc,[0,1,0,0]);await call(0x6014c2bd,[0xf0,36],{d0:0,a0:0});{const g=await prop(33650);eq('from the lens task\'s own routine: on its way in',g>130&&g<150,true);}
for(const k in AT)await wr(REC+AT[k][0],keep[k]);await put(33650,0,200);await key('shortcut',500);eq('the button: off',[await get(34),await get(33)],[0,100]);await set(HYB,0);
eq('running',(await(await fetch(B+'/api/status?after=-1',{headers:H})).json()).phase,'running');
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
