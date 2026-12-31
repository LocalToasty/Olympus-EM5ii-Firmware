# Hide Half-Press Exposure Info — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an opt-in Custom Features switch so the E-M5 Mark II firmware mod can leave the live-view screen unchanged during a shutter half-press: in `Image Only` mode, half-pressing does not bring shutter speed, aperture or any other exposure readout back onto the screen.

**Architecture:** The stock E-M5 Mark II has no "Info by half-pressing" setting (newer OM bodies do), so the behavior has to be changed in firmware. A seventh row of the existing Custom Features menu stores the choice in one new bit of property `0x9192`; the gate lives in the feature block and intercepts whatever stock code shows the exposure readout on half-press. With the switch Off everything runs stock. Recomputed steps: none of the stock's display code is copied or stored — only a hook in the image and code/tables in the feature block.

**Tech Stack:** MN10300 assembly (`cc_profiles/ext/*.s`, `stubs.s`), Python build scripts (`cc_profiles/ext/make_ext.py`, `preflash.py`), JSON recipe (`patch/L15f.json`), Node tests against `om-emu` over its HTTP API, flash + on-camera verification.

**Spec (source of truth — user request):**
> "If I press the `info` button on my em-5, I can get into a mode where it shows only the image. But if I half-press the shutter, the shutter speed / f-stop info show up. Can the EM-5 ii FW firmware be modded such that they do not on half-press?"

**Acceptance criteria:**
1. `MENU → Setup → Custom Features` (tab 4) has a seventh row **Hide Half-Press Info**, values Off / On, default **Off**; it scrolls into view and behaves like the other pickers.
2. Switch **Off**: behavior is stock in every mode (all existing emulator tests and pre-flash checks pass unchanged).
3. Switch **On**, live view, INFO at **Image Only**, half-press: shutter speed, aperture, exposure compensation and any other readout stock adds on half-press do not appear while the shutter is held; the image, focus, metering and everything else still work. On release the screen is exactly as before the half-press.
4. Works on LCD and EVF (same GUI code path); other INFO screens (standard info, histogram, highlight/shadow, level) are unchanged from stock.
5. The choice persists across a power cycle (it is a bit in `0x9192` with the other switches; an untagged/older setting reads as Off).
6. Both feature blocks stay within their heap budgets and need no new stock data in the blocks; `make_ext.py`, `verify_flash_ext.mjs`, `preflash.py` and all emulator checks pass; the recipe rebuilds byte for byte; the result is flashed and verified on the camera.

**Global Constraints:**
- Apache-2.0 header and the repo's short "why" comments in new `.s` files; names/comment style as in `block.s`/`stubs.s`.
- No stock data stored in the blocks: tables that extend a stock table are rebuilt from stock at load (see the header comment of `cc_profiles/ext/block.s`).
- Budgets at L15f, runtime: first block 36 B free, second block 32 B free; the second heap block (`BIG_SIZE`, tables only the camera descriptors point at) has ~2.3 KiB free under the 16,384 B allocation ceiling. Space for new strings/rows goes into that second heap block.
- A new hook site must be in a boot-loaded section no later than its hook's section (the L6 rule, notes/23); if a hook stub is added, its `(site, stub, expected bytes)` entry goes into `SITES` in `make_ext.py`.
- Do not change stock behavior with the switch Off.
- `om-emu`, the two official firmware files (E-M5 II 4.1 `OLY_E_118_4100_0000_0000.BIN`, PEN-F 3.1 `OLY_E_122_3101_0000_0000.BIN`), the decoded images (`em5ii_4.1/00_0100_40300020.decoded.bin`, `penf_3.1/00_0100_403a0020.decoded.bin`), `caduceus-ep7/` and the MN10300 binutils are prerequisites (`docs/TECHNICAL.md` §"Building"). They are not in the repo and must be placed before Task 1.

**Decisions (made for this plan; review before executing):**
- **Default Off.** Matches the opt-in switches in the Custom Features tab (stacking, movie limit, extra packs) and keeps stock behavior for everyone who updates. The user has to turn it On once.
- **Row appended last** (after Firmware) so existing rows 1–6 keep their positions and `packsmenu.mjs`/other tests keep working.
- **Suppression method is decided by Task 1's evidence**, preferring in this order: (a) gate the stock function/decision that shows the readout on half-press (smallest, cleanest); (b) hook the half-press handler and skip only the show call(s) when the gate is active; (c) force the readout widgets/strings hidden during `s1` and restore on release. If Task 1 shows the readout is drawn by the separate OSD firmware component and no main-firmware call can suppress it, **stop and report** instead of forcing a strategy.

