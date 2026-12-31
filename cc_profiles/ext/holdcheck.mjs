// holdcheck.mjs T B : the list of looks stays open by itself (notes/57), where stock closes the Color Creator wheel after 8 s. About 40 s.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T,B]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json(),dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,300));return r;};
const sleep=await labTime(T,B),st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json(),gui=async()=>(await st()).gui;
const set=async(id,v)=>{await dbg({op:'call',fn:'0x'+(0x602a6050-0x10021020).toString(16),frame:[0xc0,12],regs:{d0:id,d1:v}});},key=async(id,ms=400)=>{for(const action of ['down','up'])await post('/api/input?sync=1',{type:'key',id,action});await sleep(ms);};
let bad=0;const chk=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}${ok?'':'  '+JSON.stringify(g)+' want '+JSON.stringify(w)}`);};
await set(0x6f,9);await set(0x31,437);await set(437,6);await key('s1',2500);
if(await gui()!=='0x0206')await key('exp',1200);chk('open',await gui(),'0x0206');
await sleep(12000);chk('12 s later',await gui(),'0x0206');await key('info');await key('down');await sleep(12000);chk('INFO, DOWN and 12 s more',[await gui(),(await st()).phase],['0x0206','running']);
await key('ok',1200);chk('OK: out',await gui(),'0x0108');
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
