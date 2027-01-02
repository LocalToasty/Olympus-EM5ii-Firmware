# 71. Hybrid zoom: the Digital Tele-converter following the zoom ring (investigation, 2027-01-02)

Idea (the user): nothing for the first 2/3 of the zoom range, then the converter's factor (notes/65) rises with the ring. **State:** the menu option works on the camera (L16u, user, 2027-01-02). Movies and what else sets setting 33 anew (below) are open.
D = read in the code, X = run in om-emu, I = inferred.

## Live view can follow without a restart

- The converter's button writes settings 34 and 33 and nothing else: no live-view start, update or mode change call (X: none of `0x602ed961`, `0x607b44a7`, `0x6052090d` ran). The app's through-image call carries the
  Magnify rate, not the converter's factor (D). On the camera the crop does change (notes/65), so the capture side picks the factor up itself.
- It reads setting 33 (property 33650, only while 33729 = 1) for each frame it describes: `0x6022bfa5` and `0x6022c029`, in the routine at `0x6022bdee` (D; "for each frame" I, from its buffers and frame numbers).
  **Open:** whether the crop is clean on every frame while the factor moves. om-emu draws the crop itself and can't show it.
- `prop_set` (`0x60076c9d`) on 33650 changes setting 33 without the setter's rules and notices (X, 100 to 200 in steps of 1). So no GUI redraw per step.

## Where the zoom position comes from

- Record + 8: the zoom step, at most 32 over the whole range. `0xa1c13728` (and `0x60175c01`) is that step's focal length: too coarse, about 6 % a step for 11 steps from 1x to 2x.
- Record + 18: a finer zoom encoder, one byte. `0x60175ec7` interpolates the focal length from it with the table at record + 33116, the encoder value of each step ("ez_enc" in the log), which the lens sends (D).
  The 14-42 reports something there (notes/45 §49); how many values a lens really uses is **open**.
- Only the full status (`0x60154219`) fills + 18. The short reply `0x601500dc` sets it to 0, and `0x60151814` leaves it. Read it only after a full status, or the factor jumps.
- `0x6014c2bd` runs after each status and calls `0x60175f8f` at `0x6014c75a`: a place for the hook, in the lens task. The block's own tick is 6.6 Hz on the camera: too slow.
- How often live view asks for the full status is **open** (likely once a frame: "LENS_ASKDATA_MODE_M_STATUS_LV").

## What it costs

Equal ring turn for equal zoom ratio, 1x up to the end factor:

| Lens | End factor | Starts at | Ends like | Zoom speed in the last third | The lens's longest view comes at | Pixels left there | Pixels left at the end |
|---|---|---|---|---|---|---|---|
| 12-40 | 2.0 | 27 mm | 80 mm | x 2.7 | 31 mm, 1.29x | 60 % | 25 % |
| 12-40 | 1.4 | 27 mm | 56 mm | x 1.8 | 33 mm, 1.20x | 69 % | 51 % |
| 40-150 | 2.0 | 97 mm | 300 mm | x 2.6 | 115 mm, 1.31x | 58 % | 25 % |
| 40-150 | 1.4 | 97 mm | 210 mm | x 1.8 | 124 mm, 1.21x | 68 % | 51 % |

Left over from notes/65 and seen more here: the icon says x2, AF and face frames use whole factors, the Magnify touch area doubles, and where AF measures between 1x and 2x is open.

## RAM test (fixed at 2x, no menu row)

`build/ram-test-hybridzoom/` (README there), for L16o. The user chose to try the real thing at once instead of a bare sweep of the factor. Two sectors: the code in the blank at `0x60fe2200`, and the call at `0x6014c75a`, which
is the same in every build so far. Active while the converter is on; lenses with one zoom step keep the plain 2x.

- **Factor** = 300 * place - 100, held within 100 to 200. Place (0 to 1) = the encoder (+ 18) between the table's values for the first and last step, so "a third" is a third of the encoder's range; whether that is a third of the
  ring is open. Without the encoder (`+ 34142` = 0, or a table with nothing in it) the step is used.
- Each status goes half of the way that is left. Changes of up to one encoder value are ignored, except at 1x and 2x, so a flickering encoder does not move the picture.
- Encoder 0 (the short status) holds the factor.
- `as` turns `movbu (34142,a2),d0` into a 24-bit form (`fd 2a`) that om-emu stops at; the code goes round it.
- `src/test.mjs` (X): slow, quick, falling, coarse and flickering encoders, steps only, 1500 random cases against a model; prime, converter off and no lens; kept registers. om-emu gets no lens statuses, so the hook is
  called by the test. Rate, smoothness and a clean crop are for the camera.
