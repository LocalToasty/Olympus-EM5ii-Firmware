// sweeprun.mjs ROOT TMP PORT [LENS] : a whole S-AF sweep by the camera's own code (stock 4.1) in om-emu, on a lens and a subject made by the test.
// Real: plan, start, the frame-by-frame verdict (0x60459827, 0x6045b4b4, 0x6045e2c3) and the lens record. Made up: how sharpness falls with
// defocus, its strength, the pulses per frame, one focus area. So it shows the camera's rules, not what a real scene gives.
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
const [R,S,PORT]=process.argv.slice(2),e=await start({R,S,port:+PORT,main:process.env.MAIN??null}),{dbg,hx,N,rd}=e;
const wr=(a,h)=>dbg({op:'write',addr:hx(a),hex:h}),call=async(f,frame,regs={})=>(await dbg({op:'call',fn:N(f),frame,regs})).regs,u32=async a=>(await rd(a,4)).readUInt32LE(0);
const L={'20mm':[R+'/firmware/hud_test_20261208/O1',0x640],'14-42':[R+'/build/lens1442/QL0',0x40]};
const FPS=1636284812+0x16,ALL=[0xf0,20];
// only the record itself (0x5c0 bytes), as a private copy the planner's work area points to: the live driver doesn't stand its own record being replaced
const chunk=async(a,b)=>{for(let o=0;o<b.length;o+=256)await wr(a+o,b.subarray(o,o+256).toString('hex'));};
await e.sleep(1500);
console.log('lens info ptr',hx((await call(0x6014b870,[0,4],{d0:0})).a0),'data ok',(await call(0x6014b867,[0,4],{d0:0})).d0,'fps now',(await rd(FPS,2)).readUInt16LE(0));
const req=(await call(0x6016cf69,[0xe0,28],{d0:0x200})).a0>>>0;console.log('request at',hx(req));
// the focus task sets its three work areas up only when it runs; here they are made by the test (sizes: 0x1174 and 0x6b0 are cleared by the camera's code)
// at the addresses they have on the camera (notes/61), as large as there: four areas fit
if(await u32(0x6187fa8c)===0)for(const [g,a] of [[0x6187fa8c,0x7d882200],[0x6187fa98,0x7d866200],[0x6187fa9c,0x7d87e200]]){for(let o=0;o<0x3000;o+=256)await wr(a+o,'00'.repeat(256));const b=Buffer.alloc(4);b.writeUInt32LE(a);await wr(g,b.toString('hex'));}
// MAIN = our image: its block loaded, Custom Features > Reduce AF Hunting as ROW says (0 / 1)
const SYM=process.env.MAIN?JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url))):null;let LOG=0;
if(SYM){for(let i=0;i<20&&(await u32(0xa1c18af4))<4;i++)await e.key('s1','down',300),await e.key('s1','up',700);const B1=await u32(0xa1c18af4),big=await u32(B1+SYM.block.big_ptr),b2=await u32(big+SYM.block.B_SS_ENT+20)-SYM.block2.ls_enter;LOG=await u32(b2+SYM.block2.af_mem)+0x40000000+3072;
 await call(0x602a6050,[0xc0,12],{d0:2298,d1:+(process.env.ROW??0)});console.log('block at',hx(B1),'log at',hx(LOG),(await rd(LOG,4)).toString(),'row',(await call(0x602d6bc4,[0,4],{d0:2298})).d0);}
