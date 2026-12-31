// landtest.mjs T B : after a move by distance P-MF gives the lens its landed position back as a 0x60 (aperture preview's "focus as it is"
// otherwise takes the lens to autofocus's last one), sends the distance again after a zoom, and Full-time AF reads off in P-MF (notes/45 §46).
// om-emu as postest.mjs: no lens task, so this shows what is sent and when, not what a lens does with it.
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
await dbg({op:'probe',pcs:[N(0x6014e751),N(0x6014b295),N(block+S.premf_tick)],mem:[]});
let msg=[],ticks=0;
const sent=async()=>{const h=(await dbg({op:'hits',limit:1000})).hits,r=[];for(const e of h){if(+e.pc===+N(block+S.premf_tick)){ticks++;continue;}const a=+e.regs.a0;const b=await rd(a,148);msg.push([a,b.readUInt16LE(16)===0x60]);
  r.push(b.readUInt16LE(16)===0x60?b.readInt16LE(40):'dst '+b.readUInt16LE(18)*5);}return r;};
const answer=async(code=0)=>{for(const [a,pos] of msg.splice(0)) await dbg({op:'call',...(pos?{fn:hx(block+S.premf_done),space:'runtime'}:{fn:N(0x6016a6f5)}),frame:[0,0],regs:{a0:a,d0:code}});};
for(const [i,v] of [[536,0],[290,0],[1019,0],[1024,0],[2001,0],[537,0],[538,0],[539,0],[2002,0]]) await set(i,v);
const ID=REC+576,id=h=>wr(ID,h);
const at=(pos,moving=0)=>Promise.all([w2s(REC+38,pos),w4(REC+4,0xa0a0|(moving?4:0))]);
const pokes=async n=>{const r=[];for(let i=0;i<n;i++){await poke();r.push(...await sent());}return r;};
// what is sent during the next n GUI messages, exactly: live view gets one per 0.2 s
const messages=async n=>{const r=await sent();ticks=0;for(let i=0;i<200*n&&ticks<n;i++){await sleep(5);r.push(...await sent());}if(ticks!==n) throw Error(`${ticks} messages, not ${n}`);return r;};
const land=async()=>(await rd(block+S.premf_land,1))[0];
await id('02000710');await table(T14,300);await distance(200);await at(900);await poke();await sent();
await set(2001,1);await poke();chk('14-42 at 1 m: by distance',await sent(),['dst 1000']);
await at(950,1);chk('unanswered: nothing more',await pokes(6),[]);
await answer();chk('answered, still moving: nothing',await pokes(8),[]);
await at(1100,1);chk('moving on: nothing',await pokes(6),[]);
await at(1258,0);chk('just stopped, seen there and 6 messages more: nothing',await messages(7),[]);
let a=await messages(1);chk('stood still for 7: its own position back',a,[1258]);chk('once',await pokes(12),[]);
const m=await rd(msg.at(-1)[0],148);chk('the message: command 0x60, action 3, aperture kept',[m.readUInt16LE(16),m[24],m[25]],[0x60,3,254]);
await answer();chk('answered: nothing more, requests back',[await pokes(12),await free(),await land()],[[],16,0]);
await at(1500);chk('focus moved by something else (AF-ON): left alone',await pokes(12),[]);
await table(T14,300,5);await poke();chk('zooming: not yet',await sent(),[]);
await at(1400);await poke();await at(1420);await poke();await table(T14,300,9);chk('still zooming, seen and 6 messages more: not yet',await messages(7),[]);
a=await messages(1);chk('zoom at rest for 7: the distance again',a,['dst 1000']);chk('once',await pokes(12),[]);await answer();
await at(1333);a=await pokes(14);chk('and then the new position',a,[1333]);await answer();await sent();
await off();await on();await sent();await answer(0x6413);chk('refused: no position',await pokes(12),[]);
await off();await on();await sent();await answer();await polling(0);chk('lens not polled: waits',await pokes(12),[]);
await polling(1);a=await pokes(2);chk('polled again: sent',a,[1333]);await answer();
await off();await on();await sent();await answer();await at(-32768);chk('no position known: nothing',[await pokes(12),await land()],[[],0]);
await at(1258);await off();await wr(0xa1c09848,'0a0b');await on();a=await sent();await answer();chk('an adapted lens: by distance only',[a,await pokes(12)],[['dst 1000'],[]]);
await wr(0xa1c09848,'0200');await distance(400);await off();await on();chk('another distance',await sent(),['dst 2000']);await answer();await at(1111);chk('and its position',await pokes(12),[1111]);await answer();
// Full-time AF, through the image's own call
const I=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url))).image;
const c=await rd(0x6047c960,7);chk('the focus task\'s call goes to our stub, its frame kept',[c[0],c.readInt32LE(1)+0x6047c960,c[5],c[6]],[0xdd,I.t_ftaf,0xc0,12]);
const ft=async()=>+(await dbg({op:'call',fn:N(I.t_ftaf),frame:[0xc0,12],regs:{d0:0x8a21,d1:0,a0:0}})).regs.d0&0xff;
await dbg({op:'call',fn:N(0x60076c9d),frame:[0x80,28],regs:{d0:0x8a21,d1:0,a0:0,a1:1}});
chk('Full-time AF On, P-MF on: reads off',await ft(),0);
await set(290,1);chk('C-AF: on',await ft(),1);await set(290,0);chk('P-MF again: off',await ft(),0);
await off();chk('S-AF by the lever: on',await ft(),1);await on();await sent();await answer();
// the Preset MF screen: AF as ever, so a half-press there still takes the distance from the lens (taketest.mjs)
const key=async(...k)=>{for(const x of k){for(const action of ['down','up']){await post('/api/input?sync=1',{type:'key',id:x,action});await sleep(400);}await sleep(600);}};
await key('ok','right','right','down','down','ok');for(let i=0;i<6&&+(await dbg({op:'call',fn:N(0x602d6bc4),frame:[0,4],regs:{d0:2001}})).regs.d0!==1;i++) await key('right');await key('info');
chk('the Preset MF screen: Full-time AF as set, so AF runs there',[(await st()).gui,await ft()],['0x0205',1]);await key('menu');await sent();await answer();
await dbg({op:'call',fn:N(0x60076c9d),frame:[0x80,28],regs:{d0:0x8a21,d1:0,a0:0,a1:0}});
chk('pool at the end, camera running',[await free(),(await st()).phase],[16,'running']);
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
