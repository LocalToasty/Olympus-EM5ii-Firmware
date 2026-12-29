# 58: My Looks, a changed look saved on the card (issue 7)

2026-12-27, branch `looks-list`, first build L13a (`1.3.0-save1`). **On the camera since L13b, released in 1.3.0-alpha.3 (L14e);** the sections below tell it build by build. Code: `cc_profiles/ext/save.s` (block 2), with small changes in `packs.s`,
`list.s`, `lookinfo.s`, `edit.s`, `grain.s`, `packpage.s`.

## What it does
- On the list of looks (notes/57) the settings have a last row **Save to My Looks**, white once the look showing differs from its own, else grey and out of the bar's reach.
  RIGHT or OK on it saves.
- The look with its changes becomes the next look of `E118MOD\MYLOOKS.BIN`, an ordinary look pack (version 4, up to 29 looks). The original goes back to its own values, the
  camera goes to the new look, a message says "Saved to My Looks / 03: Velvia v2" until the next key or dial.
- My Looks is **+3** on the rear dial. `LOOKS_P3.BIN` is not read any more (it was, in the 1.3 alphas). The first save switches Extra Look Packs on.
- `LOOKS.BIN` and the other packs are never written.
- Names: the look's with v2, or the first number My Looks has not yet; without the blank ("Portra 400v2") or with less of the name past 12 characters. Capitals do not make a
  name another one: the Control Panel refuses such a pair.
- Changing and deleting looks in My Looks, and the other extra packs: next build, below.

## The file, and what can go wrong
- **A save starts from the file on the card**, not from memory: another card may be in, or the file changed on a computer.
- **`MYLOOKS.BAK` is written first and read back, then `MYLOOKS.BIN`**, byte for byte the same. One of the two is good at any moment. At start-up the backup is read only if
  `MYLOOKS.BIN` is there but damaged; deleting `MYLOOKS.BIN` removes My Looks. If it was damaged, it is the one written first, from the backup. Both damaged: nothing is written.
- **The firmware's file open never shortens a file (X):** tried `w`, `wd`, `wb`, `wh`, `we`, `w+` in om-emu: 300 bytes over 700 leave 700. So the first file is removed before
  it is written (`fileif_remove`, `0x6058c8fa`, a0 = path). The second is always shorter than the new one and need not be: there is no moment without a good file.
- **Photos in work** (`0xa1c29170` not 0): "Not saved yet". If one begins while the card is being written, the new file waits in memory and goes in after it (`b2_ev`).
- The other messages: "Not saved / Check the card" (nothing readable or writable, or what was read back differs), "... / MYLOOKS.BIN is damaged", "... / No memory free",
  "My Looks is full / It holds 29 looks". The changes stay in every case.
- It runs in the menu's task. The firmware's file routines (`fopen 0x6058c531`, `fwrite 0x6058c5b7`, `fclose 0x6058c53a`) hand the work to its file task and wait.

## B&W looks
The look engine takes a B&W look's filter from record bytes 0..2 (weights such as 24, 94, 10). The Control Panel has hues there, allows -7..7 and refuses the whole file. So in the
file the three lie in 38..40, a colour look's saturations, free in a B&W look; `pk_mono` puts them back when a pack is read. Byte 46 = 2, as the Control Panel wants for mono.
**Limit:** the Control Panel opens the file, but has no tones or tints for B&W looks, so a file it exports again loses those.

## Checked (L13a, om-emu)
- `savepacks.mjs`: looks changed and saved with the keys; the file taken off the emulated card and compared byte for byte with one made separately in the test; opened by the Control
  Panel's own reader (`webapp/src/format.ts`); the look engine's stages for the saved look equal those of the changed original, colour, with extension, and three B&W.
- `savepacks2.mjs`: photo in work before and during a save, unwritable and unreadable card, `MYLOOKS.BIN` cut short, both cut short, a longer bad backup, a version 3 file,
  28 / 29 / 30 looks, names up to v11, the card out and in again.
- All 26 om-emu tests and the pre-flash checks pass (image `85b89bf2b93fa0eb`, update file `92e2026937eb366d`).
- Found by the test for a photo during a save: `retf` after a `call` crashes. `retf` goes back by the register that every call changes; a routine that calls another ends in `ret`,
  on every path. A scan of block 2's code finds no other place.
