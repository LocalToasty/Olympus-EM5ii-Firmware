# 62. Info by half-pressing: what live view shows while the shutter button is half-pressed (L15g)

**Status:** 2026-12-29, all om-emu tests and the pre-flash checks pass, and the setting works on an E-M5 Mark II (test build, version text `1.3.0-half3`). Results at the end.

## What changes for the user

A new row in Custom Features, above Firmware, modelled on the OM-3's setting of the same name. Normal is the default.

| Value | While half-pressed | After release |
| --- | --- | --- |
| **Normal** (0) | stock | stock: on Image Only most of the readout stays for 5 s |
| **Off** (1) | every INFO screen looks like a clean Image Only, without our distance bar | the screen's own information at once |
| **No change** (2) | the screen as it was | the same |

- The focus frame and focus mark still appear with Off.
- Off keeps the distance bar in MF (290, or 537 with the Fn lever) and in Preset MF, where one focuses by it. S-AF+MF and a lens's own MF ring count as autofocus here.
- The camera counts as half-pressed all through the self timer's countdown and hides its own information; Off hides our bar with it, until the picture.
- P, A, S, M, iAUTO, ART and SCN follow the setting. Movie and Photo Story have layouts of their own that never reach the hook, and stay stock.

## The setting

Id 2317 (`CF_HALF`), bits `0x60` of property `0x9192`; the unused value 3 reads as Normal. 2293-2297 are rows of Olympus's own menus (`verify_flash_ext.mjs` now checks our ids against them).
2298 and bit `0x10` are Reduce AF Hunting in 1.4.0-alpha.1 and are left alone.

## How stock does it

A half-press sets the app's state (`(0x615e78dc)` = its data, on the heap; state at +48) to 3 and, on release, to 4 for 5 s. Live view's builder `0x60ca0a39` (a3 = its object) works on a copy
made for each build: object + 1296, state at +24. From it the builder sets +936 (half-pressed) and +940 (the 5 s). It picks the layout (+1908) from the INFO setting, 0 = Image Only, and layout 0
shows the exposure only with one of the two flags. The copy's +112 and +116 are what the two dials do. A half-press changes them, and the EV scale and the green ISO / WB highlights follow them,
not the state.

## The hook

`0x60ca0e41` (5 bytes; `t_half` → entry 23, `ext_half`), where the layout is picked. With Off or No change, in state 3 or 4, the copy's state and +936 become 0. Then:

- **Off:** layout 0 as well, but in state 3 only: in the 5 s of state 4 the user may have gone to another screen.
- **No change:** the dials as in the last build without a half-press (`half_dials`). An EV value other than 0 still shows.

Only the copy changes, so the camera's own state is stock and the dials work while half-pressed. `hud_dof.s` asks `half_bar` whether to hide our distance bar.

With No change, the EV scale and the green highlights may change once at a half-press made before the block has seen a build without one. The block loads about 1.5 s after live view starts, or with the menu.

## Room in the first block

The row did not fit, so `ext_init`'s copies into the second heap block are a table now (`copies`), the rows' texts and choices one packed list (`cf_rows`), and the two halves of `ext_subitems` one.
The tables it builds were compared with the earlier ones: the same words, but for pointers that moved. 76 B are left.

`movhu (a2),a0` assembles without an error and is wrong on this CPU; `retfcheck.py` finds it.

## Tests

- `halfinfomenu.mjs`: the row, by the keys, and what it stores.
- `halfinfocheck.mjs`: each value on Image Only, basic, histogram and level, as whole frames: before, held, 1 s and 7 s after; the bar in each AF mode. Normal gives the same frames as L15f.
- `halfinfoops.mjs`: a series, the 12 s self timer, MENU while held (stock ignores it) and just after, INFO just after a half-press, the Fn lever.
- `verify_flash_ext.mjs` 61/61, `retfcheck.py` and `preflash.py` pass. The Preset MF tests give the same results as on L15f.

**The last two need a change to om-emu.** At `c679f51` a half-press on the E-M5 II doesn't open the picture sequence, so the exposure never shows on Image Only. The tests ran with the change on
[this branch](https://github.com/LocalToasty/om-emu/tree/e118-half-press-picture):
START_SHOOTING_PICTURE at S1, and END_SHOOTING_PICTURE at its release if no picture was taken.

To set the drive in a test, use the menu (Shooting Menu 1, last row): setting 2075 is only the list's group and always reads 0. 912 = 1 is a series, 0 = 1 with 87 = 12 the 12 s timer.

## On the camera

2026-12-29, with Off: the focus frame and focus mark appear, the viewfinder follows the setting, the touch shutter takes a picture and the information comes back, Bulb, Live Time, HDR, High Res Shot and magnified view work, and the value is
kept after switching off and on.

**Not tried:** a half-press with AF-ON.
