# 59. Film mode: a picture mode of its own in Color Creator's place (L14a, 1.3.0-film1)

**Status:** 2026-12-27, all 24 om-emu tests and the 21 pre-flash checks pass (L14a: image `4ab87f1ecee460ce`, update file `c04f9d942f3ab435`). **On the camera since L14b, released in 1.3.0-alpha.3 (L14e);** results at the end.

With looks loaded, picture mode 0x6f is **Film**: its own icon and name, and the list of looks (notes/57) without a "Color Creator" entry.
Without `LOOKS.BIN` it is Color Creator as Olympus made it: wheel, icon and name.

## What changed for the user

- The icon is a film cassette (`tools/make_film_icon.py`, our own drawing) on the live view, in the picture mode bar, in the menu and in texts.
- The name is the look's; "Film" where no look is chosen (slot 0). The Super Control Panel's cell has the name alone: stock has no icon there
  for any mode ("ART1", "Vivid").
- The list starts at 01 and goes round 1..n. A camera left on slot 0 is put on look 1 as the list opens. RIGHT with the settings hidden does nothing.
- The Color Creator wheel can no longer be opened while looks are loaded, so our panel on it and its grey ring (ring.s, notes/54) are gone from the code.

## The pictures

| where | what stock shows | ours |
| --- | --- | --- |
| live view; the bar's other places | images 3021 and 3422, 50 x 38 (equal) | `film_icon.rle` |
| the bar's current place (green) | image 3440, 64 x 48 | made from `film_icon.rle` |
| the menu's row Picture Mode | image 3463, 44 x 32 | made from `film_sym.rle` |
| the Fn2 button's bar (Fn2 held, a dial turned), another function chosen / Film chosen | images 3419, 50 x 38, and 3441, 64 x 48 (L17a) | made from `film_sym.rle` |
| texts (`@A07D@`) | symbol 0x7d, 44 x 32 | `film_sym.rle` |

- **Images** go through `premf_img` (hook 0x60bc57a3), which answers with ours while `LOOKS_AT` (0xa1c18afc) is not 0.
- **3440 and 3463 are made at run time** (`film.s`), on the first GUI message with looks loaded, in the unused end of block 1's second heap slot
  (`B_FILM`), uncached as the menu tab's icon. Both keep the runs of what they come from. 3440 is the icon with a clear border of 7 and 5 points;
  its rim colours 16 to 18 are the same in stock's two pictures, its white becomes the green of the row (99 to 111).
- **Symbols in texts:** `@Axxx@` is character 0xa000 + xxx; table `*(*(0x6198a1cc))`, a record {u16 w, u16 h, bitmap, 0} each. The bitmap is
  type 1: the word `1 << 24 | (w-1) << 12 | (h-1)`, then nibbles, the low one first, `shade << 2 | run - 1`, shades 0 to 3; no run goes past its row.
  Hook 0x60bb09b4 (`t_sym`), right after the table is read.
- **The UP arrow over the bar** (notes/42, `l6l_arrow.S`) knew Color Creator by the table entry of image 3440. Its test now asks the image lookup
  what 3440 is at that moment (`t_want`), so it works for stock's picture and for Film's.

- **After power-on** the live view is made before the looks are read (they come with the first half-press), and its icon, item 164 of the panel,
  keeps the picture it was given. `film_live` looks at each panel once as it comes up and gives that item its picture again if it is still stock's.
- **A slot past the end of a short pack** is "Film" too, no longer "Color Creator".

om-emu has no cache: that the two made pictures start on a 64-B line of their own (`B_FILM`) is only checked offline (`verify_flash_ext.mjs`).

## Tests

`filmcheck.mjs` (new): the four pictures point by point, names, the icon on the live view, in the bar and in the menu, the arrow, and everything
stock's while no looks are loaded. The tests that used the wheel now use the list: `lookinfocheck`, `packspanel`, `packscheck`, `packsmenu`;
`editcheck`, `graincheck` and `tonecheck` run as `listedit`, `listgrain` and `listtone`. `holdcheck` now checks that the list stays open.
`dialcheck` (the words beside the wheel) has nothing left to test and is gone.

## Four slots (2026-12-27, build L14b, `1.3.0-film2`; om-emu only)
**User's decisions:** My Looks must not go away with the extra packs' switch. At most four slots, and B&W before them. The heading says "Slot", on the front dial; the look is on the
rear dial and has a hint. All 32 looks of a file, now that Olympus's wheel no longer sets the limit.

| slot | Vivid | file |
|---|---|---|
| Slot B&W | -4 | the 10 built-in stocks |
| Slot 1 | 0 | `LOOKS.BIN` |
| Slot 2 | +3 | `MYLOOKS.BIN` |
| Slot 3 | +1 | `LOOKS_3.BIN` |
| Slot 4 | +2 | `LOOKS_4.BIN` |

- **Vivid is only where the camera keeps the slot.** My Looks stays at +3, so a choice made with L13 is still right. -3..-1 are no slots: the list goes to slot 1 from them.
  The files `LOOKS_M1..M3`, `LOOKS_P1`, `LOOKS_P2` of the 1.3 alphas are not read any more.
