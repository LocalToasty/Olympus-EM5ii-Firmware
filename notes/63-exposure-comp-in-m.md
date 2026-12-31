# 63. Exposure compensation stays active in M with Auto ISO (L15l, 1.3.0m)

**Status:** 2026-12-30: all om-emu and pre-flash checks pass; RAM-tested on the camera (last section). Not flashed. Built on L15f (1.3.0), merged in L16c;
L16d changed what the number shows at an ISO limit.

## What changes for the user

Compensation set in P, A or S goes on working after a turn to M, if ISO is Auto: Auto ISO aims at it, as the shutter speed or aperture does in the
other modes. It needs *ISO-Auto* set to *All* in the menu; otherwise the camera has no Auto ISO in M.

| M with | EV number and bar |
| --- | --- |
| Auto ISO that reaches the exposure | the compensation (at 0: the meter reading, as stock) |
| Auto ISO stopped at its lower or upper limit | the exposure one gets: compensation plus meter reading, as the reading is relative to the compensated target |
| a fixed ISO | the meter reading, as stock |

The upper limit is the user's own from *ISO-Auto Set*; the code never looks at it, only at the meter reading. Movie, Bulb-type modes (58, 90) and a fixed ISO are as stock.

## What stock does

- Compensation (setting 2) is one value for all modes and survives the turn to M; stock only ignores it there.
- `0x605dd982` gives the metering the compensation, or 0 if `0x605dcd34` calls the mode manual (6, 58, 90).
- `0x606d3e6c` picks the setting for the EV number **and** the bar: 3004 (meter reading) in 6 and 90, else 2.
- `0x602e7d8c` makes the same choice for the AE bracketing frames. Changing it moved neither number nor bar: left as stock.

## The change

Two stubs in help texts the distance bar used until L6o; no block, no heap, no stores.

| hook | stub | does |
| --- | --- | --- |
| `0x605dd988` | `t_comp`, `0x605f96ac` (62 B, `sync` text) | in mode 6 with ISO (property `0x810a`) at 0 and no movie (`0xea51`), goes on to the stock read |
| `0x606d3e8d` | `t_evnum`, `0x6062fdf4` (68 B, `mdet` text) | in mode 6 with Auto ISO and compensation set, goes on at `0x606d3e9b` with setting 2 plus setting 3004, a reading under 1/3 EV (85) either way counted as 0; else 3004, as stock |

Both stubs are in the first hook's section, which boots before the second's. The version text is `1.3.0m` because the first block has no room for a longer one.

## In om-emu

`ext/expmcheck.mjs`, with the example photo at 1/250 f/5.6. ISO 100 to 1600 is the blank camera's range.

| case | ISO | meter | shown |
| --- | --- | --- | --- |
| +1 | 400 | 0 | +1.0 |
| -2, stopped at ISO 100 | 100 | +1 | -1.0 |
| +1, dark, stopped at ISO 1600 | 1600 | -2 | -1.0 |
| +1, upper limit set to 800 or 3200 | 800, 3200 | -1, 0 | 0, compensation |
| 0, just too bright | 100 | +0.3 | +0.3 (meter, as stock) |
| fixed ISO 200, any compensation | 200 | 0 | 0.0 (meter) |

om-emu plans the exposure only after an input, and it has no Movie position on the dial: movie was checked through its property only.
`premf/touchtest` and `locktest` give the same results as L15f. `previewtest` is timing-sensitive: in its full run L15l failed one case ("the 12-32: the position"),
which L15f fails too; L15f failed 13 more, all of which passed in a shorter run.

## RAM test on the camera

The five lines of `build/ext/ram/commands.txt` for `a05f9600`, `a062fc00`, `a062fe00`, then `a05dd800`, `a06d3e00`: stubs first, from a fresh power-on (never over another build of the feature). Lost at power-off.
**First** compare these five sectors of the camera with L15f's image: they must be equal, whichever build is on it.

1. P at -2, 0, +2, then M with Auto ISO, same scene: lower, middle and higher ISO; the picture follows; the number shows the compensation.
2. M, Auto ISO, a very bright and a very dark scene: the number moves away from the compensation. Pan slowly across the limit: no flicker.
3. M, fixed ISO, at -2 and +2: same picture, same meter reading.
4. M, Auto ISO, +1, with flash, with AE bracketing, with AE lock: sensible exposures, no freeze.
5. Movie with M exposure, Bulb: as before.
6. P, A, S: as before.
7. M, Auto ISO, +1, magnified view: brightness as unmagnified. Stock's own ISO read takes a fixed 200 there (`0x605dda60`, flag `0x618acc08`); the stub does not.
8. A photo from 1: its exposure compensation tag is the value set.
9. Only after a flash: switched on with the dial at M, the camera starts normally.

### Result, 2026-12-29 (L16c's five sectors, loaded onto the test build then on the camera; user's report)

- 1, 2, 3, 6, 8: as expected. In 1 the number jumped from -2.0 to +0.5 at the low limit, which read as wrong: changed in L16d, it would show -1.5.
- 4: with a flash on, Auto ISO was 200 and compensation did nothing. **Open:** whether stock does the same in M. The stub never sets an ISO; om-emu can't put a flash on E118.
- After taking the flash off, compensation in M did nothing; the user restarted and loaded it again. **Open:** a power-off loses the RAM test, which would explain it; if the camera stayed on, it is a fault.
- 7: magnified, the picture is as bright as at 0; stock does that in P, A and S too.
- 5 (movie, Bulb): not tried.

### Result, 2026-12-30 (L16d's five sectors, loaded onto L15j, version text `1.3.0-half4`; user's report)

- The number at the low and the high ISO limit: as wanted. Movie and Bulb: no problem reported.
- Flash on in M with Auto ISO: ISO 200 on the firmware without this feature too, so that is stock.
- Flash on, then off: compensation in M goes on working. The fault of the day before did not come back; its cause was not found, a power-off in between is likely.
