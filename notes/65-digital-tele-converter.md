# 65. Digital Tele-converter: other factors than 2x

Asked for by the user (2026-12-30): a factor from 1.1 to 2.0 in steps of 0.1. **State:** RAM test at 1.5x run on the camera: the crop is right. The Magnify frames, wrong there, are fixed (branch `tele-factor`): checked in om-emu at every factor, and on the camera at 1.5x in a RAM test. The menu row is in L16g: reviewed, flashed, and reported working on the camera (2026-12-31).

## What the firmware does (D = read in the code, X = run in om-emu)

- Setting 33 is the factor in percent, setting 34 on / off. The rule at `0x602aa7c2`, run when 34 changes, writes 33: 100 for off, 200 for on (`mov 200,d1` at `0x602aa7da`). D, X
- The test for "on" is 34 = 1 and 33 > 100 (`0x607b274e`). The through image's coordinates are multiplied by the percentage and divided by 100. D
- The shot's record takes the percentage at +18522 (`0x6023fb23`), and the image requests at +5816. Exif DigitalZoomRatio is it over 100 (`0x60536ef5`). D
- **Whole numbers only:** `0x602e7643` and `0x602e8f32` (frames on the screen) divide by 100 first: 150 counts as 1. So do `0x605173be` and `0x605190c6`
  (request + 5699, D; likely the field printed as ucSuperResolution). `0x6051f9d5` treats exactly 200 apart from the rest; what for is open.
- Not found: the code that works out the sensor or JPEG crop. The camera does it right at 150 (below).

## om-emu, 1.5x (one byte, `0x602aa7db` 200 -> 150)

The button of setting 571 (om-emu: `shortcut`), set to the converter (34), pressed: 33 = 150, 34 = 1, live view between 1x and 2x; pressed again: 100, 0, the full view.
The same after a shot. Setting 34 through `0x602a6050` does not run the rule. The icon says x2 at any factor.
om-emu draws the crop itself from setting 33, so this says nothing about the camera's hardware. The Exif ratio of its photo is not filled on E118.

## RAM test

`build/ram-test-tele15/` (README there): one sector, `file memload M0 a02aa600 512`. The sector is stock's in every build so far.

### Result, 2026-12-30 (camera, user's photos and report; copies in `build/ram-test-tele15/results`)

- PC300030 (1x) against PC300031 (150), 45 mm: the JPEG is the middle of the 1x picture at 1.50 across and 1.50 down (steps of 0.01), centred within about 0.2 % of the width.
  Exif DigitalZoomRatio 1.5, 4608 x 3456. The RAW's size is the full 4640 x 3472. Live view "looks sensible" (user).
- Magnified view: the right part, enlarged right; the label is the rate / 1.5 ("2x" at 3x).
- **Wrong:** the green frame of the first Magnify press lies in the top left corner, and the overview box at the lower right has no inner frame. om-emu shows both the same; stock 2x is right there.
- Focus points: 5 x 5, as stock at 2x. Shot in MF, so where AF really measures at 1.5x is **open**: if the points are placed on the sensor for 2x, AF misses the frame off the middle.
- Not tried: movie, AF, face frames.

## The Magnify frames (fixed)

Two routines work out a frame's corners, both from `0x607b6897`: 8 words in 1/200 of the picture, middle 100, without the converter.

- `0x607b21db`, the green frame of the first press. With the converter on it goes to `0x607b729a`, which cuts 33 / 100 to a whole number (`0x607b72b7`).
- `0x607b12ff`, the frame in the overview box of the magnified view: the same whole number at `0x607b150a`, kept at sp + 88.

Both then take x = size * (c - 100 / n) / (200 / n) with that whole n: right for 1 and 2 only. The right corner for any factor z in percent is
(c - 100) * z / 100 + 100, used as without the converter. At 200 that is the stock formula exactly.

- `t_spread` replaces both calls of `0x607b6897` (with the two moves before each, so that a 7-byte call fits) and spreads the corners. At 100 it changes nothing.
  It rounds both edges down: rounding towards the middle made the frame's width change by up to 6 px as it moved.
- `t_frame_at` (`0x607b21ff`) sends the green frame down Olympus's converter path at 200 only. The overview routine gets n = 1 and never takes its converter branch.
- `t_frame_at` stays behind `t_ring` in `.s3b`: in front it moved `t_ring`, and a RAM test on a camera with L16e would have sent the focus ring into the wrong code.
- `raw-highlights` (L16f) uses the same old help text (`.s3a`, 5 B left here): together they do not fit. The bar's caves 2, 4 and 6 are free; preflash.py checks that they are stock.

`ext/teleframecheck.mjs`: 1.1 to 2.0 at 10x, a moved frame, 3x to 14x, Image Aspects 2 to 5: within 4 px of the 1x frame spread by the factor; 1x and 2x equal L16e's to the pixel.
Setting 270 = 0 is no Image Aspect: the frame cannot be moved then.

**Left as it is:** how far the arrows move the frame comes from a table for 2x while the converter is on (`0x607b7fed`), so at lower factors it stops short of the picture's edge
(at 10x and 1.1x, 40 of about 80).

## RAM test of the frames

`build/ram-test-tele15b/` (README there): five places, 1.5x. For a camera with L15f to L16e; step 2 refuses any other.

**Result, 2026-12-30 (camera, user's report): all seven checks work.** Green frame and overview frame at 1x and 1.5x, moved, at other magnifications, in the viewfinder;
focus ring, half-press and photo as always. Other factors than 1.5 were not tried on the camera.

## The menu row (L16g; with Hide Info on Half-Press: L16j)

Custom Features > Digital Tele-converter, id 2318 (`CF_TELE`): ten choices, 1.1x to 2.0x. Kept in bits `0xf00` of property `0x9192`: 1 to 9 = 1.1 to 1.9, 0 = 2.0, so a store without it means 2.0x.
The tag is now 4 bits (5); a build without the row (up to L16f, and L16i) reads a store with another factor as untagged, i.e. all rows at their defaults.

- **Applying it:** the rule at `0x602aa7c2` still writes 200 to setting 33. The setter's hook (`premf_set`) puts the row's factor in its place, so nothing in the image changes, and without the block the converter is 2x.
- **A new factor while the converter is on:** `cf_set` writes 200 to setting 33 again by `0x602a60f9`, the setter the rule itself uses.
- **Power cycle** (om-emu with kept settings): converter left on at 1.3x: 33 = 130 before and after the start.
- Test: `ext/telemenu.mjs` (picks each with the converter on). The picker scrolls: seven choices fit.
- **Going back to an older build or stock:** set 2.0x and switch the converter off first. Otherwise setting 33 keeps the factor until the converter is switched (Magnify frames wrong there), and builds without this row show every row at its default.
- **Touch, not fixed:** `0x607b19e1` (called at `0x608210e9`) works out the touch area around the Magnify frame and doubles the picture's size whenever the converter is on (`0x607b1a91`),
  so at 1.1x to 1.9x the area is off. om-emu does not take taps there; on the camera: Magnify at 1.5x, drag the frame and tap beside it.
- **Not traced:** whether a Myset or Reset stores or writes setting 33.
- **3x** was asked for and dropped for now (2026-12-30). It would need the arrows' limits worked out (above: at 3x the frame could leave the picture), and a RAM test of the crop past 2x.

## Next

The icon says x2 at any factor. The AF and face frames' whole numbers (above) are untouched.