**Facts already established:**
- Live-view half-press messages in the GUI: `0x9000` (down), `0x9001` (up); INFO = `0x9014`. The existing GUI event hook at `0x60bb43dc` (`premf_ev` → `premf_hook`/`hud_hook`) sees them; the live-view GUI key table is `0x60dc9068`, half-press handler `0x60ba3bb4` (notes/42, notes/45 §21).
- The readout widgets on Panel 10: ID 43 = shutter digits (x 95, y 432, 90×33), ID 45 = aperture digits (x 203, y 432, 64×33), ID 46 = EV digits (x 285, y 432, 64×33); Panel 10 class `0x600a`, accessed with `GetChild` `0x60bb9838` (a0 = panel, d0 = ID → a0 = widget). A GControl's visible flag is bit 0 of the u32 at `+16` (same check as `shown()` in `cc_profiles/ext/listpacks.mjs`). `SetVisible` is `0x60cd8f7c`. notes/29, notes/30, `notes/data/panel10_children.csv`.
- Setting 28 `MODE_RECINFO` on 4.1: 4 = basic, **3 = image only**, 19 = histogram, 20 = level; readable/writable with `get(28)` / `set(28, v)` (getter `0x602d6bc4`, setter `0x602a6050`, as in the ext tests).
- Custom Features: `CF_FIRST = 2287`, rows 2287–2292, `CF_PROP = 0x9192` (u16, high byte `0x50`, bits 1 distance bar, 2 stacking, 4 movie limit, 8 extra look packs), untagged = bit 1 only. Tables `cf_items/cf_names/cf_helps/cf_pick/cf_acts/cf_style/cf_ids/cf_none` in `block.s`/`stubs.s`; see notes/49 and notes/56.
- `b2_ev` (second block header +28) runs on every GUI message, `pk_sync` (+40) on a half-press; the first block's `premf_ev` (entry 0) also runs on every GUI message. Prefer these existing entries over a new hook.

**Files:**
- Create: `cc_profiles/ext/halfinfoprobe.mjs` (Task 1, probe), `cc_profiles/ext/halfinfomenu.mjs` (Task 2 test), `cc_profiles/ext/halfinfocheck.mjs` (Task 3 test), `cc_profiles/ext/halfinfo.s` (Task 3 code; or add to `block2.s`/`grain.s` chain — whichever Task 1 finds cleanest), `notes/61-hide-half-press-info.md` (Task 1 trace + decisions).
- Modify: `cc_profiles/ext/block.s` (row tables, `cf_get`/`cf_set`, `B_*`/`BIG_SIZE`/`ext_init` for new table copies, header entries if a new hook), `cc_profiles/ext/stubs.s` (`cf_style`/`cf_ids`/`cf_none`/`t_substyle` if the row needs), `cc_profiles/ext/make_ext.py` (`STEP`/`VERSION`, `SITES` if a new hook, any symbol export), `cc_profiles/ext/preflash.py` (new checks if listed there), `patch/L15f.json` → new `patch/L15g.json`, `em5ii_patch.py` (`VERSION`/`RECIPE`, only after the camera pass), `docs/TECHNICAL.md` (feature section, hook table, room numbers, L15g row), `README.md`, `CHANGELOG.md`, `notes/31-plugin-roadmap.md`, `notes/49-custom-features-menu.md`.

---

## Task 1: Reproduce the readout and trace the code that shows it

**Files:**
- Create: `cc_profiles/ext/halfinfoprobe.mjs`
- Create: `notes/61-hide-half-press-info.md`

**Purpose:** establish how a half-press in Image Only reveals the readout, identify the exact function/state/hook that causes it, and record it. This is the feasibility gate and the source for Task 3's design.

- [ ] **Step 1: Prepare the build environment.** Follow `docs/TECHNICAL.md` §"Building" (lines ~880–905): official firmware files in `firmware/`, decode them (`encode/extract.py`, giving `em5ii_4.1/00_0100_40300020.decoded.bin` and `penf_3.1/00_0100_403a0020.decoded.bin`), `om-emu/` at commit `c679f51` next to the repo, `caduceus-ep7/` next to it, MN10300 binutils on `PATH`, Python 3.10+, Node 20+. Build and load the current feature block: `python -I cc_profiles/ext/make_ext.py`; start om-emu on the built image, then `node cc_profiles/ext/emuload.mjs TOKEN BASE` (its header gives how T/B are passed). Run one existing test (e.g. `packsmenu.mjs T B LOOKS.BIN PACKS`) to prove the harness works.

