# 61: S-AF, full press in one go: the shutter does not wait for the last focus move (issue 10)

Stock 4.1, run-time addresses, read from decompiled code and two lens-record dumps on 2026-12-29.
**Nothing here has been run on a camera or in the emulator yet.**

## What happens

1. The contrast scan passes the sharpest point, so the lens still has to be driven back to it.
2. `result_post` (`0x6047b8e6`) hands over the AF result. If the full press is already known by then
   (AF state +0x28 = 1, set at `0x6047b87a`) and the result is "in focus", it sets +0xc4 = 1
   (`0x6047bc29`). With Rls Priority S off it first waits up to 30 ms for that full press.
3. The AF routine `0x60456493` then picks how to make the last move (`0x604573f0`..`0x6045759e`):
   - **half-press, or +0xc4 = 0:** `0x60465a1f` drives the lens and waits until it reports that it has
     stopped (`fcs_lens_mfts_chk_lens_stop2`, `0x60453c99`, up to 4 s);
   - **quick full press:** `0x6014da31` only queues the move. It goes out with the release aperture command
     (`0x601625e4`: drive `b8`/`b9`, then aperture `d1`/`d2`).
4. "AF end" is sent when the routine returns (`0x60455833`). The exposure task waits for that signal
   (`0x605d7d9d`, `0x605da811`), but on the quick path it no longer means that the lens has stopped.
5. After the aperture command `0x60163119` waits for `record[4]` ms, counted from the drive command.

| Focus mode | `record[4]` | Set at |
|---|---|---|
| C-AF | 25, 40 or 120 ms, by lens (`0x60412d9a`) | `0x604444b1` |
| S-AF | **0** | `0x604574fa`..`0x604574ff` |

120 ms is for lenses with bit 0x10 in the word at lens record +0x23c. The shutter task's own allowance for the
lens (`0x6047ec1b`) is also C-AF only (`0x6047d7cf`).

| Lens | +0x23c | bit 0x10 |
|---|---|---|
| Panasonic 20mm f/1.7 | `0x00024110` | **set** |
| Panasonic 14-42 | `0x0002c140` | clear |

With Rls Priority S on, `af_abort` (`0x6047b7f8`) releases without waiting for AF at all, by design. So both
settings can give a soft picture on a quick full press.

## Not proven

- That this is what the reporter sees. No picture or log yet.
- That the 20mm takes routine `0x60456493`: the selector (record +0x8559) is outside the dump. The functions that
  fill the lens's own AF tables also set it, and those tables are filled in the 20mm's dump.
- That nothing further on (aperture status, shutter charge) happens to take long enough to hide it.

## Optional test, not run (20mm, S-AF, f/1.7, near subject, focus on something far before each shot)

| Series | Setting | Expected if this is the cause |
|---|---|---|
| A: 10 full presses in one go | Rls Priority S off | some or all soft |
| B: 10 half-presses, wait for the square, then press | Rls Priority S off | sharp |
| C: as A, with the 14-42 | Rls Priority S off | sharp |

## Possible fix (not built)

Leave +0xc4 at 0 when the lens has bit 0x10. A slow lens then uses the half-press path, which waits until the lens
has stopped. Other lenses keep the stock timing.

# S-AF sweep range and speed (2026-12-29, code reading and lens dumps only)

- Loop in `0x60456493`: plan `0x6046277d`, start `0x6045e237`, watch `0x604592fa`, judge `0x60458476` (done, or
  sweep again after reaching a limit without a clear peak).
- Plan: run-up towards the **nearer** limit, then reverse and sweep towards the far limit until a peak is passed.
  "Nearer" is by motor position, not by distance.
- Limits: state +0x64 / +0x68, filled only by `0x6046508b` (native lenses: record +0x14 / +0x22). It is called at the
  start and again before a retry (`0x60458476`).
- Speed: `0x604637fb`, clamped to the lens's own maximum (record +0x520) and minimum (+0x560).
- Contrast readings: per area at state +0x85c + n * 0x420, a ring of recent frames; its peak index is at +0x8cc.

| | limits | pulses per unit (+0x4e0) | max speed (+0x520) | travel (est.) | one pass (est.) |
|---|---|---|---|---|---|
| 20mm f/1.7 | 0..16309 | 94 | 4 | 2.1 mm | 0.5 s |
| 14-42 at 14mm | 247..2877 | 47 | 15 | 0.7 mm | 0.04 s |

