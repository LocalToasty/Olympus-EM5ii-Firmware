# Exposure Compensation in M Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In M with Auto ISO, the exposure compensation set in P, A or S stays active, and the EV number and bar show it.

**Architecture:** Two hooks in the stock image, each a 5-byte `jmp` to a stub in freed debug help text. `t_comp` lets the metering read compensation in M with Auto ISO; `t_evnum` picks what the EV number and bar show (one routine feeds both). The feature block does not change, except for the version text.

**Tech Stack:** MN103 assembly, Python build (`make_ext.py`, `preflash.py`), Node tests against om-emu.

**Spec:** `docs/superpowers/specs/2026-12-29-exposure-comp-in-m-design.md`

## Global Constraints

- Base: 1.3.0 (L15f), branch `exp-comp-m`, worktree `/home/markovt/Documents/em_5-expcomp`. New step `L15l` (L15g to L15k are on other branches, L16a on is 1.4.0-alpha), version text `1.3.0m`.
- Always on, no menu row. Modes 58 and 90, movie, and M with a fixed ISO behave as in stock.
- Threshold: a meter reading (setting 3004) of 85 (1/3 EV) or more either way shows the meter reading; -84..84 shows compensation.
- The stubs only read settings: no stores, no card access.
- Never flash and never run a camera command. Never commit `build/`, firmware, the photo, or the worktree's symlinks.
- Do not change `em5ii_patch.py` or `patch/`: they follow only after the build passed on the camera.
- Always load `build/scene.json` in om-emu before a test.

## Review Focus

- **ISO changed between Auto and fixed while in M:** exposure and display follow at once (Task 2, `toggle`).
- **Compensation 0 in M:** exactly as stock, at the limits too (Task 2, `zero`).
- **Scene hovering around an ISO limit:** no flicker between the two displays (Task 4).
- **Flash, AE bracketing and AE lock in M with Auto ISO:** sensible exposure, no freeze (Task 4).
- **Camera switched on with the dial already at M:** starts normally with compensation active (Task 4).

## Files

- `cc_profiles/ext/stubs.s`: the two stubs, sections `.s3a` and `.s3b`.
- `cc_profiles/ext/make_ext.py`: addresses, hook sites, where the stubs go, RAM-test order, step and version.
- `cc_profiles/ext/preflash.py`: the two new places allowed.
- `cc_profiles/ext/expmcheck.mjs`: new om-emu test.
- `notes/63-exposure-comp-in-m.md`, `docs/TECHNICAL.md`, `cc_profiles/README.md`: documentation.

---

### Task 1: Build L15f on Linux in this worktree

**Files:** Modify `cc_profiles/{flash_ladder,pack_flash_ext,test_pack_flash_ext}.py`, `cc_profiles/build_flash_ext.sh`, `cc_profiles/ext/{make_ext,retfcheck}.py`

**Interfaces:** Produces a working build when `MN10300_BIN=/home/markovt/Documents/em_5-halfpress/build/mn10300` is set.

- [ ] **Step 1:** Symlink `firmware`, `em5ii_4.1`, `penf_3.1` (if present) and `om-emu` from `/home/markovt/Documents/em_5`. Create `build/` and copy `scene.json` and `card-E118.omsd` into it from `/home/markovt/Documents/em_5/build/`.
- [ ] **Step 2:** Take the toolchain override from `half-press-info`. In these five files it is the only change: `git checkout half-press-info -- cc_profiles/flash_ladder.py cc_profiles/pack_flash_ext.py cc_profiles/test_pack_flash_ext.py cc_profiles/build_flash_ext.sh cc_profiles/ext/retfcheck.py`. In `make_ext.py`, `import os` and set `MN = Path(os.environ.get("MN10300_BIN", r"C:\msys64\opt\mn10300\bin"))`.
- [ ] **Step 3:** Run `python3 -I cc_profiles/ext/make_ext.py`, then compare: `python3 -c "import json;print(*(json.load(open(f))['patched_main_sha256'] for f in ('patch/L15f.json','build/ext/L15f.json')))"`. Expected: two equal hashes. If not, stop: the base is not reproduced.
- [ ] **Step 4:** Commit the six files: `Build: MN10300_BIN names the assembler's folder`.

### Task 2: The stubs, the hooks and their test

**Files:** Modify `cc_profiles/ext/stubs.s`, `cc_profiles/ext/make_ext.py`; Create `cc_profiles/ext/expmcheck.mjs`

**Interfaces:**
- Consumes: Task 1's build.
- Produces: image symbols `t_comp` (`0x605f96ac`) and `t_evnum` (`0x6062fdf4`) in `build/ext/symbols.json`; `build/ext/emu.bin`; `expmcheck.mjs TOKEN BASE SCENE.json [SHOTDIR]`, exit code 0 when all pass.

