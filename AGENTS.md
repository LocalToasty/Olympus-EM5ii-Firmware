# AGENTS.md

This file provides guidance to coding agents (Claude Code and others) when working with code in this repository.

**Keep this file current:** when a feature is added, changed or removed, update what it affects here (feature list, commands, tests,
architecture, space left) in the same change.

Custom firmware for the Olympus E-M5 Mark II (body code E118, stock 4.1): a port of the Caduceus film looks, plus Preset MF
(P-MF), a focus distance bar and Custom Features. It is MN103 assembly patched into the official main image, built by Python,
checked in the om-emu emulator by Node scripts, and published as a recipe (`patch/<step>.json`) that users apply to their own
copy of the official files.

## Safety

- **Never flash, and never write an update file with `--i-understand-brick-risk` or a camera command through `ushell.py`, unless
  the user asks for exactly that.** A bad main image can leave the camera unable to start.
- **Never commit firmware or anything decoded from it** (`firmware/`, `em5ii_4.1/`, `penf_3.1/`, `*.BIN`, `build/`). Recipes hold only
  this project's own bytes and copy instructions into the user's files.
- `em5ii_patch.py` (`VERSION`, `RECIPE`) and `CHANGELOG.md` move together, and only to a build that passed on the camera.

## Commands

Run from the repository root. Needs Python 3.10+, Node 22+, the two official files in `firmware/`, their decoded blocks, and an
`om-emu/` checkout (all gitignored; see `docs/TECHNICAL.md` › Prerequisites). There is no package manager, linter or CI.

```bash
# User patcher and browser builder: need only firmware/, no assembler
python3 em5ii_patch.py --em5ii firmware/OLY_E_118_4100_0000_0000.BIN --penf firmware/OLY_E_122_3101_0000_0000.BIN --out <dir>
python3 tools/make_site.py                   # web/ + the current recipe -> build/site/
node web/test_builder.mjs firmware/OLY_E_118_4100_0000_0000.BIN firmware/OLY_E_122_3101_0000_0000.BIN

# Current firmware (feature block): build, then check, in this order. Never flashes.
python3 -I cc_profiles/ext/make_ext.py       # both blocks, image, recipe, symbols.json, RAM-test slices (only with LOOKS = 1) -> build/ext/
python3 -I cc_profiles/ext/retfcheck.py      # no retf after a call, mul or div
node cc_profiles/verify_flash_ext.mjs        # the block loader and its failure paths
python3 -I cc_profiles/ext/preflash.py       # all pre-flash checks; writes update/back/restore files to build/<STEP>/

# Look engine only (cc_stub.s): build plus its emulator checks; also needs penf_3.1/
bash cc_profiles/build.sh
```

**Toolchain path.** The scripts call `mn10300-elf-*.exe` in `C:\msys64\opt\mn10300\bin`. On Linux they fail with
`FileNotFoundError` unless the branch has the `MN10300_BIN` override (a folder holding the tools under those `.exe` names). It is
on `maru` and its feature branches, not on `main`, and does not cover `build.sh`, `build_hud_dof.py`, `make_l6*.py` or `premf/*.sh`.

### A single emulator test

The tests in `cc_profiles/ext/*.mjs` and `cc_profiles/premf/*test.mjs` drive a running om-emu; most are called
`<test> TOKEN BASE [LOOKS.BIN …]` (the header comment of each gives its arguments). They read addresses from
`build/ext/symbols.json`, so the running image must come from the same `make_ext.py` run: restart om-emu after every build.

```bash
cd om-emu
node emu/bin/card.mjs new ../build/card-E118.omsd --model E118     # once
OM_EMU_CARD=../build/card-E118.omsd node emu/bin/play.mjs --model E118 --main ../build/ext/emu.bin --nvram off --no-browser --debug-api
# prints http://127.0.0.1:PORT/?t=TOKEN ; once live view is up (gui 0x0108), from the repository root:
node cc_profiles/premf/touchtest.mjs TOKEN http://127.0.0.1:PORT
```

**Always load the example photo as the scene** (the rock landscape of the half-press screenshots), right after om-emu starts and
before any test or screenshot, so pictures can be compared between runs. From the repository root:

```bash
curl -sS -H 'X-Token: TOKEN' -H 'Content-Type: application/json' --data-binary @build/scene.json 'http://127.0.0.1:PORT/api/input?sync=1'
```

`build/scene.json` is gitignored: in a worktree, use the main checkout's copy. If it is missing, ask the user for it; do not
substitute another picture. Exceptions, which need the black picture om-emu starts with: `halfinfocheck.mjs` and `halfinfodial.mjs` compare pixels;
the tests that plant a lens's answers (below) can fail with a photo, as a half-press then focuses and om-emu rewrites the lens record.
The exposure is planned again only after an input: after setting a value through the debug API, turn the
mode dial away and back and half-press before reading the exposure or taking a screenshot.

The look tests in `ext/` (list, editing, packs, My Looks, Film, `holdcheck.mjs`) also need looks on the card, or they fail at the
first step: `node emu/bin/card.mjs put ../build/card-E118.omsd LOOKS.BIN E118MOD/LOOKS.BIN`, with a file from the Caduceus Control
Panel or a `caduceus-ep7/` checkout.

Tests that plant a lens's answers (list in `cc_profiles/premf/README.md`) need `OM_EMU_LENS=stand-in`.

