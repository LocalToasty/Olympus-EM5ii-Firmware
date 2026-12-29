"""aflog.py FILE [all] : the focus log of a test build (focus.s): every frame of the last sweeps. FILE = a dump that holds it anywhere."""
import struct, sys
b = open(sys.argv[1], 'rb').read(); o = b.find(b'AFLG')
assert o >= 0, 'no focus log in this file'
n, at = struct.unpack_from('<II', b, o + 4); N = 414
rows = []
for i in range(N):
    j = (at + i) % N; r = b[o + 64 + 32 * j:o + 96 + 32 * j]
    if len(r) == 32 and any(r): rows.append(struct.unpack('<IHHiIIIHHI', r))
print(f'{n} frames written, {len(rows)} here')
prev = None
for q, k, since, pos, f0, f1, f2, st, d, t in rows:
    if since == 0xfff0:
        print(f'{q:6} run-up frame {k:2}, lens {pos:6} {f0:9} {f1:9} {f2:9}  direction {d & 0xff}{"  OURS: go on this way" if d & 0x2000 else ""}'); prev = (q, since, t); continue
    if since == 0xfff1:
        print(f'{q:6} QUICK PRESS: lens {pos}, target {f1} ({f1 - pos:+}), {"waits until the lens has stopped" if k & 2 else "stock: does not wait"}'); prev = (q, since, t); continue
    if since == 0 and (prev is None or prev[1]): print('--- a sweep, direction', d & 0xff, '| Reduce AF Hunting', 'on' if d & 0x4000 else 'off (or a build before L16b)')
    dt = (t - prev[2]) & 0xffffffff if prev else 0
    print(f'{q:6} {since:4} pos {pos:6} {f0:9} {f1:9} {f2:9}  state {st & 255:#x} of {st >> 8} areas  {dt / 1000:7.2f} ms{"  OURS: turn round" if d & 0x8000 else ""}')
    prev = (q, since, t)
