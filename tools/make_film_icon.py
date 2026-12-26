#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Film mode's icon (our own drawing): a 35 mm cassette with its film, 50 x 38, white with a black outline, in the palette entries the
other picture mode icons use. Writes cc_profiles/ext/film_icon.rle: the bitmap word and the RLE type 3 data (notes/30), and film_sym.rle: the same
drawing smaller, as a symbol in a text ("@A07D@"): 44 x 32 in four shades, type 1 (notes/59). --show prints them."""
import struct
import sys
from pathlib import Path

W, H, SS = 50, 38, 12
OX, OY = 5, 2                                   # the drawing is 40 x 34, its straight edges on whole pixels
WHITE, LIGHT, DARK, BLACK, SHADE = 4, 5, 6, 16, 18


def rrect(x, y, x0, y0, x1, y1, r):
    if not (x0 <= x < x1 and y0 <= y < y1):
        return False
    dx, dy = max(x0 + r - x, x - (x1 - r), 0), max(y0 + r - y, y - (y1 - r), 0)
    return dx * dx + dy * dy <= r * r


def ink(x, y):
    can = (rrect(x, y, 4, 0, 11, 34, 1.5) or rrect(x, y, 0, 3, 15, 31, 3)) and not rrect(x, y, 3, 7, 5, 27, .8)
    if can:
        return True
    if not (17 <= x < 40 and 5 <= y < 29):
        return False
    if y > 18 and x > 29 and ((40 - x) / 11) ** 2 + ((29 - y) / 11) ** 2 < 1:   # the leader: a quarter circle cut out of the corner
        return False
    return not any(a <= x < a + 3 and b <= y < b + 3 for a, b in [(19, 7), (24, 7), (29, 7), (34, 7), (19, 24), (24, 24)])


def pixels():
    cov = [[sum(ink(x + (i + .5) / SS - OX, y + (j + .5) / SS - OY) for i in range(SS) for j in range(SS)) / SS ** 2
            for x in range(W)] for y in range(H)]
    lvl = [[round(3 * c) for c in r] for r in cov]
    at = lambda x, y: lvl[y][x] if 0 <= x < W and 0 <= y < H else 0
    out = []
    for y in range(H):
        for x in range(W):
            v = lvl[y][x]
            side = max(at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1))
            corner = max(at(x + a, y + b) for a in (-1, 1) for b in (-1, 1))
            out.append(WHITE if v == 3 else LIGHT if v == 2 else DARK if v == 1 else BLACK if side else SHADE if corner else 0)
    return out


# the symbol: 34 x 26, in the middle, its straight edges on whole pixels as well
SW, SH = 44, 32


def sym_ink(x, y):
    can = (rrect(x, y, 3, 0, 9, 26, 1.2) or rrect(x, y, 0, 2, 12, 24, 2.5)) and not rrect(x, y, 2, 6, 4, 20, .8)
    if can:
        return True
    if not (14 <= x < 34 and 4 <= y < 22):
        return False
    if y > 14 and x > 25 and ((34 - x) / 9) ** 2 + ((22 - y) / 8) ** 2 < 1:
        return False
    return not any(a <= x < a + 2 and b <= y < b + 2 for a, b in [(16, 6), (20, 6), (24, 6), (28, 6), (16, 18), (20, 18)])


def symbol():
    return [round(3 * sum(sym_ink(x + (i + .5) / SS - 5, y + (j + .5) / SS - 3) for i in range(SS) for j in range(SS)) / SS ** 2)
            for y in range(SH) for x in range(SW)]


def rle1(px):
    n = []
    for y in range(SH):
        row, x = px[y * SW:y * SW + SW], 0
        while x < SW:
            k = 1
            while k < 4 and x + k < SW and row[x + k] == row[x]:
                k += 1
            n.append(row[x] << 2 | k - 1)
            x += k
    n += [0] * (-len(n) % 8)
    return struct.pack("<I", 1 << 24 | SW - 1 << 12 | SH - 1) + bytes(a | b << 4 for a, b in zip(n[::2], n[1::2]))


def rle(px):
    codes = []
    for y in range(H):
        row, x = px[y * W:y * W + W], 0
        while x < W:
            n = 1
            while n < 4 and x + n < W and row[x + n] == row[x]:
                n += 1
            codes.append(row[x] << 2 | n - 1)
            x += n
    codes += [0] * (-len(codes) % 6)
    words = [sum(c << 10 * k for k, c in enumerate(codes[i:i + 6])) for i in range(0, len(codes), 6)]
    return struct.pack("<I", 3 << 24 | W - 1 << 12 | H - 1) + b"".join(struct.pack("<Q", w) for w in words)


if __name__ == "__main__":
    p = pixels()
    if "--show" in sys.argv:
        for y in range(H):
            print("".join({0: ".", WHITE: "#", LIGHT: "+", DARK: "-", BLACK: "o", SHADE: ":"}[c] for c in p[y * W:y * W + W]))
    b = rle(p)
    f = Path(__file__).resolve().parents[1] / "cc_profiles/ext/film_icon.rle"
    f.write_bytes(b)
    q = symbol()
    if "--show" in sys.argv:
        for y in range(SH):
            print("".join(".-+#"[c] for c in q[y * SW:y * SW + SW]))
    s = f.with_name("film_sym.rle")
    s.write_bytes(rle1(q))
    print(f"{f.name}: {len(b)} B, {s.name}: {len(rle1(q))} B")
