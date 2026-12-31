// previewtest.mjs T B : the lens command for the aperture only (0x60148f1f; aperture preview, live view's exposure) says "focus as it is" (0xfe). In P-MF
// it carries the lens's position instead; pressed while the lens is on its way, or when the lens leaves all the same, the distance is sent again (notes/45 §47).
// om-emu as landtest.mjs: the camera's own code builds the packet; no lens, so what a lens does with it isn't shown.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const S=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url))).block;
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false) throw Error(JSON.stringify([q,r]).slice(0,600));return r;};
const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),sleep=await labTime(T,B);
const st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json();
const rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex'),wr=(a,h)=>dbg({op:'write',addr:hx(a),hex:h});
const w4=(a,v)=>{const b=Buffer.alloc(4);b.writeUInt32LE(v>>>0);return wr(a,b.toString('hex'));};
const w2s=(a,...v)=>{const b=Buffer.alloc(2*v.length);v.forEach((x,i)=>b.writeInt16LE(x,2*i));return wr(a,b.toString('hex'));};
const set=(i,v)=>dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:i,d1:v}});
const poke=async()=>{for(const action of ['down','up'])await post('/api/input?sync=1',{type:'key',id:'s1',action});}; // about 4 GUI messages; no wait: at 7 with the lens still, P-MF takes it as landed (ext/land.s)
const REC=0xa1c00640,POOL=0x6182dd20,CONN=0xa1c00364;
const block=(await rd(0xa1c18af4,4)).readUInt32LE(0);if(block<3) throw Error('no feature block');
const free=async()=>(await rd(POOL+6,2)).readUInt16LE(0);
const lever=async v=>{await dbg({op:'call',fn:N(0x602a296d),frame:[0,4],regs:{d0:536,d1:v}});await sleep(1500);await poke();},off=()=>lever(1),on=()=>lever(0);
let bad=0;const chk=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}  ${JSON.stringify(g)}${ok?'':' want '+JSON.stringify(w)}`);};
const distance=u=>dbg({op:'call',fn:N(0x60076c9d),frame:[0x80,28],regs:{d0:0xe224,d1:3,a0:0,a1:0x504d0000+u}}); // side 1's, 5 mm units
const T14=[974,1161,1366,1593,1844,2124],table=(t,near,step=0)=>w2s(REC+22,...t).then(()=>w2s(REC+654+16*step,near)).then(()=>wr(REC+8,Buffer.from([step]).toString('hex')));
// what the drive should ask for: exact line through the table's points
const want=(t,near,mm)=>{if(!mm)return t[0];const x=5*near/mm;if(x>=5)return t[5];const i=Math.floor(x);return t[i]+Math.trunc((t[i+1]-t[i])*(x-i)+1e-9);};

await dbg({op:'call',fn:N(0x6016cef2),frame:[0xe0,16],regs:{}});           // the request pool
await wr(0x6014b295,'df200c');await wr(0x6014e751,'00dfe018');              // dispatcher: ret; sender: clr d0 / ret
const polling=on=>wr(0x60174071,(on?'8001':'0000')+'df8008');await polling(1);       // live view polls the lens, or not (om-emu: never)
await wr(0x6182dcd6,'0100');await wr(0xa1c09848,'0200');await w4(REC+4,0xa0a0);await wr(CONN,'0100');
await dbg({op:'probe',pcs:[N(0x6014e751),N(0x6014b295)],mem:[]});
let msg=[];
const sent=async()=>{const h=(await dbg({op:'hits',limit:1000})).hits,r=[];for(const e of h){const a=+e.regs.a0;const b=await rd(a,148);msg.push([a,b.readUInt16LE(16)===0x60]);
  r.push(b.readUInt16LE(16)===0x60?b.readInt16LE(40):'dst '+b.readUInt16LE(18)*5);}return r;};
const answer=async(code=0)=>{for(const [a,pos] of msg.splice(0)) await dbg({op:'call',...(pos?{fn:hx(block+S.premf_done),space:'runtime'}:{fn:N(0x6016a6f5)}),frame:[0,0],regs:{a0:a,d0:code}});};
for(const [i,v] of [[536,0],[290,0],[1019,0],[1024,0],[2001,0],[537,0],[538,0],[539,0],[2002,0]]) await set(i,v);
const ID=REC+576,id=h=>wr(ID,h);
const at=(pos,moving=0)=>Promise.all([w2s(REC+38,pos),w4(REC+4,0xa0a0|(moving?4:0))]);
const pokes=async n=>{const r=[];for(let i=0;i<n;i++){await poke();r.push(...await sent());}return r;};
const land=async()=>(await rd(block+S.premf_land,1))[0];

const LAND=block+S.premf_land,alloc=async n=>+(await dbg({op:'call',fn:N(0x6016cf69),frame:[0xe0,28],regs:{d0:n}})).regs.a0>>>0;
const release=a=>dbg({op:'call',fn:N(0x6016d02c),frame:[0xc0,20],regs:{a0:a}});
const last=async()=>(await rd(block+S.premf_last,2)).readInt16LE(0);
// kind 0x21 = preview on (the aperture's code beside it), 1 = off, 0x22, 0x50 = the others: [command, action, aperture, its code, delay, position, flag byte]
const aper=async(kind=0x21,av=0x880)=>{const old=await alloc(148);await wr(old,'c3'.repeat(148));await release(old);const arg=await alloc(48);await wr(arg,'00'.repeat(48));await w2s(arg+12,kind,av);await sent();
  await dbg({op:'call',fn:N(0x60148f1f),frame:[0,0],regs:{a0:arg}});const h=(await dbg({op:'hits',limit:100})).hits;if(h.length!==1) throw Error('packets: '+h.length);
  const a=+h[0].regs.a0,b=await rd(a,148);await release(a);await release(arg);
  if(b[24]===3&&b[42]) throw Error('the packet carries leftover memory: +42 = '+hx(b[42]));   // autofocus's own setting goes there; the lens gets it with the position
  if(b.readUInt32LE(0)!==arg||b.readUInt32LE(4)!==0x601495b0) throw Error('the packet\'s callback');
  return [b.readUInt16LE(16),b[24],b[25],b.readUInt16LE(28),b.readUInt16LE(26),b[24]===3?b.readInt16LE(40):null];};
const FE=[0x60,254,2,0x880,0xffff,null],P=p=>[0x60,3,2,0x880,0xffff,p];
await id('02000710');await table(T14,300);await distance(200);await at(900);await poke();await sent();
chk('S-AF: the stock command',await aper(),FE);
await set(2001,1);await poke();chk('P-MF at 1 m: by distance',await sent(),['dst 1000']);
await at(950,1);chk('unanswered: the stock command',await aper(),FE);
await answer();await at(1258);{const r=await pokes(12);chk('landed: the distance again first, as that command came while it moved',r,['dst 1000']);}
await answer();await at(1200,1);await poke();chk('moving: the stock command',await aper(),FE);
await at(1258);{const r=await pokes(12);chk('at rest: the distance again',r,['dst 1000']);}
await answer();chk('just answered: its position',await aper(),P(1258));
{const r=await pokes(12);chk('so the distance again',r,['dst 1000']);}
// the count set by hand: one poke can bring all 7 messages, and the position would be on its way already
await answer();await wr(LAND,'04');chk('seen standing: its position, before L15a would have sent it',await aper(),P(1258));
{const r=await pokes(14);chk('the distance again, as nothing says the lens stayed',r,['dst 1000']);}
await answer();{const r=await pokes(14);chk('and its position, once',r,[1258]);}await answer();
chk('all done: preview on carries the position',await aper(),P(1258));
{const r=await pokes(16);chk('the lens stays: nothing sent',[r,await land()],[[],0]);}
let r=await aper(1);chk('preview off too, the aperture as stock',[r[0],r[1],r[5]],[0x60,3,1258]);
await at(1260);r=await pokes(16);chk('3 steps or less: nothing',[r,await land()],[[],0]);
for(const k of [0x22,0x50]){r=await aper(k);chk(`kind ${hx(k)}: too`,[r[1],r[5]],[3,1260]);}
await pokes(16);await sent();
await aper();await poke();await at(974);r=await pokes(14);chk('the lens leaves all the same: the distance again',r,['dst 1000']);await answer();await at(1258);r=await pokes(14);chk('and its position',r,[1258]);await answer();
await at(1500);r=await pokes(4);chk('AF-ON somewhere else: left alone',r,[]);chk('and preview keeps that',await aper(),P(1500));r=await pokes(16);chk('still left alone',[r,await land()],[[],0]);
await aper();await aper(1);await aper();chk('on, off, on: the position each time',await aper(1).then(x=>x[5]),1500);await pokes(16);
await at(-32768);chk('position unknown: the stock command',await aper(),FE);await at(1258);await pokes(3);await sent();
await wr(0xa1c09848,'0a0b');chk('an adapted lens: the stock command',await aper(),FE);await wr(0xa1c09848,'0200');
await off();await sent();chk('S-AF by the lever: the stock command',await aper(),FE);await on();await sent();await answer();await at(1258);await pokes(14);await answer();await sent();
await set(290,1);await poke();await sent();chk('C-AF: the stock command',await aper(),FE);await set(290,0);await poke();await sent();await answer();await pokes(14);await answer();await sent();
// a lens driven by position (the 12-32; it reports the distance set, so premf_fix has nothing to do) has no landing: the command carries the position, premf_last stays the drive's
await off();await id('02002010');await w4(REC+12,1000);await on();r=await sent();await answer();const l0=await last();await at(l0);await poke();await poke();
chk('the 12-32: the position',[typeof r[0],(await aper())[5]===l0,await last()===l0],['number',true,true]);
await at(1500);await aper();r=await pokes(16);chk('the 12-32, AF-ON elsewhere: left alone',[r,await last()===l0],[[],true]);
await off();await id('02000710');await at(1258);await on();await sent();await answer();await pokes(14);await answer();await sent();
// before live view is up, and without our block: stock
const state=(await rd(0xa1c18af4,4)).toString('hex');for(const v of ['00000000','01000000','02000000']){await wr(0xa1c18af4,v);const x=await aper();await wr(0xa1c18af4,state);chk(`state word ${v[1]}: the stock command`,x,FE);}
// the kind that doesn't exist: no packet, its memory back
{const f=await free(),arg=await alloc(48);await wr(arg,'00'.repeat(48));await w4(arg,block+S.premf_done);await w2s(arg+12,0x77,0);await sent();await dbg({op:'call',fn:N(0x60148f1f),frame:[0,0],regs:{a0:arg}});
chk('an unknown kind: nothing sent',(await dbg({op:'hits',limit:9})).hits.length,0);await sent();await pokes(1);console.log('   pool before, after',f,await free());}
chk('camera running',(await st()).phase,'running');
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