- [ ] **Step 2: Write the probe and record the stock behavior.** Create `cc_profiles/ext/halfinfoprobe.mjs` (adapted from the helpers in `cc_profiles/ext/listpacks.mjs`: `post`, `dbg`, `st`, `rd`, `u32`, `get`, `set`, `key`, `pixels`, and `N()` address conversion). Its body:

```js
// halfinfoprobe.mjs T B [shots dir] : what a half-press shows in Image Only (stock path, om-emu).
// Reads the readout widgets 43/45/46 of Panel 10 and saves frames before / during / after.
import fs from 'node:fs';
const [T,B,DIR]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,300));return r;};
const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json();
const rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex'),u32=async a=>(await rd(a,4)).readUInt32LE(0);
const get=async id=>+(await dbg({op:'call',fn:N(0x602d6bc4),frame:[0,4],regs:{d0:id}})).regs.d0|0;
const set=async(id,v)=>{await dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:id,d1:v}});};
const key=async(id,ms=250)=>{for(const action of ['down','up'])await post('/api/input?sync=1',{type:'key',id,action});await sleep(ms);};
const frame=async n=>{const b=Buffer.from(await(await fetch(B+'/api/frame',{headers:H})).arrayBuffer());if(n&&DIR)fs.writeFileSync(`${DIR}/${n}.png`,b);return b;};
for(let k=0;k<60;k++){const s=await st();if(s.phase==='running'&&s.gui==='0x0108')break;await sleep(1000);}
await set(0x6f,21);await set(0x31,437);await set(437,6);if(await u32(0xa1c18afc)===0)await key('s1',2500);
// Image Only (setting 28 MODE_RECINFO = 3); the screen switches at once (notes/45 §13)
await set(28,3);await sleep(900);
const gs=await u32(0x619bf8dc), panel=await u32(gs+412);
const child=async id=>(await dbg({op:'call',fn:N(0x60bb9838),frame:[0x80,12],regs:{a0:panel,d0:id}})).regs.a0>>>0;
const shown=async w=>!!(await u32(w+16)&1);
const ids=[43,45,46], vis=async()=>Promise.all(ids.map(async id=>shown(await child(id))));
console.log('recinfo',await get(28),'panel',await u32(0x615f7be0),'before',await vis());await frame('before');
await post('/api/input?sync=1',{type:'key',id:'s1',action:'down'});await sleep(900);
console.log('during',await vis());await frame('during');
await post('/api/input?sync=1',{type:'key',id:'s1',action:'up'});await sleep(900);
console.log('after',await vis());await frame('after');
process.exit(0);
```

Run: `node cc_profiles/ext/halfinfoprobe.mjs T B out/` (create the shots folder). Expectation if the emulator reproduces stock: `before` [false,false,false], `during` at least one `true` (the readout), `after` false again, and `during.png` differs from `before.png` in the exposure readout region. If the emulator does **not** reproduce it (all hidden during `s1`), record that; continue with static analysis and, if needed, a read-only on-camera session (see Step 3) instead.

- [ ] **Step 3: Find the code that shows the readout.** Use the tools in the repo, in this order:
  1. Callers of `SetVisible`: `python -I tools/mn103_calls.py firmware/em5ii_4.1/00_0100_40300020.decoded.bin callers 0x60cd8f7c`, and callers of the half-press live-view handler `0x60ba3bb4` (`callers 0x60ba3bb4`). Disassemble the candidates (native objdump DB, notes/07; or `caduceus-ep7`/`oly_fw_analysis` tooling) and look for writes to widget visibility, `ShowPanel`/`HidePanel`, or the readout widgets 43/45/46/47 by ID.
  2. Look at the half-press handler `0x60ba3bb4` (live-view table `0x60dc9068`): does it set panel visibility, call a "show rec info" routine, or only post to the camera app (`POST_EVT` `0x60ced764`)?
  3. If the readout is drawn by the separate OSD component: find what the main firmware sends to the OSD on half-press (`OSD_NEXT` `0x605f6440`, `INFO_STOCK` `0x60cb7ddd`, `LV_SHOW`/`LV_HIDE` `0x60c53a73`/`0x60c53a94`, and the GetString path `0x60bc57e0` used by our `t_str`), or whether the widgets in Panel 10 are the readout.
  4. In om-emu (if Step 2 reproduced it), trace what changes on `s1`: read the whole Panel 10 child list flags before/during, `MODE_RECINFO`, the GUI state (`gui()`), and RAM around the active panel; a probe hook (like `cc_profiles/make_guievt_probe.py`) or a breakpoint on `0x60cd8f7c` can log callers if needed.
  Record in `notes/61`: the exact instructions that show the readout, the condition that decides it (which variable(s): half-press state, display mode/setting 28, panel/state), the minimal change site and its 5 bytes if a hook is needed, and whether it is reachable from the main image.

