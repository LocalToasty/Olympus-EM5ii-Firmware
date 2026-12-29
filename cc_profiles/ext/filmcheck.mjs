// filmcheck.mjs T B LOOKS.BIN (SHOTS=dir for pictures) : Film in Color Creator's place (notes/59) in om-emu: the icon's six pictures against tools/make_film_icon.py's two
// files, the names, the icon on the live view, in the picture mode bar and in the menu, the arrow over the bar; and all of it stock's while no looks are loaded.
import fs from 'node:fs';import zlib from 'node:zlib';
const {block:S,block2:S2}=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url)));
const [T,B,F]=process.argv.slice(2),DIR=process.env.SHOTS,H={'X-Token':T,'Content-Type':'application/json'};
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json(),dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,300));return r;};
const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),sleep=ms=>new Promise(r=>setTimeout(r,ms)),st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json(),gui=async()=>(await st()).gui;
const rd=async(a,n)=>{let b=Buffer.alloc(0);for(let o=0;o<n;o+=512)b=Buffer.concat([b,Buffer.from((await dbg({op:'read',addr:hx(a+o),size:Math.min(512,n-o)})).hex,'hex')]);return b;},u32=async a=>(await rd(a,4)).readUInt32LE(0);
const get=async id=>+(await dbg({op:'call',fn:N(0x602d6bc4),frame:[0,4],regs:{d0:id}})).regs.d0|0,set=async(id,v)=>{await dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:id,d1:v}});};
const key=async(id,ms=400)=>{for(const action of ['down','up'])await post('/api/input?sync=1',{type:'key',id,action});await sleep(ms);};
const str=async i=>{const b=await rd(+(await dbg({op:'call',fn:N(0x60bc57e0),frame:[0x80,8],regs:{d0:i}})).regs.a0>>>0,80);let t='';for(let k=0;k<40;k++){const c=b.readUInt16LE(2*k);if(!c)break;t+=String.fromCharCode(c);}return t;};
const pic=async i=>+(await dbg({op:'call',fn:N(0x60bc57a3),frame:[0,0],regs:{d0:i}})).regs.a0>>>0;
let bad=0;const chk=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}${ok?'':'  '+JSON.stringify(g)+' want '+JSON.stringify(w)}`);};
const frame=async n=>{const b=Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer());if(DIR&&n)fs.writeFileSync(`${DIR}/film-${n}.png`,b);let o=8,w=0,c=3;const z=[];while(o<b.length){const k=b.readUInt32BE(o),t=b.toString('latin1',o+4,o+8),d=b.subarray(o+8,o+8+k);if(t==='IHDR'){w=d.readUInt32BE(0);c={2:3,6:4}[d[9]];}if(t==='IDAT')z.push(d);o+=12+k;}
  const r=zlib.inflateSync(Buffer.concat(z)),L=w*c+1,p=Buffer.alloc(r.length);for(let y=0;y*L<r.length;y++)for(let i=1;i<L;i++){const f=r[y*L],q=y*L+i,a=i>c?p[q-c]:0,u=y?p[q-L]:0,v=y&&i>c?p[q-L-c]:0,e=a+u-v,A=Math.abs(e-a),U=Math.abs(e-u),V=Math.abs(e-v);p[q]=r[q]+[0,a,u,(a+u)>>1,A<=U&&A<=V?a:U<=V?u:v][f];}
  return (x,y)=>[...p.subarray(y*L+1+x*c,y*L+4+x*c)];};
// the two drawings, and what is made of them
const codes3=b=>{const r=[];for(let o=4;o+8<=b.length;o+=8){let q=b.readBigUInt64LE(o);for(let k=0;k<6;k++){r.push(Number(q&1023n));q>>=10n;}}return r;},codes1=b=>[...b.subarray(4)].flatMap(x=>[x&15,x>>4]);
const paint=(c,w,h)=>{const p=[];let i=0;while(p.length<w*h){const x=c[i++];if(x===undefined)throw Error('short');if(p.length%w+(x&3)+1>w)throw Error('a run past the row');for(let k=0;k<=(x&3);k++)p.push(x>>2);}return p;};
const own=n=>fs.readFileSync(new URL(`./${n}`,import.meta.url)),icon=paint(codes3(own('film_icon.rle')),50,38),sym=paint(codes1(own('film_sym.rle')),44,32);
const GREEN=[99,99,101,102,103,103,105,105,106,106,107,107,107,109,109,110,110,111,111],big=Array(64*48).fill(0);icon.forEach((c,i)=>{const y=Math.floor(i/50);big[(y+5)*64+i%50+7]={4:GREEN[y>>1],5:0x68,6:0x64}[c]??c;});
// the bar of the Fn2 button's functions: the symbol on a tile of ours, a rim with cut corners; the chosen one green
const tile=(w,h,[x0,x1,y0,y1],[ox,oy],fill,ink)=>Array.from({length:w*h},(_,i)=>{const x=i%w,y=Math.floor(i/w),a=x-ox,b=y-oy,s=a>=0&&a<44&&b>=0&&b<32?sym[b*44+a]:0;if(s)return ink[s-1];const p=Math.min(x-x0,x1-x),q=Math.min(y-y0,y1-y);return p<0||q<0||p+q<2?0:p+q===2||!p||!q?16:fill||[...GREEN,111][(y-4)>>1];});
const room={3440:1344,3463:640,3419:832,3441:1312};
const want={3419:[50,38,tile(50,38,[3,46,2,35],[3,3],4,[5,6,16])],3441:[64,48,tile(64,48,[5,58,3,44],[10,8],0,[104,100,16])],3021:[50,38,icon],3422:[50,38,icon],3440:[64,48,big],3463:[44,32,sym.map(c=>c&&0x19-c)]};
// where an ink pattern (the symbol's full points) lies in a box of the screen
const find=(px,[x0,y0,x1,y1],lit)=>{const ink=[],out=[];sym.forEach((c,i)=>{if(c===3)ink.push([i%44,Math.floor(i/44)]);if(c===0)out.push([i%44,Math.floor(i/44)]);});for(let y=y0;y<=y1-32;y++)for(let x=x0;x<=x1-44;x++)if(ink.every(([a,b])=>lit(px(x+a,y+b)))&&out.every(([a,b])=>!lit(px(x+a,y+b))))return true;return false;};
const white=([a,b,c])=>a>150&&b>150&&c>150,yellow=([a,b,c])=>a>200&&b>230&&c<80,arrow=px=>{let n=0,x0=999,x1=0;for(let y=411;y<=421;y++)for(let x=120;x<620;x++)if(yellow(px(x,y))){n++;x0=Math.min(x0,x);x1=Math.max(x1,x);}return n>60&&x1-x0<30;};
// the icon on the live view, right column
const live=px=>{let n=0,m=0;for(let y=0;y<38;y++)for(let x=0;x<50;x++){const c=icon[y*50+x];if(c!==4&&c!==16)continue;n++;}for(let y0=95;y0<150;y0++)for(let x0=645;x0<=660;x0++){let k=0;for(let y=0;y<38;y++)for(let x=0;x<50;x++){const c=icon[y*50+x];if(c===4||c===16)k+=white(px(x0+x,y0+y))===(c===4);}m=Math.max(m,k);}return m/n>.98;};

await set(0x6f,9);if(!await u32(0xa1c18afc))await key('s1',3000);
const P=await u32(0xa1c18afc),tab=await u32(0x615f553c);await set(0x31,437);await set(437,6);await key('s1',1500);
for(const [i,[w,h,p]] of Object.entries(want)){const e=await pic(+i),r=await rd(await u32(e),20),n=r.readUInt32LE(12),b=await rd(r.readUInt32LE(16),n+4),q=b.readUInt32LE(0);
  let g=null;try{g=paint(codes3(b),w,h);}catch(x){g=String(x);}chk(`picture ${i}: ours, ${w} x ${h}, every point`,[e!==tab+4*i,r.readUInt16LE(0),r.readUInt16LE(2),r.readUInt16LE(4),q,JSON.stringify(g)===JSON.stringify(p)],[true,14,w,h,3<<24|(w-1)<<12|(h-1),true]);if(room[i])chk(`  its ${n+4} B fit in ${room[i]}`,n+4<=room[i],true);}
chk('other pictures are stock\'s',[await pic(568),await pic(3420),await pic(3442),await pic(3462)],[568,3420,3442,3462].map(i=>tab+4*i));
await set(618,0);await set(617,0);chk('slot 0: Film',[await str(1270),await str(2323)],['Film','@A07D@Film']);const n1=fs.readFileSync(F).subarray(112,124).toString('latin1').replace(/\0.*$/,'').trimEnd();
await set(617,1);chk('look 1: its name',[(await str(1270)).trimEnd(),(await str(2323)).trimEnd()],[n1,'@A07D@'+n1]);chk('live view: the icon',live(await frame('2_live')),true);
await set(262,0x6f);await key('ok',1200);await key('ok',1200);chk('the bar is open',await gui(),'0x0407');chk('  the arrow over Film',arrow(await frame('3_bar')),true);await key('left',700);chk('  none over its neighbour',arrow(await frame('4_bar')),false);
await key('right',700);chk('  back on it: again',arrow(await frame('5_bar')),true);await key('up',1500);chk('  UP: the list',await gui(),'0x0206');await key('ok',1500);
await key('menu',1200);await key('right',500);await key('down',300);await key('down',300);chk('the menu\'s row: the icon',find(await frame('6_menu'),[580,150,670,230],white),true);
await key('right',900);chk('Picture Mode\'s page: the icon before the name',find(await frame('7_page'),[60,60,200,440],white),true);await key('menu',700);await key('menu',700);await key('menu',900);
// Fn2 held and the main dial turned: the bar of its functions, Film chosen, then another
if(await gui()!=='0x0108')await key('s1',1500);await set(437,6);await sleep(400);await post('/api/input?sync=1',{type:'key',id:'exp',action:'down'});await sleep(1200);const turn=async()=>{await post('/api/input?sync=1',{type:'dial',id:'main',detents:1});await sleep(900);};
const tiles=(px,x0,y0,[w,h,p])=>{let n=0,k=0;p.forEach((c,i)=>{if(c!==16&&c!==4&&!(c>=99&&c<=111))return;const [a,b,d]=px(x0+i%w,y0+Math.floor(i/w)),m=(a+b+d)/3;n++;k+=c===16?m<60:c===4?m>150:b>120&&b>d+80;});return k/n;},best=(px,t)=>{let m=0;for(let y=410;y<=432;y++)for(let x=280;x<=310;x++)m=Math.max(m,tiles(px,x,y,t));return m;};
await turn();chk('Fn2 bar, Film chosen: its green picture',best(await frame('11_fn2'),want[3441])>.97,true);await turn();chk('  another chosen: its white one',best(await frame('12_fn2'),want[3419])>.97,true);await post('/api/input?sync=1',{type:'key',id:'exp',action:'up'});await sleep(800);await set(437,6);
// no looks: the pointer taken away for a moment
await dbg({op:'write',addr:'0xa1c18afc',hex:'00000000'});chk('no looks: the pictures are stock\'s',await Promise.all(Object.keys(want).map(i=>pic(+i))),Object.keys(want).map(i=>tab+4*i));
chk('  and the names',[await str(1270),await str(2323)],['Color Creator','@A07D@Color Creator']);if(await gui()!=='0x0108')await key('s1',1500);
await dbg({op:'write',addr:'0xa1c18afc',hex:'00000000'});await set(0x6f,9);await set(262,0x6f);await key('ok',1200);await key('ok',1200);const px=await frame('8_stock');chk('  the bar: the arrow over Color Creator, not our icon',[await gui(),arrow(px)],['0x0407',true]);await key('ok',900);
// 31 and 32 are only ours: Olympus's Color Creator before the looks are loaded, and its wheel, which has 0..29
for(const h of [31,32]){await set(617,h);await set(618,0);await sleep(700);chk(`no looks, number ${h}: the live view runs`,[await gui(),(await st()).phase],['0x0108','running']);for(let k=0;k<4&&await gui()!=='0x0202';k++)await key('exp',1200);chk('  the wheel opens, at 0',[await gui(),await get(617)],['0x0202',0]);await key('ok',900);}
// as after power-on: stock's icon on the live view, the looks come with the first half-press
await set(0x6f,3);await sleep(500);await set(0x6f,9);await sleep(800);chk('  the live view: not our icon',live(await frame('9_before')),false);
// (the loader runs once per power-on, so the looks are put back by hand; our note of the panel seen last is emptied as it is then)
const b2=await u32(await u32(await u32(0xa1c18af4)+S.big_ptr)+S.B_SS_ENT+20)-S2.ls_enter,b=Buffer.alloc(4);b.writeUInt32LE(P);await dbg({op:'write',addr:hx(b2+S2.fm_pan),hex:'00000000'});await dbg({op:'write',addr:'0xa1c18afc',hex:b.toString('hex')});await key('s1',2500);
chk('  and Film\'s icon is there without another key',live(await frame('10_after')),true);
chk('running',(await st()).phase,'running');console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
