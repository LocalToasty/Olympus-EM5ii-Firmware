"""sweepread.py FILE... : the last S-AF run in a dump of the camera's focus work area (16384 bytes at the address in notes/61).

Per focus area: the 16 position/sharpness pairs kept around the peak for each of the four filters, and the last 8 frames.
"""
import struct, sys

def show(name):
    r = open(name, 'rb').read()
    H = lambda o: struct.unpack_from('<H', r, o)[0]
    I = lambda o: struct.unpack_from('<i', r, o)[0]
    U = lambda o: struct.unpack_from('<I', r, o)[0]
    n = H(0x26)
    print(f"{name}: phase {H(4):#x}, {n} areas, {H(0x30)} frames, limits {I(0x64)}..{I(0x68)}, start {I(0x2c)}, target {I(0x54)}, "
          f"speed {H(0x16)}, largest step {H(0x24)}, direction {H(0xa)}")
    if not 0 < n <= 12:
        print('  no focus run here'); return
    k = H(0x30)
    print('  last positions', [I(0x6dc + ((k - 1 - i) % 8) * 0x14) for i in range(7, -1, -1)])
    for a in range(n):
        b = 0x77c + a * 0x420
        if b + 0x420 > len(r): break
        print(f"  area {a}: cell {H(b + 4)}, state {H(b + 6):#x}")
        for f in range(4):
            first = [U(b + 8 + 4 * f)]
            head = H(b + 0xe0 + 0x8e + 2 * f)
            ring = [(I(b + 0xe0 + 0x98 + f * 0x80 + ((head + i) & 15) * 8), U(b + 0xe0 + 0x9c + f * 0x80 + ((head + i) & 15) * 8)) for i in range(16)]
            last = [U(b + 0x28 + f * 0x20 + ((k - 1 - i) % 8) * 4) for i in range(7, -1, -1)]
            print(f"    filter {f}: at the start {first[0]}, last 8 {last}")
            print('      around the peak', [x for x in ring if x[1]])

for f in sys.argv[1:]:
    show(f)
