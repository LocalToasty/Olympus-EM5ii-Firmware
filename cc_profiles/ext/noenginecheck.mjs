// noenginecheck.mjs T B [shots dir] : make_ext.py with LOOKS = 0, in om-emu with LOOKS.BIN on the card and the example photo: the card's looks are not read,
// Color Creator has Olympus's name, wheel and white balance, Custom Features has no Looks Pack row, and the camera goes on after Screenshot (it shares the half-press hook); its file: card.mjs ls.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B,DIR]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const {block:S,block2:S2}=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url)));
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,300));return r;};
const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),sleep=await labTime(T,B);
const st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json();
const rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex'),u32=async a=>(await rd(a,4)).readUInt32LE(0);
const call=async(fn,frame,regs)=>(await dbg({op:'call',fn:N(fn),frame,regs})).regs;
const get=async id=>+(await call(0x602d6bc4,[0,4],{d0:id})).d0|0,set=(id,v)=>call(0x602a6050,[0xc0,12],{d0:id,d1:v});
const wide=async a=>{const b=await rd(a,64);let t='';for(let i=0;i<64&&b.readUInt16LE(i);i+=2)t+=String.fromCharCode(b.readUInt16LE(i));return t;};
const string=async id=>wide(+(await call(0x60bc57e0,[0x80,8],{d0:id})).a0);
const key=async(id,ms=250)=>{for(const action of ['down','up'])await post('/api/input?sync=1',{type:'key',id,action});await sleep(ms);};
const dial=async(id,detents)=>{await post('/api/input?sync=1',{type:'dial',id,detents});await sleep(400);};
const shot=async n=>{if(DIR)fs.writeFileSync(`${DIR}/${n}.png`,Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer()));};
let bad=0;const chk=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}${ok?'':'  '+JSON.stringify(g)+' want '+JSON.stringify(w)}`);};
chk('built with LOOKS = 0','cf_looks' in S||'ls_key' in S2,false);
await set(0x6f,21);await key('s1',2500);
const blk=await u32(0xa1c18af4);chk('the block has loaded',blk>2,true);
chk('LOOKS.BIN is not read',await u32(0xa1c18afc),0);
const cc=await string(1270);chk('Color Creator has its own name',/^[A-Z]\w+ ?\w*/.test(cc)&&cc,'Color Creator');
chk('  and in playback',(await rd(0x60bd9c4d,3)).toString('hex'),'2ff604');
// white balance: the camera's rule, as stock, holds it at Auto in Color Creator
chk('the white balance rules are stock\'s',await Promise.all([0x60372e8c,0x60372ec8,0x60372edc,0x60372ea0,0x60372eb4].map(async a=>(await rd(a,2)).readUInt16LE(0))),[1,1,1,1,1]);
// the menu
const big=await u32(blk+S.big_ptr),text=async a=>{const b=await rd(a,48);return b.toString('latin1',0,b.indexOf(0));};
const names=[];for(let i=0;i<7;i++)names.push(await text(await u32(big+S.cf_names+12*i+8)));
chk('Custom Features\' rows',names,['Distance Bar','Stacking, Any Lens','Unlock Movie Time Limit','Hide Info on Half-Press','Digital Tele-converter','Hybrid Digital TC','Minimum Shutter Speed']);
await key('menu',1200);for(let i=0;i<5;i++)await key('down',400);await key('right',500);await shot('menu');
for(let i=0;i<7;i++)await key('down',400);await key('right',900);chk('Firmware, the last row, only shows its value',(await st()).panel,211);await shot('menu-last');
for(let k=0;k<4&&(await st()).gui!=='0x0108';k++)await key('menu',900);chk('back in live view',(await st()).gui,'0x0108');
// the wheel
await set(0x31,437);await set(437,6);for(let k=0;k<6&&!/^0x02/.test((await st()).gui);k++)await key('exp',1200);
chk('the wheel opens',(await st()).gui,'0x0202');await shot('wheel');
const pos=async()=>[await get(617),await get(618)],p0=await pos();await dial('main',1);const p1=await pos();await dial('sub',1);const p2=await pos();
chk('  its dials turn',[p1[1]!==p0[1],p2[0]!==p1[0]],[true,true]);await shot('wheel-turned');
await key('ok',1200);await key('s1',1500);chk('  live view and a half-press after it',[(await st()).gui,(await st()).phase],['0x0108','running']);await shot('live');
// a look number above 29, as 1.3.0 can leave it, meets Olympus's own wheel
for(const v of [30,32]){await set(617,v);await key('s1',1200);for(let k=0;k<6&&!/^0x02/.test((await st()).gui);k++)await key('exp',1200);
  const a=(await st()).gui;await shot('wheel-'+v);await dial('sub',1);await dial('main',1);const n=await get(617);await key('ok',1200);await key('s1',1200);
  chk(`left at look ${v}: wheel, dials, live view`,[a,n>=0&&n<30,(await st()).gui,(await st()).phase],['0x0202',true,'0x0108','running']);}
// Screenshot on Fn1 (0x2f), whose hook's exit is ours now: the camera goes on, and the runner finds the file on the card
await set(0x2f,0x3d1);await post('/api/input?sync=1',{type:'key',id:'fn1',action:'down'});await sleep(4000);await post('/api/input?sync=1',{type:'key',id:'fn1',action:'up'});await sleep(1500);
await key('s1',1500);chk('after Screenshot, a half-press',[(await st()).gui,(await st()).phase],['0x0108','running']);
process.exitCode=bad?1:0;
