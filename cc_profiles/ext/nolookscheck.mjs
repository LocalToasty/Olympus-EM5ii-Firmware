// nolookscheck.mjs T B [shots dir] : make_ext.py with LOOKS = 1 and LOOKS_UI = 0, in om-emu with LOOKS.BIN on the card: Custom Features has no Extra Look Packs, Color Creator
// opens the stock wheel, its dials pick the looks, and an Extra Look Packs switch left On by another build does nothing.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B,DIR]=process.argv.slice(2), H={'X-Token':T,'Content-Type':'application/json'};
const {block:S,block2:S2}=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url)));
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q); if(r.ok===false) throw Error(JSON.stringify([q,r]).slice(0,300)); return r;};
const hx=a=>'0x'+(a>>>0).toString(16), N=a=>hx(a-0x10021020), sleep=await labTime(T,B);
const st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json();
const u32=async a=>Buffer.from((await dbg({op:'read',addr:hx(a),size:4})).hex,'hex').readUInt32LE(0);
const get=async id=>+(await dbg({op:'call',fn:N(0x602d6bc4),frame:[0,4],regs:{d0:id}})).regs.d0|0;
const set=async(id,v)=>{await dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:id,d1:v}});};
const key=async(id,ms=250)=>{for(const action of ['down','up']) await post('/api/input?sync=1',{type:'key',id,action}); await sleep(ms);};
const dial=async(id,detents)=>{await post('/api/input?sync=1',{type:'dial',id,detents});await sleep(400);};
let bad=0; const chk=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}${ok?'':'  '+JSON.stringify(g)+' want '+JSON.stringify(w)}`);};
const shot=async n=>{if(DIR)fs.writeFileSync(`${DIR}/${n}.png`,Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer()));};
const opts=async()=>[await get(2287),await get(2288),await get(2289)];
chk('built with LOOKS_UI = 0','ls_key' in S2,false);
await set(2290,1);                              // the switch another build may have left On
await set(0x6f,21);await set(0x31,437);await set(437,6);await key('s1',2500);
chk('LOOKS.BIN is loaded',await u32(0xa1c18afc)!==0,true);
const blk=await u32(0xa1c18af4);
chk('no list, packs, name or Film from the second block',await Promise.all(['b2_list','b2_sync','b2_str','b2_page','b2_msg','b2_sym','b2_film','film_at'].map(s=>u32(blk+S[s]))),Array(8).fill(0));
chk('its lens-position part is there',await u32(blk+S.b2_land)!==0,true);
// the menu
chk('at first: Distance Bar on, the others off',await opts(),[1,0,0]);
const flip=async v=>{await key('right',600);await key(v?'down':'up',400);await key('ok',700);};
await key('menu',1200);for(let i=0;i<5;i++)await key('down',400);await key('right',500);await shot('menu');
await key('down',400);await flip(1);chk('row 2 on: Stacking',await opts(),[1,1,0]);
await key('down',400);await flip(1);chk('row 3 on: Movie Time Limit',await opts(),[1,1,1]);
for(const [r,n] of [[4,1],[8,4]]){for(let i=0;i<n;i++)await key('down',400);await key('right',900);chk(`row ${r} only shows its value`,[await opts(),(await st()).panel],[[1,1,1],211]);} // 5: halfinfomenu.mjs, 6: telemenu.mjs, 7: minsscheck.mjs
await shot('menu8');
await key('down',400);await flip(0);chk('one more DOWN is row 1 again: Distance Bar off',await opts(),[0,1,1]);await flip(1);
for(let i=0;i<2;i++){await key('down',400);await flip(0);}chk('as at first',await opts(),[1,0,0]);
for(let k=0;k<4&&(await st()).gui!=='0x0108';k++)await key('menu',900);chk('back in live view',(await st()).gui,'0x0108');
// the wheel
for(let k=0;k<6&&!/^0x02/.test((await st()).gui);k++)await key('exp',1200);
chk('Color Creator opens the wheel, not the list',(await st()).gui,'0x0202');await shot('wheel');
const pos=async()=>[await get(617),await get(618)],p0=await pos();
await dial('main',1);const p1=await pos();chk('the Vivid dial',[p1[0],p1[1]!==p0[1]],[p0[0],true]);await shot('wheel1');
await dial('sub',1);const p2=await pos();chk('the Color dial: another look',[p2[0]!==p1[0],p2[1]],[true,p1[1]]);
await key('ok',1200);chk('OK: live view',[(await st()).gui,(await st()).phase],['0x0108','running']);await shot('live');
await key('s1',1500);chk('and a half-press there',(await st()).phase,'running');
// a look the wheel has no place for (30 .. 32: L15f's list could leave one set)
for(const [h,v] of [[31,0],[32,3]]){
  await set(617,h);await set(618,v);for(let k=0;k<6&&!/^0x02/.test((await st()).gui);k++)await key('exp',1200);
  chk(`look ${h}: the wheel opens`,[(await st()).gui,(await st()).phase],['0x0202','running']);await shot('wheel'+h);const a=await pos();
  await dial('sub',1);const d=await pos();
  chk('  the Color dial leads back onto it',[a[0],d[0]],[h,29]);await shot('wheel'+h+'b');
  await key('ok',1200);await key('s1',1500);chk('  live view runs after it',[(await st()).gui,(await st()).phase],['0x0108','running']);}
await set(2290,0);process.exitCode=bad?1:0;
