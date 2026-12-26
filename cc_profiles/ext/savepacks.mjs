// savepacks.mjs T B LOOKS.BIN PACKS [shots dir] : My Looks (save.s, notes/58) in om-emu, on packcards.mjs's card: looks changed and saved with the keys, the file read
// off the card and compared byte for byte, the look engine's stages for a saved look against the changed original, every reason not to save, a damaged file.
// CPFMT = the Control Panel's webapp/src/format.ts as one module (esbuild --bundle --format=esm): then its own reader must take every file.
import fs from 'node:fs';import zlib from 'node:zlib';import {pathToFileURL} from 'node:url';
const [T,B,F,D,DIR]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'},{block:S,block2:S2}=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url)));
const CP=process.env.CPFMT?await import(pathToFileURL(process.env.CPFMT)):null;
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,300));return r;};
const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),sleep=ms=>new Promise(r=>setTimeout(r,ms)),st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json(),gui=async()=>(await st()).gui;
const rd=async(a,n)=>{const r=[];for(let o=0;o<n;o+=1024)r.push(Buffer.from((await dbg({op:'read',addr:hx(a+o),size:Math.min(1024,n-o)})).hex,'hex'));return Buffer.concat(r);};
const wr=async(a,b)=>{for(let o=0;o<b.length;o+=256)await dbg({op:'write',addr:hx(a+o),hex:b.subarray(o,o+256).toString('hex')});};
const u32=async a=>(await rd(a,4)).readUInt32LE(0),w32=(a,v)=>{const b=Buffer.alloc(4);b.writeUInt32LE(v>>>0);return wr(a,b);};
const call=async(fn,frame,regs)=>(await dbg({op:'call',fn:N(fn),frame,regs})).regs,get=async id=>+(await call(0x602d6bc4,[0,4],{d0:id})).d0|0,set=(id,v)=>call(0x602a6050,[0xc0,12],{d0:id,d1:v});
const key=async(id,ms=400)=>{for(const action of ['down','up'])await post('/api/input?sync=1',{type:'key',id,action});await sleep(ms);},dial=async(id,n)=>{await post('/api/input?sync=1',{type:'dial',id,detents:n});await sleep(200);};
let bad=0;const chk=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}${ok?'':'  '+JSON.stringify(g).slice(0,500)+' want '+JSON.stringify(w).slice(0,500)}`);return ok;};
const shot=async n=>{if(DIR)fs.writeFileSync(`${DIR}/save-${n}.png`,Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer()));};
await dbg({op:'write',addr:'0x0',hex:'70563412'.repeat(16)});
await set(0x6f,9);await set(0x31,437);await set(437,6);if(await u32(0xa1c18afc)===0)await key('s1',2500);
const P=await u32(0xa1c18afc),B1=await u32(0xa1c18af4),b2=await u32(await u32(B1+S.big_ptr)+S.B_SS_ENT+4)-S2.wheel_enter,C=n=>{if(S2[n]===undefined)throw Error('no symbol '+n);return S2[n];};
const li=async n=>(await rd(b2+C(n),4)).readInt32LE(0),w=i=>u32(b2+C('li_w')+4*i),shown=async i=>!!(await u32(await w(i)+16)&1);
const text=async i=>{const b=await rd(await u32(await w(i)+0x9c),80);let t='';for(let k=0;k<40;k++){const c=b.readUInt16LE(2*k);if(!c)break;t+=String.fromCharCode(c);}return t.trimEnd();},col=async i=>u32(await w(i)+0x84);
const slots=async()=>{const b=await rd(0xa1c15c3c,8);let n=0;for(const x of b)for(let k=0;k<8;k++)n+=x>>k&1;return n;};
// the card, through the emulator's own reader of its file system
const card=async f=>{const r=await fetch(`${B}/api/card/file?path=${encodeURIComponent('E118MOD/'+f)}`,{headers:H});return r.ok?Buffer.from(await r.arrayBuffer()):null;};
const file=fs.readFileSync(F),n0=file.readUInt16LE(24),crc=(b,c)=>zlib.crc32(b,c)>>>0;
const recF=i=>Buffer.from(file.subarray(64+64*i,128+64*i)),extF=i=>file.readUInt16LE(4)===4?Buffer.from(file.subarray(64+64*n0+16*i,80+64*n0+16*i)):Buffer.alloc(16);
const nm=b=>b.toString('latin1',48,60).replace(/[ \0]+$/,'');
// a file as it must be, from its looks
const pack=L=>{const h=Buffer.from(file.subarray(0,64)),R=Buffer.concat(L.map(l=>l.rec)),E=Buffer.concat(L.map(l=>l.ext));h.writeUInt16LE(4,4);h.writeUInt32LE(R.length,12);h.writeUInt16LE(L.length,24);h.writeUInt32LE(crc(E),32);h.writeUInt16LE(16,36);const b=Buffer.concat([h,R]);b.writeUInt32LE(crc(b.subarray(20),crc(b.subarray(0,16))),16);return Buffer.concat([b,E]);};
const named=(r,s)=>{const b=Buffer.from(r);b.fill(0,48,61);b.write(s,48,'latin1');return b;},mono=r=>{const b=Buffer.from(r);if(b[45]!==1)return b;b[46]=2;b.fill(0,38,45);b.copy(b,38,0,3);b.fill(0,0,12);return b;},inmem=r=>{const b=Buffer.from(r);if(b[45]===1&&b[38]+b[39]+b[40]===128){b.copy(b,0,38,41);b.fill(0,38,41);}return b;};
const same=async(l,L)=>{const w=pack(L),a=await card('MYLOOKS.BIN'),b=await card('MYLOOKS.BAK');chk(`${l}: MYLOOKS.BIN and .BAK byte for byte`,[a?.equals(w),b?.equals(w)],[true,true]);if(CP&&a){let r;try{r=CP.decodeLooksBin(new Uint8Array(a)).looks.map(x=>x.name+'/'+x.kind);}catch(e){r=e.message;}chk('  the Control Panel opens it',r,L.map(x=>nm(x.rec)+'/'+(x.rec[45]?'mono':'colour')));}
  const t=await u32(b2+C('pk_tab')+0x40000000+12),m=Buffer.from(w);L.forEach((x,i)=>inmem(x.rec).copy(m,64+64*i));chk('  and in memory at +3',t?(await rd(t,m.length)).equals(m):null,true);};
const open=async()=>{for(let k=0;k<4&&await gui()!=='0x0206';k++)await key('exp',1200);if(!await li('li_on'))await key('info');},go=async(v,h)=>{for(let k=0;k<14&&await get(618)!==v;k++)await dial('main',await get(618)<v?1:-1);for(let k=0;k<32&&await get(617)!==h;k++)await dial('sub',-((h-await get(617)+30)%30<=15?1:-1));};
const row=async n=>{for(let k=0;k<12&&await li('li_sel')!==n;k++){const a=await li('li_sel');await key(a<n?'down':'up',200);if(await li('li_sel')===a)break;}return li('li_sel');};
const msg=async()=>[!!await li('sv_msg'),...await Promise.all([0,1].map(async k=>await shown(C('W_MT')+k)?text(C('W_MT')+k):null))],want=async(i)=>rd(b2+C('want_rec')+64*i,64),own=async(i)=>rd(b2+C('own_rec')+64*i,64);
const change=async(r,ks)=>{await row(r);await key('right');for(const k of ks)await key(k,200);await key('ok');};
// the camera's colour stages for a slot and position, as packscheck.mjs
const A=(await call(0x60023452,[0,4],{d0:16384})).a0>>>0,A2=(await call(0x60023452,[0,4],{d0:16384})).a0>>>0;if(!A||!A2)throw Error('no memory for the stages');
const stage=async(h,v)=>{const CTX=A,REQ=A+0x400,G=A2,O=A+0x1400,z=Buffer.alloc(0x3400),q=(o,x)=>z.writeUInt32LE(x>>>0,o),s=(o,x)=>z.writeInt16LE(x,0x400+o);q(4,REQ);q(8,G);q(12,O);q(48,9);q(56,0xffffffff);
  s(10,9);s(996,5184);s(998,3888);s(1000,5184);s(1002,3888);z[0x400+1074]=h;z[0x400+1075]=v&255;[160,-24,-8,-16,152,-8,-4,-20,152].forEach((x,i)=>s(1020+2*i,x));
  await wr(A,z);await wr(A2,Buffer.alloc(0x3000));await call(0x604e02c6,[0xf0,0x28],{a0:CTX});const o=await rd(O,0x2000),out=[o.subarray(88,108),o.subarray(676,968),o.subarray(4660,5172),o.subarray(5172,5212)];
  for(const k of [4644,4648,4652]){const p=o.readUInt32LE(k);out.push(p?await rd(p,512):Buffer.alloc(0));}return Buffer.concat(out).toString('hex');};
const opt=async()=>+(await call(0x60076bc6,[0xc0,12],{d0:0x9192,d1:2,a0:0})).d0>>>0;
const looksBin=await card('LOOKS.BIN');chk('the card is as made',[looksBin?.equals(file),await card('MYLOOKS.BIN'),await card('MYLOOKS.BAK')],[true,null,null]);
await call(0x60076c9d,[0x80,28],{d0:0x9192,d1:2,a0:0,a1:0x5001});await set(617,1);await set(618,0);const L=[];
const v2=s=>s.length+3<=12?s+' v2':s.slice(0,10)+'v2',n1=nm(recF(0));
if(!process.env.PART2){
// nothing changed: the row is grey, the bar does not go there
await open();await sleep(400);chk('the row Save',[await text(C('W_SAVE')),await shown(C('W_SAVE')),await col(C('W_SAVE'))],['Save to My Looks',true,25]);chk('  nothing to save: the bar stops above it',await row(9),8);await shot('grey');
// the first look: Velvia with Shadows and Grain changed
const r0=await own(0);await change(6,['up','up']);await change(1,['down']);const e0=await want(0);chk('changed; Save is white',[e0.equals(r0),await col(C('W_SAVE'))],[false,22]);chk('  the bar goes there',await row(9),9);await shot('row');
const s0=await stage(1,0),h0=await slots();await key('right',1500);await shot('saved');
L.push({rec:named(mono(e0),v2(n1)),ext:extF(0)});
chk('RIGHT saves: the message',await msg(),[true,'Saved to My Looks',`01: ${v2(n1)}`]);chk('  there: +3, slot 1, no edits left',[await get(618),await get(617),(await want(0)).equals(r0),await text(C('LW_HEAD')),await text(C('LW_NAM')+1),(await text(C('W_HEAD')))],[3,1,true,'@A01D@ My Looks',v2(n1),`01: ${v2(n1)}`]);
await same('first save',L);chk('  LOOKS.BIN on the card untouched',(await card('LOOKS.BIN')).equals(file),true);chk('  the rear dial is switched on, the other bits stay',await opt(),0x5009);chk('  the photo stages: the saved look = the changed one',await stage(1,3)===s0,true);chk('  memory: the packs\' slot stays, the save\'s went back',await slots(),h0+1);
await sleep(1500);chk('  still there',await msg(),[true,'Saved to My Looks',`01: ${v2(n1)}`]);await dial('sub',-1);chk('a dial: the message goes, slot 2 does not exist',[await msg(),await get(617)],[[false,null,null],0]);
await go(3,1);await go(0,1);chk('the original again',[await text(C('W_HEAD')),(await rd(P+64,64)).equals(recF(0)),await col(C('W_SAVE'))],[`01: ${n1}`,true,25]);
// the same look again: v3; then with OK
await change(4,['up']);const e1=await want(0);await row(9);await key('ok',1500);L.push({rec:named(mono(e1),v2(n1).replace(/2$/,'3')),ext:extF(0)});chk('OK saves as well: the next number',[(await msg())[2],await gui(),await get(617)],[`02: ${nm(L[1].rec)}`,'0x0206',2]);await same('second save',L);
// a long name, a look with a curve or matrix, every B&W stock
let big=-1;for(let i=0;i<29;i++)if(extF(i).some(x=>x)&&(big<0||nm(recF(i)).length>nm(recF(big)).length))big=i;let long=0;for(let i=0;i<29;i++)if(nm(recF(i)).length>nm(recF(long)).length)long=i;console.log('with extension:',big+1,nm(recF(big)),'| longest:',long+1,nm(recF(long)));
for(const i of [...new Set([big,long])].filter(i=>i>=0)){await go(0,i+1);await change(1,['down']);if((await want(i)).equals(await own(i)))await change(1,['up','up']);const e=await want(i),s=await stage(i+1,0);chk(`${nm(recF(i))}: changed`,e.equals(await own(i)),false);await row(9);await key('ok',1500);L.push({rec:named(mono(e),v2(nm(recF(i)))),ext:e[45]?Buffer.alloc(16):extF(i)});chk('  saved',(await msg())[2],`${String(L.length).padStart(2,'0')}: ${nm(L.at(-1).rec)}`);await same('  '+nm(L.at(-1).rec),L);chk('  the photo stages',await stage(L.length,3)===s,true);}
for(const i of [0,1,9]){await go(-4,i+1);if(i===0)await shot('bw');const o=await own(29+i);await change(6,['up']);const e=await want(29+i),s=await stage(i+1,-4);await row(9);if(i===0)await shot('bwrow');await key('right',1500);const nn=nm(e),k=nn.length+3<=12?nn+' v2':nn.slice(0,10)+'v2';L.push({rec:named(mono(e),k),ext:Buffer.alloc(16)});chk(`B&W ${nn}: saved`,[(await msg())[2],await li('li_mode'),(await want(29+i)).equals(o)],[`${String(L.length).padStart(2,'0')}: ${k}`,2,true]);chk('  the photo stages as at -4',await stage(L.length,3)===s,true);if(i===0)await shot('bwsaved');}
await same('with B&W looks',L);
// on the wheel: no row Save, nothing hangs
await go(0,1);await change(6,['up']);await row(9);await key('info');await key('right',1500);await key('info',700);chk('the wheel: its panel without Save, the bar on the last row',[await gui(),await shown(C('W_SAVE')),await li('li_sel')],['0x0202',false,8]);await key('down');await key('up');await key('ok',1200);await open();await sleep(400);
}else{
// files written by the firmware's own calls, as after a loss of power
const buf=A,put=async(f,b)=>{const pth=A+0x3000;await wr(pth,Buffer.from(`C:\\E118MOD\\${f}\0`));await wr(pth+64,Buffer.from('w\0'));await wr(buf,b);await call(0x6058c8fa,[0xb0,24],{a0:pth});const fp=(await call(0x6058c531,[0,4],{a0:pth,a1:pth+64})).a0>>>0;if(!fp)throw Error('fopen '+f);const n=b.length?+(await call(0x6058c5b7,[0xf0,0x18],{a0:buf,d0:1,d1:b.length,a1:fp})).d0:0;await call(0x6058c53a,[0xb0,0x10],{a0:fp});const g=await card(f);if(!g?.equals(b))throw Error(`${f}: wrote ${n}, reads ${g?.length}`);};
const am=(()=>{const b=Buffer.alloc(64);b.set([24,94,10],0);b[45]=1;b[35]=1;return named(b,'Green');})();
await call(0x60076c9d,[0x80,28],{d0:0x9192,d1:2,a0:0,a1:0x5009});L.push({rec:named(recF(3),'Mine 1'),ext:extF(3)},{rec:mono(am),ext:Buffer.alloc(16)});await put('MYLOOKS.BIN',pack(L));await put('MYLOOKS.BAK',pack(L));
await open();await sleep(500);await go(0,1);await change(6,['up']);await row(9);
// not saved: photos being written, no card, no room
const U=0xa1c29170,before=await card('MYLOOKS.BIN');chk('the change is still there',await row(9),9);const u0=await u32(U);await w32(U,1);await key('right',900);chk('a photo in work: not yet',await msg(),[true,'Not saved yet','Photos are being written']);await shot('busy');await w32(U,u0);
await key('down');chk('  a key: the message goes',(await msg())[0],false);
const at=b2+C('pk_my'),my=await rd(at,24),nodir=Buffer.from(my);nodir.write('X118MOD',3,'latin1');const bakp=b2+C('pk_bak'),bk=await rd(bakp,24),nob=Buffer.from(bk);nob.write('X118MOD',3,'latin1');
await wr(bakp,nob);await row(9);await key('right',1500);chk('the backup can not be written: not saved, the change stays',[await msg(),await get(618),(await want(0)).equals(await own(0))],[[true,'Not saved','Check the card'],0,false]);await shot('fail');await wr(bakp,bk);chk('  MYLOOKS.BIN as it was',(await card('MYLOOKS.BIN')).equals(before),true);const h1=await slots();
const stdp=b2+C('pk_std'),sd=await rd(stdp,21),nos=Buffer.from(sd);nos.write('X118MOD',3,'latin1');await wr(at,nodir);await wr(stdp,nos);await key('right',1500);chk('nothing on the card can be read: not saved',await msg(),[true,'Not saved','Check the card']);await wr(at,my);await wr(stdp,sd);chk('  no memory lost',await slots(),h1);
const reload=async()=>{await w32(b2+C('pk_tried'),0);await w32(b2+C('pk_on'),0);await wr(b2+C('pk_at'),Buffer.alloc(24));if(await gui()!=='0x0108'){await row(1);await key('ok',1200);}await key('s1',2500);return u32(b2+C('pk_tab')+0x40000000+12);};
const good=pack(L),cut=good.subarray(0,good.length>>1);let ok=true;try{await put('MYLOOKS.BIN',cut);}catch(e){ok=e.message;}chk('(a cut file on the card)',ok,true);
let t=await reload();const m=Buffer.from(good),G=[...L];L.forEach((x,i)=>inmem(x.rec).copy(m,64+64*i));chk('at start-up a cut MYLOOKS.BIN: the backup',t?(await rd(t,m.length)).equals(m):0,true);
await open();await sleep(500);await go(0,1);if((await want(0)).equals(await own(0)))await change(6,['up']);let e=await want(0);await row(9);await key('right',1500);L.push({rec:named(mono(e),v2(n1)),ext:extF(0)});await same('a save repairs it',L);await shot('repaired');
await put('MYLOOKS.BIN',cut);await put('MYLOOKS.BAK',Buffer.alloc(0));t=await reload();chk('both damaged: +3 as LOOKS.BIN, "not valid"',[t,(await rd(b2+C('pk_why')+5,1))[0]],[0,2]);await open();await sleep(500);await go(0,1);await change(6,['up']);await row(9);await key('right',1500);chk('  a save leaves them alone',[await msg(),(await card('MYLOOKS.BIN')).equals(cut)],[[true,'Not saved','MYLOOKS.BIN is damaged'],true]);
// the power went while the backup was written: longer rubbish there, MYLOOKS.BIN good
await put('MYLOOKS.BIN',good);await put('MYLOOKS.BAK',Buffer.concat([good,good]));t=await reload();chk('a bad, longer backup: MYLOOKS.BIN counts',t?(await rd(t,m.length)).equals(m):0,true);await open();await sleep(500);await go(0,1);if((await want(0)).equals(await own(0)))await change(6,['up']);e=await want(0);await row(9);await key('right',1500);await same('a save over it',[...G,{rec:named(mono(e),v2(n1)),ext:extF(0)}]);await go(0,1);await change(6,['up']);
// a photo began while the card was written: the file waits in memory until it is done
{const W=[{rec:named(recF(5),'Waits'),ext:extF(5)}],p=(await call(0x60023452,[0,4],{d0:8192})).a0>>>0,h=await slots();await wr(p+2624,pack(W));await w32(U,1);await w32(b2+C('sv_buf'),p);await dial('main',1);await dial('main',-1);await sleep(1500);const o=async()=>{const t=await u32(b2+C('pk_tab')+0x40000000+12);return [nm(await rd(t+64,64)),await u32(b2+C('sv_buf'))===p,await slots()-h];};
chk('a photo in work: the old looks, the new file waits',await o(),['Mine 1',true,0]);await row(9);await key('right',900);chk('  no second save meanwhile',await msg(),[true,'Not saved yet','Photos are being written']);await w32(U,u0);await dial('main',1);await dial('main',-1);await sleep(1500);chk('  after it: there, its memory back',await o(),['Waits',false,-1]);await go(0,1);}
// an old pack (version 3) from the Control Panel, and another card: the save goes on from what is on the card
const V3=[1,2,3].map(i=>({rec:named(recF(i),`Mine ${i}`),ext:Buffer.alloc(16)})),v3=(()=>{const b=pack(V3).subarray(0,64+64*3),h=Buffer.from(b);h.writeUInt16LE(3,4);h.writeUInt32LE(0,32);h.writeUInt16LE(0,36);h.writeUInt32LE(crc(h.subarray(20),crc(h.subarray(0,16))),16);return h;})();
await put('MYLOOKS.BIN',v3);e=await want(0);await row(9);chk('the change waits still',e.equals(await own(0)),false);await key('right',1500);await same('a version 3 file on the card, not read before',[...V3,{rec:named(mono(e),v2(n1)),ext:extF(0)}]);chk('  slot 4',[await get(618),await get(617)],[3,4]);
// full: 28 looks, one more, no more
const M=[...Array(28).keys()].map(i=>({rec:named(recF(i%n0),`Full ${i+1}`),ext:extF(i%n0)}));await put('MYLOOKS.BIN',pack(M));await go(0,1);await change(6,['up']);e=await want(0);await row(9);await key('right',1500);M.push({rec:named(mono(e),v2(n1)),ext:extF(0)});await same('the 29th',M);chk('  slot 29',await get(617),29);await shot('full29');
await go(0,1);await change(6,['up']);await row(9);await key('right',1500);chk('the 30th: full',await msg(),[true,'My Looks is full','It holds 29 looks']);chk('  the file as it was',(await card('MYLOOKS.BIN')).equals(pack(M)),true);await shot('full');
// no card
await post('/api/input?sync=1',{type:'card',action:'remove',slot:1});await sleep(2500);console.log('without a card:',await gui(),(await st()).phase);await shot('nocard');if(await gui()==='0x0206'){await key('right',2500);chk('no card: not saved',await msg(),[true,'Not saved','Check the card']);}
await post('/api/input?sync=1',{type:'card',action:'insert',slot:1});await sleep(4000);chk('the card back',[(await st()).phase,(await card('MYLOOKS.BIN'))?.equals(pack(M))],['running',true]);await open();await sleep(500);await go(0,1);if((await want(0)).equals(await own(0)))await change(6,['up']);await row(9);
// names: nine and more, upper and lower case
const K=[...Array(10).keys()].map(i=>({rec:named(recF(i),i?`${n1.toUpperCase()} v${i+1}`:n1),ext:extF(i)}));await put('MYLOOKS.BIN',pack(K));await key('right',1500);chk('v2 to v10 are taken, in capitals: v11',(await msg())[2],`11: ${n1} v11`);
}
// a photo of a saved look, and the end
await key('ok',1200);await post('/api/input?sync=1',{type:'key',id:'s1',action:'down'});await sleep(400);await key('s2');await post('/api/input?sync=1',{type:'key',id:'s1',action:'up'});await sleep(6000);chk('a photo at +3: running',(await st()).phase,'running');
for(let k=0;k<3;k++){await open();await go(0,1);await change(6,['up']);await row(9);await key('right',1500);await post('/api/input?sync=1',{type:'key',id:'s1',action:'down'});await sleep(500);await post('/api/input?sync=1',{type:'key',id:'s1',action:'up'});await sleep(900);}chk('saved and half-pressed with the message up, three times',[(await st()).phase,await gui(),await li('sv_msg')],['running','0x0108',0]);
chk('LOOKS.BIN on the card and in memory as at the start',[(await card('LOOKS.BIN')).equals(file),(await rd(P,file.length)).equals(file)],[true,true]);
console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
