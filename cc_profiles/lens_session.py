#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""lens_session.py — the lens driver's own data on the camera, step by step, to hold against om-emu's simulated lens (notes/45 §49).

  python -I cc_profiles/lens_session.py run              # on the camera's Wi-Fi: it says what to do, then press Enter
  python -I cc_profiles/lens_session.py show DIR [DIR2]  # the dumps of the camera (and of the emulator beside them)

Reads memory (`file memdump` to new files R00.. and S00.. on the card) and moves the focus with the shell's own `lens focus 3`.
Nothing else is written and nothing is flashed. One connection per power-on.
"""
import argparse
import socket
import struct
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "cc_profiles"))
import ushell as u  # noqa: E402

RECORD, STATE = ("R", 0xA1C00600, 1536), ("S", 0x6182D000, 4096)
# (what the user does, the focus command or None, dump the driver's state too)
STEPS = [
    ("Set plain MF (not P-MF) and zoom to 14 mm. Leave the focus ring alone from here on.", None, True),
    ("Nothing to do: the lens goes to 1 m.", "3e8", False),
    ("Nothing to do: the lens goes to 3 m.", "bb8", False),
    ("Zoom to 42 mm.", None, False),
    ("Nothing to do: the lens goes to 1 m.", "3e8", False),
    ("Zoom back to 14 mm. Switch to S-AF, focus on something about 1 m away with a half-press, let go.", None, False),
    ("Switch back to plain MF.", None, False),
    ("Nothing to do: the lens goes to infinity.", "ffffffff", False),
    ("Aperture preview ON (press once). Watch whether the focus jumps.", None, True),
    ("Aperture preview OFF (press again).", None, True),
    ("Take the lens off, put it on again and wait for the picture (the 14-42 has no lock).", None, True),
    ("Take one picture and wait until live view is back.", None, True),
]

# `run --preview`: does aperture preview move the focus, in plain MF (stock's packet) and in P-MF (L15c's)? Dumps V00..
_AF = ("Switch to S-AF, half-press on something far away (5 m or more), let go.", None, False)
_ON, _OFF = ("Aperture preview ON. Type stayed or moved, then Enter.", None, False), ("Aperture preview OFF.", None, False)
_PMF = ("Switch to P-MF (preset about 1 m) and press aperture preview ON straight away. Type stayed or moved.", None, False)
PREVIEW = [
    ("Preset MF set to about 1 m. Now plain MF (not P-MF). Leave the focus ring alone from here on.", None, False),
    _AF, ("Switch back to plain MF.", None, False), ("Nothing to do: the lens goes to 1 m.", "3e8", False), _ON, _OFF,
    _AF, _PMF, _OFF, _AF, _PMF, _OFF,
]


def run(a):
    steps, rec = (PREVIEW, ("V", *RECORD[1:])) if a.preview else (STEPS, RECORD)
    print("Lens: the one whose focus moved (the Panasonic 20mm)." if a.preview else "Lens: the Panasonic 14-42.", end=" ")
    print("Camera on, Wi-Fi on, dev card in, PC on the camera's Wi-Fi.")
    end = time.time() + 300
    while True:                                   # a connect that fails does not use up the camera's one session
        try:
            s = socket.create_connection((a.host, a.port), timeout=5)
            break
        except OSError:
            if time.time() > end:
                raise SystemExit(f"no camera at {a.host}: is the PC on its Wi-Fi?")
            time.sleep(3)
    a.log.parent.mkdir(exist_ok=True)
    bad = 0
    with s, a.log.open("w", encoding="utf8") as log:
        s.setblocking(False)
        u.recv_idle(s, 3, 0.8, 6)
        s.sendall(b"\r\n")
        u.recv_idle(s, 3, 0.8, 6)
        for n, (what, focus, state) in enumerate(steps):
            print(f"\n[{n + 1}/{len(steps)}] {what}")
            if focus:
                log.write(u.send_cmd(s, f"lens focus 3 {focus}", 4.0, 0.8))
                time.sleep(1.5)
            else:
                note = input("    Done? Press Enter (or type what you saw, then Enter): ")
                log.write(f"note {n:02d} {note}\n")
            for part, adr, size in [rec] + ([STATE] if state else []):
                c, ok = f"file memdump {part}{n:02d} {adr:x} {size}", False
                assert len(c) <= 30, c
                for _ in range(12):
                    ok = "status = 0x0000" in u.send_cmd(s, c, 4.0, 0.5)
                    if ok:
                        break
                    time.sleep(0.5)
                bad += not ok
                log.write(f"{c} {'ok' if ok else 'FAILED'}\n")
                log.flush()
    print(f"\nDONE, {bad} dump(s) failed. Log: {a.log}. Turn the camera off and put the card in the PC.")


def fields(p):
    b = p.read_bytes()[0x40:]
    g = lambda f, o: struct.unpack_from(f, b, o)  # noqa: E731
    dist = g("<I", 12)[0]
    laf = g("<8h", 20)
    pos = g("<h", 38)[0]
    part = (pos - laf[1]) / (laf[6] - laf[1]) if laf[6] != laf[1] else 0
    return (f"status {g('<H', 4)[0]:04x} zoom {b[8]:2d} dist {'inf' if dist == 0xFFFFFFFF else dist:>6} F {2 ** (g('<H', 16)[0] / 512):4.1f} "
            f"position {pos:6d} ({part:5.0%} of inf..near) table {laf}")


def show(a):
    for n, (what, focus, _) in enumerate(PREVIEW if a.preview else STEPS):
        print(f"{n:02d} {what}")
        for d in a.dirs:
            p = d / f"{'V' if a.preview else 'R'}{n:02d}"
            print(f"   {d.name[:10]:10} {fields(p) if p.exists() else '-'}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="what", required=True)
    r = sub.add_parser("run")
    r.add_argument("--host", default="192.168.0.10")
    r.add_argument("--port", type=int, default=23)
    r.add_argument("--log", type=Path, default=None)
    r.add_argument("--preview", action="store_true", help="the short session about aperture preview")
    w = sub.add_parser("show")
    w.add_argument("--preview", action="store_true")
    w.add_argument("dirs", type=Path, nargs="+")
    a = ap.parse_args()
    if a.what == "run" and not a.log:
        a.log = ROOT / f"build/lens_session{'_preview' if a.preview else ''}.log"
    run(a) if a.what == "run" else show(a)


if __name__ == "__main__":
    main()
