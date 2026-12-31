// labtime.mjs : waits for tests that drive a running om-emu, in the camera's time. By itself om-emu follows the wall clock and drops time when the PC is
// busy ("pacing re-anchored"), so the messages the GUI gets in a wait (live view: one per 0.2 s), which P-MF and the panels count, differed between runs.
//   const sleep=await labTime(T,B);  the clock stands still but for sleep(ms) and the inputs (send those with ?sync=1); after the test it runs on, unless
//   om-emu was started with --idle off
export async function labTime(T,B){
  const H={'X-Token':T,'Content-Type':'application/json'};
  const input=async q=>{const r=await(await fetch(B+'/api/input?sync=1',{method:'POST',headers:H,body:JSON.stringify(q)})).json();
    if(!r.result||r.result.error) throw Error(JSON.stringify([q,r]).slice(0,300));};
  if((await(await fetch(B+'/api/status?after=-1',{headers:H})).json()).idle==='wall'){
    const resume=()=>input({type:'control',op:'resume'});
    await input({type:'control',op:'pause'});process.once('beforeExit',resume);
    const stop=()=>resume().finally(()=>process.exit(1));                       // a test that throws, Ctrl-C, timeout: beforeExit doesn't come
    process.once('uncaughtException',e=>{console.error(e);stop();});for(const k of ['SIGINT','SIGTERM']) process.once(k,stop);}
  return ms=>input({type:'token',token:'WAIT:'+ms});
}