- The run records: the number of statuses in a known time and how many had an encoder value (`0xa1c18afc`), the record for 40 s during one turn of the ring, the focal length and encoder tables.

**Result, 2027-01-02 (camera, user's report): "all seems to work".** No list of what was tried; the last part, the recording of the zoom ring, was not done. So live view takes a moving factor; how many encoder values the lens uses,
the status rate and movies are still open.

## The option (L16q)

*Custom Features › Hybrid Digital TC*, id 2366 (`CF_HYB`; 2365 is Calibrate Lens's), Off / On, under Digital Tele-converter. Firmware, the eighth row, moves to the tab's second page.

- **The end factor** is the Digital Tele-converter row's, K = factor - 100: wanted = 100 + 3 K * place - 2 K, held within 100 and the factor. The rest as in the RAM test. At 2.0x it is the same sum.
- **Store:** bit 3 of property `0x919` element 3, `0x5308` beside Minimum Shutter Speed's value. Not bit `0x40` of element 2: *No change* of L15g to L15n was kept there, so a camera that had those may have it set and the option would have
  been On by itself. An older build reads element 3 as Stock while the bit is set.
- **The code** (`t_zoom`, stubs.s) is all in sec0, which boot loads with the lens driver, and takes nothing from the first block but the menu row. It runs from power-on (L16t; L16q waited for the block, which is loaded at the first half-press), but not once the block has failed to load: then the menu row is missing too.
- **Primes:** the row's factor is written, so a factor left by a zoom does not stay. The RAM test left it alone.
- **Switched off** while the converter is on: `cf_set` sets setting 33 anew, as for every row, so the whole factor is back at once.
- **Left as it is:** a lens without contacts sends no status, so after a zoom the factor stays where it was until the converter is switched off and on.

## Taking over from a converter that is on (L16t)

L16q took the factor back to the ring's own within about 8 statuses, so switching on outside the last third jumped in and out again (the user, on the camera). L16s (not flashed) held it and then glided back, on its own, also with the ring at rest.
The user's rule: the zoom never stops while the ring turns, and nothing jumps. So now only the ring moves the factor:

- **The ring's own factor** c = 3 K * place - 2 K, within 0 and K, as before.
- **Switched on** (the converter, the option while the converter is on, or a new factor in the menu): the whole factor, held while c is 0.
- **Otherwise** g = the larger of c and g - 6 K * (the way out since the last status). Zooming in it never falls; out it falls at most twice as fast as c does, until both meet. Turned back at 83 % of the range they meet at 67 %, from 70 % at about 53 %.
  At the long end c = K, so switched on there it is the plain way out. The last 1/32 of the encoder's range counts as the long end, for a lens that stops a little short.
- **Trembling:** one encoder value of play on the way in, none on the way out, so a slow turn loses nothing and a trembling value does not add up. It takes the place of the dead band. g is kept in 1/256.
- **Set anew:** the state holds the factor written last; another one now means that the button or the menu set it.
- **Power-on** (state 0): c at once, in one status. A zoom switched off at the long end and on at the wide end starts at 1x; a prime gets the row's factor. The option's tag is not there until the camera has loaded its settings, so an earlier status leaves the state at 0. So does one from before the lens has told its zoom steps (none), and a prime: a zoom put on after it starts at the ring's own.
- **To try on the camera:** whatever sets setting 33 anew while the converter stays on (Myset, Reset, playback and back, the mode dial, sleep) would bring the whole factor back and hold it.
- **State:** the word `0xa1c18afc` (.bss, the look engine's `LOOKS.BIN` pointer, free with `LOOKS = 0`); its bits are in `stubs.s`.
- **Other rows:** `cf_set` set the converter's factor anew after every row; now only after its own two.

## The button always shows (L16u)

With the converter on and the lens zoomed out, the picture is at 1x, and the button switched a converter off that did nothing (the user). Now, with the option on and the factor nearer to 1x than to the row's, it switches *on* once more:
Olympus's rule (`0x602aa7c2`) runs also when setting 34 was 1 already and sets the whole factor anew, which `t_zoom` holds. Otherwise off, as in stock.

- **The button's routine** is `0x60b9b4a0` (setting 571 = 34; trace in om-emu): it asks `0x60b923f1` for setting 34 and sets the other value by `0x60b9238a`. `t_button` takes the place of the question. Anything else that switches the converter off does not come here.
- **Before the block is loaded** Olympus's rule sets 2x; `t_zoom` takes it to a smaller factor of the row within some statuses, as when switching on.