- [ ] **Step 1: Write the test.** Take the helpers from `ext/listpacks.mjs`. Setup: load SCENE; set 239 = 0 (Auto ISO allowed in M). `gate(m)` calls `0x605dd982` (d0 = m, frame `[0,4]`), signed 16-bit. `apply(iso, comp, ev)` sets 6 and 2 (256 = 1 EV) and the scene's `ev`, turns the dial to P (3) and back to M (0), and half-presses: om-emu plans the exposure only after an input. The movie flag is property `0xea51`, written with `0x60076c9d` (d0 = property, d1 = 0, a0 = 0, a1 = value, frame `[0x80,28]`). `shown()` probes `0x606d3e94` (`op: probe` / `hits`) and returns d0 of the last hit: 2 = compensation, 3004 = meter reading.

| Case | Setup | Assert |
|---|---|---|
| `gate auto` | ISO 0, comp +1 | `gate(3,4,5,6,58,90)` = 256,256,256,256,0,0 |
| `gate fixed` | ISO 1536 | 256,256,256,0,0,0 |
| `gate movie` | ISO 0, movie flag 1 (then back to 0) | 256,256,256,0,0,0 |
| `within` | ISO 0, comp +1, ev 12 | setting 3002 = 7·256, 3004 = 0, shown 2 |
| `low limit` | ISO 0, comp -2, ev 12 | 3002 = 5·256, 3004 = 256, shown 3004 |
| `high limit` | ISO 0, comp +1, ev 6 | 3002 = 9·256, 3004 = -768, shown 3004 |
| `zero` | ISO 0, comp 0, ev 12 and 15 | 3002 = 6·256 and 5·256; shown 3004 |
| `fixed` | ISO 1536, comp -2, 0, +2, ev 12 | 3002 = 6·256, 3004 = 0, shown 3004 each time |
| `toggle` | dial stays at M, comp +1: ISO 0, 1536, 0, half-press after each | 3002 = 7·256, 6·256, 7·256 |
| `P` | dial at P, comp +1 | shown 2 |

- [ ] **Step 2:** Start om-emu on Task 1's `build/ext/emu.bin` (command in `AGENTS.md`, with a scratch copy of the card) and run the test. Expected: `gate auto`, `within`, `low limit`, `high limit` and `toggle` FAIL; `gate fixed`, `gate movie`, `fixed` and `P` pass. `zero` fails only on "shown 2".
- [ ] **Step 3: Add the stubs to `stubs.s`.** `PROP_READ` and `GETTER_W` are already in `IMG_FW`. Register contracts: at the first hook d0 = 1 in modes 6, 58 and 90, and d1 = the mode, as left by `0x605dcd34`; the stock read needs d1 = 0. At the second d2 = the mode, and movie has already been sent elsewhere.

```asm
	.section .s3a, "ax"
	.global	t_comp, t_evnum
t_comp:	cmp	0,d0				/* 0x605dd988, the metering's exposure compensation: 0 in M, unless ISO is Auto */
	beq	1f
	cmp	6,d1
	bne	2f
	mov	0x810a,d0			/* setting 6, ISO: 0 = Auto */
	mov	0,a0
	clr	d1
	call	PROP_READ,[d2,d3],12
	exth	d0
	cmp	0,d0
	bne	2f
	mov	0xea51,d0			/* setting 15210, movie: as stock */
	mov	0,a0
	clr	d1
	call	PROP_READ,[d2,d3],12
	extbu	d0
	cmp	0,d0
	bne	2f
1:	clr	d1				/* the stock code goes on with 0 in d1 */
	jmp	COMP_READ
2:	clr	d0
	jmp	COMP_OUT

	.section .s3b, "ax"
t_evnum:					/* 0x606d3e8d, the EV number and bar in M: the meter reading, or compensation while Auto ISO reaches the target */
	cmp	6,d2
	bne	1f
	mov	6,d0
	call	GETTER_W,[],4
	exth	d0
	cmp	0,d0
	bne	1f
	mov	3004,d0
	call	GETTER_W,[],4
	exth	d0
	add	84,d0				/* under 1/3 EV (85) either way: on target */
	cmp	168,d0
	bhi	1f
	mov	2,d0
	call	GETTER_W,[],4
	exth	d0
	cmp	0,d0				/* no compensation: as stock */
	beq	1f
	mov	2,d0
	jmp	EVNUM_BACK
1:	mov	3004,d0
	jmp	EVNUM_BACK
```

