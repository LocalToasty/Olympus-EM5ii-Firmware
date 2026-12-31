#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// expmcheck.mjs TOKEN BASE SCENE.json [SHOTDIR]: exposure compensation in M with Auto ISO (notes/63): what the metering uses in each mode, the ISO the
// camera then plans, and the value the EV number and bar show: the meter reading; with Auto ISO and compensation set, the compensation plus a reading of 1/3 EV or more. om-emu plans the exposure only after an input.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B,SCENE,DIR]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json(),sleep=await labTime(T,B);
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(`${q.op}: ${r.error.type} ${r.error.message}`.slice(0,200));return r;};
const N=a=>'0x'+(a-0x10021020).toString(16),s16=v=>(v<<16)>>16;                    // addresses in om-emu's notation
const call=async(fn,frame,regs)=>+(await dbg({op:'call',fn:N(fn),frame,regs})).regs.d0;
const get=async id=>s16(await call(0x602d6bc4,[0,4],{d0:id})),set=(id,v)=>call(0x602a6050,[0xc0,12],{d0:id,d1:v});
const input=async q=>{const r=await post('/api/input?sync=1',q);if(!r.result||r.result.error)throw Error(JSON.stringify(r).slice(0,300));};
const dial=v=>input({type:'switch',id:'mode_dial',value:v}),movie=v=>call(0x60076c9d,[0x80,28],{d0:0xea51,d1:0,a0:0,a1:v});
const half=async()=>{for(const action of ['down','up'])await input({type:'key',id:'s1',action});await sleep(700);};
const gates=async()=>{const o=[];for(const m of [3,4,5,6,58,90])o.push(s16(await call(0x605dd982,[0,4],{d0:m})));return o.join();};
const M=0,P=3,A=2,AUTO=0,FIXED=1536,SHOWS=0x606d3e9b;          // SHOWS: the value to show is in d0
const shown=async()=>{const h=(await dbg({op:'hits'})).hits.filter(x=>+x.regs.pc===SHOWS);return h.length?s16(+h.at(-1).regs.d0):null;};
const state=async()=>[await get(3002)/256,await get(3004),await shown()].join();   // the ISO in use (5 = 100, 6 = 200), the meter reading, what is shown
const apply=async(iso,comp,ev,mode=M)=>{await set(6,iso);await set(2,comp*256);await input({type:'scene',change:{ev}});await dial(mode===P?A:P);await dial(mode);await dbg({op:'hits'});await half();return state();};
const shot=async n=>{if(DIR)fs.writeFileSync(`${DIR}/expm-${n}.png`,Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer()));};
let bad=0;const eq=(n,got,want)=>{const ok=String(got)===String(want);bad+=!ok;console.log(`${ok?'PASS':'FAIL'} ${n}: ${got}${ok?'':` (want ${want})`}`);};

await input(JSON.parse(fs.readFileSync(SCENE,'utf8')));
await set(239,0);                                                                  // ISO-Auto: All
await dbg({op:'probe',pcs:[N(SHOWS)]});
await set(2,256);await set(6,AUTO);eq('gate auto',await gates(),'256,256,256,256,0,0');
await movie(1);eq('gate movie',await gates(),'256,256,256,0,0,0');await movie(0);
await set(6,FIXED);eq('gate fixed',await gates(),'256,256,256,0,0,0');
eq('within',await apply(AUTO,1,12),[7,0,256]);await shot('within');
eq('low limit',await apply(AUTO,-2,12),[5,256,-256]);await shot('low');
eq('high limit',await apply(AUTO,1,8),[9,-512,-256]);await shot('high');
// the user's own upper limit (ISO-Auto Set, setting 112: 9 * 256 = 1600 on a blank camera)
await set(112,8*256);eq('limit set to 800',await apply(AUTO,1,10),[8,-256,0]);await set(112,10*256);eq('limit set to 3200',await apply(AUTO,1,9),[10,0,256]);await set(112,9*256);
eq('just inside 1/3 EV',await apply(AUTO,1,9.7),[9,-77,256]);eq('just outside',await apply(AUTO,1,9.5),[9,-128,128]);
eq('zero',await apply(AUTO,0,12),[6,0,0]);eq('zero, just too bright',await apply(AUTO,0,13.3),[5,77,77]);   // no compensation: as stock
{const [iso,m,v]=(await apply(AUTO,0,15)).split(',');eq('zero, too bright',[iso,v,m>77],[5,m,true]);}
for(const c of [-2,0,2])eq(`fixed ${c}`,await apply(FIXED,c,12),[6,0,0]);await shot('fixed');
await apply(AUTO,1,12);const live=[];for(const iso of [AUTO,FIXED,AUTO]){await set(6,iso);await half();live.push(await get(3002)/256);}eq('toggle',live,[7,6,7]);
eq('P',(await apply(AUTO,1,12,P)).split(',')[2],256);
await set(2,0);await dbg({op:'probe',pcs:[]});
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
