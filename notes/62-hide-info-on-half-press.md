# 62. Hide Info on Half-Press: what live view shows while the shutter button is half-pressed (L16i, L16o)

**Status:** 2026-12-31, all om-emu tests and the pre-flash checks pass for L16i, on `maru`. L16i is on the camera as part of L16l. L16o, with the Magnify frame, passes in om-emu and the pre-flash checks; the user reports it tested on the camera (2027-01-01).

First built as *Info by half-pressing* with the values Normal, Off (now On) and No change (the INFO screen as it was; dropped): L15g, tested on an E-M5 Mark II, and L15n, with the exposure after a dial turn, merged into `maru` as L16c to L16e. The bit for Off was the same; No change was `0x40`, which now reads as Off. The same Off / On version is offered upstream: L15o on 1.3.0, L17c on 1.4.

## What changes for the user

A new row in Custom Features, above Firmware: Off (default, stock) or On. With On every INFO screen looks like a clean Image Only while the shutter is half-pressed, without our distance bar, and the screen's own
information is back at once after the release. In stock, most of the readout stays on Image Only for 5 s.

- The focus frame and focus mark still appear with On.
- The distance bar goes in every focus mode. Earlier builds kept it in MF and Preset MF.
- The green Magnify frame (first press, normal zoom) and its touch button *Off* go too (L16o).
- The camera counts as half-pressed all through the self timer's countdown and hides its own information; On hides our bar with it, until the picture.
- P, A, S, M, iAUTO, ART and SCN follow the setting. Movie and Photo Story have layouts of their own that never reach the hook, and stay stock.

## The setting

Id 2317 (`CF_HALF`), bit `0x20` of property `0x9192`. 2293-2297 are rows of Olympus's own menus (`verify_flash_ext.mjs` now checks our ids against them).
2298 and bit `0x10` are Reduce AF Hunting in 1.4.0-alpha.1 and are left alone.

## How stock does it

A half-press sets the app's state (`(0x615e78dc)` = its data, on the heap; state at +48) to 3 and, on release, to 4 for 5 s. Live view's builder `0x60ca0a39` (a3 = its object) works on a copy
made for each build: object + 1296, state at +24. From it the builder sets +936 (half-pressed) and +940 (the 5 s). It picks the layout (+1908) from the INFO setting, 0 = Image Only, and layout 0
shows the exposure only with one of the two flags.

## The hook

`0x60ca0e41` (5 bytes; `t_half` → entry 23, `ext_half`), where the layout is picked. With On, in state 3 or 4, the copy's state and +936 become 0. In state 3 the layout becomes 0 as well; not in state 4, as in its 5 s the user may have gone to another screen.

Only the copy changes, so the camera's own state is stock and the dials work while half-pressed. `hud_dof.s` asks `half_bar` whether to hide our distance bar.

## The green Magnify frame (L16o)

With Magnify's first press the copy's word +12 is 1 and the builder sets the object's +1928. The frame has its own routine, `0x60ca3fe5`, and layout 0 is in its list, so it stayed on a half-press.
Hook `0x60ca3ff6` (6 bytes; `t_frame` → entry 26, `ext_frame`): with On and the shutter half-pressed (`half_bar`) the routine leaves the frame out, as it does by itself when word 288 of the AF data (+1236) is 1.
After a dial turn the exposure shows for its second, the frame does not, like the distance bar. The touch button (`0x60ca560a`) is drawn only while the frame is, so it goes too.

Tried and dropped: `ext_half` clearing +12 and +1928. Three more routines read them, and a single or group AF target (`0x60ca385f`) came up, away from the Magnify frame. Setting +1236 in `ext_half` doesn't hold: the AF data is filled in after it (`0x60ca0096`).
The focus frame (`0x60ca3af4`) is not drawn in stock while +1928 is set; that is unchanged, so with On there is none during a half-press with Magnify.

## A dial while half-pressed

The dials work while half-pressed, but with On nothing showed it. Now a click brings up stock's own half-press readout of Image Only for about a second.

- Every click reaches the half-press task's hook as an event, `0x02031902` (main) or `0x02031903` (sub), in both directions (om-emu). `ext_hls` sets `half_left` to 6. Values that change with the light send none.
- `ext_half` runs at each redraw, about every 0.2 s in om-emu, also while held. In state 3 it counts `half_left` down and leaves the state and +936 as stock has them, with layout 0. In any other state it clears it.
- A press clears it too, in `ext_hls`: a click made long before must not show the line, and om-emu does not redraw live view when idle.
- Two tasks use the word, so it is read and written uncached.
- 6 redraws are 1.0 to 1.1 s in om-emu. Not measured on the camera; its live-view tick runs at 6.6 Hz (notes/29), which would make it 0.9 s.

## Room in the first block

The row did not fit, so `ext_init`'s copies into the second heap block are a table now (`copies`), the rows' texts and choices one packed list (`cf_rows`), and the two halves of `ext_subitems` one. 1,172 B are left in L16i (720 B with the tele-converter row, L16j), which has no list of looks (`LOOKS_UI = 0`); 148 B with it (L15o).
A menu tab can draw seven rows; `maru` has seven since L16j (notes/65), so the tab is full. An eighth is drawn over the first (om-emu, on 1.4, where Reduce AF Hunting is one more).

`movhu (a2),a0` assembles without an error and is wrong on this CPU; `retfcheck.py` finds it.

## Tests

- `halfinfomenu.mjs`: the row, by the keys, and what it stores.
- `halfinfocheck.mjs`: Off and On on Image Only, basic, histogram and level, as whole frames: before, held, 1 s and 7 s after; the bar in each AF mode; the Magnify frame with a single AF target, on two screens. L15g with Normal gave the same frames as L15f.
- `halfinfoops.mjs`: a series, the 12 s self timer, MENU while held (stock ignores it) and just after, INFO just after a half-press, the Fn lever.
- `halfinfodial.mjs`: a dial while half-pressed, on each INFO screen; how long, more clicks, the release, a click before the half-press, a change of light.
- `barmenu.mjs`, `bartimecheck.mjs`: beside Distance Bar's three values.
- `verify_flash_ext.mjs` 61/61, `retfcheck.py` and `preflash.py` pass.

**`halfinfocheck.mjs` and `halfinfodial.mjs` need a change to om-emu.** At `c679f51` a half-press on the E-M5 II doesn't open the picture sequence, so the exposure never shows on Image Only. The tests ran with the change on
[this branch](https://github.com/LocalToasty/om-emu/tree/e118-half-press-picture):
START_SHOOTING_PICTURE at S1, and END_SHOOTING_PICTURE at its release if no picture was taken.

To set the drive in a test, use the menu (Shooting Menu 1, last row): setting 2075 is only the list's group and always reads 0. 912 = 1 is a series, 0 = 1 with 87 = 12 the 12 s timer.

## On the camera

L15g, 2026-12-29, with On (then called Off): the focus frame and focus mark appear, the viewfinder follows the setting, the touch shutter takes a picture and the information comes back, Bulb, Live Time, HDR, High Res Shot and magnified view work, and the value is
kept after switching off and on.

L17b, on 1.4, 2026-12-31: seems to work. It is the same code, but kept the distance bar in MF and Preset MF. Not recorded: the exposure line after a dial, a power cycle.

L16o, 2027-01-01: tested, the user reports. Not recorded: what was tried, such as the focus mark and focus frame with Magnify on.

**Not tried:** a half-press with AF-ON.
