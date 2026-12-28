// lensreview.mjs ROOT TMP BUILD PORT lever|lever2|dist|zoom|keys|pool : P-MF against om-emu's simulated lens (notes/45 §51), one case per run, each under
// two minutes; ROOT/build/om-emu-pmf = branch e118-native-lens plus OM_EMU_LENS_TRACE and OM_EMU_LENS_RECALL. INF=1 with dist: infinity instead of
// 0.5-10 m. Every check is on where the lens stands or on what it was sent. As lensreal.mjs: live view's sync is a stand-in, and the autofocus and
// preview messages are made here (they aren't given back, so at most about 14 per run: pool).
import {spawn} from 'node:child_process';import fs from 'node:fs';
async function start({R,S,main=null,lens=null,port=8850,env={}}){
 const tok='tokenlens0123456789abcdef'+port,B=`http://127.0.0.1:${port}`,H={'X-Token':tok,'Content-Type':'application/json'},card=`${S}/lens-card-${port}.omsd`;fs.copyFileSync(R+'/build/card-E118.omsd',card);
 const c=spawn(process.execPath,['build/om-emu-pmf/emu/bin/play.mjs','--model','E118',...(process.env.LENS?['--lens',process.env.LENS]:[]),...(main?['--main',main]:[]),'--debug-api','--no-browser','--nvram','off','--port',String(port)],{cwd:R,env:{...process.env,...env,OM_EMU_LENS_TRACE:S+'/lens-trace-'+port+'.txt',OM_EMU_CARD:card,OM_EMU_PLAY_TOKEN:tok,...(lens?{OM_EMU_LENS_MODEL:lens}:{})}});
fs.rmSync(S+'/lens-trace-'+port+'.txt',{force:true}); process.on('exit',()=>c.kill()); let out='';c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>out+=d);
 const sleep=ms=>new Promise(r=>setTimeout(r,ms)),st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json();
 for(let i=0;i<120;i++){try{const j=await st();if(j.phase==='running')break;if(j.phase==='error'){console.log(j.error.message);c.kill();process.exit(1);}}catch{}if(c.exitCode!==null){console.log(out);process.exit(1);}await sleep(400);}
 const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
 const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,900));return r;};
 const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex');
 const key=async(id,action,ms=400)=>{await post('/api/input',{type:'key',id,action});for(let i=0;i<100&&(await st()).queue;i++)await sleep(60);await sleep(ms);};
 const shot=async f=>fs.writeFileSync(f,Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer()));
 const err=async()=>{const j=await st();return j.phase==='running'?null:j.phase+' '+JSON.stringify(j.error).slice(0,900);};
 const frames=()=>{try{return fs.readFileSync(S+'/lens-trace-'+port+'.txt','utf8').trim().split('\n');}catch{return [];}};
 return {frames,B,H,tok,sleep,st,post,dbg,hx,N,rd,key,shot,err,stop:()=>{c.kill();try{fs.rmSync(card,{force:true});}catch{}}};
}

const [R,S,D,PORT]=process.argv.slice(2),NAME=D.split(/[\\/]/).pop();
const e=await start({R,S,port:+PORT,main:D+'/emu.bin',env:{OM_EMU_LENS_RECALL:process.env.RECALL??'1'}});const {dbg,hx,N,rd,sleep,key}=e;
const wr=(a,h)=>dbg({op:'write',addr:hx(a),hex:h}),i16=async a=>(await rd(a,2)).readInt16LE(0);
await sleep(3000);
for(const f of JSON.parse(fs.readFileSync(D+'/ram.json'))){const b=fs.readFileSync(D+'/ram/'+f.name);for(let o=0;o<b.length;o+=256)await wr(+f.addr+o,b.subarray(o,o+256).toString('hex'));}
const poke=async()=>{await key('s1','down',300);await key('s1','up',300);};
await poke();const block=(await rd(0xa1c18af4,4)).readUInt32LE(0);console.log(NAME,'feature block',hx(block),'error',await e.err());if(block<3)process.exit(1);
let k=e.frames().length;const show=()=>{const f=e.frames().slice(k);k+=f.length;return f.map(x=>x.replace(/^LENS /,'   ')).join('\n');};
const set=(i,v)=>dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:i,d1:v}});
for(const [i,v] of [[536,0],[290,0],[1019,0],[1024,0],[2001,0],[537,0],[538,0],[539,0],[2002,0]])await set(i,v);
const live=async on=>{await wr(0x60174071,(on?'8001':'0000')+'df8008');};
const c=await rd(0x6014e768,5);if(c.toString('hex')!=='cd2b002018')throw Error('call');c.writeInt16LE(0x6014e910-0x6014e768,1);c[4]=20;await wr(0x6014e768,c.toString('hex'));
await live(1);await sleep(500);console.log('live',await e.err(),show());

