// telemenu.mjs T B [shots dir] : Custom Features' row Digital Tele-converter (id 2318, bits 0xf00): name, 1.1x to 2.0x, store, and the factor the converter goes on with (notes/65). Needs a freshly started om-emu: the menu opens on the row used last.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B,D]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const {block:S,block2:S2}=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url))),ROW=4+('cf_looks' in S)+('ls_key' in S2); // its place: LOOKS, LOOKS_UI
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,300));return r;};
const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),sleep=await labTime(T,B);
const st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json();
const rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex'),u32=async a=>(await rd(a,4)).readUInt32LE(0);
const get=async id=>+(await dbg({op:'call',fn:N(0x602d6bc4),frame:[0,4],regs:{d0:id}})).regs.d0|0;
const set=async(id,v)=>{await dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:id,d1:v}});};
const prop=async i=>+(await dbg({op:'call',fn:N(0x60076bc6),frame:[0xc0,12],regs:{d0:i,d1:2,a0:0}})).regs.d0|0;
const key=async(id,ms=250)=>{for(const action of ['down','up'])await post('/api/input?sync=1',{type:'key',id,action});await sleep(ms);};
const frame=async n=>{if(D)fs.writeFileSync(`${D}/menu-${n}.png`,Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer()));};
let bad=0;const chk=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}${ok?'':'  '+JSON.stringify(g)+' want '+JSON.stringify(w)}`);};
await set(0x6f,21);await set(0x31,437);await set(437,6);await key('s1',2500);
const menu=async()=>{await key('menu',1200);for(let i=0;i<5;i++)await key('down',400);await key('right',500);};
const down=async n=>{for(let i=0;i<n;i++)await key('down',300);};
const store=v=>dbg({op:'call',fn:N(0x60076c9d),frame:[0x80,28],regs:{d0:0x9192,d1:2,a0:0,a1:v}});
await store(0x5001);await set(34,0);await set(33,100);
await key('s1',500);await set(571,34);await key('shortcut',500);chk('the converter on, before the menu',[await get(34),await get(33)],[1,200]);
await menu();await down(ROW);
chk('2.0x at first, and by a store without it',await get(2318),9);
const B2=await u32(await u32(0xa1c18af4)+S.big_ptr),name=async n=>(await rd(n,40)).toString('latin1').replace(/\0.*$/,'');
chk('name',await name(await u32(B2+S.cf_names+ROW*12+8)),'Digital Tele-converter');
chk('help',await name(await u32(B2+S.cf_helps+ROW*12+8)),'How far it enlarges when on.');
const pick=async(way,n)=>{await key('right',600);await frame('picker');for(let i=0;i<n;i++)await key(way,250);await frame('picked');await key('ok',700);};
for(const [name,way,n,v,p] of [['1.5x','up',5,4,0x5501],['1.1x','up',4,0,0x5101],['1.9x','down',8,8,0x5901],['2.0x','down',1,9,0x5001],['1.3x','up',7,2,0x5301]]){
  await pick(way,n);await frame('row-'+v);chk(name+', picked while on',[await get(2318),await prop(0x9192),await get(34),await get(33)],[v,p,1,110+10*v]);}
await set(2287,2);await set(2317,1);await set(2288,1);chk('beside the other rows',[await get(2287),await get(2288),await get(2317),await get(2318),await prop(0x9192)],[2,1,1,2,0x53a3]);
await set(2287,1);await set(2317,0);await set(2288,0);chk('and they beside it',[await get(2287),await get(2288),await get(2317),await prop(0x9192)],[1,0,0,0x5301]);
await store(0x5a01);chk('an unused value reads as 2.0x',await get(2318),9);
// the converter's own button: on with each factor, off to 100
await key('menu',900);await key('s1',500);await key('shortcut',500);chk('off again',[await get(34),await get(33)],[0,100]);
for(let v=0;v<10;v++){await set(2318,v);await key('shortcut',500);const on=[await get(34),await get(33)];await key('shortcut',500);
  chk(`the button at ${(11+v)/10}x: on, off`,[...on,await get(34),await get(33)],[1,110+10*v,0,100]);}
await set(2318,3);chk('a new factor while off does not turn it on',[await get(34),await get(33)],[0,100]);
await key('shortcut',500);await set(2318,6);chk('while on it counts at once',[await get(34),await get(33)],[1,170]);
await key('shortcut',500);await store(0x5001);
chk('all back',[await get(34),await get(33),await prop(0x9192)],[0,100,0x5001]);
chk('running',(await st()).phase,'running');
console.log(bad?`${bad} FAILED`:'ALL PASS');
process.exitCode=bad?1:0;
