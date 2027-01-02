#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// minsscheck.mjs TOKEN BASE SCENE.json menu|plan|stock [SHOTDIR]: Custom Features' Minimum Shutter Speed (id 2308, property 0x919 element 3; notes/66).
// menu: the row, its five choices by the keys, what they store. plan: the limit and the planned shutter speed in P and A with both shutters. stock: a
// flash, movie, High Res Shot, the other modes and a wrong stored value leave stock's limit. om-emu plans the exposure only after an input.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B,SCENE,PART,DIR]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const {block:S,block2:S2}=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url)));
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json(),sleep=await labTime(T,B);
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(`${q.op}: ${r.error.type} ${r.error.message}`.slice(0,200));return r;};
const N=a=>'0x'+(a-0x10021020).toString(16),hx=a=>'0x'+(a>>>0).toString(16),s16=v=>(v<<16)>>16;       // N: addresses in om-emu's notation
const call=async(fn,frame,regs)=>+(await dbg({op:'call',fn:N(fn),frame,regs})).regs.d0;
const get=async id=>s16(await call(0x602d6bc4,[0,4],{d0:id})),set=(id,v)=>call(0x602a6050,[0xc0,12],{d0:id,d1:v});
const prop=(p,i=0)=>call(0x60076bc6,[0xc0,12],{d0:p,d1:i,a0:0}),putProp=(p,i,v)=>call(0x60076c9d,[0x80,28],{d0:p,d1:i,a0:0,a1:v});
const input=async q=>{const r=await post('/api/input?sync=1',q);if(!r.result||r.result.error)throw Error(JSON.stringify(r).slice(0,300));};
const key=async(id,ms=300)=>{for(const action of ['down','up'])await input({type:'key',id,action});await sleep(ms);};
const rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex'),u32=async a=>(await rd(a,4)).readUInt32LE(0),w=(addr,hex)=>dbg({op:'write',addr,hex});
const text=async a=>(await rd(a,60)).toString('latin1').replace(/\0.*$/s,''),shot=async n=>{if(DIR)fs.writeFileSync(`${DIR}/minss-${n}.png`,Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer()));};
let bad=0;const eq=(n,g,want)=>{const ok=JSON.stringify(g)===JSON.stringify(want);bad+=!ok;console.log(`${ok?'PASS':'FAIL'} ${n}: ${JSON.stringify(g)}${ok?'':` (want ${JSON.stringify(want)})`}`);};
const SS=2308,ROW=6+('cf_looks' in S)+('ls_key' in S2),P=3,A=2,SITE=0x605b46da,LIMIT=0x605b46fb;    // d0 there: log2 of 2 x the focal length, at least 1/32; the limit
if(await u32(0xa1c18af4)<3){await key('s1',2500);}

