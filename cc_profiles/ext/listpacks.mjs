// listpacks.mjs T B LOOKS.BIN PACKS [shots dir] : the list of looks (list.s, notes/57) in om-emu, on packcards.mjs's card: what it shows against the pack files, both
// dials and the arrows; as listpacks2.mjs, every way in (Fn2, UP in the picture mode bar) and out (OK, MENU, RIGHT to the wheel, half-press, mode dial).
import fs from 'node:fs';import zlib from 'node:zlib';
const [T,B,F,D,DIR]=process.argv.slice(2), H={'X-Token':T,'Content-Type':'application/json'};
const {block:S,block2:S2}=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url)));
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q); if(r.ok===false) throw Error(JSON.stringify([q,r]).slice(0,300)); return r;};
const hx=a=>'0x'+(a>>>0).toString(16), N=a=>hx(a-0x10021020), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json(), gui=async()=>(await st()).gui;
const rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex'), u32=async a=>(await rd(a,4)).readUInt32LE(0);
const get=async id=>+(await dbg({op:'call',fn:N(0x602d6bc4),frame:[0,4],regs:{d0:id}})).regs.d0|0;
const set=async(id,v)=>{await dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:id,d1:v}});};
const prop=async i=>+(await dbg({op:'call',fn:N(0x60076bc6),frame:[0xc0,12],regs:{d0:i,d1:0,a0:0}})).regs.d0|0;
const key=async(id,ms=400)=>{for(const action of ['down','up']) await post('/api/input?sync=1',{type:'key',id,action}); await sleep(ms);};
const dial=async(id,n)=>{await post("/api/input?sync=1",{type:"dial",id,detents:n});await sleep(200);}, look=n=>dial('sub',-n), pack=n=>dial('main',n);
let bad=0; const chk=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}${ok?'':'  '+JSON.stringify(g)+' want '+JSON.stringify(w)}`);};
const shot=async n=>{if(DIR)fs.writeFileSync(`${DIR}/list-${n}.png`,Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer()));};
// what lies at address 0 is not zeros on the camera: a pointer that is not there must not be used (the half-press on the list, notes/57)
await dbg({op:'write',addr:'0x0',hex:'70563412'.repeat(16)});
await set(0x6f,9);await set(0x31,437);await set(437,6);if(await u32(0xa1c18afc)===0)await key('s1',2500);
const b2=await u32(await u32(await u32(0xa1c18af4)+S.big_ptr)+S.B_SS_ENT+4)-S2.wheel_enter, W=S2.li_w, C=n=>S2[n];
const w=i=>u32(b2+W+4*i), shown=async i=>!!(await u32(await w(i)+16)&1), rect=async i=>{const b=await rd(await w(i)+8,8);return [0,2,4,6].map(o=>b.readInt16LE(o));};
const text=async i=>{const b=await rd(await u32(await w(i)+0x9c),80);let t='';for(let k=0;k<40;k++){const c=b.readUInt16LE(2*k);if(!c)break;t+=String.fromCharCode(c);}return t;};
// the frame's pixels (PNG, 8 bits, no interlace)
const pixels=async()=>{const b=Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer());let o=8,w=0,c=3;const z=[];while(o<b.length){const n=b.readUInt32BE(o),t=b.toString('latin1',o+4,o+8),d=b.subarray(o+8,o+8+n);if(t==='IHDR'){w=d.readUInt32BE(0);c={2:3,6:4}[d[9]];}if(t==='IDAT')z.push(d);o+=12+n;}
  const r=zlib.inflateSync(Buffer.concat(z)),L=w*c+1,p=Buffer.alloc(r.length);for(let y=0;y*L<r.length;y++)for(let i=1;i<L;i++){const f=r[y*L],q=y*L+i,a=i>c?p[q-c]:0,u=y?p[q-L]:0,v=y&&i>c?p[q-L-c]:0,e=a+u-v,A=Math.abs(e-a),U=Math.abs(e-u),V=Math.abs(e-v);p[q]=r[q]+[0,a,u,(a+u)>>1,A<=U&&A<=V?a:U<=V?u:v][f];}
  return (x,y)=>[...p.subarray(y*L+1+x*c,y*L+4+x*c)];};
const names=f=>{const n=Math.min(29,f.readUInt16LE(24));return [...Array(n).keys()].map(i=>f.subarray(64+64*i+48,64+64*i+60).toString('latin1').replace(/\0.*$/,''));};
const src=fs.readFileSync(new URL('../cc_stub.s',import.meta.url),'utf8').split('bw_table:')[1], BW=[...src.matchAll(/\.byte\s+([^\n]+)\n\s*\.ascii\s+"([^"]+)"/g)].slice(0,10).map(m=>m[2]);
const f=names(fs.readFileSync(F)), P=k=>names(fs.readFileSync(`${D}/LOOKS_${k}.BIN`)), L={'-4':BW,'-3':f,'-2':P('M2'),'-1':P('M1'),0:f,1:P('P1'),2:f,3:f};
const WORD={'0':'Pack 0','-1':'Pack -1','-2':'Pack -2','-3':'Empty -3','-4':'B&W -4','1':'Pack +1','2':'Empty +2','3':'Empty +3'};
const p2=n=>String(n).padStart(2,'0');
// (the stored picture modes: 9 = Color Creator, which the menu's side calls 21)
// the whole screen against the files: heading, nine rows, the bar and the yellow name on the slot, the scroll bar
const screen=async(l,v,slot,word=WORD[v])=>{const all=['Color Creator',...L[v].map(x=>x.trimEnd())],top=(await rd(b2+C('ls_top'),4)).readInt32LE(0),g=[],q=[];
  for(let k=0;k<9;k++){const i=top+k;g.push(await text(C('LW_NUM')+k)+'|'+(await text(C('LW_NAM')+k)).trimEnd()+(((await u32(await w(C('LW_NAM')+k)+0x84))===1)?'*':''));q.push(i<all.length?`${i?p2(i):''}|${all[i]}${i===slot?'*':''}`:'|');}
  chk(`${l}: rows`,g,q);const near=[slot>0?slot-1:0,Math.min(slot+1,all.length-1)];chk('  a neighbour on each side, nothing empty that need not be',[near[0]>=top&&near[1]<top+9,top===0||top+9<=all.length],[true,true]);
  chk('  bar, heading, settings, picture side',[(await rect(C('LW_MARK')))[1],(await text(C('LW_HEAD'))),await get(617),await get(618),await prop(59633),await prop(59657)],[57+41*(slot-top),'@A01D@ '+word,slot,v,slot,v]);
  const px=await pixels(),blue=([a,b,c])=>c>a+30&&c>90,col=[];for(const x of [47,85,294]){const rows=[];for(let k=0;k<9;k++){let n=0;for(let y=57+41*k;y<Math.min(98+41*k,430);y++)n+=blue(px(x,y));if(n)rows.push([k,n]);}col.push(rows);}chk('  on the picture: the bar whole, and nowhere else',col,Array(3).fill([[slot-top,35]]));
  const n=all.length,r=await rect(C('LW_THM')),sh=await shown(C('LW_THM'));chk('  scroll bar',n>9?[sh,r[1],r[3],...[r[1]-3,r[1]+3,r[1]+r[3]-4,r[1]+r[3]+3].map(y=>y<60||y>419?null:px(301,y)[0]>220)]:[sh],n>9?[true,60+Math.floor(360*top/n),Math.floor(3240/n),...((a,h)=>[a-3<60?null:false,true,true,a+h+3>419?null:false])(60+Math.floor(360*top/n),Math.floor(3240/n))]:[false]);};
const open=async()=>{for(let k=0;k<4&&await gui()!=='0x0206';k++)await key('exp',1200);};
const packs=async on=>{await dbg({op:'call',fn:N(0x60076c9d),frame:[0x80,28],regs:{d0:0x9192,d1:2,a0:0,a1:on?0x5009:0x5001}});await key('s1',2500);};
await packs(1);await set(617,1);await set(618,0);
const li=async n=>(await rd(b2+C(n),4)).readInt32LE(0),NW=C('LW_BOX'),foot=async()=>text(C('LW_WHL'));
if(process.env.PART==='3'){ // the settings panel
const panel=async()=>{const m=await li('li_mode');if(!m)return null;const r=[(await text(C('W_HEAD'))).trimEnd()];for(let k=0;k<(m===1?9:7);k++)r.push(await text(C('W_LAB')+k)+'='+await text(C('W_VAL')+k)+':'+await u32(await w(C('W_VAL')+k)+0x84));return r;};
const go=async(v,h)=>{for(let k=0;k<12&&await get(618)!==v;k++)await pack(await get(618)<v?1:-1);for(let k=0;k<32&&await get(617)!==h;k++)await look((h-await get(617)+30)%30<=15?1:-1);};
const seen=async()=>{const r=[];for(let i=0;i<NW;i++)if(await shown(i)){const [x,y,ww,h]=await rect(i);if(x<304||y<12||x+ww>720||y+h>440)r.push([i,x,y,ww,h]);}return r;};
await packs(1);await set(617,9);await set(618,0);await open();if(await li('li_on'))await key('info');
chk('hidden: nothing of the panel, the hint',[await li('li_mode'),(await Promise.all([...Array(NW).keys()].map(shown))).filter(Boolean).length,await foot()],[0,0,'Info @A028@']);
await key('info');chk('INFO shows it',[await li('li_mode'),await foot(),(await panel())[0],await rect(C('W_BOX'))],[1,'Hide info @A028@',`09: ${f[8].trimEnd()}`,[316,12,360,418]]);chk('  all of it beside the list and on the screen',await seen(),[]);await shot('info');await screen('  the list as it was',0,9);
const A={};for(const [v,h] of [[0,1],[0,14],[-1,3],[-4,9]]){await go(v,h);A[`${v} ${h}`]=await panel();await screen(`${v} / ${h}`,v,h);chk('  all on the screen',await seen(),[]);await shot(`info${v}_${h}`);}
await go(-1,3);await key('right');await key('down');chk('an extra pack: RIGHT opens a row as anywhere',[await li('gr_open')>0,await get(617),await gui(),await li('li_ro')],[true,3,'0x0206',0]);await key('left');
await go(0,0);chk('slot 0: no panel, the way to the wheel',[await li('li_mode'),await foot()],[0,'Color wheel @A02B@']);await shot('info_0');await go(0,1);chk('look 1: there again',await panel(),A['0 1']);
// a row open
for(let k=0;k<10&&await li('li_sel')!==1;k++)await key(await li('li_sel')<1?'down':'up');await key('right');chk('RIGHT opens the row',[await gui(),await li('gr_open')],['0x0206',1]);chk('  its list on the screen',await seen(),[]);await shot('row');
await key('menu',700);chk('MENU closes the row, not the screen',[await gui(),await li('gr_open')],['0x0206',0]);await key('right');await look(1);chk('a dial closes it and goes on',[await li('gr_open'),await get(617)],[0,2]);await screen('  the list with it',0,2);await look(-1);
await key('up');await key('right');await key('up');await key('ok');const e=await panel();chk('an edit: Saturation',[e[1]!==A['0 1'][1],e[1].includes('*')],[true,true]);await shot('edited');await look(1);await look(-1);chk('  still there after another look',await panel(),e);
await key('ok',1200);chk('OK: out',await gui(),'0x0108');await open();await sleep(500);chk('open again: the panel at once, the edit in it',await panel(),e);chk('  ',await seen(),[]);
// the same on the wheel, there and back
await key('info');await key('right',1500);await key('info',700);chk('the wheel shows the same',[await gui(),(await panel()).slice(1)],['0x0202',e.slice(1)]);await key('right');await key('down');await key('ok');chk('  undone there',(await panel()).slice(1),A['0 1'].slice(1));await shot('wheel3');
await key('ok',1200);await open();await sleep(500);chk('and on the list',await panel(),A['0 1']);
// a half-press, with the settings hidden and showing: out, nothing of ours left on
for(const on of [0,1])for(const mf of [0,2]){await set(290,mf);await open();await sleep(400);if(await li('li_on')!==on)await key('info');await post('/api/input?sync=1',{type:'key',id:'s1',action:'down'});await sleep(500);const g=await gui();await post('/api/input?sync=1',{type:'key',id:'s1',action:'up'});await sleep(800);
  chk(`half-press, settings ${on?'showing':'hidden'}, 290 = ${mf}`,[g,(await st()).phase,await gui(),await li('li_panel'),await li('li_mode'),await li('ls_ok')],['0x0108','running','0x0108',0,0,0]);}
await set(290,0);await open();await sleep(400);
// left with a row open
await key('right');await post('/api/input?sync=1',{type:'key',id:'s1',action:'down'});await sleep(1200);await post('/api/input?sync=1',{type:'key',id:'s1',action:'up'});await sleep(1200);chk('half-press with a row open: out',await gui(),'0x0108');await open();await sleep(500);chk('  open again: no row open, all as it was',[await li('gr_open'),await panel()],[0,A['0 1']]);await key('ok',900);
for(let k=0;k<12;k++){await open();await look(1);await key('ok',900);}chk('12 more times with the panel',[(await st()).phase,await gui()],['running','0x0108']);await open();await key('info');await key('ok',900);
}else if(process.env.PART!=='2'){
await open();chk('Fn2 opens the list',await gui(),'0x0206');await screen('look 1',0,1);await shot('01');
await look(1);await screen('front dial +1',0,2);await look(1);await key('down');await screen('and DOWN',0,4);await key('up');await screen('UP',0,3);await look(-1);await screen('front dial -1',0,2);
for(let k=0;k<9;k++)await look(1);await screen('look 11: scrolled',0,11);await shot('11');for(let k=0;k<5;k++)await look(-1);await screen('look 6',0,6);
await look(-6);for(let k=0;k<9&&await get(617);k++)await look(-1);await screen('slot 0: Color Creator',0,0);await shot('00');await look(-1);await screen('round to the last',0,29);await shot('29');await look(1);await screen('and to the first again',0,0);
for(let k=0;k<9&&await get(617)!==9;k++)await key('down');await screen('look 9',0,9);
await pack(-1);await screen('rear dial: pack -1',-1,9);await pack(-1);const m2=L[-2].length;await screen(`pack -2 (${m2} looks): its last`,-2,Math.min(9,m2));await shot('m2');
await pack(-1);await screen('-3 (no file): look 9 again',-3,9);await pack(-1);await screen('-4: B&W',-4,9);await shot('bw');await pack(-1);await screen('no further',-4,9);
for(let k=0;k<12&&await get(618)!==3;k++)await pack(1);await screen('+3',3,9);await pack(1);await screen('no further',3,9);for(let k=0;k<9&&await get(618)!==0;k++)await pack(-1);await screen('back at 0',0,9);
}else{
await set(617,9);await open();
chk('LEFT, bin: nothing yet',[await key('left'),await key('trash'),await gui()].at(-1),'0x0206');
await key('right',1500);chk('RIGHT: the wheel',[await gui(),await get(617),await get(618)],['0x0202',9,0]);await shot('wheel');await key('info',600);chk('  with the look\'s settings',(await text(C('W_HEAD'))).trimEnd(),`09: ${f[8].trimEnd()}`);await shot('wheelinfo');await key('info',600);
await key('ok',1500);chk('OK on the wheel: live view',await gui(),'0x0108');
await open();await screen('open again',0,9);await key('ok',1500);chk('OK: live view, the choice stays',[await gui(),await get(0x6f),await get(617)],['0x0108',9,9]);
await set(0x6f,3);await open();chk('from another picture mode',[await gui(),await get(0x6f)],['0x0206',9]);await key('menu',1500);chk('MENU: live view, that mode again',[await gui(),await get(0x6f)],['0x0108',3]);
await set(0x6f,9);await open();await key('menu',1500);chk('MENU, opened from Color Creator: it stays',[await gui(),await get(0x6f),await get(617)],['0x0108',9,9]);
// half-press: as on the wheel
const half=async()=>{await post('/api/input?sync=1',{type:'key',id:'s1',action:'down'});await sleep(1200);const a=await gui();await post('/api/input?sync=1',{type:'key',id:'s1',action:'up'});await sleep(1500);return [a,await gui()];};
await open();await key('right',1500);const hw=await half();if(await gui()!=='0x0108')await key('ok',1500);await open();chk('open',await gui(),'0x0206');const hl=await half();console.log('half-press: wheel',hw,'list',hl);chk('half-press as on the wheel',hl[1],hw[1]==='0x0202'?'0x0206':hw[1]);if(await gui()!=='0x0108')await key('ok',1500);
// UP in the picture mode bar
await set(262,0x6f);await key('ok',1200);console.log('panel',await gui());await key('ok',1200);console.log('bar',await gui());await key('up',1500);chk('UP in the bar opens the list',await gui(),'0x0206');await screen('  the same',0,9);await key('ok',1500);
// the packs off: the rear dial is the colour strength again, on the same names
await packs(0);await open();await screen('packs off',0,9,'Color 0');await pack(-1);L[-1]=f;await screen('  -1',-1,9,'Color -1');await key('ok',1500);
// open and close many times: nothing leaks, nothing stops
const heap=async()=>(await st()).phase;for(let k=0;k<12;k++){await open();await look(1);await key('ok',900);}chk('12 more times',[await heap(),await gui()],['running','0x0108']);
}
chk('running',(await st()).phase,'running');console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