- **Not checked:** a locked card and a really full one (om-emu has neither), a power loss at the moment of writing (only the files it would leave).

**For the camera test:** a save and its time; turn off and on: still there, and does the camera come back to +3 and the look; a locked card; the file in the Control Panel.

## Update, Save as, Delete, and the other packs (2026-12-27, build L13b, `1.3.0-save2`; om-emu only)
- **Every pack's looks can be changed now**, on the list and on the wheel, until the camera is turned off. From -3..+2 the row saves to My Looks as from LOOKS.BIN.
- **In My Looks the row reads "Save"** and asks: "Velvia v2 has changed" / Update / Save as / Cancel. Update puts the changes into that look, under its name. Save as adds one
  ("Velvia v3": a number of ours at the end goes on, not "v2 v2") and the look itself goes back. LEFT, MENU, INFO and the dials mean no; a half-press closes the screen.
- **The bin** deletes the look showing: "Delete Velvia v2?" with Cancel first. "Delete" and the bin's sign (`@A051@`) are in the bottom line in My Looks only. The last look
  deleted: no file, "Empty +3".
- **A * behind a name** in the list: changed and not saved.
- Changes to other My Looks that are not saved yet stay through all of this, also when a delete moves them up.
- Update and Delete compare the look on the card with the one in memory first. If they differ (another card, or the file changed on a computer): "Not saved / Another MYLOOKS.BIN".

How:
- **Two copies of the packs** (`ed_po` as loaded, `ed_pw` as they are to be), 15,744 B each on the camera's heap, made when a look of an extra pack first shows its place on the
  list or the wheel, kept until power-off. No memory for them: those looks can only be looked at, as before. `gr_idx` numbers all looks: 0..28 colour, 29..38 B&W, from 40 on
  32 a pack. `gr_apply` writes the packs as it does LOOKS.BIN's looks, only while no photo is in work.
- **A delete makes the file shorter**, so the second file has to be removed too before it is written. For that moment there is an empty `MYLOOKS.NEW`: `MYLOOKS.BIN` missing with it
  there = a delete was cut off, the backup counts (`pk_mine`). Without it a missing `MYLOOKS.BIN` still means "no My Looks".
- **The bin's code `0x9016`** is a 39th code of our copy of parent 2's table, ignored by all states but the list. Its release never comes. It reaches the menu task in this
  state: the stock table for it (`0x60dccfcc`) has GUI code `0x1000026` as event `0x27`.
- `retfcheck.py` looks through both blocks for `retf` after a call, `mulu` or `divu`.
- **Names too wide for the list** end in "..." and keep their * ("MONOCHROM...*"); 12 ordinary letters fit ("Kodachrome64*"). The question says "Kodachrome64 changed" when
  "has" does not fit. `ls_wid` adds up `ls_wids`, each letter's width in the UI font plus 3 px (the same in all languages; measured, the real gap is a little less). The name
  over the settings is not shortened: only one of a dozen Ws or so is cut there.
- Room: 888 B left in block 2. The two copies of LOOKS.BIN's looks (4,992 B in it) could move to the heap as the packs' have.

Checked: `savepacks3.mjs`: a look of pack -1 changed and saved; the question and every way to say no; Update; Save as with changes to two others waiting; Delete likewise, and
to the last one; another file on the card; a delete cut off; the files byte for byte, the Control Panel's reader, the look engine's stages.
All 27 emulator tests and the pre-flash checks pass on this image (`decc3160614f87c5`, update file `ab0436dd0c053c44`).
**For the camera test, besides the above:** the bin button on the list; a change on an extra pack in live view.

## On the camera: L13b (2026-12-27), and the message (build L13c, `1.3.0-save3`; om-emu only)
**L13b on the camera (U):** a look saved: "Velvia v2" at My Looks 01, the camera went there; `MYLOOKS.BIN` and `.BAK` are the same and right (v4, 144 B). Screenshots SHOT0139..0142.
**The user:** "the saved to mylooks popup doesn't go away - should either time out or ok to dismiss", and Save should be an OK press, not an arrow press.

om-emu does the same: there was no time-out; OK did take the message away, but was also OK on the list, which closes it. And the bar stayed on the grey row Save after a save, while
the next key started from the first row (`li_sel` was set to 0 without the bar being moved).