Estimates assume 12 um of image shift per unit and speeds in mm/s. Not confirmed, but the 20mm's travel then matches
the 2.2 mm that optics gives for 0.2 m.
The 20mm's dump has infinity at 1622, so about 10 % of its travel lies past infinity. Estimated positions:
1 m = 4300, 0.5 m = 7100, 0.3 m = 11100, 0.2 m = 16309.

**Idea A, focus limiter:** clip the limits to infinity..0.5 m for the first sweep, full range on a retry: about a third
of the travel. **Idea B:** pick the direction from the first contrast readings. Neither is built.

**Panasonic firmware as a DFD reference (web check, 2026-12-29, nothing downloaded):** GM1/GM5 are MN103 AM33-2 but have
no DFD. GX8, GX9 and GX80 have DFD but are ARM. GH4 (first DFD body) and G7: CPU not established. The GX8, GX9 and GX80
code partitions are encrypted; the projects that read them took the key from their own camera. GH4 2.7 is on Panasonic's
support site, behind a licence agreement.
**GH4 2.7 checked (downloaded 2026-12-29 with the user's OK, gitignored in build/gh4-fw):** UPD container like the GX9's,
18 parts, every one with flag 3 and looking encrypted, `program` (8 MB) included. No readable code, so the CPU stays
unknown. No key, and no GH4 body to read one from: dead end for DFD.

# Plan (proposed 2026-12-29, not yet agreed)

0. PC: check which read-only shell commands can capture a focus run (position ring 0x6187edd8, contrast ring state
   +0x85c), and that they fit one connection and 30 characters.
1. Camera, no flash: record S-AF runs on the 20mm (far, 1 m, 0.5 m, 0.3 m, low contrast; from near and far starts),
   14-42 as control. Gate: is the time really spent on travel, and is the 0.5 m motor position right?
2. Test A: wait for lens stop (slow-flag lenses). Own build, so its effect can be judged alone.
3. Test B: A + focus limiter on the first sweep, full range on retry; on/off row in Custom Features, default off.
4. PC: replay the recordings to see how often early contrast readings give the right direction. Gate: only build
   Test C (direction choice) if they are clearly better than the stock rule.
5. Release and issue 10 reply after the camera tests. Way back on the card: L15c.

# 45mm comparison (2026-12-29)

- No dump of the Olympus 45mm exists. The two we have (20mm, 14-42) are **both Panasonic**, so a difference from the
  45mm may be maker or design.
- Lens flags (+0x23c) tested in the focus code: 0x10 (slow; 20mm only), 0x40000 and 0x80000 (neither Panasonic lens
  has them). 0x40000 changes thresholds (`0x6046008f`: 300000 instead of 200000/100000) and direction handling
  (`0x6045bfed`, only when 0x60438e9e is non-zero). Whether the 45mm sets it: unknown.
- 0x40000 in `0x6014da31` is a debug word at 0x6182d9e0, not the lens flag.
- Read on the camera: `file memdump V0 a1c00600 1536`, `V1 a1c02200 256`, `V2 a1c08b00 256`, and the position ring of
  the last AF run, `V3 a187edd8 768` (64 x 12 bytes, cleared when frame counter +0x32 is 0). Not known if the ring
  survives turning Wi-Fi on.
- Revised plan: record runs, try a contrast-based jump on the PC, then choose full jump / direction only / limiter.

# Olympus's own nudge = "wobble" (2026-12-29, code reading)

- Lens focus command mode 1 = LENS_FCS_ACT_MODE_WOBBLING. Start `0x6045234c` (scan_lens_wob: amplitude, move), stop
  `0x604513b4`, control loop `0x60435899` (WOBnotAct, WOB_lens_wait, WOB_NGmax).
- Reached only from the continuous-AF loop `0x6042c39f`; the S-AF routine `0x60456493` never starts it.
- Gate `0x604549e0` / `0x60454996`: continuous type (`0x60438e9e`), lens flag 0x10 **clear**, and lens wobble word
  (+0x1c28) bit 1 set. So the 20mm (0x10 set) never gets it, whatever the lens itself says.
- Lens wobble block: +0x1c28 word, +0x1c2c amp_max[4], +0x1c34 amp_min[4], +0x1c3c mov_max (print code `0x6015897f`).
  At 0xa1c02268 on the camera: covered by the V1 dump, not read yet for any lens.
- For the jump: use ordinary short moves (which S-AF already makes on every lens) and the contrast ring, not wobble.
  The wobble loop is a model for the direction decision only.

# Correction: the 20mm's real end points (2026-12-29)

The lens's own table (LAF_DIS_M, camera dump, notes/45 section 50) is 0, 1622, 3747, 6071, 8641, 11481, 14683, 16309:
infinity at 1622 and nearest focus (0.2 m) at **14683**, not 16309. About 10 % of the travel is past infinity and another
10 % past the nearest focus; S-AF sweeps 0..16309. New estimates (thin lens): 1 m = 4000, 0.5 m = 6500, 0.3 m = 10100.
A sweep from infinity to 0.5 m is then about 30 % of the full travel.

# The 20mm's distance scale, measured (2026-12-29, replaces every estimate above)

Fraction of the way from infinity (1622) to the nearest focus (14683) = 0.78 n / (u - 0.22 n), n = nearest focus, u = distance
from the sensor. Fits all readings of the 14-42 (0.855 to 5.755 m, both zoom ends) within 3 % and the 20mm's own table within 1 %.
The table's middle entries are 1/5..4/5 of 1/n. For the 20mm (n = 0.2 m):

| infinity | 3 m | 2 m | 1 m | 0.5 m | 0.33 m | 0.25 m | 0.2 m |
|---|---|---|---|---|---|---|---|
| 1622 | ~2310 | ~2660 | 3747 | 6071 | 8641 | 11481 | 14683 |

Infinity to 0.5 m is 4449 pulses, 27 % of the full mechanical travel (0..16309).

# The sweep planner run in the emulator (2026-12-29)

`cc_profiles/premf/sweepplan.mjs`: the camera's stock routines `0x60464fca`, `0x6046508b` and `0x6046277d`, called in
om-emu with the lens records read on the camera (X for the plan). The S-AF request (type 0x1000, rest zero) and the frame
rate are made up; no contrast data, so this shows what is planned, not where a sweep ends.

- Limits: end stop to end stop on both lenses (20mm 0..16309, 14-42 247..2877). Speed: always the lens's maximum, 4 and 15.
- **Direction: only by which half of the motor range the lens stands in.** Lower half (infinity side): a short run-up
  towards infinity, then the sweep towards nearest focus. Upper half: the other way round.
- The middle is 8154 on the 20mm = about 0.36 m, and 1562 on the 14-42 at 14mm = about 0.52 m (0.22 law). So a 20mm
  that stands anywhere from infinity to 0.36 m sweeps towards nearest focus first, even if the subject is farther away.
- Run-up: 921 / 313 / 258 at 60 / 120 / 240 fps (20mm); 835 / 283 / 233 (14-42). The frame rate changes nothing else.
- Open: whether the watch `0x604592fa` turns back early when the contrast only falls. If not, a wrong-way start on the
  20mm runs to 16309 and all the way back.
- `0x6187fa8c`, `0x6187fa98`, `0x6187fa9c` (the focus task's work areas) are 0 in om-emu until the task runs: a call
  before they are set works on address 0 and gives wrong results without an error.

## Whole sweeps in the emulator (2026-12-29)

`cc_profiles/premf/sweeprun.mjs`: the camera's own plan and frame-by-frame verdict (`0x60459827`, `0x6045b4b4`,
`0x6045e2c3`) on a lens moved by the test (X for the rules). Assumed: the sharpness curve (Lorentz shape, half width
0.03-0.1 mm of image shift), its strength, noise, 120 fps, 261 pulses a frame (20mm; from the unit guess above), one area.
Not modelled: reaching an end stop without a verdict, the final move and its fine correction (`0x60458476`).
The planner table above was redone with the main loop's flag +0x5e2 = 1 (without it an older path runs): unchanged.

- The camera does check for a wrong-way start (`0x604618d8`): reading against the sweep's first one, a number of frames
  and a percentage. If the best reading is below 205748 (filter 0) or 75000 (filter 1), two more frames and ten times the percentage.
- Strong signal: turned round after 2-5 frames in most cases. Weak signal, 20mm, 0.5 -> 3 m and 0.4 -> 1.5 m: often never, and it runs to
  16309. The user's "whole range and then some". The 14-42 turned round after 2 frames in the cases tried.
- It then passes the peak by 120-450 pulses (up to 1.7 frames of travel): needed to know it was the peak.
- Towards infinity first: cures far, breaks near (3 -> 0.5 m runs to 0). Give up after 8 frames without a verdict: cures
  far, breaks infinity / 1 m -> 0.3 m.
- **Falling rule: after 8 frames, last 4 readings below the first 4 by 1-3 % = wrong way.** All 7 end-stop cases
  cured (travel 24843 -> 8853, 22878 -> 9352-10396), no harm in 8 runs inf / 1 m -> 0.3 m with 1 and 3 % noise.
- With 3 % noise the stock rule took noise for a peak once in four on 0.5 -> 3 m (and on 0.4 -> 1.5 m); the falling rule prevented one of the two.
- Needed from the camera before building: real readings and noise of a defocused 20mm, pulses per frame, frame rate.

## Recording a real focus run (prepared 2026-12-29, not yet run on the camera)

- The focus task's work areas are fixed (D, `0x6046bc6e`): slots of 0x4000 from 0xbd85e200, used through the cached
  form 0x7d85e200 (`0x60080917`). Focus area = slot 2, `0x7d866200`; state = slot 9, `0x7d882200` (starts 0xdeadbeef).
  The state is cleared when the next run starts, not when one ends. Unknown: whether turning Wi-Fi on overwrites them.
- Kept per focus area: 16 position/sharpness pairs around the peak for each of four filters, and the last 8 frames.
  Positions per frame: 0x6187edd8, 64 x 12 bytes.
- `cc_profiles/premf/focus_session.py 45|20`: memory reads only, files G40.. / G20.. on the dev card; round 2 after a
  pause, in case the camera focuses with Wi-Fi on. Decode with `sweepread.py` (checked on a simulated run: positions
  and filter 2 exact; in filters 0 and 1 the camera's code itself shifts a few pairs next to the peak).

## Real focus runs read on the camera (2026-12-29, L15c, X)

`focus_session.py`, logs decoded with `legread.py` (files in build/focus-1229, local only). The position log holds the
last sweep only, newest 64 frames. The user took the subjects at about 0.45 m and 3 m.

| | from | to | frames | pulses a frame |
|---|---|---|---|---|
| 45mm, first read | 1712 (near end) | 372 (rest 454 = 4.8 m) | 37 | 37.5 |
| 45mm, second read | 873 | 1712 (near end) | 25 | 37.5 |
| 20mm, "3 m" | about 16250 (near end) | 1652 (rest 2054 = 4.8 m) | 77 | 192 |
| 20mm, second read, the user's "full hunt" | about 0 (far end) | 16298 (near end) | 87 | 192 |

- The starts of the two 20mm sweeps are worked out from the frame count (log wrapped once; the oldest frames are gone).
- **20mm, "3 m": the sweep that found the subject began at the near end stop**, as the simulation has it for a weak signal.
  Not recorded: the sweep before it. The lens may have stood there from an earlier failed run.
- 20mm, second read: end stop to end stop without stopping at the close subject. Final state not recorded.
- End stop to end stop: 85 frames on the 20mm, 39 on the 45mm. Frame rate unknown (240 fps fits the 45mm's speed guess,
  not the 20mm's).
- 45mm record: ends 241..1712, infinity 347, nearest 1596 (0.5 m), 5 pulses a unit, maximum 21, flags 0x34100 (no slow flag
  0x10, no 0x40000), wobble word 0x1060606 (20mm: 0x20606).
- **0.22 law, at rest: 45mm 454 at 4755 mm (law 452), 20mm 2054 at 4810 mm (law 2049).** While moving, position and
  distance are read at different times; the 20mm, both directions averaged, fits within 3 % at 0.3-0.6 m. The 45mm does not fit
  while moving (up to 27 %): its near range is not confirmed.
- The focus work area is no use this way: cleared after the run (phase 0x1140, no frames). So still no real sharpness
  readings. To try: capture with the shutter held half-way (`--on-demand`), or a test build that keeps a copy.
- Simulation redone at 192 a frame, weak signal: 0.45 -> 4.8 m and -> 3 m run to the near end; with the falling rule
  they turn at about 8250 / 7860. 4.8 -> 0.45 m, infinity -> 0.3 m and 1 -> 0.3 m are unchanged by the rule.

## L16a: the falling rule, switchable, and a log of the readings (built 2026-12-29, not flashed)

- **Rule** (`cc_profiles/ext/focus.s`, second block): `af_frame` wraps the camera's verdict on a frame (`0x60459827`; its first two
  instructions are the hook site). In a sweep (phase 0x200, step 0x240), for each focus area still undecided (0x20) from the 8th frame on: the
  last four readings on average more than 1/32 below the first four -> state 0x22, the camera's own "wrong way". Everything after is stock.
- **Switch:** Custom Features > Reduce AF Hunting, Off by default, bit 16 of the property. Its setting is 2298: 2293-2297 are rows of
  Olympus's menus (`0x60f4e100` and others). With it Off the sweeps are the stock ones, frame for frame (X, om-emu).
- **Log:** always on, 414 frames of 32 B: positions, the first area's readings in three filters, states, time in us. `focus_session.py 20 --log`
  reads the heap that holds it (8 files), `aflog.py` decodes. The readings are the camera's, before any change of ours.
- **Space:** the descriptors of the list of looks and the log share one more heap slot (six of ours now); the tab icon's mask moved to the second block.
  2284 B left there, 28 B in the first. No slot free: the second block is given back as before (loader suite). Slots start at 0xa140c540.
- **om-emu, the built image (X for the code; the scene is made up):** wrong-way starts on the 20 mm with 0.5 and 3 % noise, one and four areas: turn at
  7700-8600 instead of 16309, 40-46 frames instead of 75-78. Near runs and the 14-42 unchanged.
- **With four areas the stock sweep does turn at the end stop and comes back: 78 frames in all from 0.45 m to 3 m.** With one area the test ends there, as before.
- **Checks:** loader suite 60/60, preflash ALL PASS, `packsmenu.mjs` (seven rows) and `listpacks.mjs` (98), `savepacks.mjs` (40), lensreview keys and lever ALL PASS.
  Not run: the other parts of listpacks and savepacks, film, the other P-MF tests.
- **Found by these tests before any flash:** a call from a frame with no return slot; a word off its 4-B boundary after the mask moved (make_ext
  now checks that); a wrong jump in the settings getter.
- Not in it: the quick press that does not wait for the last move (the first part of this note).

## L16a on the camera, and L16b (2026-12-29, 20 mm)

Two captures of the log (`build/focus-L16a/`, not in git), one S-AF area. X unless marked.

- **120 readings a second** (8.3 ms), 192 pulses each. A run from end to end takes about 0.7 s.
- **Noise** (second differences): 0.3-1 % on good subjects, 2-3 % typically on faint ones. Blur keeps a floor of about 23000.
- **Our rule turned four sweeps (1/32).** Frame 824: a real fall of 17 %. 128 and 156: falls of 3-6 %, focus was found close by. **301: noise on a blurred
  subject; it turned away from the side where focus was found later (12680), and the lens then went to both ends.** So 1/32 is too small.
- **The camera itself turned six sweeps after 3-7 frames.** With a strong subject it needs no help.
- **L16b: 1/16.** Over the recorded sweeps only frame 824 still turns. On the recorded far curves run backwards every start from 5000 to 7800 loses
  15-40 % in 8 frames (the stock test sees that too). 1/8 was tried: no gain left in om-emu on any case.
- **om-emu, L16b:** a recorded curve at 5 % strength, start 7800, two noise seeds: 76 -> 58 and 72 -> 49 frames. The made-up 45 cm -> 3 m scene: turn at 10360, not
  16309. At 15 % strength about the same as stock. Right-way sweeps on a faint near subject: identical on and off.
- **"Off did not take effect" (user's impression):** not reproduced. On then off gives the stock sweep, and `packsmenu.mjs` switches it with the keys. The L16a log did not hold
  the row's state; from L16b each frame has it (0x4000). The camera's own early turns look the same (I).
- **Checks on L16b (image d66080f6425f7617, update file 430d1c481736cc55):** preflash ALL PASS, packsmenu 25, lensreview keys, sweeps. Not run on it: listpacks, savepacks, film.

## L16c: towards far first (built 2026-12-29, not flashed)

- **Frames are not time.** After an end stop the camera goes back to where the sweep began without measuring, and the log and `sweeprun.mjs` do not count that way. Use the travel
  (192 pulses = 8.3 ms, assuming the way back is no faster, I). 45 cm -> 3 m, four areas: stock 24706 = 1.07 s; L16b's rule alone about 13600.
- **The turn-back rule is near its limit** (`cc_profiles/premf/afrules.py`, ten rules on simulated sweeps from the recorded curves and noise): a line fit gains 1-2 frames and turns
  falsely more often on the recorded sweeps. Left as it is.
- **Direction: all 35 recorded starts went to the longer side** (X), as the plan's code says: half of the range, 8154 on the 20 mm = about 0.36 m.
- **Ours** (`af_plan`, S-AF's call at 0x60456c44 only): lens in the second quarter (4077-8154, about 0.9-0.36 m), range over 8192 -> towards far, run-up on the
  near side, as the camera plans it from the upper half. Same row and bit. Not on a retry (d0 = 2). Of the lenses read, only the 20 mm has such a range.
- **om-emu, travel as time, ten starts in that quarter, five far and five near subjects, recorded curves:**

| | stock | L16c |
|---|---|---|
| clear, far | 185-399 ms | 158-322 |
| clear, near | 157-259 | 167-303 |
| faint (6 %), far | 219-832 | 158-322 |
| faint, near | 157-276 | 251-403 |
| sum, clear / faint | 2367 / 3084 | 2317 / 2701 |

- **The cost: a nearer subject is slower,** most when no blur slope shows (made-up scene, 45 -> 25 cm: travel 5880 -> 18026). It pays if most subjects are farther than the lens stands.
- Unchanged: Off, starts outside the quarter, 14-42, and before the blocks are loaded (STATE = 1).
- **Checks (image c4d349b7cec949bb, update file 6fe3e7bc8cca54b3):** preflash ALL PASS, packsmenu 25, lensreview keys and lever, sweeps. Not run: listpacks, savepacks, film.
- The menu's row ids moved to the first gap; 1 B is left there, 7 in .s1a, 3 in .s1b.

## A wobble for the first direction? (2026-12-29, on the PC only)

- `afwobble.py` (recorded curves, noise as measured; starts 4077-8154): +-200 pulses, two readings each end: right 100 % clear, 61 % faint, 26 % very faint; hardly ever wrong,
  else "cannot tell". Olympus's own small wobble (+-25-50) would not do on a faint subject.
- A separate wobble costs its moves and turns; a turn took about 50 ms in the camera's log (X).
- **Idea: use the run-up.** S-AF first moves 313 pulses away from the sweep. Sharpness before and after it = a wobble of +-157 for free. Sharper after it: go on that way;
  else sweep as planned; no clear answer: L16c's choice. Open: are there valid readings before and during the run-up (the log starts after it).

## L16d: the run-up as the wobble (built 2026-12-29, not flashed)

- **The camera has readings during the run-up and ignores them** (D): `0x604162c7`, the wait for a frame, copies them to state + 0x2c (0x180 a filter, a word an area) on every
  frame; `0x6045971c` then skips the verdict while the lens status is not in (`0x60454c62` = 0, step 0x110). So the L16a log starts after the run-up.
- **Tried first: the run-up's answer as "wrong way" (0x22) on the third frame. No gain:** with a clear subject the camera turns after 2 frames itself; the turn is what costs.
- **Built (`af_run`, in place of the wait's call at 0x6045973e):** only where L16c chose far. Last two readings over 1/32 above the first two = the subject is on the run-up's side:
  same target, direction 1, and the camera's own start of the sweep (`0x6045e237`) again. Its turns (`0x6045e2c3`, case 0x22) send a new move to a moving lens in the same way (D).
  A wrong answer gives the camera's own direction.
- **om-emu, the ten starts of the L16c table, travel as time (one noise seed; the run-up is played as four frames, an assumption):** clear: stock 2317 ms, L16d 2067 (nine of ten faster);
  faint: 2655 -> 2334 (eight of ten). Slower: 7900 -> 10284 both times, 5500 -> 10284 faint. No far subject was taken for a near one.
- Made-up scene without a slope, 45 -> 25 cm: still slow (15338 against 5880).
- **Log:** a record for each run-up frame (0xfff0 for "since"; 0x2000 = went on that way). `aflog.py` shows them.
- **Not known until the camera shows it:** how many frames the run-up has, whether its readings are good while the lens speeds up, and how the lens takes the second command.
- Row Off and "blocks not loaded" give the same sweep as each other. 14-42 unchanged.
- Room: .s1a full (103 of 103), first block 28 B, second 1688 B. The three uses of entry 23 are told apart by the return address in mdr.

## L16e: a quick press waits for a slow lens (built 2026-12-29, not flashed)

- **Built** (`af_rls`, focus.s): at 0x604573f6, just before the camera chooses the last move's way, 27 B of a debug text (only with a factory flag) make room for a call of our block. Quick press
  (+0xc4 = 1), lens with bit 0x10 in word 0x23c, row On -> +0xc4 = 0: the half-press's way, which drives the lens and waits until it has stopped. Same row as the rest of L16d for the test.
- **Not a new state for the camera:** it takes this way itself when the full press comes after the 30 ms of `result_post`, or when +0xc2 or +0xc3 is set (D).
- Rls Priority S On is left alone: it releases without AF, by design.
- **om-emu** (`QUICK=1`, sweeprun.mjs; the real code from 0x604573f6 to the choice, the two ways replaced by returns): only "slow lens, quick press, On" changes; Off, 14-42's word, half-press
  and "not loaded" are stock. The exposure itself was not run: whether the picture is sharp, and the extra delay, only the camera can show.
- **Log:** 0xfff1 for "since": every quick press that S-AF handled, with the lens, its target and which way (`aflog.py`: QUICK PRESS).
- **Checks (image 6d006b682057bdbc):** preflash ALL PASS, packsmenu 25, lensreview keys, sweeps as L16d. Not run on it: listpacks (98 on L16d), savepacks, film, lensreview lever.
- **Camera test (20 mm, f/1.7, S-AF, Rls Priority S Off):** ten quick presses on a near subject, focus on something far before each; row Off, then On.

## L16f: no search past infinity or the nearest focus (built 2026-12-29, not flashed)

- **The limits +0x64/+0x68 do not end a sweep** (D): `0x60451726` sends the lens to +-0x7fff, its end stop; the camera learns of the end from the lens's status (8 = near end, 0x10 = far end,
  0x20 = moving), in `0x60463305`. So clipping them would change nothing. It then turns and goes back to just past the start, over what it has searched (`0x6045e2c3`, case 0x21).
- **Built** (`af_end`, focus.s, in the wait's hook): lens 384 pulses (2 frames) past infinity (record +0x16) or nearest focus (+0x20), all areas undecided (0x20) -> this frame's status says
  "at the end". Not when something is getting sharper, not on a retry (whole range), not for lenses with a range up to 8192, row On only. The lens is still moving when the camera turns it,
  as in its own case 0x22.
- 20 mm: ends at 1238 and 15067 instead of 0 and 16309. Saves up to 1238 pulses = 54 ms, twice that with the way back.
- **om-emu** (`END=1` in sweeprun.mjs: the end now comes through the wait, `0x60454c62` and `0x60463305`; `full` = without the trim): blurred 45 -> 25 cm travel 19262 -> 16874 (836 -> 732 ms),
  0.5 -> 0.2 m 21735 -> 19297. Subject at infinity, 2 and 3.5 % noise, seven runs: same focus point with and without, six the same sweep. No effect on sweeps that end earlier.
- Not modelled: how the real lens takes a turn there. Infinity shifting with temperature is covered only by the margin and the "nothing getting sharper" rule.
- Update file db006f62978de94e (image 9928aedee2b4e813). Checks: preflash ALL PASS, packsmenu, lensreview keys. Not run: listpacks, savepacks, film, lever, QUICK. Room: second block 1300 B.

## L16g: the lens work on 1.3.0, as 1.4.0-alpha.1 (built 2026-12-29, not flashed)

- **L16f + 1.3.0 (L15f):** unchanged looks in My Looks, long names keep their number. No change to the focus code.
- The first block was 8 B too long with the longer version text. The help of Extra Look Packs ("On: more looks on the rear dial.", out of date since the list) is now "On: adds slots 2 and 3.".
- Everything is behind the row *Custom Features > Reduce AF Hunting*, Off by default: the falling rule (1/16), far side first with the run-up check, the end of the search at infinity and nearest focus,
  and the quick press that waits for a slow lens (issue 10).
- Room: 28 B in the first block, 1308 B in the second. Update file cac4b4af9a411db9; way back L15f (1.3.0).
- **Checks (om-emu):** preflash ALL PASS, savepacks 1 to 4, listpacks 1 to 3, packsmenu, filmcheck, lensreview keys and lever; 28 sweeps the same as L16f's; `QUICK=1`: all six cases right. Run QUICK without an
  `unloaded` case before it: that one leaves the state word at "no block", and every press then reads as stock.
- **Open:** all of L16d to L16f on the camera, and whether Off takes effect at once (the user's impression on L16a was that it didn't).

### L16g on the camera (2026-12-29; user, by feel; photos not checked yet)

- Many shots, close and far: "seems snappier and definitely only fires if focus is locked".
- Too close for a lock: the shutter doesn't fire. Stock behaviour with Rls Priority S Off (D): the release judgement `0x6047e20a` refuses unless the AF result (+0x3b) is "in focus";
  on a failed AF `result_post` leaves +0xc4 = 0, so `af_rls` does nothing there.
- Still open: row Off against On, whether Off takes effect at once, the 14-42 with the row On, sharpness of the photos.

**The photos** (PC290226-0251, 20 mm, f/1.7, centre AF point, row and Rls Priority S for each shot not known; X = read from the files):

- X: 20 of 26 look focused at the centre. 0238, 0239 and 0240 are slightly soft at 1/60-1/80 s (doubled edges: shake or a small miss).
- X: **0231, 0232, 0233 are far out of focus**, one after another (15:08:11-15:08:17), dark keyboard close up. Focus positions 2690, 8106, 7743 (1.9 m, 0.35 m, 0.37 m).
  0234, 16 s later on the same keyboard, is sharp at 15756 (0.2 m).
- X: MakerNote FocusInfo 0x301 = the lens position. 0x313 is often the previous photo's position, so not the target (I: where the AF started). AF search says "ready" (0x303 = 1) on all 26,
  the three included, so it doesn't tell a lock from no lock. No recorded setting separates the three.
- ?: cause. Either they were released without a lock (Rls Priority S On, or a press before it was set to Off), or S-AF locked on a false peak, stock's or ours. Not settled.

### Can it fire without a lock? (after the user's report, 2026-12-29)

User: Rls Priority S Off the whole time; too close to lock, half-press let go, then a full press gave a shot. Later: "I could be wrong and it refocused the second press."

- D: the release judgement `0x6047e20a` knows three AF results (+0x3b): 1 "OK" fires, 2 "NG" doesn't, and **0 "NONE" fires too** (`0x6047e2f6`..`0x6047e303`, returns 1).
- D: `0x6047d2d5` sets the result back to 0. The AF mode's state machine (`0x604791ed`) calls it in state 5, before it goes to state 1. So a failed result is wiped at some point after the AF.
- D: MainStart asks for the judgement at `0x601961c0`.
- I: a full press judged after the wipe and before a new AF result would fire without focus. It is stock code, and our hooks aren't in it.
- ?: whether that gap can be hit with the button (does a full press always wait for a new result?), and whether our run-up or `af_rls` changes the timing. `sweeprun.mjs` runs the sweep only, not the shutter button,
  so it can't answer this. Photos 0231-0233 fit this or a false lock.

- X (user, camera, L16g, 20 mm, Rls Priority S Off, 2026-12-29; row's state not said): too close, focus bar at the minimum, no green box, no shot. Shutter let go, then a full press:
  the shot is taken with no focus change. Fits the wiped result (NONE) above. Still open: the same with the row Off?

- X (user, camera, L16g, 20 mm): the forced shot does **not** happen with the row Off; there the camera often gives a false green box, clearly out of focus. So the row matters (cause ?).
- om-emu, subject that never gets sharp, 2 % noise, four runs (`base` 1 or 0.97): the sweep ended on a "peak" (0x300) in 3 of 4 with Off, 1 of 4 with On. Made-up scene.
- User on the forced shot: "seems like an accidental but good outcome": a way to shoot anyway after a failed focus. Not to be removed for now.
- Still to rule out: that it also happens without a failed focus first (issue 10's complaint). 0231 was not at the near limit. The focus log over Wi-Fi would show it.

- X (user, L16g, 20 mm, by feel): "definitely improvements in focus hunting with it on".
- X (user, later the same day): the forced shot can't be repeated now, On either. So it comes and goes, and "only with the row On" above is not established: it may just not have come up with Off.
  Fits a matter of timing (the wiped result, NONE; I). Not to be described as a feature.

### The comparison on L16g (om-emu, 2026-12-29)

The 40 cases of the L16e comparison (seeds 7, 11, 23; END=1), rerun on the release build: the same result, 37 of 40 faster. Table: docs/TECHNICAL.md, "Reduce AF Hunting".
User: f/1.7 seems to struggle most. ?: whether S-AF measures at the set aperture or wide open.

### On om-emu v2026.12.28.2 (2026-12-29)

`build/om-emu-pmf` is now upstream 9aa22f3d plus our focus positions and the two local switches (branch `e118-positions-pmf-v28.2`; before: `e118-positions-pmf`, c1278e36). Image: L17a (focus code as L16g).
- X: the 40 cases again: every travel the same as on the old version, 37 of 40 faster. `QUICK=1`: only "slow lens, quick press, On" waits. `lensreview.mjs` keys and lever on the 20 mm: 5/5 each.
- X: a real quick full press (S1 and S2 together, `--camapp 3`, row Off and On): the lens is sent nothing. The session lists S-AFRESULT and S-TAKEPIC, so the emulator gives the AF result itself
  on this body; `--af native` is refused on the bodies before the OM-1 (its docs, 4.4.25). So the open questions about the button (the forced shot, the timing of the wiped result) still need the camera.
