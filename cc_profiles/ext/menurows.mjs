#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// menurows.mjs TOKEN BASE [SHOTDIR]: Custom Features' rows on the screen (notes/49). Olympus's drawer has 7 slots: with 8 rows (LOOKS = 1) two pages, with 7 one.
// The pixels of each row are compared: page 1 has seven names and values, page 2, if there is one, the last row alone, and page 1 is the same again after it.
import fs from 'node:fs';
import zlib from 'node:zlib';
import {labTime} from '../labtime.mjs';
const TWO='cf_looks' in JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url))).block;
const [T,B,DIR]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'},sleep=await labTime(T,B);
const key=async(id,ms=450)=>{for(const action of ['down','up']){const r=await(await fetch(B+'/api/input?sync=1',{method:'POST',headers:H,body:JSON.stringify({type:'key',id,action})})).json();if(!r.result||r.result.error)throw Error(JSON.stringify(r).slice(0,200));}await sleep(ms);};
let bad=0;const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`${ok?'PASS':'FAIL'} ${n}: ${JSON.stringify(g)}${ok?'':` (want ${JSON.stringify(w)})`}`);};
const unpng=b=>{let p=8,w,h,bpp,z=[];while(p<b.length){const n=b.readUInt32BE(p),t=b.toString('latin1',p+4,p+8),d=b.subarray(p+8,p+8+n);if(t==='IHDR'){w=d.readUInt32BE(0);h=d.readUInt32BE(4);bpp={2:3,6:4}[d[9]];}if(t==='IDAT')z.push(d);p+=12+n;}
  const s=zlib.inflateSync(Buffer.concat(z)),L=w*bpp,o=Buffer.alloc(L*h);for(let y=0;y<h;y++){const f=s[y*(L+1)];for(let x=0;x<L;x++){const a=x>=bpp?o[y*L+x-bpp]:0,u=y?o[(y-1)*L+x]:0,c=y&&x>=bpp?o[(y-1)*L+x-bpp]:0,q=a+u-c,A=Math.abs(q-a),U=Math.abs(q-u),C=Math.abs(q-c);
    o[y*L+x]=s[y*(L+1)+1+x]+[0,a,u,(a+u)>>1,A<=U&&A<=C?a:U<=C?u:c][f];}}return {w,h,bpp,o};};
// a row = its white text: the name left of x 440, the value right of it; the cursor's frame lies outside
const rows=async n=>{const b=Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer());if(DIR)fs.writeFileSync(`${DIR}/${n}.png`,b);const {w,bpp,o}=unpng(b),out=[];
  for(let r=0;r<7;r++){const part=(x0,x1)=>{let s='';for(let y=84+48*r;y<112+48*r;y++)for(let x=x0;x<x1;x++)s+=o[(y*w+x)*bpp]>235?1:0;return s.includes('1')?s:'';};out.push([part(122,440),part(440,652)]);}return out;};
const seen=r=>r.map(([l,v])=>(l?'N':'-')+(v?'V':'-')).join(' '),same=(a,b)=>a.map(String).join()===b.map(String).join();
await key('menu',1200);for(let i=0;i<5;i++)await key('down');await key('right',600);
const p1=await rows('row1');eq('page 1: 7 rows, each with a name and a value',seen(p1),'NV NV NV NV NV NV NV');eq('  no two names alike',new Set(p1.map(r=>r[0])).size,7);
for(let i=0;i<6;i++)await key('down');const p7=await rows('row7');eq('row 7: the same page',same(p1,p7),true);
if(TWO){
await key('down');const p2=await rows('row8');eq('row 8: a page of its own, name and value',seen(p2),'NV -- -- -- -- -- --');eq('  its name is not on page 1',p1.some(r=>r[0]===p2[0][0]),false);
await key('up');eq('UP: page 1 again',same(await rows('up'),p1),true);
await key('down');await key('down');eq('DOWN past the end: page 1 again',same(await rows('wrap'),p1),true);
for(let i=0;i<7;i++)await key('down');await key('left',700);eq('LEFT from row 8: the tab shows page 1',same(await rows('left'),p1),true);
await key('right',600);eq('RIGHT again: page 1 or row 8\'s own, whole',[seen(p1),seen(p2)].includes(seen(await rows('right'))),true);
}else{
await key('down');eq('DOWN past the end: the same page',same(await rows('wrap'),p1),true);
for(let i=0;i<6;i++)await key('down');await key('left',700);eq('LEFT from row 7: the same page',same(await rows('left'),p1),true);}
eq('running',(await(await fetch(B+'/api/status?after=-1',{headers:H})).json()).phase,'running');
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