**Now:**
- The message goes by itself after 4 s. OK, MENU and INFO take it away and do nothing else; the arrows and the dials take it away and do what they always do; a half-press goes to live view.
- **Save is for OK**: with the bar on the row it reads "Save to My Looks [OK]" (`@A026@`), without the arrow; RIGHT does nothing there.
- After a save the bar is on the row above Save.

**The time-out is GUI timer 528** (`TIMER_START` 0x60cedbb0, `TIMER_STOP` 0x60cedbd7): the timers' switch `0x60be2345` (table `0x60df6208`, key = number - 499) stops it and sends event
`0x973f`, which `b2_ev` takes. No start of it was found in the GUI code (`0x60ba0000..0x60d20000`), and `0x973f` appears nowhere but where it is sent and in a table of event names.
Timer 500, the wheel's, will not do: it sends `0x972b`, and so does a half-press, word for word the same message.

All 27 emulator tests and the pre-flash checks pass on this image (`62295c0547aa430f`, update file `e8118d4dce7928c8`). 632 B left in block 2.

**L13b, half-press on the list (U, 2026-12-27):** no crash any more; the fix of L12c (notes/57) holds on the camera.

## On the camera: L13c (2026-12-27)
**The user: "works well"**, without details; the lens was not noted. What the card shows: screenshots SHOT0143..0148 of the list at B&W -4, Empty -3, Pack -2, Pack 0 and My Looks
(L13b's "Velvia v2", so it outlived the flash and the restart), its settings beside it. Then `MYLOOKS.BIN` and `.BAK` written again, alike, both CRCs right, the Control Panel's reader
takes it: still the one look, only its grain other (byte 24, 2 -> 1), all else byte for byte, as Update writes it. Not reported one by one: Save as, the bin, a locked card, saving from an
extra pack, P-MF, whether the camera comes back to the same look.

**On the camera, 2026-12-27 (user; taken as L13c, lens not stated):** Save as, saving an edited My Look again, the bin, and Preset MF work; the My Look is loaded again
after a power cycle. **Locked card:** the camera says it is write protected at power-on and does not enter shooting mode, so a save cannot be reached; our "could not save"
message is only a safety net there. (Taken as Olympus's own check: our code does not touch the card before the first half-press. Not compared with a stock camera.)
Still open: saving from an extra pack.

**Since L14b (notes/59):** My Looks is slot 2, there with Extra Look Packs off as well, and holds 32 looks. A save leaves the switch alone.

## L15d: a look saved as it is (issue 11, built 2026-12-29, not flashed)

- **Based on L15c**, branch my-looks-any, without the focus work of L16a to L16f (branch looks-list).
- The row Save works for every look outside My Looks, changed or not (`sv_ok`, save.s); in My Looks an unchanged look still has nothing to save.
- **Name** (`sv_name`): an unchanged look keeps its own, unless My Looks has one like it; then, and for every changed look, v2, v3 .. as before.
- Room: the second block is full (0 B left of 32768 at run time). `pk_name` and `pk_name2` went from 64 B to 40 and 48: they hold 12 characters of 2 bytes, six more for the icon, and an end.
- **Checks** (image bfca03f7127c58c0, update file fb4d7578e22a7ce2): preflash against L15c, savepacks 1 to 4 (4 is new: LOOKS.BIN, B&W and slot 2 looks as they are, names, files byte for byte, photo stages),
  listpacks 1 to 3, packsmenu, filmcheck, lensreview keys and lever: all pass in om-emu. Not on a camera yet.

## L15f: long names keep their number (issue 11, on the camera 2026-12-29: works, release 1.3.0)

- Kodachrome64 and Kodachrome25 both became "Kodachromev2", v3 .. when changed and saved. `sv_name` now takes letters from before the digits at a name's end: "Kodachro64v2", "Kodachro25v2".
- An asterisk instead of v2 (asked for in the issue) stays reserved for a change that isn't saved yet.
- Room: `own_buf` (32 B) is gone; its two users take `li_u16`, which only holds a text on its way to a label. 32 B left.
- savepacks4 has both Kodachromes, saved one after the other. Update file ab9714755d526c9d.
