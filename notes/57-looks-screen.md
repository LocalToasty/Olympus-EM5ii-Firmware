# 57. A screen of our own for the looks, instead of the wheel (2026-12-26, prototype question only)

Why: the user wants a list of names (list left, settings right) in place of the Color Creator ring. Two ways: hide the ring on the wheel's screen, or a
new screen, as the Preset MF one (state `0x0205`, panel 240; notes/45 §14-18). D = read in the code, X = seen in om-emu (build L11b), ? = open.

## Result: a new screen can do it
- **The wheel does nothing special with a dial (X):** one write of setting 617 or 618 (`0x602a6050`, two property writes behind it), the name, and one draw of the ring
  (`0x602e119a`).
- **The same write from state `0x0205` gives the same (X):** 617 / 618 = 9 / 0, then 4 / -1; the properties the picture side reads (59633, 59657) follow each time, the
  screen stays, MENU goes back to live view and the choice stays. The ring's start, draw and end are never called there, so there is nothing to hide.
- **Keys (D):** both dials, the arrows, OK, MENU and INFO are among parent 2's 35 codes. The bin (`0x9016`) and OK held (`0x903e`) are not, so the wheel never gets them;
  codes can be added to our copy of the table, as three were for Preset MF.
- **Free panel slots (D):** about 100 (notes/45 §15).

Hiding the ring was not tried further. It would be: transparent instead of grey in `ring.s`, but the marker and the dots (`0xb3`, `0xb4`) are shared with slot 0.

## Open (?)
- Live view following the choice, and how fast: only the camera can show it (om-emu does not render looks).
- The stock text setter and nine names at once on every scrolled step: whether the camera keeps up with a fast turn of the dial.

## The list screen, first version (2026-12-26, build L12a, `cc_profiles/ext/list.s`; om-emu only, never on the camera)
State `0x0206` (a sixth child of parent 2), panel 226. The list and both dials; no settings panel and no saving on it yet.

- **In:** both ways to the wheel, Fn2 and UP in the picture mode bar, go through state `0x0201`, whose handler for `0xa309` is only `return 0x0202` (`0x60ccd6f6`).
  `ls_direct` takes its place in our copy of the table: `0x0206` for Color Creator with looks loaded, else as stock. The enter hook of `0x0201` has set the picture mode
  and saved the old one by then. No new hook in the image, only the panel table's word for 226 (`0x60df5d50`), which goes to the same stub as 240: the constructor tells
  the two apart by the panel number, set before a panel is made (`0x615f7be0`).
- **Keys:** front dial, UP, DOWN = the look, round at the ends as the wheel; rear dial = the pack, -4..+3; OK = out; MENU = out with the old picture mode; RIGHT = the wheel, on
  that look, for its settings and for slot 0's colour and strength. Half-press, mode dial, power switch: out. It does not close by itself.
- **A shorter pack** shows its last look; the slot chosen comes back with the next longer pack.
- **The panel is made a moment after the enter hook returns**, so its widgets fill themselves at the end of `ls_build`, not in the hook.

Found on the way:
- **Two numberings of the picture mode.** Setting `0x6f` through `0x602a6050` / `0x602d6bc4` is the stored number (Color Creator = 9); the menu's settings object (`0x60744fd7`)
  has its own (21) and converts. 1512, the mode to go back to, holds the menu's number. This was the "9 instead of 21" above.
- **A widget that moves is hidden first.** Without that neither its old place nor its new one is drawn; only what lies under labels that change.
- **`0x9749` arrives once**, a moment after Color Creator opens, and starts the wheel's closing time. The list gets it, so RIGHT posts it again (`0x60ced764`).
- **`call` to an `.equ` of a stock address gets no relocation** and goes astray in the camera. `make_ext.py` refuses it now; such names belong in its `FW`.

Checked (L12a, om-emu): `listpacks.mjs` and `listpacks2.mjs`, 132 checks (rows against the pack files, the picture's pixels, every way in and out), and the 18 earlier
tests, which now reach the wheel through the list.
