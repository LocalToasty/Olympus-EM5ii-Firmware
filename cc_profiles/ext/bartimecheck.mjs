// bartimecheck.mjs T B [live|pmf] : (one half alone: each takes about a minute) Custom Features > Distance Bar. As MF Assist (2): the bar is there while stock's MF Assist
// runs, started by the focus ring (0x61983c24 = 1; 2 = the peaking button, 0 = not), and nothing else brings it up: not focus (AF), zoom or aperture. The word is written here,
// as om-emu has no focus ring. The Preset MF screen keeps its scale. The ticks are om-emu's own, counted by a probe.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B,PART]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const S=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url))).block;
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,300));return r;};
const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),sleep=await labTime(T,B);
const st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json();
const rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex'),u32=async a=>(await rd(a,4)).readUInt32LE(0);
const wr=(a,v)=>{const b=Buffer.alloc(4);b.writeUInt32LE(v);return dbg({op:'write',addr:hx(a),hex:b.toString('hex')});};
const set=(i,v)=>dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:i,d1:v}}),get=async id=>+(await dbg({op:'call',fn:N(0x602d6bc4),frame:[0,4],regs:{d0:id}})).regs.d0;
const act=async(id,action)=>{await post('/api/input?sync=1',{type:'key',id,action});await sleep(400);};
const key=async(...k)=>{for(const id of k){await act(id,'down');await act(id,'up');await sleep(600);}};
let bad=0;const chk=(n,ok,x='')=>{bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}  ${JSON.stringify(x)}`);};
await key('s1');await sleep(6000);                           // the blocks are loaded by then
const X=await u32(0xa1c18af4),PK=await u32(X+S.hud_ptr),P=PK+7360,rec=await u32(0xa1c00608),lens=v=>wr(rec+12,v);
await dbg({op:'probe',pcs:[N(X+S.hud_update)],mem:[]});
const ticks=async()=>(await dbg({op:'hits',limit:1000})).hits.length;                 // since the last call
const wait=async n=>{await ticks();for(let k=0,i=0;k<n;k+=await ticks()){if(++i>200)throw Error('no live-view ticks');await sleep(30);}};
const widgets=async()=>{const w=await rd(P+4,48);return [...Array(12).keys()].map(i=>w.readUInt32LE(4*i));};
const vis=async w=>await u32(w+16)&1,shown=async()=>{let n=0;for(const w of await widgets())n+=await vis(w);return n;};
const mfa=v=>wr(0xa1983c24,v),white=()=>u32(P+92);           // stock's MF Assist: 0 not running, 1 by the ring, 2 by the button
// most parts seen in the 12 ticks after a change
const most=async change=>{await change();await ticks();let m=0;for(let i=0,k=0;k<12;k+=await ticks()){if(++i>200)throw Error('no live-view ticks');m=Math.max(m,await shown());await sleep(30);}return m;};
let v,x1;
if(PART!=='pmf'){
await set(290,0);await set(2287,1);await lens(1500);await wait(12);chk('Always: 12 ticks without a change: stays',(v=await shown())===12,v);
await set(2317,1);await act('s1','down');await wait(3);chk('Always, Hide Info on Half-Press On, held: hidden',(v=await shown())===0,v);
await act('s1','up');await wait(3);chk('let go, nothing changed: back',(v=await shown())===12,v);await set(2317,0);
for(const [i,n,w] of [[0,'Image Only: not there',0],[17,'histogram: there',12],[0,'Image Only again: not there',0]]){await set(28,i);await wait(4);chk('Always, '+n,(v=await shown())===w,v);}
await lens(1700);await wait(3);chk('Always, Image Only, focus moved: not there',(v=await shown())===0,v);await set(28,1);await wait(4);chk('Always, basic screen again: back',(v=await shown())===12,v);
await set(2287,0);await wait(3);chk('Off: gone',(v=await shown())===0,v);await lens(1200);await wait(3);chk('and focus moved: stays gone',(v=await shown())===0,v);
await mfa(0);await set(2287,2);await wait(4);chk('As MF Assist, MF Assist not running: not there',(v=await shown())===0,v);
for(const [n,f] of [['focus moved (AF)',()=>lens(1000)],['the aperture changed',()=>wr(P+60,1)],['zoomed',()=>wr(P+56,1)]])chk(n+': never shows',(v=await most(f))===0,v);
await mfa(1);await wait(3);chk('the ring started MF Assist: all of it there',(v=await shown())===12,v);x1=await white();
await wait(20);chk('20 ticks on, still running: still there',(v=await shown())===12,v);
await lens(3000);await wait(3);chk('focus moved while it runs: its mark moves',(v=[await shown(),x1,await white()])[0]===12&&v[2]>v[1],v);
await act('s1','down');await set(2317,1);await wait(3);chk('Hide Info on Half-Press On, held: hidden',(v=await shown())===0,v);await act('s1','up');await set(2317,0);await mfa(1);await wait(3);chk('let go, still running: back',(v=await shown())===12,v);
await mfa(0);await wait(3);chk('MF Assist ended: all of it gone',(v=await shown())===0,v);
await mfa(2);chk('the peaking button started it: not there',(v=await most(()=>{}))===0,v);await mfa(0);
await set(28,0);await wait(4);chk('Image Only, not running: not there',(v=await most(()=>lens(4000)))===0,v);
await mfa(1);await wait(3);chk('Image Only, the ring: there',(v=await shown())===12,v);await mfa(0);await wait(3);chk('and gone',(v=await shown())===0,v);await set(28,1);
}
if(PART!=='live'){
// the Preset MF screen, as followtest.mjs opens it
for(const [i,x] of [[536,0],[290,0],[1019,0],[1024,0],[2001,1]])await set(i,x);
await key('s1','ok');await key('right','right','down','down');await key('ok');
for(let i=0;i<6&&await get(290)!==1&&await get(2001)!==1;i++)await key('right');
await set(2287,1);await set(28,0);await key('info');chk('on the Preset MF screen',(v=(await st()).gui)==='0x0205',v);
await sleep(4000);chk('4 s there, with Always and Image Only: its scale stays',(v=await shown())===12,v);
await mfa(0);await set(2287,2);await sleep(4000);chk('and 4 s with As MF Assist, not running',(v=await shown())===12,v);await set(28,1);
for(const h of [0,1]){await set(2317,h);await act('s1','down');await sleep(1500);v=[await shown(),(await st()).gui,await u32(await u32(0x615e78dc)+48)];await act('s1','up');chk(`half-pressed there, Hide Info on Half-Press ${h?'On':'Off'}: its scale stays`,v[0]===12&&v[1]==='0x0205',v);}
await set(2317,0);await sleep(1000);
await key('ok');for(let i=0;i<4&&(await st()).panel!==10;i++)await key('s1');chk('live view again',(v=(await st()).panel)===10,v);
await wait(3);chk('not there, MF Assist not running',(v=await most(()=>lens(2000)))===0,v);
await mfa(1);await wait(3);chk('the ring: there',(v=await shown())===12,v);await mfa(0);await wait(3);chk('and gone',(v=await shown())===0,v);
}
await set(2287,1);await wait(12);chk('Always again: there, and stays',(v=await shown())===12,v);
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
