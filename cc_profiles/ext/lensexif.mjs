#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// lensexif.mjs TOKEN BASE: the focal length a photo's Exif gets (notes/72): the lens's own, and with the lens taken off the IBIS focal length (setting
// 263). om-emu writes its photos' Exif itself, so this runs the camera's own piece of code (0x60240cb3 to 0x60240ce4, the lens's values and the focal
// length into the shot's record) on a blank record. The lens is taken off by the camera's own routine that
// marks it gone (0x60147f91, flags at 0xa1c00364), as om-emu's lens-release switch does nothing on this body.
import {labTime} from '../labtime.mjs';
const [T,B]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();await labTime(T,B);
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(`${q.op}: ${r.error.type} ${r.error.message}`.slice(0,300));return r;};
const N=a=>'0x'+(a-0x10021020).toString(16);                       // N: addresses in om-emu's notation
const call=async(fn,frame,regs)=>+(await dbg({op:'call',fn:N(fn),frame,regs})).regs.d0;
const get=async id=>await call(0x602d6bc4,[0,4],{d0:id})&0xffff,set=(id,v)=>call(0x602a6050,[0xc0,12],{d0:id,d1:v});
let bad=0;const eq=(n,g,want)=>{const ok=JSON.stringify(g)===JSON.stringify(want);bad+=!ok;console.log(`${ok?'PASS':'FAIL'} ${n}: ${JSON.stringify(g)}${ok?'':` (want ${JSON.stringify(want)})`}`);};
const IBIS=263,SP=0x10000,FRAME=64,OVER=2388,STAB=19252;          // the record at scratch + 0, the caller's stack at SP; its (4,sp) is the record
const shot=async(over=0,under=10)=>{                              // over, under: what is in the record before, 0 / 10 in a new one
  const r=await dbg({op:'call',fn:N(0x60240a76),entry:N(0x60240cb3),stops:[N(0x60240ce4)],frame:[0xf0,FRAME],scratch:0x12000,sp:`scratch+${SP}`,
    mem:[[`scratch+${SP-FRAME+4}`,'=scratch'],[`scratch+${OVER}`,`=${over}`],[`scratch+${OVER+4}`,`=${under}`]],read:[[`scratch+${OVER}`,8],[`scratch+${STAB}`,4]]});
  if(r.end!=='stop')throw Error('ended by '+r.end);
  const [f,s]=r.reads.map(x=>Buffer.from(x.hex,'hex'));return [f.readUInt32LE(0),f.readUInt32LE(4),s.readUInt32LE(0)];};
const lens=async()=>+(await dbg({op:'call',fn:N(0x6014ff1b),frame:[0x80,8],regs:{d0:0}})).regs.a0!==0;
const was=await get(IBIS),own=await shot();
eq('with a lens: its focal length, over 1, and ten times it to the stabiliser',[await lens(),own[0]>0,own[1],own[2]],[true,true,1,own[0]*10]);
await set(IBIS,1350);eq('  whatever the setting',await shot(),own);
const flags=(await dbg({op:'read',addr:'0xa1c00364',size:4})).hex;await dbg({op:'call',fn:N(0x60147f91),frame:[0x80,4],regs:{}});eq('the lens is off',await lens(),false);
for(const v of [80,500,1350,10000]){await set(IBIS,v);eq(`IBIS set to ${v/10} mm`,[await get(IBIS),await call(0x60076bc6,[0xc0,12],{d0:0x9132,d1:0,a0:0})&0xffff],[v,v]);
  const want=[v/10,1,v],g=await shot();eq('  Exif over, under, the stabiliser\'s',g,want);
  eq('  the same record again',await shot(g[0],g[1]),want);}
await set(IBIS,was);await dbg({op:'write',addr:'0xa1c00364',hex:flags});eq('the lens is back, and its focal length',[await lens(),await shot()],[true,own]);
eq('running',(await(await fetch(B+'/api/status?after=-1',{headers:H})).json()).phase,'running');
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
