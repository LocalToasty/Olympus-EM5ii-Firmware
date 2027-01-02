# 72. Focal length in Exif without a lens

Asked for by the user (2027-01-02): with no lens connected, Exif should hold the focal length set for IBIS. **State:** L16v, on L16u (built first as L16r, on L16o), checked in om-emu and by the pre-flash checks; not on a camera yet.

## What the firmware does (D = read in the code, X = run in om-emu)

- The IBIS focal length is setting 263 (`MODE_ANTI_SHAKE_FOCAL_LENGTH`), property `0x9132`, in tenths of a mm. Its 38 choices, 8 to 1000 mm, are all whole mm. D, X
- A new shot's record is a copy of a template (`0x60535578`, called at `0x6023f9e5`), with Exif FocalLength, a fraction at + 2388 (tag table at `0x60646330`), at 0/10. D
- `0x60240a76` fills the record later. At `0x60240cb7` it calls `0x60164e29` for the lens's values: whole mm over 1. It and its helper `0x60165ce8` are the only ones to write a lens's value to + 2388 (`0x60164f06`, `0x601651c0`, `0x60165daa`); the template and `0x60b331d2` write 0/10. With no valid lens record (`0x6014ff1b` gives 0) it returns early and the field stays 0. D, X
- `0x60240cbe` then fills + 19252, the stabilizer's focal length in tenths of a mm: 10 times + 2388, or the IBIS setting if that is 0. So stock has the value at hand, but Exif stays 0/10. D, X

## The change

The call of the property read at `0x60240cd7`, reached only when the lens gave 0, goes to `t_focal` (`stubs.s`). It makes the same read and also stores it at + 2388, as whole mm over 1.
Not as tenths over 10: a second pass over the same record would take the field for a lens's and give the stabilizer ten times the value.

- It is in sec1, as its caller, and needs no block, so it works from power-on.
- Its place, the free end of the first sec1 help text (`.s1a`), is also where the `pre-capture` branch has `t_black`. Together they don't fit; whichever is merged second can use the unused text at `0x603b9b5a` (106 B, notes/28).

## Tests

- `lensexif.mjs`: the lens's own focal length whatever the setting; without a lens 8, 50, 135 and 1000 mm, twice on one record. L16o fails it with 0/10.
- om-emu writes its photos' Exif itself (25 mm, whatever the lens), so its JPEGs say nothing here.

## To try on the camera

1. A manual lens or none, IBIS at 50 mm: JPEG and RAW say 50 mm. Change it to 135 mm: the next photo says 135, and the stabilizer follows. (If a record were filled twice without a fresh template, with the setting changed in between, both would keep the old value. Not seen in the code, but not every caller was traced.)
2. A lens with contacts: its own focal length, as before.
3. Bursts, bracketing and High Res Shot without a lens: they fill the record through other callers of `0x60240a76`.

Not touched: FocalLengthIn35mmFormat and the lens's name and aperture.
