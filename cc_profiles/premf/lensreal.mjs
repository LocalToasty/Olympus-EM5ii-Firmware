// lensreal.mjs ROOT TMP BUILD PORT [soon|settled] : a build (folder with emu.bin, ram.json, ram/) with the camera's own lens driver and om-emu's simulated
// lens (branch e118-native-lens plus OM_EMU_LENS_TRACE and OM_EMU_LENS_RECALL, in ROOT/build/om-emu-pmf; notes/45 §48). Autofocus to 300, P-MF to 1 m, then aperture preview's lens command on and off:
// every message is printed as the lens gets it. The lens takes "focus as it is" as autofocus's last target (OM_EMU_LENS_RECALL), as the user's did (I).
// Stand-in: live view's sync. om-emu has none, so a queued lens command is sent at once (the call at 0x6014e768), and "live view polls the lens" is set.
import {spawn} from 'node:child_process';import fs from 'node:fs';
async function start({R,S,main=null,lens=null,port=8850,env={}}){
 const tok='tokenlens0123456789abcdef'+port,B=`http://127.0.0.1:${port}`,H={'X-Token':tok,'Content-Type':'application/json'},card=`${S}/lens-card-${port}.omsd`;fs.copyFileSync(R+'/build/card-E118.omsd',card);
 const c=spawn(process.execPath,['build/om-emu-pmf/emu/bin/play.mjs','--model','E118',...(main?['--main',main]:[]),'--debug-api','--no-browser','--nvram','off','--port',String(port)],{cwd:R,env:{...process.env,...env,OM_EMU_LENS_TRACE:S+'/lens-trace-'+port+'.txt',OM_EMU_CARD:card,OM_EMU_PLAY_TOKEN:tok,...(lens?{OM_EMU_LENS_MODEL:lens}:{})}});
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
await af(300);await say('autofocus to 300');
await set(2001,1);await poke();const set1=await say('P-MF on, 1 m');
if(!Number.isFinite(set1)){console.log('RESULT '+NAME+': no lens position, test void');e.stop();process.exit(2);}
const r=[];for(const [t,w] of process.argv[6]==='settled'?[['settled first',14],['again',3]]:[['at once',0],['after 3',3]]){await wait(w);await say('  waited ('+t+')');await preview(0x21);const on=await say('  preview on');await wait(3);const later=await say('  a little later');await preview(1);const off=await say('  preview off');r.push(`${t}: on ${on}${on===set1?' ok':' MOVED'}, soon after ${later}${later===set1?' ok':' MOVED'}, off ${off}${off===set1?' ok':' MOVED'}`);}
console.log(`RESULT ${NAME}, preset at ${set1}\n  `+r.join('\n  '));e.stop();process.exit(r.some(x=>x.includes('MOVED'))?1:0);
