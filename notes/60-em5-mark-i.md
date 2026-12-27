# 60. The original E-M5 (Mark I): what a port of the looks would take (2026-12-27)

**Status:** looked into for [issue 9](https://github.com/yogihybo/Olympus-EM5ii-Firmware/issues/9), then parked: a project of its own, not on the roadmap, and we have no such camera.
Everything here is read from the official files (E-M5 = E097 2.3, E-PM2 = E101 1.6) or seen in an emulator. Nothing was flashed, and no file that could be flashed was made.
D = read in the code, X = seen in the emulator, ? = open.

## What others have

- [CadOS](https://github.com/jbierling/CadOS-EM5I) (jbierling): custom firmware for the E-M5, tested on a camera (peaking, white balance, aperture ring), no film looks. Has an emulator port, a map of free space
  (357 KB at `0x7ED6BC8B`, by its emulator runs) and the updater's limits. It says nobody has shown that an E-M5 that won't start can be recovered.
- [EPM2Mod](https://github.com/cfu288/EPM2Mod) (cfu288, MIT): film looks on the E-PM2 in place of the Art Filters. The E-PM2 addresses below are theirs.
- The two cameras share the load address `0x7E421020`. Of our 4.1's 24-byte pieces 10.7 % are also in the E-M5, of the E-PM2's 35.0 %: the way there is EPM2Mod's, not ours.

## The colour stages, E-PM2 and E-M5 (D)

| Stage | E-PM2 | E-M5 |
|---|---|---|
| Colour matrix; place of EPM2Mod's hook | `0x7E56C603`; `0x7E56C6A5` | `0x7E64AC77`; `0x7E64AD19`, same bytes |
| Six-axis; table (code − 9) | `0x7E56D1C3`; `0x7E78C254` | `0x7E64B837`; `0x7E8C0DEC` |
| Tone curves; hash (code − 70) | `0x7E56B790`; `0x7E78C154` | `0x7E649E04`; `0x7E8C0CEC`, same codes |
| Look curve; table (code − 8) | `0x7E56E837`; `0x7E78C8E4` | `0x7E64CE00`; `0x7E8C13FC` |
| Saturation; table (code − 69) | `0x7E56DC71`; `0x7E78C514` | about `0x7E64C271`; `0x7E8C106C` |
| Chroma curves; table (code − 69) | `0x7E78AEA4` | `0x7E8BFC48`, same pattern |
| 12-region hash (code − 8), photos only | `0x7E78C6E4` | `0x7E8C11FC` |
| `art_GetFilterType`; jump table | `0x7E71BD94`; `0x7E854A24` | `0x7E7F76A7`; `0x7E9548F0`, stored values 100 to 119 (no Watercolor) |
| Gap between loaded parts, for the looks' tables | 210 KB | `0x7E4EF000..0x7E517000`, 160 KB; whether it is free is ? |

The filter codes are the same numbers on both.

## One look in the emulator (X)

EPM2Mod's early build `film-portra-xp`, Portra 400 in place of Cross Process I: 24 tone tables, one look curve, one saturation value, 12,804 B, no code.

- All 26 original tables are the same on both cameras, byte for byte. On the E-M5 the 24 pointers are at `0x7E8C0084`, the look curve at `0x7E8941B0`, the saturation at `0x7E89E574`.
- A normal start (3 s) is the same as stock: instructions, marks, errors, console, tasks.
- The tone, look curve and saturation selectors, called for the codes 69 to 168 (7,500 answers): all 26 tables go to the codes 85 and 87 (Cross Process, photo and movie), everything else is as before.
- **Not shown:** real colours, live view, a photo, choosing the filter in the menu, an update from the card. The other stages were not called.

## Our own features there

- **`LOOKS.BIN` looks** would have to be converted. The tone curve, tints, colour mix and B&W have a stage to go to. Hue, saturation and lightness for 12 colours exist for photos only; live view has the six-axis stage.
  EPM2Mod switches the 12-region stage off for its looks, as its behaviour is not fully understood. Grain is ?, glow and halation are not there. No look has been converted yet.
- **The list of looks** could be a model, with one Art Filter as "Film", but it has to be written again: it calls the Mark II's own screens, keys and settings.
- **Preset MF** and **longer recording** look possible (the 1740 s limit is at `0x7E7BBF89`, says Mark One); **focus stacking** does not (no trace of focus bracketing in the strings).

**Order, if anyone takes it up:** convert one look and run it in the emulator; load converted looks from the card into the Art Filters; the list only after the colours have been judged on a real E-M5. Best on top of CadOS.

## Emulator

The official om-emu does not know the E097. What ran here is the `e101` branch of [cfu288/om-emu](https://github.com/cfu288/om-emu) (39a1bec) with CadOS's `emulator/` files (2e1a860) copied over it. It starts, draws the screens and takes
buttons; no live picture, no dials. Getting that into om-emu needs the E-PM2 part first, which is its author's to submit.