const PLAN=process.env.NOPLAN?0x6046277d:(0x60456c44+(await rd(0x60456c45,4)).readInt32LE(0))>>>0;console.log('plan',hx(PLAN));
const WAIT=(0x6045973e+(await rd(0x6045973f,4)).readInt32LE(0))>>>0,TR=0x60457a42;
// ours tells its callers by the return address (mdr): two little callers, mov RA,d1 / mov d1,mdr / jmp, over a function the sweep does not use (the emulator's memory only)
async function via(stub,ra,frame,regs,n){if(stub===0x6046277d||stub===0x604162c7)return call(stub,frame,regs);const at=TR+14*n;await wr(at,'fccd'+le4(ra)+'f2f6dc'+le4(stub-(at+8)));return call(at,frame,regs);}
/* where S-AF's own call goes: ours, or 0x6046277d */
const REC=(await call(0x6016cf69,[0xe0,28],{d0:0x600})).a0>>>0;if(!REC)throw Error('no memory');
await wr(0x6044e7ce,'dff0bc');                                   // the focus command to the lens: not sent (ret [d2,d3,a2,a3],188); the test moves the lens
await wr(0x6187f9b8,'08000000');                                 // debug switch: readings are taken from the work area as they are
const F4=[0xf0,20],le4=v=>{const b=Buffer.alloc(4);b.writeInt32LE(v|0);return b.toString('hex');},le2=v=>{const b=Buffer.alloc(2);b.writeUInt16LE(v&0xffff);return b.toString('hex');};
const FR=[[0xf0,108],[0xf0,36]],FP=120;let bad=0;
async function run(name,from,to,A,o={}){if(o.row!==undefined)for(const v of o.row)await call(0x602a6050,[0xc0,12],{d0:2298,d1:v});/* the switch, by the menu's setter */if(o.unloaded)await wr(0xa1c18af4,'01000000');/* as before our blocks are loaded: the stubs must leave all to the camera */const [f,off]=L[name],b=Buffer.from(fs.readFileSync(f).subarray(off,off+0x5c0)),z=b[8],lo=b.readInt16LE(0x14),hi=b.readInt16LE(0x22),inf=b.readInt16LE(0x16),near=b.readInt16LE(0x20),n=b.readUInt16LE(0x28e+16*z),ppu=b.readUInt16LE(0x4e0+2*z),vmax=b.readUInt16LE(0x520+2*z);
 const at=u=>o.curve&&u===to?CV.peak:u===Infinity?inf:Math.round(inf+(near-inf)*Math.min(1,0.78*n/(u-0.22*n)));
 // o.curve: sharpness as a sweep read on the camera had it (build/focus-L16a/curves.json), beyond its ends falling to the floor of 24000
 const CV=o.curve?(()=>{const q=JSON.parse(fs.readFileSync(R+'/build/wt12/build/focus-L16a/curves.json'))[o.curve],k=q.reduce((a,x)=>x[1]>a[1]?x:a)[0],e=[q[0],q[q.length-1]];return {peak:k,at:(x,ch)=>{if(x<=q[0][0]||x>=q[q.length-1][0]){const t=x<=q[0][0]?e[0]:e[1];return 24000+Math.max(0,t[1+ch]-24000)*Math.min(1,Math.abs(t[0]-k)/Math.max(1,Math.abs(x-k)))**1.5;}const i=q.findIndex(y=>y[0]>=x),a=q[i-1],b=q[i];return a[1+ch]+(b[1+ch]-a[1+ch])*(x-a[0])/(b[0]-a[0]);}};})():null;
 let p=o.at??at(from);const goal=at(to),step=o.step??(name==='20mm'?192:Math.round(vmax/0.012*ppu/FP)); /* 192: read on the camera, notes/61 */b.writeInt16LE(p,0x26);b.writeInt16LE(p,0x28);await chunk(REC,b);await wr(FPS,le2(FP));
 await chunk(req,Buffer.alloc(0x200));await wr(req,'0010');
 const st=(await call(0x6046bb53,[0x20,24],{d0:1})).a0>>>0;if(st<0x1000)throw Error('no work area');await wr(st+4,le4(req));
 await call(0x6045dffe,[0x30,12],{a0:st});await wr(st+0x14,'38c08761');await wr(st+0x1c,le4(REC));
 await call(0x60464fca,[0xf0,24],{a0:st});await call(0x6046508b,F4,{a0:st});const ar=await u32(st+0xc);
 const NA=o.n??1;await wr(ar+0x26,le2(NA));await wr(ar+0x5e2,'0100');await call(0x60465164,FR[0],{a0:st});/* the main loop's flag */await wr(ar+0x26,le2(NA));
 await via(PLAN,0x60456c4b,[0xf0,96],{a0:st,d0:0},0);
 if(o.flip){const q=await rd(ar,0x20),d=q.readInt16LE(0xa),u=q.readInt32LE(0x1c),g=Math.max(lo,Math.min(hi,2*p-u));await wr(ar+0xa,le2(d?0:1));await wr(ar+0x12,le2(d?2:1));await wr(ar+0x1c,le4(g));await wr(ar+0x8c,le4(g));} // the other way round
 await call(0x6045e0c0,FR[1],{a0:st});await call(0x6045e237,[0x30,12],{a0:st});await wr(ar+4,le2(0x200));
 await wr(ar+0x26,le2(NA));for(let a=0;a<NA;a++)await wr(ar+0x780+0x420*a,le2(a)+"2000");
 // sharpness: blur in mm of image shift, w = half width; the f/1.7 lens is narrower than the kit zoom
 const w=o.w??(name==='20mm'?0.05:0.1),base=o.base??0.1,c=(q,k)=>Math.round(A*(base+(1-base)/(1+(((q-goal)/ppu*0.012)/(w*k))**2)));
 let sd=o.seed??1;const rnd=()=>{sd=sd*1103515245+12345&0x7fffffff;return sd/0x7fffffff;},jit=v=>Math.max(1,Math.round(v*(1+(o.noise??0)*Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(6.2831853*rnd()))));let hist=[];const avg=x=>x.reduce((t,v)=>t+v,0)/x.length;

 const raw=async(x)=>{let r0=0;for(const [ch,m] of [[0,2],[1,1.5],[2,1]]){const v=jit(CV?24000+(CV.at(x,ch)-24000)*(o.scale??1):c(x,m));if(!ch)r0=v;for(let a=0;a<NA;a++)await wr(st+0x2c+ch*0x180+4*a,le4(a?jit(c(x,m)*(1-0.15*a)):v));}return r0;};
 if(WAIT!==0x604162c7){const from0=o.at??at(from),to0=(await rd(ar+0x1c,4)).readInt32LE(0),q=await rd(ar+6,2);  // the run-up: four frames, the lens at 0, 1/3, 2/3, 1 of it
  for(let i=0;i<4;i++){const x=Math.round(from0+(to0-from0)*i/3);await raw(x);await wr(ar+0x648,le4(x));await wr(ar+6,'1001');await via(WAIT,0x60459745,[0xf0,120],{a0:st},1);}await wr(ar+6,q.toString('hex'));}
 if(o.full&&SYM)await wr(await u32(await u32(await u32(0xa1c18af4)+SYM.block.big_ptr)+SYM.block.B_SS_ENT+20)-SYM.block2.ls_enter+SYM.block2.af_try,'02000000');/* L16e: no early end */
 let r=await rd(ar,0xb0);const S16=(x,q)=>x.readInt16LE(q),S32=(x,q)=>x.readInt32LE(q);let tgt=S32(r,0x1c),dir=S16(r,0xa),travel=Math.abs(tgt-p),turns=[],frames=0,stuck=0,max=0,prev=null,ph=[];p=tgt;let edge=0,seen=null;
 for(let i=0;i<220;i++){frames++;const cnt=(await rd(ar+0x30,4)),k=cnt.readUInt16LE(0),since=cnt.readUInt16LE(2);
  await wr(ar+0x640,le4(p));await wr(ar+0x20,le4(p));await wr(ar+0x6dc+(k%8)*0x14,le4(p)+le4(p));if(prev!==null&&since)max=Math.max(max,Math.abs(p-prev));else max=0;prev=p;await wr(ar+0x24,le2(max));
  // END=1: the end of the lens's way as the camera learns of it: the lens's status, through the wait (ours), 0x60454c62 and 0x60463305
  if(process.env.END){await wr(ar+0x676,'01000100');await wr(ar+0x6c4,le4(p)+le4(0)+le4(edge?(edge===1?8:16):32)+le4(1)+le4(0)+le4(0));await wr(ar+6,le2(0x230));await via(WAIT,0x60459745,[0xf0,120],{a0:st},1);
   await call(0x60454c62,[0xf0,28],{a0:st});await wr(ar+6,le2(0x130));await call(0x60463305,[0xf0,40],{a0:st});await wr(ar+0x24,le2(max));if((await rd(ar+0xc,2)).readUInt16LE(0)&&!edge)ph.push('EARLY END at '+p);}
  else{if(edge)await wr(ar+0xc,le2(edge));await wr(ar+6,le2(0x240));}
  let r0=0;for(const [ch,m] of [[0,2],[1,1.5],[2,1]]){const v=jit(CV?24000+(CV.at(p,ch)-24000)*(o.scale??1):c(p,m));if(!ch)r0=v;for(let a=0;a<NA;a++)await wr(st+0x2c+ch*0x180+4*a,le4(a?jit(c(p,m)*(1-0.15*a)):v));}if(!since)hist=[];hist.push(r0);for(let a=0;a<NA;a++)await wr(st+0x2c+3*0x180+4*a,le4(1000000));
  await call(0x60459827,[0xf0,16],{a0:st});await wr(ar+0x30,le2(k+1)+le2(since+1));
  if(o.giveup&&!turns.length&&since+1>=o.giveup&&(await rd(ar+0x782,2)).readUInt16LE(0)===0x20)await wr(ar+0x782,'2200'); // idea: no verdict after this many frames = wrong way
  if(o.fall&&!turns.length&&hist.length>=8&&avg(hist.slice(-4))<avg(hist.slice(0,4))*(1-o.fall/100)&&(await rd(ar+0x782,2)).readUInt16LE(0)===0x20)await wr(ar+0x782,'2200'); // idea: last 4 below first 4 = wrong way
  const s0=(await rd(ar+0x782,2)).readUInt16LE(0);if(NA>1)await call(0x6045c868,[0xf0,116],{a0:st});else await call(0x6045b4b4,[0xf0,56],{a0:st});await call(0x6045e2c3,[0xf0,28],{a0:st});
  r=await rd(ar,0xb0);const s1=(await rd(ar+0x782,2)).readUInt16LE(0),state=S16(r,4)&0xffff,lab=hx(s0)+(s1!==s0?'>'+hx(s1):'');if(lab!==seen){ph.push(`${p}:${lab}`);seen=lab;}
  if(process.env.V)console.log(i,p,c(p,1),lab,hx(state),'dir',S16(r,0xa),'tgt',S32(r,0x1c),'n',S16(r,0x32),'edge',S16(r,0xc));
  if(state!==0x200)break;if(edge&&(s1===0x20||s1===0x30&&c(p,1)<A*0.5)&&++stuck>3)break;  // at the end stop without a verdict: what the camera does next is not modelled
  const nd=S16(r,0xa),nt=S32(r,0x1c);if(nd!==dir||nt!==tgt){turns.push(p);travel+=Math.abs(nt-p);p=nt;dir=nd;tgt=nt;edge=0;prev=null;continue;}
  const q=Math.max(lo,Math.min(hi,p+(dir===1?step:-step)));edge=q===p||q===lo||q===hi?(dir===1?1:2):0;travel+=Math.abs(q-p);p=q;}
 if(process.env.DUMP){const q=[];for(let i=0;i<0x1100;i+=256)q.push(await rd(ar+i,256));fs.writeFileSync(process.env.DUMP,Buffer.concat(q));}   // the focus area as sweepread.py reads it from the camera
 const peak=(await rd(ar+0x864+8,4)).readInt32LE(0),fin=(await rd(ar+4,2)).readUInt16LE(0),over=Math.abs(p-goal);
 console.log(`${o.flip?'FLIP ':''}${stuck>3?'RAN TO THE END STOP ':''}${JSON.stringify(o)} ${name} ${from===Infinity?'inf':from}->${to} mm A=${A} [${at(from)}->${goal}] step ${step}/frame: ${frames} frames, turned at [${turns}], stopped at ${p} (${over} past), peak ${peak} (off ${peak-goal}), travel ${travel+Math.abs(p-goal)} vs direct ${Math.abs(goal-at(from))}, end ${hx(fin)} | ${ph.slice(0,14).join(' ')}`);
}
const C=JSON.parse(process.env.CASES??'[["20mm",1000,3000,1000000]]');for(const [l,a,b2,A,o] of C)await run(l,a??Infinity,b2,A,o??{});
// QUICK=1: the end of S-AF (0x604573f6): a quick full press or not, a lens marked slow (word 0x23c, bit 0x10) or not, the row, features loaded or not. The two ways out
// are replaced by returns: 1 = the move is queued with the release (0x60457450), 2 = driven, and waited for (0x60457557)
if(process.env.QUICK){const st=(await call(0x6046bb53,[0x20,24],{d0:1})).a0>>>0,ar=await u32(st+0xc),li=(await call(0x6014b867,[0,4],{d0:0})).a0>>>0,T=0x60457a42,rel=(at,to)=>'dc'+le4(to-at);
 await wr(T,'432847344274'+rel(T+6,0x604573f6));await wr(0x60457450,'8001dff0f0');await wr(0x60457557,'8002dff0f0');await wr(ar+0x6c,'0100');await wr(ar+0x20,le4(2104));await wr(ar+0x54,le4(2311));
 for(const [unl,row,w,c4] of [[0,0,0x24110,1],[0,1,0x24110,1],[0,1,0x2c140,1],[0,1,0x24110,0],[0,0,0x2c140,1],[1,1,0x24110,1]]){await call(0x602a6050,[0xc0,12],{d0:2298,d1:row});const sv=await u32(0xa1c18af4);
  if(unl)await wr(0xa1c18af4,'01000000');await wr(li+0x23c,le4(w));await wr(req+0xc2,'0000'+(c4?'01':'00'));const r=await call(T,[0xf0,240],{a0:st,a1:st+0xc,d0:req});await wr(0xa1c18af4,le4(sv));
  console.log('END',unl?'not loaded':'row '+row,w&0x10?'slow lens':'normal lens',c4?'quick press':'half-press','->',{1:'queued with the release',2:'waits until the lens has stopped'}[r.d0]??hx(r.d0));}}
if(LOG)fs.writeFileSync(S+'/aflog-'+PORT+'.bin',Buffer.concat(await(async()=>{const q=[];for(let o=0;o<0x3400;o+=256)q.push(await rd(LOG+o,256));return q;})()));
console.log('error',await e.err());e.stop();process.exit(0);
