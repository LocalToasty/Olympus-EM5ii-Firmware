#!/usr/bin/env python3
"""focus_session.py 45|20 [--host H] [--pause S] : reads the last autofocus run from the camera, memory reads only (file memdump to the card).

One connection per power-on. Round 1 at once: the focus run made before Wi-Fi was turned on. Then a pause to half-press again, and
round 2: if the camera focuses with Wi-Fi on, that run is newer. Decode the 8192-byte files with sweepread.py. Notes: notes/61.
"""
import argparse, os, subprocess, sys, time

ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument('lens', choices=['45', '20'])
ap.add_argument('--host', default='192.168.0.10')
ap.add_argument('--port', default='23')
ap.add_argument('--pause', type=float, default=25)
ap.add_argument('--on-demand', metavar='DIR', help='keep the connection open: a capture for each file DIR/go, end with DIR/stop (or after 25 minutes); files H00.. ')
ap.add_argument('--log', action='store_true', help='with a test build that keeps a focus log (focus.s): the heap that holds it, 8 files H0..H7 (with --on-demand I0.., J0.. for the next ones); decode with aflog.py')
ap.add_argument('--names', default='HIJKLMN', help='with --log: the letters of the captures, in order')
a = ap.parse_args()
p = 'G' + a.lens[0]                                   # files G40.. or G20..
if a.on_demand: p = 'H' if a.lens == '20' else 'J'
FOCUS = [('7d866200', 8192),                          # the focus work area, as the camera's own code addresses it (cached)
         ('bd866200', 8192),                          # the same memory, uncached
         ('7d882200', 4608),                          # the focus task's state: starts with deadbeef when it is intact
         ('a187edd8', 1400)]                          # lens position per frame, times
ONCE = [('a187fa80', 64),                             # the pointers to those areas
        ('a1c00600', 1536), ('a1c02200', 256), ('a1c08b00', 256)]   # the lens record
n = 0
def cmds(rows):
    global n
    for addr, size in rows:
        c = f'file memdump {p}{n:0{3 - len(p)}X} {addr} {size}'; n += 1
        assert len(c) <= 30, c
        yield c

sh = subprocess.Popen([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ushell.py'),
                       '--host', a.host, '--port', a.port, '--interactive'], stdin=subprocess.PIPE, text=True)
if a.log:
    def pool(l):                                      # 43 slots of 16448 bytes from a140c540, six to a file
        for i in range(8):
            c = f'file memdump {l}{i} {0xa140c540 + i * 98688:x} {98688 if i < 7 else 16448}'
            assert len(c) <= 30, c
            sh.stdin.write(c + '\n')
        sh.stdin.flush()
    names = iter(a.names)
    if a.on_demand:                                   # H0..H7 for the first DIR/go, I0..I7 for the second, ..
        go, stop, t0 = os.path.join(a.on_demand, 'go'), os.path.join(a.on_demand, 'stop'), time.time()
        while sh.poll() is None and not os.path.exists(stop) and time.time() - t0 < 2400:
            if os.path.exists(go):
                l = next(names, None)
                if l is None: break
                os.remove(go); print(f'[capture {l}]', flush=True); pool(l)
            time.sleep(0.2)
    else: pool(next(names))
    sh.stdin.write('quit\n'); sh.stdin.close()
    sys.exit(sh.wait())
def send(rows):
    for c in cmds(rows):
        sh.stdin.write(c + '\n')
    sh.stdin.flush()
if a.on_demand:
    send(ONCE)
    go, stop, t0 = os.path.join(a.on_demand, 'go'), os.path.join(a.on_demand, 'stop'), time.time()
    while sh.poll() is None and not os.path.exists(stop) and time.time() - t0 < 1500 and n < 250:
        if os.path.exists(go):
            os.remove(go); print(f'[capture from {p}{n:02X}]', flush=True); send(FOCUS)
        time.sleep(0.2)
else:
    send(FOCUS + ONCE)
    time.sleep(a.pause)
    send(FOCUS)
sh.stdin.write('quit\n'); sh.stdin.close()
sys.exit(sh.wait())