if(PART==='menu'){
  const B2=await u32(await u32(0xa1c18af4)+S.big_ptr);
  eq('name',await text(await u32(B2+S.cf_names+12*ROW+8)),'Minimum Shutter Speed');
  eq('blank camera: Stock, nothing stored',[await get(SS),await prop(0x9192,3)],[0,0]);
  const others=()=>Promise.all([2287,2288,2289,2290,2291,2292,2317,2318,2366].map(get)),before=await others();
  await key('menu',1200);for(let i=0;i<5;i++)await key('down',350);await key('right',500);for(let i=0;i<ROW;i++)await key('down');await shot('row');
  for(const [name,way,n,v] of [['1/30','down',1,1],['1/F','down',3,4],['1/125','up',1,3],['1/60','up',1,2],['Stock','up',2,0]]){
    await key('right',600);await shot('picker-'+v);for(let i=0;i<n;i++)await key(way,350);await key('ok',700);await shot('row-'+v);eq(name,[await get(SS),await prop(0x9192,3)],[v,0x5300+v]);}
  eq('the other rows as before',await others(),before);
  await set(SS,2);await set(2317,1);eq('beside Hide Info on Half-Press',[await get(SS),await get(2317),await prop(0x9192,2)],[2,1,0x5021]);await set(2317,0);
  await set(2366,1);eq('beside Hybrid Digital TC',[await get(SS),await get(2366),await prop(0x9192,3)],[2,1,0x530a]);await set(SS,4);await set(2366,0);eq('  and back',[await get(SS),await prop(0x9192,3)],[4,0x5304]);await set(SS,0);
}else{
  await input(JSON.parse(fs.readFileSync(SCENE,'utf8')));await set(6,0);await set(239,0);await set(174,1536);
  await dbg({op:'probe',pcs:[SITE,LIMIT].map(N)});
  let tvAt=0,prog=null,iauto=false;const plan=async(ev,mode=P)=>{await input({type:'scene',change:{ev}});await input({type:'switch',id:'mode_dial',value:mode===P?A:P});await input({type:'switch',id:'mode_dial',value:mode});await dbg({op:'hits'});
    await key('s1',500);const all=(await dbg({op:'hits'})).hits,h=all.filter(x=>+x.regs.pc===LIMIT);const at=all.filter(x=>+x.regs.pc===SITE).at(-1);prog=at?(await rd(+at.regs.a2+3,1))[0]:null;tvAt=s16(+(all.filter(x=>+x.regs.pc===SITE).at(-1)?.regs.d0??0));return [h.length?s16(+h.at(-1).regs.d0):null,await get(3000)];};
  await plan(6);const TV=tvAt;
  const near=(a,b)=>Math.abs(a-b)<=3,clamp=e=>e?Math.min(1109,TV):Math.max(1536,TV);
  console.log(`focal length ${(2**(TV/256)/2).toFixed(1)} mm`);
  const limit=async(n,want,ev=6,mode=P)=>{const [l,tv]=await plan(ev,mode);eq(n,near(l,want),true);return tv;};
  if(PART==='plan')for(const e of [0,1]){let held=0;await set(768,e);const n=e?'electronic':'mechanical';
    for(const [v,want] of [[0,clamp(e)],[1,1280],[2,1536],[3,1792],[4,TV]]){await set(SS,v);const [l,tv]=await plan(5);
      eq(`${n}, ${['Stock','1/30','1/60','1/125','1/F'][v]}: limit`,near(l,want),true);if(await get(3002)<2304&&++held)eq('  planned no slower, ISO not at its upper limit',tv>=want-3&&tv<want+60,true);else console.log(`  ISO at its upper limit, planned 1/${2**(tv/256)|0}`);}
    eq(`${n}: the planned speed was checked`,held>0,true);
    await set(SS,2);await limit(`${n}, A, 1/60`,1536,7,A);const [,tv]=await plan(1);eq(`${n}, very dark: slower, at the upper ISO`,[tv<1536,await get(3002)],[true,2304]);}
  else{
    await set(SS,3);await set(768,1);await limit('no flash: ours',1792);
    // a flash that is on and ready, as the hot shoe's reply leaves it; 0x618acc04 = 255: the plan reads setting 907. Stock keeps 907 at 0 with the electronic shutter, so mechanical here
    await set(768,0);for(const [a,h] of [['0x6186a330','0200'],['0x6186a140','0000'],['0x6186a139','02'],['0x6186a168','0100'],['0x618acc04','ff']])await w(a,h);
    await set(16,1);{const [l]=await plan(6);eq('a flash fires: stock\'s limit',[await get(907),near(l,clamp(0))],[1,true]);}
    for(const [a,h] of [['0x6186a330','0000'],['0x6186a139','00'],['0x6186a168','0000']])await w(a,h);await set(16,0);
    await limit('the flash off again: ours',1792);
    await putProp(0xea51,0,1);{const [l]=await plan(6);eq('movie: stock\'s limit',[await prop(0xea51)&255,near(l,clamp(0))],[1,true]);}await putProp(0xea51,0,0);
    await set(762,1);{const [l]=await plan(6);eq('High Res Shot: stock\'s limit',[await get(762),near(l,clamp(1))],[1,true]);}await set(762,0);
    await limit('back to a picture: ours',1792);
    // every other place of the dial: the same limit with a choice as with Stock, or no plan with one. The dial is turned away in between
    for(const m of [0,1,4,5,6,7,8]){const r=[];for(const v of [0,3]){await set(SS,v);r.push((await plan(6,m))[0]);}eq(`dial ${m}, program ${prog}: as Stock`,r[1],r[0]);if(prog===3&&r[1]!==null&&await get(24)===7)iauto=true;}
    eq('  iAUTO planned as P among them',iauto,true);
    await set(2366,1);await set(SS,3);await limit('with Hybrid Digital TC on: ours',1792);await set(2366,0);
    await putProp(0x9192,3,0x5305);await limit('5, no choice of ours: Stock',clamp(0));eq('  and the row says so',await get(SS),0);
    await putProp(0x9192,3,3);await limit('without our tag: Stock',clamp(0));await set(SS,0);
    await limit('Stock',clamp(0));
  }
  await dbg({op:'probe',pcs:[]});
}
eq('running',(await(await fetch(B+'/api/status?after=-1',{headers:H})).json()).phase,'running');
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
