# 66. The slowest shutter speed of Auto ISO

**Status:** 2026-12-31: flashed on L16i as 1.3.0-ss2 and works on the camera (the user: "seems to work"; which of the points at the end were tried is not recorded). Now L16k (1.3.0-maru8), beside the Digital Tele-converter row: all om-emu and pre-flash checks pass, not flashed.

Asked for by the user: with the electronic shutter Auto ISO lets the shutter go down to 1/20; an option for stock, 1/30, 1/60, 1/125, 1/F.

## What stock does (P and A, Auto ISO)

ISO goes up only once the shutter is at a slowest speed; at the upper ISO limit the shutter goes slower still. `0x605b46b0`-`0x605b46fb` works that speed out:

1. 1/(2 x focal length), at least 1/32;
2. not slower than *Flash Slow Limit* (setting 174, blank camera 1/60);
3. not faster than the flash sync speed: *Flash X-Sync* (setting 114), and with the electronic shutter 1/20 at most (`0x602c5f14`). This one wins.

A flash need not be there. So Slow Limit already is the minimum shutter speed with the mechanical shutter, and the electronic one is always at 1/20. Measured, 256 per EV:

| P, EV 5 | Slow Limit 1/30 | 1/60 | 1/125 |
| --- | --- | --- | --- |
| mechanical, stock, om-emu's default lens | 1/51 | 1/65 | |
| mechanical, stock, 75 mm | | 1/154 | |
| mechanical, stock, 12 mm | | 1/64 | 1/128 |
| electronic, stock, 20 mm | | 1/21 | 1/21 |
| electronic, prototype, 20 mm | 1/42 | 1/67 | 1/134 |
| electronic, prototype, 75 mm | 1/154 | 1/154 | 1/154 |

A gives the same limit (20 mm, EV 7, 1/60: 1/64). The focal length part is 1/F in 35 mm terms.

## The setting (L16k)

*Custom Features › Minimum Shutter Speed*, id 2308 (`CF_SS`; 2318, as in 1.3.0-ss2, is the tele-converter's now; the stored value is the same), above Firmware: Stock, 1/30, 1/60, 1/125, 1/F. Element 3 of property `0x919` holds `0x5300` + 0 to 4; anything else reads as Stock. Element 2 is full.

The hook `0x605b46da` (5 B, `t_minss` → entry 25, `ext_minss` → `ss_plan` in the second block, `minss.s`) sits after step 1. With a choice other than Stock it goes on at `0x605b46fb` with the choice, or with d0 as it came for 1/F, in
P and A only: `3(a2)` = 3 or 4, and setting 24 (property `0xc011`) the same, because iAUTO (setting 24 = 7) plans as program 3. Stock's own four instructions run instead when a flash will fire (`6(a2)`), in a movie (`0xea51`), for High Res Shot (`0xf0c1`), and without the second block.

- The choice replaces Flash Slow Limit and the sync speed; the user picked a row of its own over lifting only the electronic shutter's 1/20, which would have changed the default and kept the value shared with flash.
- It is where ISO starts to go up, no hard limit: at the upper ISO limit the shutter gets slower, as in stock.
- 1/F ends at 1/32: stock's step 1 has applied that before the hook.
- `9(a2)` is not "a flash is on" but high-speed sync; a first prototype tested it and would have missed an ordinary flash.

## Flash

om-emu can't put a flash on E118. Its state was written into the words the hot shoe's reply sets (`0x6186a330` = 2, `0x6186a139` = 2, `0x6186a168` = 1), and `0x618acc04` = 255 so that the planner reads setting 907.

| shutter | flash | setting 907 | fires, `6(a2)` | limit | planned |
| --- | --- | --- | --- | --- | --- |
| mechanical | ready | 1 | 1 | 1/64, as stock | 1/64, ISO 200 (stock's fixed ISO with a flash) |
| electronic | ready | 0 | 0 | 1/64 | 1/67, ISO 635 |
| electronic, before setting 907 had followed | ready | | 1 | 1/20, as stock | |

- Stock switches the flash off with the electronic shutter: 907 stays 0, even when written. So 1/20 is held there for a flash that can't fire.
- Where the planner does see a flash with an electronic shutter (High Res Shot, likely), the gate leaves 1/20.

## The OM-3's setting

*ISO-A Lowest S/S* ([manual](https://learning.omsystem.com/OM-3/zz_html_manual/en/iso-auto_lowest_shutter_speed_94.html)): Auto, or 1/8000 to 60 s, the speed at which Auto ISO starts to go up; P and A. It is separate from
Flash Slow Limit, which the manual gives for flash only. The page names no focal length, flash or electronic shutter. (Read through a summary of the page.)

## Tests

`ext/minsscheck.mjs`, three parts: `menu` (the row by the keys, what is stored, the other rows), `plan` (each choice, both shutters, P and A; run with the default lens at 25 mm and with a 75 mm), `stock` (flash, movie, High Res Shot, every other place of the mode dial, wrong stored values).

## On the camera, still to do

1. Electronic shutter, P, a dim room: Stock goes to 1/20, each choice to its own speed, ISO goes up instead. The same with the mechanical shutter, and in A.
2. 1/F with a zoom at both ends.
3. A flash on, mechanical shutter: as before. With the electronic shutter: does it stay off, as setting 907 says?
4. High Res Shot, a movie from P, AE bracketing, a series with C-AF: as before or sensible.
5. The value after switching off and on: element 3 should be kept as element 2 is, but only the camera can show it.
6. A Myset in P, recalled on the mode dial and by a button: does the choice still hold? If setting 24 differs from the planned program there, the hook falls back to stock.