Tests wait in the camera's time with `cc_profiles/labtime.mjs` and send inputs with `?sync=1`; use no `setTimeout` or `Date.now()` in
one, as om-emu drops time when the PC is busy. Tests that do not import it yet are timing-sensitive: compare a failure with the previous
build before calling it a regression.

## Architecture

The firmware is built in layers, each step a recipe on top of an earlier one. Step names (`L6n`, `L15f`) are the build names used
in code, notes and file names; the version in brackets in `CHANGELOG.md` is what users see.

1. **Look engine** (to L6h): `cc_stub.s`, linked by `em5ii_cc.ld` into free tails of the stock image's sections. Reads `LOOKS.BIN`
   on the first half-press and hooks the image pipeline. Left out on `maru` (`LOOKS = 0`, below).
2. **Small patches** (L6i1 to L6n): one `make_*.py` per step.
3. **Feature block** (L6o on): `ext/` and `premf/`, all built by `ext/make_ext.py` on the L6n recipe. **New work goes here.**

The boot-loaded image is full, so the feature block sits in the unused end of the flash area, which boot does not load:

- `stubs.s` is all that stays in the image: each hook site jumps to a stub, which jumps into the block if the state word
  `0xa1c18af4` holds its address, and otherwise runs the stock instructions it replaced.
  Exception: `t_comp` and `t_evnum` (exposure compensation in M), `t_spread` and `t_frame_at` (the Magnify frames at any Digital Tele-converter
  factor), `t_page` and `t_slot` (a menu tab with more than 7 rows), and `t_focal` (the IBIS focal length in Exif without a lens) hold their whole feature and run without the block, from power-on.
  `t_zoom` (Hybrid Digital TC, notes/71) holds all of its own too and runs from power-on, in the lens task; only if the block failed to load does it do nothing. The same for `t_button`, the converter's button.
- `flash_ext_loader.s` reads the block into heap once live view is up, checks its CRC-32 and relocates it. On any failure the camera
  stays stock.
- `block.s` is the first part (16 KiB, almost full); it loads `block2.s` (32 KiB), which holds the list of looks, the editor, packs, My
  Looks and Film. New code goes into the second part; 480 B of run-time space are left in the
  first, 32,188 B in the second.
- `LOOKS` in `make_ext.py` is 0: no film looks at all. `without_looks()` gives the engine's places (`LOOK_SPANS`) and the white balance rules back to Olympus
  and keeps two ways through: the half-press task's hook, which Screenshot and the block's loader follow, and GetString's. `noenginecheck.mjs` needs 0. 1 no longer builds since
  Hybrid Digital TC, whose stub stands where the engine was (`S0`). With 1,
  `LOOKS_UI` counts:
- `LOOKS_UI` in `make_ext.py` is 0: no list of looks, editor, extra packs, My Looks or Film; Color Creator opens the stock
  wheel, which picks looks 1 to 29. With 1 the first part no longer fits since the distance bar's MF Assist
  (L16b); the last merge that builds with it is Hide Info on Half-Press. The look tests in `ext/` need 1; `nolookscheck.mjs` needs `LOOKS = 1` and this 0.
- `make_ext.py` holds the tables that tie it together: firmware addresses (`FW`), hook sites with the stock bytes expected there
  (`SITES`), and `STEP` / `VERSION`. A new hook needs its site there and a stub in `stubs.s`; `preflash.py` holds the step now on
  the camera (`PREV`) and rejects any byte changed outside the known places.

`em5ii_patch.py` and `web/builder.mjs` are two implementations of the same recipe format: change both together.

## Before merging

Have the change reviewed with Fable (a read-only review subagent, model `fable`), fix what it finds and review again, until it
reports no major problems. Only then merge.

## Rules for camera code

Each comes from a crash or failed flash; reasons are in `notes/23`, `notes/31` and `notes/58`.

- Never store into the loaded image at run time; state lives in heap blocks. `om-emu` maps the image read-only to catch it.
- A hook may point only into a section that boot loads no later than the hook's own. RAM tests cannot show a violation.
- Read the card only on the half-press path, never from the GUI task.
- A routine that calls another, or uses `mul`/`div`, ends in `ret`, not `retf`.
- One feature group per flash, RAM-tested on the camera first (not possible for a build with `LOOKS = 0` while the camera has the looks: notes/69), with the way back built alongside.

## Naming firmware addresses

When you work out what a stock routine or setting does, record it in `notes/data/symbols.txt` (create it if it is missing), so
the next reader need not trace it again. One per line: address, name, `sure` or `likely`, a short note (registers, meaning,
`notes/NN`):

```
0x602d6bc4  setting_get       sure    d0 = setting id
0x605dd982  ae_get_exp_comp   likely  returns 0 in manual modes
setting 24  shooting_mode     sure    3 P, 4 A, 5 S, 6 M
```

- Mark a guess `likely`: a wrong name is worse than none. Correct a wrong line rather than adding a second.
- Add names only for what the task at hand made you read. The reasoning goes in `notes/`.
- Names and notes only, never disassembly: listings are decoded firmware and stay in `build/`.
- The build does not read this file. An address the build uses goes in `FW` in `make_ext.py`, checked there.

## Where to look

- `docs/TECHNICAL.md`: design, address tables, hook map, flash ladder. Very long: search it by heading.
- `notes/NN-*.md`: the research and test log per topic; comments cite them as `notes/NN`. Look there before re-deriving an address.
- `cc_profiles/README.md`, `cc_profiles/premf/README.md`: what each script and test does.
- `om-emu/AGENTS.md`: rules for changing the emulator, which is a separate repository.