const CAM=0xa1c00666,alloc=async n=>+(await dbg({op:'call',fn:N(0x6016cf69),frame:[0xe0,28],regs:{d0:n}})).regs.a0>>>0;
const idle=async()=>{if((await rd(0x6182d330,1))[0]===2)await wr(0x6182d330,'00');};                   // what the sync would do between two frames
const w2=(b,o,v)=>b.writeUInt16LE(v&0xffff,o);
// autofocus's result: the camera's own 0x60 with action 3
const af=async p=>{await idle();const a=await alloc(148),b=Buffer.alloc(148);w2(b,12,3);w2(b,16,0x60);b[24]=3;b[25]=0xfe;w2(b,26,0xffff);w2(b,40,p);await wr(a,b.toString('hex'));await dbg({op:'call',fn:N(0x6014e751),frame:[0xc0,24],regs:{a0:a}});await sleep(600);await idle();};
const preview=async kind=>{await idle();const a=await alloc(48),b=Buffer.alloc(48);b.writeUInt32LE(0x6016e662,0);w2(b,12,kind);w2(b,14,0x880);await wr(a,b.toString('hex'));await dbg({op:'call',fn:N(0x60148f1f),frame:[0,0],regs:{a0:a}});await sleep(600);{const x=await e.err();if(x){console.log('AFTER PREVIEW',x.slice(0,1000),show());process.exit(1);}}await idle();};
const lens=()=>{const m=(e.frames().at(-1)||'').match(/pos (-?\d+)/);return m?+m[1]:null;},say=async t=>{const x=await e.err();if(x){console.log('ERROR',x.slice(0,900),show());process.exit(1);}console.log(`${t}: lens at ${lens()}, camera reads ${await i16(CAM)}`);const f=show();if(f)console.log(f);return lens();};
const wait=async n=>{for(let i=0;i<n;i++){await poke();await idle();}};
await dbg({op:'call',fn:N(0x60076c9d),frame:[0x80,28],regs:{d0:0xe224,d1:3,a0:0,a1:0x504d0000+200}});await poke();

// real-lens cases for P-MF: each states where the lens must stand. sc: lever | dist | zoom | keys
const sc=process.argv[6],R0=[],near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<=3,chk=(n,ok,x)=>{R0.push(ok);console.log((ok?'PASS ':'FAIL ')+n+(x?' | '+x:''));};
const saved=async u=>{await dbg({op:'call',fn:N(0x60076c9d),frame:[0x80,28],regs:{d0:0xe224,d1:3,a0:0,a1:0x504d0000+u}});};
const wantAt=async u=>{const t=await rd(0xa1c00654,16),z=(await rd(0xa1c00648,1))[0],n=(await rd(0xa1c008ce+16*z,2)).readUInt16LE(0),a=t.readInt16LE(2),b=t.readInt16LE(12);return Math.round(a+(b-a)*(u===Infinity?0:Math.min(1,0.78*n/(u-0.22*n))));};
const kinds=k0=>e.frames().slice(k0).filter(x=>/ (b1 a3|60 80)/.test(x));
if(sc==='lever'){
 await af(300);await say('AF 300');await set(2001,1);await poke();const p=await say('P-MF, lever up');chk('P-MF drives the lens',p!==300&&Number.isFinite(p));
 await set(536,1);await poke();await say('lever down (S-AF)');await af(300);const q=await say('AF 300 again');chk('lever down: AF moves the lens',near(q,300),q);
 await set(536,0);await poke();await wait(2);const r=await say('lever up again');chk('lever up: back at the preset',near(r,p),`${r} want ${p}`);
 await preview(0x21);const v=await say('preview at once');chk('preview keeps it',near(v,p),v);await preview(1);chk('preview off keeps it',near(await say('off'),p));
}
if(sc==='dist'){let last=null;for(const [u,m] of (process.env.INF?[[0xffff,Infinity],[200,1]]:[[100,0.5],[200,1],[600,3],[2000,10]])){
  await set(536,1);await poke();await saved(u);await af(300);await set(2001,1);await set(536,0);await poke();await wait(4);const p=await say(`preset ${m} m`),mm=(await rd(0xa1c00640+12,2)).readUInt16LE(0);
  const f=e.frames().filter(x=>/ b1 a3/.test(x)).at(-1)||'';const want=u===0xffff?'ff ff':[u&255,u>>8].map(x=>x.toString(16).padStart(2,'0')).join(' ');
  chk(`${m} m: the command says ${want}`,f.includes(`[${want}]`),f.trim().slice(0,60));
  const w=await wantAt(m*1000);chk(`${m} m: the lens stands where a real one would`,near(p,w),`${p} want ${w}`);
  chk(`${m} m: the camera reads that distance`,u===0xffff?mm===0xffff:Math.abs(mm-u*5)<=u*5*0.08,mm+' mm');
  await preview(0x21);const v=await say('preview');chk(`${m} m: preview keeps it`,near(v,p),`${v} want ${p}`);await preview(1);chk(`${m} m: preview off keeps it`,near(await say('off'),p));
  if(last!==null)chk(`${m} m: farther than the one before`,p!==last,`${last} -> ${p}`);last=p;}}
