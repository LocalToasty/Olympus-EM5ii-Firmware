"""retfcheck.py: does any path in our two blocks reach retf after a call or a mul/div? retf goes back by mdr, which those change (notes/58).
Routines that put mdr back themselves (mov ..,mdr) are followed no further. Run after make_ext.py."""
import os, re, subprocess, sys
from pathlib import Path
OD = os.environ.get("MN10300_BIN", "C:/msys64/opt/mn10300/bin") + "/mn10300-elf-objdump.exe"
OUT = Path(__file__).resolve().parents[1] / "build" / "ext"
bad = 0
for f in ("block.elf", "block2.elf"):
    ins = {}
    for l in subprocess.run([OD, "-d", str(OUT / f)], capture_output=True, text=True, errors="replace").stdout.splitlines():
        m = re.match(r"\s*([0-9a-f]+):\t[0-9a-f ]+\t(\S+)\s*(.*)", l)
        if m: ins[int(m[1], 16)] = (m[2], m[3])
    order = sorted(ins); nxt = dict(zip(order, order[1:])); hits = set()
    for a in order:
        if not re.match(r"calls?$|mulq?u?$|divu?$", ins[a][0]): continue
        seen, q = set(), [nxt.get(a)]
        while q:
            x = q.pop()
            if x not in ins or x in seen: continue
            seen.add(x); o, r = ins[x]
            if o == "retf": hits.add((a, x)); continue
            if o in ("ret", "rets", "rti") or (o == "mov" and r.endswith(",mdr")): continue
            t = re.match(r"([0-9a-f]+)", r) if re.match(r"(bra|jmp|b(eq|ne|gt|ge|le|lt|hi|cc|ls|cs|vc|vs|nc|ns))$", o) else None
            if t: q.append(int(t[1], 16))
            if o not in ("bra", "jmp"): q.append(nxt.get(x))
    print(f, len(order), "instructions:", " ".join(f"{a:x}->{b:x}" for a, b in sorted(hits)) or "none")
    odd = [f"{a:x}" for a in order if re.match(r"mov[bh]u$", ins[a][0]) and re.search(r",a[0-3]$|^a[0-3],", ins[a][1])]     # om-emu faults on these; Olympus's CPU not tried
    print("   bytes or halfwords to or from an address register:", " ".join(odd) or "none")
    bad += len(hits) + len(odd)
sys.exit(bad > 0)
