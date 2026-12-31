// barringcheck.mjs T B : Distance Bar As MF Assist with stock's own events: the focus ring turned (OLY_CHANGE_FOCUS_RING, 0x1020000) shows the bar for about a second, and starts MF Assist with Magnify or Peaking,
// its time-out (callback 231, CBS_MF_ASSIST_END; om-emu's timer 4 doesn't fire) ends it. With Magnify live view is another panel (13), made anew each way: the bar must be on it.
// The bar follows the camera's notifier of a turn (0x607aff44, CapTak_NotifyTurnFocusRingObserver). om-emu does not run that task, so notify() calls it with an object made here.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const S=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url))).block;
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(20000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,400));return r;};
const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),sleep=await labTime(T,B);
const rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex'),u32=async a=>(await rd(a,4)).readUInt32LE(0);
const wr=(a,...v)=>{const b=Buffer.alloc(4*v.length);v.forEach((x,i)=>b.writeUInt32LE(x>>>0,4*i));return dbg({op:'write',addr:hx(a),hex:b.toString('hex')});};
const set=(i,v)=>dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:i,d1:v}});
const act=async(id,action)=>{await post('/api/input?sync=1',{type:'key',id,action});await sleep(400);};
let bad=0;const chk=(n,ok,x='')=>{bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}  ${JSON.stringify(x)}`);};
await dbg({op:'probe',pcs:[N(0x60ba7d59)],mem:[]});await act('s1','down');await act('s1','up');await sleep(6000);
const app=+(await dbg({op:'hits',limit:50})).hits[0].regs.a0,send=await u32(await u32(app)+8);                 // the GUI app, from its callback entry; send(app, {event, argument})
const P=await u32(await u32(0xa1c18af4)+S.hud_ptr)+7360,rec=await u32(0xa1c00608),ev=await u32(P+84)+6000,G=0xa19bf8dc;   // ev: past the bar's two bitmaps
// this: +20 = an object whose second virtual function only returns (0x605addb4); the event the notifier makes for it goes nowhere
const notify=async()=>{const o=ev+64;await wr(o+20,o+32);await wr(o+32,o+40);await wr(o+44,0x605addb4);await dbg({op:'call',fn:N(0x607aff44),frame:[0,0],regs:{a0:o,d0:0}});};
const ring=async()=>{await notify();await wr(ev,0x1020000,1,0,0);await dbg({op:'call',fn:N(send+3),frame:[0,4],regs:{a0:app,a1:ev}});await sleep(900);};
const end=async()=>{await dbg({op:'call',fn:N(0x60ba7d5e),frame:[0xf0,56],regs:{d0:33,d1:231,a0:app,a1:0}});await sleep(900);};
const now=async()=>{const p=await u32(G+412),w=await rd(P+4,48);let n=0;for(let i=0;i<12;i++)n+=await u32(w.readUInt32LE(4*i)+16)&1;           // [MF Assist, live view or Magnify's panel, bar parts on it]
  return [await u32(0xa1983c24),{0x60eb5ba0:'live',0x60ebe578:'magnify'}[await u32(p)]??'?',await u32(P)===p?n:0];};
const is=(v,...w)=>JSON.stringify(v)===JSON.stringify(w);let v;
await set(290,0);await set(25,1);await set(28,1);await set(2287,2);
// how long, in live-view ticks (6.6 a second on the camera, 5 here): 7 are about a second
await dbg({op:'probe',pcs:[N(await u32(0xa1c18af4)+S.hud_update)],mem:[]});const ticks=async()=>(await dbg({op:'hits',limit:1000})).hits.length;
const turn=async()=>{await ticks();await notify();},till=async n=>{await ticks();for(let k=0,i=0;k<n;k+=await ticks()){if(++i>300)throw Error('no ticks');await sleep(20);}};
for(const [name,m,panel] of [['Peaking',0,'live'],['Magnify',1,'magnify']]){
await set(284,m);await set(567,1-m);await wr(rec+12,1500);await sleep(900);chk(name+': focus moved, no ring: no bar',is(v=await now(),0,'live',0),v);
for(const again of ['',' again']){await ring();chk(name+': ring turned'+again+': bar',is(v=await now(),1,panel,12),v);await end();await till(9);chk(name+': timed out'+again+': gone',is(v=await now(),0,'live',0),v);}
}
await set(567,0);await set(284,0);
await turn();await till(2);chk('Magnify and Peaking off: the ring turned: bar',is(v=await now(),0,'live',12),v);await turn();await till(4);await turn();await till(3);chk('turned again within the second: still there',is(v=await now(),0,'live',12),v);
await till(9);chk('and gone about a second after the last turn',is(v=await now(),0,'live',0),v);
await act('s1','down');await turn();await till(2);chk('while half-pressed: bar',(v=await now())[2]===12,v);await act('s1','up');await till(9);
await set(2287,1);await turn();await till(9);await set(2287,2);await till(3);chk('turned with Always, then As MF Assist: no bar left over',is(v=await now(),0,'live',0),v);
await set(28,0);await turn();await till(2);chk('Image Only: bar',is(v=await now(),0,'live',12),v);await till(9);chk('and gone',is(v=await now(),0,'live',0),v);await set(28,1);
await set(284,1);await set(25,0);await set(78,0);await ring();chk('S-AF: MF Assist is not started',(v=await now())[0]===0&&v[1]==='live',v);await till(9);await set(25,1);
await set(2287,1);await sleep(900);await ring();chk('Always: not on the Magnify screen, as before',is(v=await now(),1,'magnify',0),v);await end();chk('and back after it',is(v=await now(),0,'live',12),v);
await set(2287,0);await ring();chk('Off: no bar',is(v=await now(),1,'magnify',0),v);await end();
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
