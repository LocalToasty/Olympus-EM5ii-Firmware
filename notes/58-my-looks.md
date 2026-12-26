# 58: My Looks, a changed look saved on the card (issue 7)

2026-12-27, branch `looks-list`, build L13a (`1.3.0-save1`). om-emu only, not yet on the camera. Code: `cc_profiles/ext/save.s` (block 2), with small changes in `packs.s`,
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
- Not yet: changing a look in My Looks (Update / Save as), deleting one, saving from the extra packs.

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