- [ ] **Step 4: Write `notes/61-hide-half-press-info.md`.** Sections: the user's request and acceptance criteria as above; the emulator recipe/frames; what changes on half-press and where (addresses, signatures, line-level detail); chosen strategy (a), (b) or (c) with rationale; on/off and mode detection; restore path; risks (e.g. half-press AF path, EVF, other screens); the proposed test assertions for Task 3. **Gate:** if the evidence shows no reachable main-firmware control (OSD-only path), write that finding and stop; report to the user instead of implementing.

- [ ] **Step 5: Commit** (if the repo's workflow expects commits; otherwise leave the working tree dirty for the user): `git add cc_profiles/ext/halfinfoprobe.mjs notes/61-hide-half-press-info.md && git commit -m "notes/61: half-press readout probe and trace"`.

---

## Task 2: Add the Custom Features row for the switch

**Files:**
- Test: `cc_profiles/ext/halfinfomenu.mjs`
- Modify: `cc_profiles/ext/block.s`, `cc_profiles/ext/stubs.s`

**Behavior:** row id **2293** (`CF_FIRST+6`), label `Hide Half-Press Info`, Off/On, stored in bit `0x10` of `CF_PROP` (`0x9192`), default Off (untagged `0x9192` reads bit 0 = off). Row appended after Firmware so existing rows keep their exact positions. This task only adds the switch; nothing reads it yet.

- [ ] **Step 1: Write the failing test.** Create `cc_profiles/ext/halfinfomenu.mjs` (helpers from `listpacks.mjs`/`packsmenu.mjs`; navigation: `MENU`, 5×`down`, `right` opens Custom Features at row 1, then `down` to the wanted row, `right`, `up`/`down`, `ok` — same as `packsmenu.mjs`'s `menu()`/`flip()`. `symbols.json` only carries `.global` labels, so Step 2 adds `.global cf_names, cf_helps` for the name check; the test fails first simply because row 2293 does not exist yet):

```js
// halfinfomenu.mjs T B : Custom Features' seventh row (id 2293, bit 0x10): name, Off/On, store.
import fs from 'node:fs';
const [T,B]=process.argv.slice(2),H={'X-Token':T,'Content-Type':'application/json'};
const {block:S}=JSON.parse(fs.readFileSync(new URL('../../build/ext/symbols.json',import.meta.url)));
const post=async(p,q)=>(await fetch(B+p,{method:'POST',headers:H,body:JSON.stringify(q),signal:AbortSignal.timeout(60000)})).json();
const dbg=async q=>{const r=await post('/api/debug?sync=1',q);if(r.ok===false)throw Error(JSON.stringify([q,r]).slice(0,300));return r;};
const hx=a=>'0x'+(a>>>0).toString(16),N=a=>hx(a-0x10021020),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const st=async()=>(await fetch(B+'/api/status?after=-1',{headers:H})).json();
const rd=async(a,n)=>Buffer.from((await dbg({op:'read',addr:hx(a),size:n})).hex,'hex'),u32=async a=>(await rd(a,4)).readUInt32LE(0);
const get=async id=>+(await dbg({op:'call',fn:N(0x602d6bc4),frame:[0,4],regs:{d0:id}})).regs.d0|0;
const set=async(id,v)=>{await dbg({op:'call',fn:N(0x602a6050),frame:[0xc0,12],regs:{d0:id,d1:v}});};
const prop=async i=>+(await dbg({op:'call',fn:N(0x60076bc6),frame:[0xc0,12],regs:{d0:i,d1:0,a0:0}})).regs.d0|0;
const key=async(id,ms=250)=>{for(const action of ['down','up'])await post('/api/input?sync=1',{type:'key',id,action});await sleep(ms);};
const dial=async(id,detents)=>{await post('/api/input?sync=1',{type:'dial',id,detents});await sleep(250);};
let bad=0;const chk=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);bad+=!ok;console.log(`[${ok?'PASS':'FAIL'}] ${n}${ok?'':'  '+JSON.stringify(g)+' want '+JSON.stringify(w)}`);};
await set(0x6f,21);await set(0x31,437);await set(437,6);if(await u32(0xa1c18afc)===0)await key('s1',2500);
const menu=async()=>{await key('menu',1200);for(let i=0;i<5;i++)await key('down',400);await key('right',500);};
const down=async n=>{for(let i=0;i<n;i++)await key('down',300);}, flip=async v=>{await key('right',600);await key(v?'down':'up',400);await key('ok',700);};
// row 7 exists, its value reads Off, the six stock rows are untouched
await menu();await down(6);
chk('row 7 by getter: Off',await get(2293),0);chk('rows 1-6 as before',await Promise.all([2287,2288,2289,2290,2291,2292].map(get)),[1,0,0,0,0,0]);
// the row's name and help in the heap copies (see ext_init; export cf_names/cf_helps via symbols.json if not already)
const name=async n=>(await rd(n,40)).toString('latin1').replace(/\0.*$/,'');
chk('name',await name(await u32(S.cf_names+5*12+8)),'Hide Half-Press Info');
// toggle with the keys: On, store bit 0x10, the other bits kept
await flip(1);chk('row 7 on',await get(2293),1);chk('store 0x5010 (bit 1 default + new bit)',await prop(0x9192),0x5010);
await flip(0);chk('row 7 off again',await get(2293),0);chk('store back to 0x5001',await prop(0x9192),0x5001);
chk('running',(await st()).phase,'running');console.log(bad?`${bad} FAILED`:'ALL PASS');process.exitCode=bad?1:0;
```

Adjust the pointer arithmetic for `cf_names` to the actual array layout in `block.s` (each entry is 3 longs: id, length, pointer — the name string is at the pointer) and export `cf_names`/`cf_helps`/`cf_ids` as symbols in `make_ext.py` if the symbol table lacks them. Run: `node cc_profiles/ext/halfinfomenu.mjs T B` → expect **FAIL** (no row 2293 yet).

- [ ] **Step 2: Implement the row.** In `block.s`:
  - `cf_items`: `.hword 4, 7`.
  - `cf_names` and `cf_helps`: append `CF_FIRST+6, 5, s_r6` / `s_h6` at the **end**; add `s_r6: .asciz "Hide Half-Press Info"` and `s_h6: .asciz "No half-press readout in Image Only."`.
  - `cf_pick`: extend the Off/On `.irp k, 0, 1, 2, 3` to `0, 1, 2, 3, 6` (rows 2287–2290 and 2293 are the pickers; keep 2291 Looks Pack / 2292 Firmware as is).
  - `cf_acts`: extend `.irp k, 0, 1, 2` to `0, 1, 2, 6` so row 2293 gets its two value entries (0 and `+0x10000`) calling `cf_act`, like the other pickers.
  - `cf_get`: after `add -CF_FIRST,d2; cmp 4,d2; bcs 1f`, handle the new index: `cmp 6,d2; bne 4f; ...` remap `d2 = 4` and fall into the existing `lsr d2,d0 / and 1,d0` bit read (row 2293 → bit 4 = 0x10). Keep the existing idx 4 (`cf_looks`) and idx 5 (0) paths.
  - `cf_set`: same remap: idx 6 acts like a picker with bit index 4 (`mov 1,d1; asl 4,d1`); change the `cmp 4,d2; bcc 9f` threshold accordingly (e.g. accept idx<4 → bit=d2; idx==6 → bit=4; else return). Keep the `add 0x5000,d0` tag, so the stored value becomes `0x5010`.
  - Space note: the new strings are ~60 B; if `make_ext.py` reports the first block over budget, move `cf_names`/`cf_helps`/`cf_acts` (all row tables, not only the new row) into the second heap block beside the existing `B_*` tables (see Task 4, and the `B_*`/`BIG_SIZE` mechanism in `block.s`). Don't cut the new names below clarity.
  - Export: add `.global cf_names, cf_helps` to `block.s` so `symbols.json` carries them for the test's name check.
- In `stubs.s`:
  - `cf_ids`: append `CF_FIRST+6` at the end (after `CF_FIRST+5`).
  - `t_substyle`: the condition must also treat index 6 as a picker (style 1) — currently `add -CF_FIRST,d0; cmp 4,d0; bcc 1f` sends idx ≥ 4 to the stock style table. Add the idx 6 check (e.g. `cmp 6,d0; beq` the picker path) before falling to `SUBSTYLE_TBL`.
  - `cf_style`/`cf_none`: check whether the row's style comes from `cf_style` (list A) or from `t_substyle`; add the matching entry in `cf_style` only if list A is consulted for idx 6. Do not add a `cf_none` entry (no page).

- [ ] **Step 3: Rebuild and run.** `python -I cc_profiles/ext/make_ext.py`, load into om-emu (`emuload.mjs`), run `node cc_profiles/ext/halfinfomenu.mjs T B` → **PASS**. Run `packsmenu.mjs`, `campackscheck.mjs`, `packspanel.mjs`, `followtest.mjs` and `verify_flash_ext.mjs` → all PASS (row positions unchanged).

- [ ] **Step 4: Commit.** `git add cc_profiles/ext/block.s cc_profiles/ext/stubs.s cc_profiles/ext/halfinfomenu.mjs && git commit -m "Custom Features: Hide Half-Press Info switch (bit 0x10 of 0x9192)"`.

---

## Task 3: Suppress the readout on half-press

**Files:**
- Test: `cc_profiles/ext/halfinfocheck.mjs`
- Create/Modify: per `notes/61` (e.g. `cc_profiles/ext/halfinfo.s` wired from `block2.s`'s `b2_ev`/`pk_sync`, or from the first block's `premf_ev`; plus `make_ext.py` if a new hook/symbol is needed).

**Behavior (from Task 1):** when the switch (bit 0x10) is On, live view is on Panel 10, and the current LV-Info screen is Image Only (or whatever the traced condition is — use a display-mode variable if Task 1 found one; otherwise `get(28) == 3`), the half-press must not make the readout appear. Off = stock; other INFO screens unchanged; release restores.

- [ ] **Step 1: Write the failing test.** Create `cc_profiles/ext/halfinfocheck.mjs` (helpers copied from `halfinfomenu.mjs`; use `child()`/`shown()` as in the probe to read the readout widgets on Panel 10, and/or the indicator Task 1 identified):

```js
// halfinfocheck.mjs T B : Hide Half-Press Info — readout widgets 43/45/46 during s1 in Image Only.
// feature Off: stock (they show); feature On: they stay hidden; release restores; other modes stock.
const sweep=async()=>{await post('/api/input?sync=1',{type:'key',id:'s1',action:'down'});await sleep(900);const d=await vis();await post('/api/input?sync=1',{type:'key',id:'s1',action:'up'});await sleep(900);return d;};
const setbit=async on=>{await dbg({op:'call',fn:N(0x60076c9d),frame:[0x80,28],regs:{d0:0x9192,d1:2,a0:0,a1:on?0x5009|0x10:0x5001}});}; // same as tests' packs(on)
const mode=async n=>{await set(28,n);await sleep(900);};
// Image Only, switch Off: the readout appears on half-press (proves the check can see it)
await setbit(0);await mode(3);
chk('off, image only, before',await vis(),[false,false,false]);
chk('off, image only, during s1: readout shows (stock)',await sweep(),[true,true,true]);
chk('off, image only, after',await vis(),[false,false,false]);
// On: same place, the readout stays hidden through s1, release unchanged
await setbit(1);
chk('on, image only, before',await vis(),[false,false,false]);
chk('on, image only, during s1: stays hidden',await sweep(),[false,false,false]);
chk('on, image only, after',await vis(),[false,false,false]);
// On in the standard info screen (4): stock, all shown
await mode(4);
chk('on, standard, during s1: all shown',await sweep(),[true,true,true]);
// On, Image Only again, key path / GUI state unaffected
await mode(3);chk('on, image only: still live view',(await st()).gui,'0x0108');
```

(Indicators/expected arrays must match Task 1's finding: if the readout appears as OSD strings or some widgets show in other modes, use those; for the standard-info control the readout widgets are already visible before `s1`.) Run: `node cc_profiles/ext/halfinfocheck.mjs T B` → expect **FAIL** at "on, image only, during s1" (currently shows).

- [ ] **Step 2: Implement the gate.** Write `halfinfo.s` (or add to the file Task 1 chose), wired from an existing every-GUI-message entry so no new hook is needed if possible (`premf_ev`/`hud_hook` in `hud_dof.s` sees `0x9000`/`0x9001`; or block2's `b2_ev`). Logic:
  - read the switch: `cf_get(2293)` or an equivalent tiny read of `CF_PROP` (`premf_get` with id 2293 routes to `cf_get`); if off → do nothing.
  - read the display state: the variable from Task 1 (prefer it over `GETTER_W` `0x602d6bc4` with id 28; the getter is acceptable and already used by `premf_get`).
  - on `0x9000` in live view with the state = Image Only: apply the chosen suppression (strategy (a)/(b)/(c) from notes/61); on `0x9001` restore (strategy (c) only; (a)/(b) need none). Cache the result of "on & image-only" in a flag in `.work` or the block's state, and recompute when the display mode changes (on `0x9014`, on the live-view tick, or on each event — cheapest correct option from Task 1).
  - Do not call GUI functions from a context that could deadlock; follow the pattern of `hud_dof.s`/`grain.s` (one GUI message at a time, no blocking).
  - If a new hook site is added: add its entry in `SITES` in `make_ext.py` with stub + expected bytes, a stub in `stubs.s` following the `GO`/`t_*` pattern, and a header entry in `block.s`/`block2.s`.
- [ ] **Step 3: Rebuild, run the new test** → **PASS**. Run the full emulator set: all `cc_profiles/verify_*.mjs`, `premf/*test.mjs`, and the ext tests (`halfinfomenu`, `halfinfocheck`, `packsmenu`, `campackscheck`, `packspanel`, `listpacks`, `editcheck`, `lookinfocheck`, `tonecheck`, `graincheck`, `holdcheck`, `filmcheck`, `savepacks*`, `campacks`, `packnone`, `followtest` ... as listed in `docs/TECHNICAL.md` §"Emulator tests"). Anything touching GUI/OSD/Panel 10 must still pass.
- [ ] **Step 4: Update `notes/61`** with the final implementation (hook addresses, offsets, bytes, test results).
- [ ] **Step 5: Commit.**

---

## Task 4: Fit the blocks, build, and pre-flash checks

**Files:**
- Modify: `cc_profiles/ext/block.s`, `cc_profiles/ext/stubs.s`, `cc_profiles/ext/block2.s`, `cc_profiles/ext/make_ext.py`, `docs/TECHNICAL.md` (room numbers), maybe `cc_profiles/ext/preflash.py`.
- Create: `patch/L15g.json` (or next L-number; `make_ext.py` writes `build/ext/L15g.json`).

- [ ] **Step 1: Fit the budgets.** Run `python -I cc_profiles/ext/make_ext.py`; it prints the stored/runtime sizes and remaining bytes for both blocks and the `big_ptr` allocation. Put new menu strings/row tables in the second heap block (`B_*` area: extend `BIG_SIZE` and rebuild the arrays in `ext_init`, pointing `cf_items` fields at the copies, exactly like `B_M_*`/`B_SS_*`). If the first block is still over 36 B free or the second block over 32 B free: reclaim, in this order — (1) shorten the Custom Features help strings that are not new by the needed bytes while keeping their wording; (2) move more of the row tables into the second heap block; (3) compact a block2 string or routine. Verify the second heap allocation stays within 16,384 B (`BIG_SIZE` plus room; `SCHEAP_PHYALLOC` ceiling). Acceptance: `make_ext.py` succeeds with non-negative room, and the `docs/TECHNICAL.md` room figures are updated.
- [ ] **Step 2: Release metadata.** In `make_ext.py`: `STEP = "L15g"`, `VERSION = "1.4.0"` (per CHANGELOG numbering: features bump the middle number; if the maintainer prefers an alpha/next-number, align with `CHANGELOG.md`). In `stubs.s`/`build_str.inc` the version text is generated by `make_ext.py`; don't hand-edit generated files.
- [ ] **Step 3: Build and check.** `python -I cc_profiles/ext/make_ext.py`; `node cc_profiles/verify_flash_ext.mjs`; `python -I cc_profiles/ext/preflash.py`; check `web/` builder still matches (`node web/test_builder.mjs` if the new recipe changes it — the builder uses the current recipe; see Task 6).
- [ ] **Step 4: Recipe.** Generate `build/ext/L15g.json` (from `make_ext.py`), rebuild the image and update file for the camera test (`cc_profiles/ext/preflash.py` / `build_and_patch.py` as documented in `docs/TECHNICAL.md`; the user patch must verify the hashes).
- [ ] **Step 5: Commit.**

---

## Task 5: Flash and verify on the camera

**Files:**
- Modify: `notes/61-hide-half-press-info.md` (results), `docs/TECHNICAL.md` (flash ladder table, L15g row), `notes/23-flash-ladder.md` (row), `CHANGELOG.md` (new entry, once PASS).

- [ ] **Step 1: Flash the update** built in Task 4 (the official updater flow, `docs/TECHNICAL.md` §"Install"/"Flash ladder"). Have the stock 4.1 file ready to restore.
- [ ] **Step 2: Camera checks** (record each PASS/FAIL):
  - `MENU → Setup → Custom Features`: seventh row **Hide Half-Press Info**, Off / On, default Off; toggle both ways; the six earlier rows unchanged; `Custom Features › Firmware` shows the new version.
  - Switch Off: Image Only + half-press shows shutter speed/aperture as before (stock).
  - Switch On: Image Only + half-press shows no readout (LCD and EVF); focus and metering still work; releasing restores; half-press in standard info, histogram, level, highlight/shadow unchanged.
  - Live view after the first half-press loads the block (normal loader behavior); no crash; power cycle keeps the setting; take a photo in each mode.
  - Remove `LOOKS.BIN` / no card: behavior without the block is stock as before.
- [ ] **Step 3: Record** results in notes/61 and the TECHNICAL.md L15g row; if any check fails, fix in Task 3/4 and repeat. Only after PASS continue.
- [ ] **Step 4: Commit.**

---

## Task 6: Release the new recipe and docs

**Files:**
- Create: `patch/L15g.json` (copied from `build/ext/L15g.json`).
- Modify: `em5ii_patch.py` (`VERSION = "1.4.0"`, `RECIPE = HERE / "patch" / "L15g.json"`), `CHANGELOG.md`, `README.md` (feature list, screenshot alt text if it lists the six rows), `docs/TECHNICAL.md` (feature description, hook table, room numbers, ladder row, repository layout), `notes/49-custom-features-menu.md` (seven rows), `notes/31-plugin-roadmap.md` (known-issue wording if relevant), `web/` (rebuild via `tools/make_site.py`), and `em5ii_patch.py --version`/holidays output.

- [ ] **Step 1: Copy the recipe** `patch/L15g.json` from the camera-tested `build/ext/L15g.json` and update `em5ii_patch.py` (version, recipe path, `--version` output). Verify the patch rebuilds the image byte for byte: `python -I em5ii_patch.py` checks hashes; run its tests (`python -I web/test_builder.mjs` / `python -I em5ii_patch.py --help` as applicable).
- [ ] **Step 2: Docs.** Add the feature to `README.md`'s feature list and to `docs/TECHNICAL.md` (a subsection under Custom Features: what the switch does, the new bit, tables, hook; update the Custom Features row list and room numbers; add the L15g row to the flash ladder table; add the new tests to the checks list). Update the "six rows"/"seven rows" wording everywhere. Add the CHANGELOG entry for the new version.
- [ ] **Step 3: Site.** `python -I tools/make_site.py` (or the documented command) to regenerate the online builder page assets from the new recipe; test the builder against the recipe (`web/test_builder.mjs`).
- [ ] **Step 4: Commit** and let the maintainer publish (release, gh-pages) per the repo's practice.

---

**Self-review (before handing off):**
- Spec coverage: switch row + bit (Task 2), behavior On/Off and mode detection (Task 3), budget/build/recipe (Task 4), camera verification (Task 5), release/docs (Task 6). No step claims "add error handling" without concrete content; firmware safety is bounded by the Off path running stock code.
- Placeholders: only the addresses/state marked "from notes/61" (Task 3 Step 2) are intentionally deferred; Task 1 produces them. The version/step name is flagged for confirmation.
- Type/address consistency: `CF_FIRST+6 = 2293`, bit `0x10`, property `0x9192`, setting `28`, widget IDs 43/45/46, `0x60bb9838` GetChild, `0x60cd8f7c` SetVisible, `0x60bb43dc` GUI filter, `0x9000`/`0x9001`/`0x9014` keys.
- Emulator tests: `halfinfomenu.mjs` and `halfinfocheck.mjs` run against a running om-emu with the feature block loaded; both fail before their task's implementation.

**Plan complete and saved to `docs/superpowers/plans/2026-12-29-hide-half-press-info.md`.**

Two execution options:
1. **Subagent-driven development (recommended):** dispatch a fresh subagent per task, review between tasks.
2. **Inline execution:** execute tasks in this session with checkpoints for review.

Which approach?
