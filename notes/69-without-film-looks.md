# 69: the build without the film looks (L16l)

`LOOKS = 0` in `ext/make_ext.py`, 2026-12-31. The user wants `maru` without the looks for now; the sources stay, and with `LOOKS = 1` the build is L16k's, byte for byte.

## What goes

`without_looks()` takes the L6n recipe and drops every edit in `LOOK_SPANS`, so those places keep Olympus's bytes:

- the engine in the sections' free ends, its entry stubs and `ap_post` in the `avm` and `api dbghist` help texts, the PEN-F builder and gain table (no `penf_copies` left);
- hooks 2 to 18 with 9b, 9d and 26 (the wheel's label and its Quit hint), and in the feature block 31 (`t_find`) and 33 (`t_sym`);
- the five white balance rules of L6j and L6n. Olympus's Color Creator tints by shifting the white balance and wants Auto; only the engine's hook 4b took the tint away.

The Looks Pack row leaves Custom Features, which leaves seven: one page, so the second page of notes/49 is there but not in use.

## What the kept parts reached through the engine

- **Half-press task, hook 1** (`0x606cd4a8` -> `0x603f8128`): its exit `0x603f8158` leads to `t_hls` (the block's loader) and to Screenshot. Now: the replaced call of Wait_Event, then straight to that exit.
- **Screenshot's exit** (`0x6064a62a`): to `0x606cd4af`, where the task goes on. It was `ap_post`.
- **GetString, hook 9** (`0x60bc57e0`): P-MF's texts come through `t_str`, which goes on to `0x605f6440`. There now: the two instructions the hook replaced, then `0x60bc57e6`.

## What stays though it came with the looks

UP opens Color Creator's wheel, the arrow that says so (L6k, L6l), and MENU keeping Color Creator (L6m): they use nothing of the engine and work for Olympus's wheel. *Setup › Firmware* still reads `4.1 CC`.

## Checked

`preflash.py`: `LOOK_SPANS` hold stock bytes but for the pieces above, and no jump, call or pointer among our bytes, both blocks included, leads to any other place there. No RAM slices are written: they would leave the flashed engine's hooks live over a partly erased engine. `ext/noenginecheck.mjs` with `LOOKS.BIN` on the card: not read; name, wheel and rules stock; a look number above 29 left by an older build does the wheel no harm; the camera goes on after Screenshot (that its file is on the card was looked up with `card.mjs ls`). Not checked in om-emu: a picture taken in Color Creator, which rests on the bytes being Olympus's.
