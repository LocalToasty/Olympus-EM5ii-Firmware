# 59. Film mode: a picture mode of its own in Color Creator's place (L14a, 1.3.0-film1)

**Status:** 2026-12-27, all 24 om-emu tests and the 21 pre-flash checks pass (image `4ab87f1ecee460ce`, update file `c04f9d942f3ab435`). Not on the camera yet.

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
