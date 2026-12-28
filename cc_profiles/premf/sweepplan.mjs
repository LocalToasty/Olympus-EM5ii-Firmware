// sweepplan.mjs ROOT TMP PORT : the camera's own S-AF sweep planner (stock 4.1) in om-emu, fed with the lens records read on the user's camera.
// It runs FUN_60464fca, 6046508b, 6046277d on a made-up request; no contrast data, so it shows the plan (direction, speed, run-up), not the result.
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
const [R,S,PORT]=process.argv.slice(2),e=await start({R,S,port:+PORT}),{dbg,hx,N,rd}=e;
const wr=(a,h)=>dbg({op:'write',addr:hx(a),hex:h}),call=async(f,frame,regs={})=>(await dbg({op:'call',fn:N(f),frame,regs})).regs,u32=async a=>(await rd(a,4)).readUInt32LE(0);
const L={'20mm':[R+'/firmware/hud_test_20261208/O1',0x640],'14-42':[R+'/build/lens1442/QL0',0x40]};
const FPS=1636284812+0x16,ALL=[0xf0,20];
// only the record itself (0x5c0 bytes), as a private copy the planner's work area points to: the live driver doesn't stand its own record being replaced
const chunk=async(a,b)=>{for(let o=0;o<b.length;o+=256)await wr(a+o,b.subarray(o,o+256).toString('hex'));};
await e.sleep(1500);
console.log('lens info ptr',hx((await call(0x6014b870,[0,4],{d0:0})).a0),'data ok',(await call(0x6014b867,[0,4],{d0:0})).d0,'fps now',(await rd(FPS,2)).readUInt16LE(0));
const req=(await call(0x6016cf69,[0xe0,28],{d0:0x200})).a0>>>0;console.log('request at',hx(req));
// the focus task sets its three work areas up only when it runs; here they are made by the test (sizes: 0x1174 and 0x6b0 are cleared by the camera's code)
// two blocks of the camera's heap (it gives out only a few, and none of 0x2400), split here
const pools=[];for(let i=0;i<2;i++){const p=(await call(0x6016cf69,[0xe0,28],{d0:0x1400})).a0>>>0;if(!p)throw Error('no memory');for(let o=0;o<0x1400;o+=256)await wr(p+o,'00'.repeat(256));pools.push([p,p+0x1400]);}
const alloc=async n=>{for(const q of pools)if(q[0]+n<=q[1]){q[0]+=n;return q[0]-n;}throw Error('pool');};
for(const [g,n] of [[0x6187fa8c,0x1180],[0x6187fa98,0x700],[0x6187fa9c,0x400]]){const v=await u32(g);if(v)throw Error('work area already there '+hx(v));const b=Buffer.alloc(4);b.writeUInt32LE(await alloc(n));await wr(g,b.toString('hex'));}
const REC=await alloc(0x5c0);
for(const [name,[f,o]] of Object.entries(L)){const b=Buffer.from(fs.readFileSync(f).subarray(o,o+0x5c0));
 const z=b[8],lo=b.readInt16LE(0x14),hi=b.readInt16LE(0x22),inf=b.readInt16LE(0x16),near=b.readInt16LE(0x20),n=b.readUInt16LE(0x28e+16*z);
 const at=u=>u===Infinity?inf:Math.round(inf+(near-inf)*Math.min(1,0.78*n/(u-0.22*n)));
 console.log(`\n${name}: end stops ${lo}..${hi}, infinity ${inf}, nearest ${near}`);
 for(const fps of [60,120,240])for(const u of [Infinity,3000,1000,500,n]){const p=at(u);b.writeInt16LE(p,0x26);b.writeInt16LE(p,0x28);await chunk(REC,b);await wr(FPS,Buffer.from([fps,0]).toString('hex'));
  await chunk(req,Buffer.alloc(0x200));await wr(req,'0010');
  const st=(await call(0x6046bb53,[0x20,24],{d0:1})).a0>>>0;if(st<0x1000)throw Error('no work area');const a=Buffer.alloc(4);a.writeUInt32LE(req);await wr(st+4,a.toString('hex'));
  await call(0x6045dffe,[0x30,12],{a0:st}).catch(x=>{throw Error('dffe '+x.message);});await wr(st+0x14,'38c08761');const rp=Buffer.alloc(4);rp.writeUInt32LE(REC);await wr(st+0x1c,rp.toString('hex'));
  await call(0x60464fca,[0xf0,24],{a0:st});await call(0x6046508b,ALL,{a0:st});await wr((await u32(st+0xc))+0x5e2,'0100');await call(0x6046277d,[0xf0,96],{a0:st,d0:0});
  const ar=await u32(st+0xc),r=await rd(ar,0xd0),I=o=>r.readInt32LE(o),H=o=>r.readInt16LE(o);const dir=H(0xa);
  console.log(`${String(fps).padStart(4)} fps, from ${u===Infinity?'infinity':u+' mm'} (${p}): limits ${I(0x64)}..${I(0x68)}, pos ${I(0x2c)}, speed ${H(0x16)}, dir ${dir}/${H(0x12)}, run-up to ${I(0x1c)}, step/run ${I(0xbc)}, abs ${H(0x6c)}`);}
}
console.log('error',await e.err());e.stop();process.exit(0);