if(sc==='zoom'){
 await af(300);await set(2001,1);await poke();await wait(4);const p=await say('P-MF 1 m');
 for(const mm of [12,40,25]){const n0=e.frames().length;const x=await e.post('/api/input?sync=1',{type:'scene',change:{focal_mm:mm}});console.log('zoom',mm,JSON.stringify(x).slice(0,160));await sleep(1200);await wait(12);
  const z=(await rd(0xa1c00648,1))[0],r=await say(`at ${mm} mm`),d=(await rd(0xa1c0064c,2)).readUInt16LE(0),f=kinds(n0).filter(y=>/ b1 a3 \[c8 00\]/.test(y));
  chk(`${mm} mm: the distance is sent again`,f.length>=1,`${f.length} times, zoom byte ${z}`);chk(`${mm} mm: not sent over and over`,f.length<=3,f.length+'');chk(`${mm} mm: still 1 m`,Math.abs(d-1000)<=80,d+' mm');
  await preview(0x21);const v=await say('preview');chk(`${mm} mm: preview keeps it`,near(v,r),`${v} want ${r}`);await preview(1);chk(`${mm} mm: preview off keeps it`,near(await say('off'),r));}}
if(sc==='lever2'){const sym=JSON.parse(fs.readFileSync(D+'/symbols.json')),A=n=>{if(!sym.block[n])throw Error(n);return block+sym.block[n];};const save=(side,u)=>dbg({op:'call',fn:hx(A('premf_save')),space:'runtime',frame:[0x80,8],regs:{d0:side,d1:u}});
 const mm=async()=>(await rd(0xa1c0064c,2)).readUInt16LE(0),lever=async v=>{await set(536,v);await poke();await wait(4);};
 await save(1,600);await save(2,200);await set(2002,1);await lever(1);await af(300);await lever(0);await af(300);chk('P-MF down only, lever up: AF is free',near(lens(),300),lens()+'');
 await lever(1);await say('lever down');chk('P-MF down only, lever down: its 1 m',await mm()===1000,await mm()+' mm');
 await set(2001,1);await lever(0);await say('lever up');chk('both on, lever up: 3 m',await mm()===3000,await mm()+' mm');
 await preview(0x21);chk('preview there',near(lens(),await wantAt(3000)),lens()+'');await preview(1);
 await lever(1);await say('lever down');chk('both on, lever down: 1 m',await mm()===1000,await mm()+' mm');await preview(0x21);chk('preview there',near(lens(),await wantAt(1000)),lens()+'');await preview(1);
 await lever(0);await say('lever up');chk('both on, lever up again: 3 m',await mm()===3000,await mm()+' mm');}
if(sc==='pool'){const fr=async()=>(await rd(0x6182dd26,2)).readUInt16LE(0),log=async(n,f,k)=>{const a=await fr();for(let i=0;i<k;i++)await f();await poke();await poke();const b=await fr();console.log(`POOL ${n} x${k}: ${a} -> ${b}`);return a-b;};
 await log('half-press only',poke,4);await log('autofocus, made by the test',()=>af(300),2);await set(2001,1);await poke();
 const t=await log('P-MF off and on by the lever',async()=>{await set(536,1);await poke();await set(536,0);await poke();await wait(6);},5);
 chk('P-MF\'s own drives give every message back',t===0,'lost '+t);await log('preview, message made by the test',async()=>{await preview(0x21);await preview(1);},2);
 await set(536,1);await poke();await log('preview without P-MF, made by the test',async()=>{await preview(0x21);await preview(1);},2);}
if(sc==='keys'){
 await af(300);await set(2001,1);await poke();await wait(6);const p=await say('P-MF 1 m');let n0=e.frames().length;
 for(let i=0;i<8;i++)await poke();chk('8 half-presses send the lens nothing that moves it',near(lens(),p),kinds(n0).length+' focus commands');
 n0=e.frames().length;for(const id of ['menu','menu','info','info']){await key(id,'down',150);await key(id,'up',500);}await poke();chk('MENU and INFO in and out: the lens stays',near(await say('after menus'),p));
 await set(536,1);await poke();await af(300);chk('P-MF off: AF moves the lens and it stays',near(await say('S-AF'),300));await wait(4);chk('P-MF off: nothing sends it back',near(lens(),300),lens()+'');
 await preview(0x21);chk('P-MF off: preview is stock\'s (fe)',/ 60 80 \[fe/.test(kinds(0).at(-1)),kinds(0).at(-1).slice(0,60));await preview(1);
}
console.log(`RESULT ${NAME} ${sc}: ${R0.filter(x=>x).length}/${R0.length}`);e.stop();process.exit(R0.length&&R0.every(x=>x)?0:1);
