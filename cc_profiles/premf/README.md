# Preset MF (P-MF)

Preset MF for the E-M5 Mark II 4.1; design, addresses and test results are in
[notes/45](../../notes/45-preset-mf-backport.md). **In the firmware since L6o** (2026-12-19, version 1.1) as part of the feature block, which `../ext/make_ext.py` builds
from these sources (`EXT_BLOCK` set; notes/31).

## Source

| File | Role |
| --- | --- |
| `premf_af.s` | P-MF as an AF mode: its setting, the Fn lever, the lens drive and its correction, the AF Mode menus |
| `premf_screen.s`, `premf_panel.s`, `premf_ctor.s` | The Preset MF distance screen and its panel |
| `premf_state.s` | The GUI state the screen runs in |
| `pmf_icon.rle`, `pmf_thin.rle` | Our own drawn icons |

The tables and icons of the stock firmware are copied from the running image; none are stored here.

## Emulator tests of the current build

They need a running om-emu with the feature block loaded (start it from `build/ext/emu.bin`, which has it, or load it with `../ext/emuload.mjs`, `LOOKS = 1` only): `<test> TOKEN BASE`.
All but `lensreal.mjs` and `lensreview.mjs` wait in the camera's time, not the PC's (`../labtime.mjs`): the firmware counts GUI messages, and om-emu drops time when the PC is busy. With `play.mjs --idle off` the time before the test is exact too.

| File | Checks (notes/45) |
| --- | --- |
| `postest.mjs`, `fixtest.mjs` | Moving the lens by motor position; the second move when it lands off |
| `lensdroptest.mjs` | A lens that drops out, never answers or isn't ready |
| `followtest.mjs`, `taketest.mjs` | The Preset MF screen follows the lens; what a half-press takes as the distance |
| `levertest.mjs` | P-MF and the Fn lever |
| `touchtest.mjs`, `touchshoottest.mjs` | A tap doesn't focus; neither do the shutter button and the touch shutter |
| `landtest.mjs`, `previewtest.mjs` | The lens keeps the preset through aperture preview: what is sent, and when |
| `lensreal.mjs`, `lensreview.mjs` | P-MF against om-emu's simulated lens: where the lens ends up. They start their own om-emu (see their headers) |

The tests that plant a lens's answers (`postest`, `fixtest`, `taketest`, `levertest`, `lensdroptest`, `landtest`, `previewtest`) need `OM_EMU_LENS=stand-in` on an
om-emu whose E118 runs its own lens driver, and the black picture om-emu starts with: with a photo, a half-press focuses on it and the stand-in
writes its own distance (3 m) and an empty table over the planted ones (`postest`, `fixtest` and `previewtest` then fail).

## The older RAM-only prototype

These scripts build the first version, on top of L6n. It sits in the gap at `0x603f9000`, which the camera does **not** load
at boot, so that version can't be flashed.

- `build_all.sh` assembles it. `setup.sh TOKEN BASE` puts it into a fresh om-emu (E118, L6n main), with `poke_all.sh` and the
  `*_poke.mjs` files, `hreg.mjs` and `afbar_route.mjs`.
- `mkslices.mjs TOKEN BASE OUTDIR`: turns that om-emu into U_SHELL memload slices, checked against the L6n image.
- `loadslices.mjs`: loads the slices into a fresh om-emu (dry run).
- `emutest.mjs`, `keys.mjs`, `afstate.mjs`, `locktest.mjs` (does a half-press run AF?): test helpers.
- `tocard.sh BUILDDIR CARD`: copies the slices to the dev card; never overwrites, verifies.
- `ushell_patient.py cc_profiles/ushell.py CMD...`: the camera load, one connection, with retries.
