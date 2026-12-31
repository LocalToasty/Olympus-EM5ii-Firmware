# Exposure compensation stays active in M with Auto ISO

Status: approved 2026-12-29. Branch `exp-comp-m`, from `origin/main` (1.3.0, L15f).

## Intent

Turning the dial to M should keep the exposure compensation set in P, A or S. Our reading of why: in M with Auto ISO you fix
shutter and aperture and let the camera pick the ISO, and compensation should still make pictures brighter or darker.

## What the camera does today

- Compensation (setting 2) is one value for all modes. It survives a turn to M and back.
- The metering reads it through `0x605dd982`, which returns 0 in modes 6 (M), 58 and 90.
- The EV number in M is a meter reading (setting 3004), chosen in `0x606d3e6c`.

## Behaviour

| Mode | Compensation used by the metering | EV number and exposure bar |
|---|---|---|
| P, A, S | as today | as today |
| M, ISO Auto, within its limits | **the kept value** | **the kept value** |
| M, ISO Auto, at a limit and off the target | **the kept value** | meter reading |
| M, any fixed ISO (LOW too) | none, as today | meter reading, as today |
| Modes 58 and 90, movie | as today | as today |

- Always on: no menu row.
- Changing ISO between Auto and a fixed value in M switches between the M rows at once.
- Compensation stops at the camera's Auto ISO limits; otherwise it works as in P, A and S. No limit of our own: the camera's
  calculation already keeps to the same range with and without compensation (om-emu, blank camera: ISO 100 to 1600 in M).
- Display (user's decision for the bar, relayed by a side chat): "Show meter reading if outside of limits, otherwise our exp-comp".
- Our proposals on top of that, for the user to correct:
  - The EV number follows the same rule, so number and bar always match.
  - "Outside of limits" means the meter reading (setting 3004) is at least 1/3 EV from 0. In om-emu it was exactly 0 whenever
    Auto ISO could reach the target; the 1/3 EV margin is against flicker on the camera, where it is untested.
  - The reading stays relative to the compensated target. So -2 with the ISO stopped at 100 shows +1.0 (1 EV brighter than
    asked), not -2.0.

**Not included:** changing compensation while in M; allowing Auto ISO in M (that stays the camera's ISO-Auto "All" setting).
**Must not happen:** a changed exposure or meter reading in M with a fixed ISO.

## Approaches

1. **Always on, two small stubs in the image (chosen by the user).** Smallest change, no menu work, little overlap with the
   unmerged branches. Everyone who updates gets it; the visible number shows a forgotten value while Auto ISO is within its limits.
2. **A Custom Features switch, off by default.** Opt-in, but needs a new row in a nearly full block, and both unmerged branches
   change the same rows.
3. **Remove the "0 in M" check (ruled out).** Also applies with a fixed ISO and shifts the meter reading.

## How

- **Metering:** hook `0x605dd982`. In mode 6 with ISO Auto (setting 6 == 0), go on to the stock read; otherwise stock.
- **EV number:** hook the choice in `0x606d3e6c`. In mode 6 with ISO Auto, compensation other than 0 and a meter reading under 1/3 EV
  either way, use setting 2; otherwise stock.
- **Place:** freed-up debug help text, no feature block and no heap. Metering stub at `0x605f96ac`, EV stub at
  `0x6062fdf4`. Both are in the metering routine's own section and an earlier one than the EV routine's, so the load-order rule holds.
- The stubs read settings only: no stores, no card access.
- Built by `make_ext.py` as a new step on L15f; step letter and version are picked at build time (L15g to L15k are used on
  other branches). `preflash.py` must allow exactly the new bytes.

## Checks

In om-emu:
- `0x605dd982` returns the kept value for modes 3, 4, 5, and for 6 with ISO Auto; 0 for 6 with a fixed ISO, and for 58 and 90.
- In M with ISO Auto, number and bar show the kept value within the limits (+1: +1.0) and the meter reading outside them, at both
  ends (-2 at ISO 100: +1.0; a dark scene at ISO 1600: negative). With a fixed ISO they show the meter reading.
- With a photo as the scene, in M with ISO Auto: +2 raises the ISO and brightens the picture, -2 lowers and darkens it. With a
  fixed ISO, neither the ISO, the picture nor the meter reading depends on the kept value. The emulator plans the exposure only
  after an input, so the test turns the dial and half-presses after setting a value.
- The usual build checks in `AGENTS.md` pass.

Tried on 2026-12-29 with the "0 in M" check patched out in the running emulator (1/250 s, f/5.6): stock gave ISO 200 at -2, 0 and
+2; patched gave ISO 100, 200 and 800, with the picture darker and brighter to match. At -2 the ISO stopped at 100, so only 1 EV
of the 2 was applied and the stock meter reading showed +1.

Traced since:
- `0x606d3e6c` feeds both the number and the bar, so one hook covers both. `0x602e7d8c` lists the bracketing frames and stays stock.
- Movie is property `0xea51` (setting 15210); the metering stub reads it and leaves movie as stock.

On the camera, as a RAM test before any flash (the emulator runs the camera's exposure calculation, but not its real metering):
- M with Auto ISO, still scene: -2, 0 and +2 give a lower, middle and higher ISO.
- M with Auto ISO near a limit: the display changes over once, without flicker.
- M with a fixed ISO: the meter reading and the picture do not depend on the kept value.
- P, A, S, Bulb, movie M, and M with flash and Auto ISO.

**If Auto ISO does not follow the value on the camera, stop and return to the design.** Flashing is a separate step, only on the user's request.

## Left to the builder

Exact hook bytes, stub layout, test file names, and the wording in `docs/TECHNICAL.md`, `CHANGELOG.md` and the notes.