- [ ] **Step 4: Wire them up in `make_ext.py`.**
  - `STEP = "L15l"`, `VERSION = "1.3.0m"`.
  - `IMG_FW`: `COMP_READ=0x605DD98D, COMP_OUT=0x605DD9DC, EVNUM_BACK=0x606D3E94`.
  - `SITES`: `(0x605DD988, "t_comp", "8100a1c951")`, `(0x606D3E8D, "t_evnum", "2cbc0bca04")`.
  - `build_image_code`: `.s3a` at `hud.CAVE7_STR + 7`, `.s3b` at `hud.CAVE5_RO`, in `at` and in `room` (each to the end of its cave). Assert that `t_comp`'s section is loaded no later than `0x605DD988`'s and `t_evnum`'s no later than `0x606D3E8D`'s.
  - `image()`: `put` `CAVE5_KEEP` and `CAVE7_KEEP` at their `_STR`, as for caves 1 and 3.
  - `code_secs`: add `(hud.CAVE5_STR, hud.CAVE5_LEN)` and `(hud.CAVE7_STR, hud.CAVE7_LEN)`. Otherwise the RAM test leaves out the stubs and the hooks jump into help text.
- [ ] **Step 5:** Build. Expected: 62 of 110 B for `.s3a` and 66 of 125 B for `.s3b`. In `build/ext/ram/commands.txt`, the lines for the stubs' sectors (`a05f9600`, `a062fc00`, `a062fe00`) come before the hooks' (`a05dd800`, `a06d3e00`).
- [ ] **Step 6:** Restart om-emu on the new `emu.bin`, load the scene, run the test. Expected: all cases PASS.
- [ ] **Step 7:** Look at screenshots of `within`, `low limit`, `high limit` and `fixed` (comp +2): +1.0, +1.0, -3.0, 0.0, with the bar to match.
- [ ] **Step 8:** Commit: `Exposure compensation stays active in M with Auto ISO (L15l)`.

### Task 3: Pre-flash checks and regression

**Files:** Modify `cc_profiles/ext/preflash.py`

**Interfaces:** Consumes Task 2's build. Produces `build/L15l/{SD card,back to L15f,restore stock}/` for a later decision by the user.

- [ ] **Step 1:** Set `PREV = "L15f"` and run it. Expected: FAIL on "against L15f, outside the two blocks ..." and "the bar's five other caves are stock again".
- [ ] **Step 2:** Add caves 5 and 7 to `ours`; the stock-again check covers caves 2, 4 and 6 and says "three". Add a check that each stub's cave outside the code and its kept prefix is still stock text, so the widened range hides nothing.
- [ ] **Step 3:** Run in order `make_ext.py`, `retfcheck.py`, `node cc_profiles/verify_flash_ext.mjs`, `preflash.py`. Expected: no `retf` hits, the loader suite passes, `ALL PASS`.
- [ ] **Step 4:** Run `premf/touchtest.mjs`, `premf/previewtest.mjs` and `premf/locktest.mjs`, each on its own om-emu, on L15l and on Task 1's L15f image. Expected: same results on both. These tests are timing-sensitive: repeat a difference before calling it a regression.
- [ ] **Step 5:** Commit: `preflash: L15l's two stubs`.

### Task 4: Documentation and the camera test sheet

**Files:** Create `notes/63-exposure-comp-in-m.md`; Modify `docs/TECHNICAL.md`, `cc_profiles/README.md`

- [ ] **Step 1:** In `notes/63`, record the trace (the three routines and the settings in this plan, and that `0x602e7d8c` lists the bracketing frames and stays stock), om-emu's results, and the RAM test below. Mark the camera result "not tested yet".
- [ ] **Step 2:** The RAM test needs only the five lines of `commands.txt` from Task 2, Step 5, stubs first. It is lost at power-off. Before it, compare the camera's five sectors with this build's L15f image: they must be equal, whichever build is on the camera. The sheet, each with the expected result:
  1. P at -2, 0, +2, then M with Auto ISO, same scene: lower, middle and higher ISO; the picture follows; the number shows the compensation.
  2. M, Auto ISO, very bright and very dark scene: the meter reading appears; panning slowly across the limit, it does not flicker.
  3. M, fixed ISO, at -2 and +2: same picture and same meter reading.
  4. M, Auto ISO, +1: with flash, with AE bracketing, with AE lock: sensible exposures, no freeze.
  5. Movie with M exposure, Bulb: as before.
  6. P, A, S: as before.
  7. A photo from 1: the file's exposure compensation tag is the value set.
  8. Only after a flash: switched on with the dial at M, the camera starts normally.
- [ ] **Step 3:** In `docs/TECHNICAL.md`, add a short feature section, the two hooks to the hook map, and an L15l row marked "not flashed". Add `expmcheck.mjs` to `cc_profiles/README.md`. State the needed setting: ISO-Auto "All".
- [ ] **Step 4:** Commit: `Docs: exposure compensation in M (L15l), not tested on the camera`.
- [ ] **Step 5:** Stop and hand over to the user. The RAM test and any flash happen only when they ask for exactly that.
