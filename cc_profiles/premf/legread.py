"""legread.py RECORD LOG... : the last sweep of a focus run, from the lens record (1536 bytes at a1c00600) and the position logs (a187edd8)."""
import struct, sys
r = open(sys.argv[1], 'rb').read()[0x40:]; S = lambda o: struct.unpack_from('<h', r, o)[0]; z = r[8]
inf, near, lo, hi, n = S(0x16), S(0x20), S(0x14), S(0x22), struct.unpack_from('<H', r, 0x28e + 16 * z)[0]
at = lambda u: inf + (near - inf) * min(1, .78 * n / (u - .22 * n))
print(r[0x248:0x268].split(b'\0')[0].decode('latin1').strip(), f'ends {lo}..{hi}, infinity {inf}, nearest {near} ({n} mm); at the read: position {S(0x26)}, {struct.unpack_from("<I", r, 12)[0]} mm; 3 m = {at(3000):.0f}, 0.45 m = {at(max(n, 450)):.0f}')
for f in sys.argv[2:]:
    e = [struct.unpack_from('<iI', open(f, 'rb').read(), 12 * i) for i in range(64)]
    k = max(i for i in range(64) if any(e[i])) + 1
    if k == 64:                                       # wrapped: the newest frame is where the steps break
        good = lambda i: abs(e[i][0]) < 40000
        cut = next(i for i in range(64) if not (good(i) and good((i + 1) % 64) and abs(e[(i + 1) % 64][0] - e[i][0]) < (hi - lo) / 20))
        e = e[cut + 1:] + e[:cut + 1]; total = 64 + cut + 1
    else: e = e[:k]; total = k
    p = [x[0] for x in e if abs(x[0]) < 40000]; d = sorted(b - a for a, b in zip(p, p[1:])); s = d[len(d) // 2]
    first = p[0] if total == k and k < 64 else p[-1] - s * (total - 1)
    print(f'{f}: {total} frames (if the log wrapped at most once), {s} pulses a frame, from about {first} to {p[-1]}; {abs(p[-1] - first) / (near - inf) * 100:.0f} % of infinity..nearest; logged from {p[0]}')
