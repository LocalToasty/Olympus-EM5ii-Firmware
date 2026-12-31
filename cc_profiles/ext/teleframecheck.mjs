// SPDX-License-Identifier: Apache-2.0
// teleframecheck.mjs TOKEN BASE SCENE [PART] [stock]: the Magnify frame, and the one in the overview box of the magnified view, at every Digital Tele-converter factor (notes/65).
// Each must be the one at 1x, spread from the picture's middle by the factor. With "stock" only 1x and 2x are read (a build without the fix).
// PART: 1 the factors, 2 a moved frame, 3 the other magnifications, 4 Image Aspects, 0 all; the parts can run at once, each on its own om-emu.
// Prints one line a case, so the 1x and 2x lines of two builds can be compared.
import fs from 'node:fs';
import {labTime} from '../labtime.mjs';
const [T, B, SCENE, PART = '0', STOCK] = process.argv.slice(2), H = {'X-Token': T, 'Content-Type': 'application/json'};
const post = async (p, q) => { const r = await (await fetch(B + p, {method: 'POST', headers: H, body: JSON.stringify(q), signal: AbortSignal.timeout(60000)})).json(); if (r.ok === false || r.result?.error) throw Error(JSON.stringify(r).slice(0, 300)); return r; };
let sleep = ms => new Promise(r => setTimeout(r, ms));    // while om-emu starts; then the camera's time
const dbg = q => post('/api/debug?sync=1', q), input = q => post('/api/input?sync=1', q);
const N = a => '0x' + (a - 0x10021020).toString(16), s16 = v => (v << 16) >> 16;
const call = async (fn, frame, regs) => +(await dbg({op: 'call', fn: N(fn), frame, regs})).regs.d0;
const get = id => call(0x602d6bc4, [0, 4], {d0: id}), set = (id, v) => call(0x602a6050, [0xc0, 12], {d0: id, d1: v});
const key = async (id, w = 500) => { for (const action of ['down', 'up']) await input({type: 'key', id, action}); await sleep(w); };
for (let i = 0; ; i++) { try { await input(JSON.parse(fs.readFileSync(SCENE, 'utf8'))); break; } catch (e) { if (i > 25) throw e; await sleep(1500); } }
sleep = await labTime(T, B);
const DRAWN = 0x60ca4077;                      // after the frame's corners were asked for: 4 x, y pairs at sp + 12
const BOX = 0x607b1784;                         // the overview box's frame is worked out: 4 x, y pairs at sp + 184
await dbg({op: 'probe', pcs: [N(DRAWN), N(BOX)], stack: [[N(DRAWN), 60], [N(BOX), 216]]});
await key('s1', 300); await key('ok', 300); await key('s1', 300);   // out of whatever a broken-off run left open
await set(34, 0); await set(33, 100); await set(571, 34); await key('shortcut');
if (await get(34) !== 1 || await get(33) !== 200) throw Error('the button does not turn the converter on');
const open = async () => { await set(571, 2268); await key('s1', 300); await key('shortcut'); }, close = () => key('ok', 300);
const RATES = [300, 500, 700, 1000, 1400];
const rate = async to => {                      // INFO, then up or down, as by hand: the setting alone does not reach the frame
  await open(); await key('info');
  for (let r; (r = await get(156)) !== to;) await key(RATES.indexOf(r) < RATES.indexOf(to) ? 'up' : 'down', 300);
  await key('ok', 300); await close();
};
const frame = async (f, keys) => {              // keys: move the frame there from the middle
  await set(34, f > 100 ? 1 : 0); await set(33, f); await set(336, 0); await dbg({op: 'hits'}); await open();
  for (const k of keys) await key(k, 250);
  const hits = async pc => (await dbg({op: 'hits'})).hits.filter(h => +h.regs.pc === pc).at(-1)?.stack.map(Number);
  const w = await hits(DRAWN), z = await get(33), on = await get(34), p = (await get(336) >>> 0).toString(16).padStart(8, '0'), r = await get(156);
  await key('shortcut');
  const v = await hits(BOX);
  await close();
  if (!w || !v) throw Error(`no frame at ${f}`);
  if (z !== f || on !== +(f > 100)) throw Error(`factor ${f} became ${z}/${on}`);
  const c = [];
  for (let i = 3; i < 7; i++) c.push(s16(w[i] & 0xffff), s16(w[i] >>> 16));
  return {c, p, r, b: v.slice(46, 54)};
};
let bad = 0;
const check = async (what, factors, keys = []) => {
  const one = await frame(100, keys);
  if (keys.length && one.p === '00000000') throw Error('the frame did not move');
  console.log(`${what} ${one.r} at ${one.p} 1x`, one.c.join(' '), '|', one.b.join(' '));
  const mid = keys.length ? [320, 240] : [(one.b[0] + one.b[2]) / 2, (one.b[1] + one.b[5]) / 2];   // the overview's middle moves with the Image Aspect; moved frames are 4:3
  for (const f of factors) {
    if (STOCK && f !== 200) continue;
    const r = await frame(f, keys);
    // a corner is a whole 1/200 of the picture: up to 3.6 px, and the 1x corner's own rounding grows with the factor
    const off = (now, was, x, y) => Math.max(...now.map((v, i) => { const m = i & 1 ? y : x; return Math.abs(v - (m + (was[i] - m) * f / 100)); }));
    const o = off(r.c, one.c, 359.5, 239.5), b = off(r.b, one.b, ...mid), ok = o <= 4 && b <= 4 && r.p === one.p && r.r === one.r;
    bad += !ok;
    console.log(`${what} ${r.r} at ${r.p} ${f / 100}x`, r.c.join(' '), '|', r.b.join(' '), STOCK ? '' : `${ok ? 'ok' : 'WRONG'} off by ${o.toFixed(1)}, ${b.toFixed(1)}`);
  }
};
const part = n => PART === '0' || PART === n;
await set(270, 1); await rate(1000);
if (part('1')) await check('middle', [110, 120, 130, 140, 150, 160, 170, 180, 190, 200]);
if (part('2')) {
  await check('moved', [110, 150, 190, 200], ['left', 'left', 'up']);
  await check('moved', [130, 150, 200], ['right', 'down', 'down', 'down']);
}
if (part('3')) {
  for (const [r, f] of [[300, 110], [500, 130], [700, 170], [1400, 150]]) { await rate(r); await check('rate', [f, 200]); }
  await rate(1000);
}
if (part('4')) {
  for (const a of [2, 3, 4, 5]) { await set(270, a); await check('aspect ' + a, [150, 200]); }
  await set(270, 1);
}
await set(34, 0); await set(33, 100);
console.log(bad ? `FAIL: ${bad}` : 'PASS');
process.exitCode = +!!bad;
