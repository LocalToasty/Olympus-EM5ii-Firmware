// barmenu.mjs T B [shots dir] : Custom Features' first row, Distance Bar (id 2287, bits 0x81): Off / Always / As MF Assist, by the keys, and its store (notes/49).
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B,D]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,300));return r;};
const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),sleep=await labTime(T,B);
const st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json();
const get=async id=>+(await dbg({op:'call',fn:N(0x602d6bc4),frame:[0,4],regs:{d0:id}})).regs.d0|0;
const set=async(id,v)=>{await dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:id,d1:v}});};
const prop=async i=>+(await dbg({op:'call',fn:N(0x60076bc6),frame:[0xc0,12],regs:{d0:i,d1:2,a0:0}})).regs.d0|0;
const key=async(id,ms=250)=>{for(const action of ['down','up'])await post('/api/input?sync=1',{type:'key',id,action});await sleep(ms);};
const frame=async n=>{if(D)fs.writeFileSync(`${D}/menu-${n}.png`,Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer()));};
let bad=0;const chk=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}${ok?'':'  '+JSON.stringify(g)+' want '+JSON.stringify(w)}`);};
await set(0x6f,21);await set(0x31,437);await set(437,6);await key('s1',2500);
const menu=async()=>{await key('menu',1200);for(let i=0;i<5;i++)await key('down',400);await key('right',500);};
await menu();chk('at first: Always',await get(2287),1);
// each value by the keys: the picker opens at the current one
const pick=async(way,n,shot)=>{await key('right',600);await frame(shot);for(let i=0;i<n;i++)await key(way,400);await key('ok',700);};
for(const [name,way,n,v,p] of [['As MF Assist','down',1,2,0x5081],['Off','up',2,0,0x5000],['Always','down',1,1,0x5001],['As MF Assist again','down',1,2,0x5081]]){
  await pick(way,n,'bar-picker-before-'+v);await frame('bar-row-'+v);chk(name,[await get(2287),await prop(0x9192)],[v,p]);}
for(const h of [0,1]){await set(2317,h);chk('beside Hide Info on Half-Press '+h,[await get(2287),await get(2317),await prop(0x9192)],[2,h,0x5081+32*h]);}
await set(2287,1);chk('Always: the half-press choice stays',[await get(2317),await prop(0x9192)],[1,0x5021]);
await set(2287,2);await set(2317,0);await set(2288,1);chk('beside another row',[await get(2287),await get(2288),await prop(0x9192)],[2,1,0x5083]);
await set(2288,0);await set(2287,1);chk('all back',await prop(0x9192),0x5001);
chk('running',(await st()).phase,'running');
console.log(bad?`${bad} FAILED`:'ALL PASS');
process.exitCode=bad?1:0;