- **A slot without looks is not in the list** (user's decision): the dial passes over it. Custom Features > Extra Look Packs off: slots 3 and 4 have none. The page has the
  switch "Use Slots 3 and 4" and a row for slots 2, 3 and 4.
- The packs are read with the first half-press whatever the switch says, as My Looks is among them. A save no longer turns the switch on.
- **Dials:** `ls_slot`, one slot for each step, no further at the ends. Rear dial: the way it goes through Olympus's menus (tried in om-emu).
- **Dial signs in texts:** `@A07C@` = front, `@A066@` = rear, both with arrows both ways. `@A01C@` and `@A01D@` are the rear dial too, turned one way or the other.
- **Looks 30..32:** setting 617 takes them (X), `find_look` always did. The stock file has Acros, Tri-X 400 and HP5 Plus there. Olympus's Color Creator, before the looks are loaded
  or without `LOOKS.BIN`, gets the number too: its white balance tint (`0x604e3bdd`) looks it up in a table by a search that ends after 29 entries (D); its wheel has 30 places, so
  `ls_direct` puts a number above 29 back to 0 before it opens. om-emu: live view with 31 and 32 without looks, the wheel after it.
- Numbers of looks (`gr_idx`): 0..31, B&W 32..41, from 42 on 32 a pack.
- A table behind three half words lay at an odd place once the menu page had fewer rows, and the page crashed: `.balign 4` before every `.long` that follows shorter data.
- **The page's row count is in two places:** `ROWS` in `packpage.s` and `PG_N` in `block.s` (`ext_subitems`). With 7 left there, the cursor went on to a blank fifth row (found by `packsmenu.mjs`).

**On the camera (L14b flashed by the user 2026-12-27; lens not stated):** slots and dials work, screenshots of B&W, 1 and 2 as in om-emu, a second look saved to My Looks ("Velvia v3", file valid).
**L14c (`1.3.0-film3`), user's decision:** slot 2's heading is always "My Looks", never "Slot 2"; its row on the page Extra Look Packs too. Its place among the slots is the same.

### My Looks always the last (L14d, `1.3.0-film4`, 2026-12-27)
**User's decision:** My Looks is the highest slot whatever else is loaded. This replaces the table above:

| in the list | Vivid | file |
|---|---|---|
| Slot B&W | -4 | the 10 built-in stocks |
| Slot 1 | 0 | `LOOKS.BIN` |
| Slot 2 | +1 | `LOOKS_2.BIN` |
| Slot 3 | +2 | `LOOKS_3.BIN` |
| My Looks | +3 | `MYLOOKS.BIN` |

- The order is now that of the Vivids, so a choice already made stays right. Only `ls_ixs` / `ls_ord`, the names and the menu page's order changed.
- File names moved down by one: `LOOKS_3.BIN` of L14b / L14c is `LOOKS_2.BIN`, `LOOKS_4.BIN` is `LOOKS_3.BIN`. Rename 3 before 4.

**On the camera (L14d flashed by the user 2026-12-27, Panasonic 20 mm f/1.7):** Extra Look Packs off: B&W, 1, My Looks; on: slot 2 there too. A look of slot 2 changed (P1 Astia,
grain Fine) and saved as "P1 Astia v2": the first save from an extra pack, both files valid. A photo named Tri-X 400 in its EXIF (slot 1, look 31, says the user): pure grey, so the looks 30..32 work in a photo.

**L14e on the camera (2026-12-27, Panasonic 20 mm): works.** Film's icon on live view and in the bar (SHOT0177, 0181), the page (0178: 32, 29 and 3 looks), "Acros v2" saved from Slot B&W (fourth look, `MYLOOKS.BIN` and
`.BAK` the same and valid), PC270217 pure grey with that name in EXIF.
SHOT0179 and 0180 show the Super Control Panel with striped cells; the camera's own screen was fine (the user). The ten stripe colours are entries 68 to 79 of plane 2 in the picture mode bar's palette, which are the
cells' shades in the panel's own: most likely a screenshot taken while the camera changes from one screen to the other. In om-emu each screen has the right palette before and after the menu page, the list and Film.

### The bar of the Fn2 button's functions (L17a, 1.4.0-alpha.2, 2026-12-29)
Reported by the user on L16g: with Fn2 as Multi Function, holding it and turning a dial still showed Olympus's Color Creator icon, though its label and what it opens were Film's.
- **Found (X, om-emu):** a log of every id given to the lookup `0x60bc57a3` while the bar opens and moves. The four places ask for 2430 / 1054, 3419 / 3441 (Color Creator), 2431 / 2427 (Magnify) and
  2432 / 2428 (Image Aspect): not chosen / chosen. The first draws a curve; which function it is was not looked up.
- **Made at run time** by `fm_tile` in `film.s`: the symbol in black on a tile of our own (a rim with cut corners, filled white, or green by the row as image 3440), from 24 bytes of sizes and colours.
  820 and 1300 B, in the same area as the other two, whose places were cut to what they need.
- The first block had no room for four more tests in `premf_img`: its constants now stand before their use (compares 2 bytes shorter) and the paths share their ends. Same behaviour otherwise.
- **Test:** `filmcheck.mjs` compares both pictures point by point with the drawing, checks that they fit, and finds them on the screen with the bar open.

**On the camera (L17a flashed by the user 2026-12-29, lens not stated):** "worked". No `SHOTnnnn.BMP` was on the card afterwards; how the user took the screenshot is not known. Whether a button set to Screenshot does anything while Fn2 is held was not looked into.
