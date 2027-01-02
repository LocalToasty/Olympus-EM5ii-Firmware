#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""make_ext.py — build the feature block (distance bar + Preset MF) and the image that loads it (notes/31).

Starts from the L6n recipe: the distance bar's code and data leave the image (their seven help texts come back, but for
the first, which holds the loader and the stubs) and go into one E11X block with Preset MF. The image gets the loader,
the stubs, eleven hook jumps, the panel and constructor slots, the AF group's member row and the HLS exit jump.

  python -I cc_profiles/ext/make_ext.py            # build/ext/: image.bin (with the block in the flash tail), L8a.json
                                                   # and ram/: the RAM-test slices + commands.txt
The RAM test can't put the block in flash, so its loader reads the block from the blank section gap at RAM_SRC instead:
the same code but for the address of one call. Never flashes; build/ is gitignored."""
import copy
import hashlib
import json
import os
import re
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CC = ROOT / "cc_profiles"
sys.path.insert(0, str(CC))
import make_wb_unlock as l6j   # noqa: E402
import build_hud_dof as hud    # noqa: E402
MN = Path(os.environ.get("MN10300_BIN", r"C:\msys64\opt\mn10300\bin"))
OUT, OBJ = ROOT / "build/ext", CC / "build/ext"
LOOKS = 0         # 0: no film looks at all: the look engine, its hooks and what only it needed are Olympus's own bytes again (without_looks)
LOOKS_UI = 0      # needs LOOKS; 1: the list of looks with its settings and editor, extra packs, My Looks and Film; 0: looks on the Color Creator wheel only
assert LOOKS or not LOOKS_UI
BASE_STEP, STEP = "L6n", "L16v"
VERSION = "1.3.0-maru18"  # shown in Custom Features > Firmware; em5ii_patch.py follows once this passed on the camera
FLASH_BASE, EXT_FLASH, EXT_SIZE = 0x40300020, 0x41418000, 16384
EXT2_FLASH, EXT2_SIZE = 0x41420000, 32768      # the second block (block2.s): not 0x4141c000, Olympus has data at 0x4141d800
RAM_SRC2 = 0x60400000                          # blank gap too: om-emu only
RAM_SRC, RAM_COPY = 0x603F9000, 0x603FD000     # blank gap, not boot-loaded: RAM tests only
STATE = 0xA1C18AF4
S1A, S1B = 0x603B9C69, 0x603B9CD8              # sec1 help texts (110 B each, notes/28)
S1_KEEP, S1_OFF, S1_LEN = b"api\n\0", 7, 110
S3A, S3B = hud.CAVE7_RO, hud.CAVE5_RO         # exposure compensation in M (notes/63): two of the bar's old help texts, sec3
S3C = hud.CAVE6_RO                             # Minimum Shutter Speed's stub (notes/66): another, sec3
S0, S0_LEN = 0x601D6C54, 0x3AC                 # Hybrid Digital TC (notes/71): the free end of the lens driver's section, where the film looks' engine was; needs LOOKS = 0
assert not LOOKS, "Hybrid Digital TC (notes/71) has the film looks' place and their word 0xa1c18afc"
ARROW_POST, HUD_JMP = 0x60644A00, 0x60D94AF0
HASH, PANEL_SLOT, PANEL_SLOT2, MEMBERS, MEMBERS2, HLS_EXIT, SHOT_TRY = 0x60DF49C8, 0x60DF5D88, 0x60DF5D50, 0x60346726, 0x60346E74, 0x603F8158, 0x6064A5D8
# load order of the sections (notes/23), as in flash_ladder.py
load_index = lambda a: next(n for n, hi in enumerate((0x601D7000, 0x603F8800, 0x6068F800, 0x60A5F800, 0x60FE2800), 1) if a < hi)
sha = lambda b: hashlib.sha256(b).hexdigest()
jmp = lambda at, to: b"\xdc" + struct.pack("<i", to - at)

FW = dict(
    IMG_SET=0x60CD8FCA, EVENT_FILTER=0x60CEC1D1, GetGScreen=0x60BDC5F1, GPanel_GetChild=0x60BB9838, CreateInstance=0x60BDC608,
    GPanel_AddChild=0x60BB9761, GControl_OnCreate=0x60BBB0C3, GetEffFocalHalfMm=0x60175C01, LensInfoGet=0x6014FF1B,
    PROP_GET=0x60076BC6, AvToF256=0x605D5D9D, TEXT_SETTER=0x60BF4071, SetVisible=0x60CD8F7C, SetText8013=0x60BEF5D0,
    SetHandle=0x60BF0827, SCHEAP_PHYALLOC=0x60023452, SCHEAP_PHYFREE=0x60023491, EVF_RESUME=ARROW_POST,
    CI_TAIL=0x60BE0E5C, MALLOC=0x60BB537F, PANEL_INIT=0x60BEA748, CI_EXIT=0x60BE0161, OBJ_SETID=0x60BB5365,
    OBJ_SETDESC=0x60BB95D7, SET_PALETTE=0x60CD9A9B, DRAWCTRL=0x60BCA3F8, DRAW_MODE=0x60BCA57A,
    PMF_FL=0xA1C18AFA, AF_START=0x60B939C5, AF_END=0x60B93C2C, AF_W=0x602A6050, SHOWPANEL=0x60CED92C,
    SET_STRID=0x60BF3968, STRIP_DESC=0x60E161B0, POST_CA=0x60CED7B6, LENS_INFO=0x6014FF1B, LENS_STAT=0x6014D7B2, LENS_ALLOC=0x6016CF69,
    LENS_POST=0x6016A696, LENS_FREE=0x6016D02C, LENS_NATIVE=0x6014D6A3, LENS_ACT=0x6014E751, LENS_POLL=0x60174071, PV_BACK=0x60148F82, PROP_READ=0x60076BC6, PROP_WRITE=0x60076C9D, GETTER_W=0x602D6BC4,
    INFO_STOCK=0x60CB7DDD, IDX_BACK=0x60CD8FA6, IDX_OUT=0x60CD8FC7, LV_SHOW=0x60C53A73, LV_HIDE=0x60C53A94,
    OSD_NEXT=0x605F6440, LOCK_BACK=0x6047D4FA, JUDGE_MF=0x6047E22C, JUDGE_NOT=0x6047E23C, MFS_BACK=0x6076F667,
    IS_MFS=0x6076F047, GET_BACK=0x602D6BD2, SET_BACK=0x602D6C35, BAR_BACK=0x60C7DF27, AFM_BACK=0x60CDDB28,
    MENU_CONT=0x60C8D56F, STACK_YES=0x60413AF9, STACK_NO=0x60413AFC, REC_OTHER=0x60555890, REC_DONE=0x605558AC, REC_1740=0x60555885,
    REC_7200=0x6055588B, TIMER_START=0x60CEDBB0,
    POST_EVT=0x60CED764, MODE_OBJ=0x60707036, GUI_SET=0x60744FD7, GMALLOC=0x60960A58, SUBITEMS_CONT=0x60C6CF6D, SUBITEMS_RET=0x60C6D08A,
    ACT_BACK=0x60C6882C, ACT_STOCK=0x60F4DF94, FIND_BACK=0x603F830A, FILEIF_FOPEN=0x6058C531, FILEIF_FREAD=0x6058C6C3, FILEIF_FSIZE=0x6058CE3B, FILEIF_FCLOSE=0x6058C53A, FILEIF_FWRITE=0x6058C5B7,
    SYM_BACK=0x60BB0ACB, TIMER_STOP=0x60CEDBD7, HALF_BACK=0x60CA0E46, RING_BACK=0x607AFF49, HALF_SET=0x60CA0E92, FILEIF_REMOVE=0x6058C8FA,
    TELE_W=0x602A60F9, MINSS_BACK=0x605B46DF, MINSS_DONE=0x605B46FB, FRAME_BACK=0x60CA3FFC)
# constants used as immediates: known to the assembler, so no relocation
CONST = dict(LOOKS=LOOKS, LOOKS_UI=LOOKS_UI, CF_FIRST=2287, CF_HALF=2317, CF_TELE=2318, CF_SS=2308, CF_HYB=2366, CF_SW=2290, PK_ROW=30000, PAGE_ST=0x1F, PAGE_KEY=0x21, PAGE_ROWS=0x20, PAGE_NO=0x10, CF_ICON=4402, EXT_BLOCK=1, PMF_ID=4400, STR_LABEL=3300, STR_CELL=3301, FLAG_ID=2001, FLAG_IX=4, PROP_DESC=0xE224, PROP_IX=3)
ALIAS = dict(BSS_PACK_PTR="hud_ptr", RENDER="render", COLOUR="colour", POS_OF="pos_of", CREATE_W="create_hud_widget",
             SET_VIS_ALL="set_vis_all", HUD_ITEMS="hud_items", HUD_HOOK="hud_hook", PREMF_HOOK="premf_hook",
             GOTO="premf_goto", BUILD="premf_build")
IMG_FW = dict(STATE=STATE, PROP_READ=0x60076BC6, GETTER_W=0x602D6BC4, EVENT_FILTER=0x60CEC1D1, ARROW_POST=ARROW_POST, IMG_BACK=0x60BC57A9, IMG_ID=0x60BC57AD, OSD_NEXT=0x605F6440,
              IDX_BACK=0x60CD8FA6, IDX_OUT=0x60CD8FC7, LV_BACK=0x60C53A71, BAR_BACK=0x60C7DF27, HLS_NEXT=SHOT_TRY, GET_BACK=0x602D6BD2,
              SET_BACK=0x602D6C35, LOCK_BACK=0x6047D4FA, JUDGE_MF=0x6047E22C, JUDGE_NOT=0x6047E23C, IS_MFS=0x6076F047,
              MFS_BACK=0x6076F667, SCHEAP_PHYALLOC=0x60023452, SCHEAP_PHYFREE=0x60023491, AFM_BACK=0x60CDDB28,
              MENU_CONT=0x60C8D56F, SUBITEMS_CONT=0x60C6CF6D, SUBSTYLE_CONT=0x60C8E0E6,
              SUBSTYLE_HIT=0x60C8E100, SUBSTYLE_TBL=0x60F6FE38, STACK_YES=0x60413AF9, STACK_NO=0x60413AFC, REC_BACK=0x6055587D,
              REC_1740=0x60555885, FIND_BACK=0x603F830A, ACT_BACK=0x60C6882C, SYM_BACK=0x60BB0ACB,
              COMP_READ=0x605DD98D, COMP_OUT=0x605DD9DC, EVNUM_BACK=0x606D3E94, EVNUM_VAL=0x606D3E9B, RING_BACK=0x607AFF49, IMG_GET=0x60BC57A3, HALF_BACK=0x60CA0E46, WANT_YES=0x60644B7C, WANT_NO=0x60644BA6,
              FRAME_CORNERS=0x607B6897, FRAME_AT=0x607B2204, TELE_ON=0x607B274E, MINSS_BACK=0x605B46DF, PAGE_BACK=0x60C8DBFB, SLOT_BACK=0x60C8DC3D, FRAME_BACK=0x60CA3FFC,
              PROP_WRITE=0x60076C9D, FOCAL_STEP=0x60175F8F, IS_ON=0x60B923F1)
# hook sites: address, stub, bytes expected there in L6n (the 5 a jmp replaces, no more)
SITES = [(0x60BB43DC, "t_gui", jmp(0x60BB43DC, HUD_JMP)), (0x60BC57A3, "t_img", "811da500c9"), (0x60BC57E0, "t_str", jmp(0x60BC57E0, 0x605F6440)),
         (0x60CD8FA0, "t_idx", "8292ba00c8"), (0x60C53A6C, "t_lvcode", "f04392a000"), (0x60C7DF22, "t_bar", "9000040c1c"),
         (0x602D6BCD, "t_get", "820042041e"), (0x602D6C2E, "t_set", "f1e6820042"), (0x6047D4F0, "t_lock", "fca060cec1"),
         (0x6047E226, "t_judge", "f84406a9c9"), (0x6076F662, "t_mfs", "cde5f98010"), (HLS_EXIT, "t_hls", jmp(HLS_EXIT, SHOT_TRY)),
         (0x60CDDB23, "t_afmenu", "5c08644610"),
         # 1.2 (notes/49): six bytes each, the jmp and one byte of padding, as no instruction ends after five
         (0x60C8D569, "t_menu", "fcc04cfbf660"), (0x60C8E0E0, "t_substyle", "fcd138fef660"), (0x60C6CF67, "t_subitems", "4304f1d02846"),
         (0x60413AF3, "t_stack", "71a1c8078001"), (0x60555877, "t_rec", "a006c80ca003"),
         # find_look's first instruction: which look pack (packs.s, notes/56)
         (0x603F8304, "t_find", "fca0fc8ac1a1"),
         (0x60BB09B4, "t_sym", "f3104610cc"),   # a symbol in a text: Film's icon (notes/59)
         (0x60C68827, "t_act", "9247144308"),   # the menu's action lookup (notes/56)
         (0x60CA0E41, "t_half", "5d0471a003"),   # live view's layout: Hide Info on Half-Press (notes/62)
         (0x60CA3FF6, "t_frame", "fa03d404a001"),   # the green Magnify frame: the same (notes/62)
         (0x605DD988, "t_comp", "8100a1c951"), (0x606D3E8D, "t_evnum", "2cbc0bca04"),   # exposure compensation in M (notes/63)
         (0x607AFF44, "t_ring", "cfb0f8fef0"),   # the focus ring was turned: the distance bar as MF Assist (notes/49)
         (0x605B46DA, "t_minss", "f064821a19"),   # the slowest shutter speed Auto ISO holds (notes/66)
         (0x60C8DBF5, "t_page", "0800421cf1dc"), (0x60C8DC38, "t_slot", "5e54f82404"),   # a menu tab with more than 7 rows: in pages (notes/49)
         (0x607B21FF, "t_frame_at", "cd4f050004")]   # the Magnify frame at any tele-converter factor (notes/65)
if not LOOKS:
    SITES = [x for x in SITES if x[1] not in ("t_find", "t_sym")]    # the engine's find_look; Film's icon
SITE_LEN = {a: (5 if isinstance(b, bytes) else len(b) // 2) for a, _, b in SITES}

for _a, _, _b in SITES:                        # nothing may return into the middle of a site: the jmp's bytes are there
    assert SITE_LEN[_a] in (5, 6), hex(_a)
    for _t in (*FW.values(), *IMG_FW.values()):
        assert not _a < _t < _a + SITE_LEN[_a], f"{_t:#x} is inside the hook site {_a:#x}"
BUTTON = 0x60B9B4B5                            # the tele-converter button: call IS_ON,[d2,a2],24 (7 B), sent to t_button (notes/71)
SPREAD = (0x607B1334, 0x607B2234)              # the two calls of the Magnify frames' corners, sent to t_spread (notes/65)
call_spread = lambda at: lambda s: b"\xdd" + struct.pack("<i", s["t_spread"] - at) + b"\xc0\x0c"    # call t_spread,[d2,d3],12
FOCAL = 0x60240CD7                             # the shot record's read of the IBIS focal length, when the lens gives none (notes/72)
# Custom Features (notes/49): stock bytes the menu needs changed, as (address, stock, ours or a function of the stubs' symbols)
MENU_EDITS = [
    (0x60C6BCCB, "04", "05"), (0x60C6BCD0, "90", "a2"),   # Custom Menu hidden: 5 tabs from 0x60f51ca2 (was 4 from 0x60f51c90)
    (0x60C6BCDB, "05", "06"), (0x60C6BCE0, "98", "ac"),   # Custom Menu shown: 6 tabs from 0x60f51cac (was 5 from 0x60f51c98)
    (0x60F53BD8, struct.pack("<II", 0x30000, 0x60F53BA2), lambda s: struct.pack("<II", (8 + LOOKS + LOOKS_UI) << 16, s["cf_ids"])),  # tab 4's row ids: ours (were 3: 0x8ef-0x8f1)
    # the tab icon list (15 equal copies, 0x144 B apart; entry 5 / 11 / 17 = tab 4's normal / current / dim image, 31 /
    # 37 / 25): our images, CF_ICON (bright, both) and CF_ICON+1 (dim)
    *[(0x60E41E34 + 0x144 * k + 16 * e + 12, struct.pack("<I", old), struct.pack("<I", new))
      for k in range(15) for e, old, new in ((5, 31, 4402), (11, 37, 4402), (17, 25, 4403))],
    (0x60644B6F, "fca53c555f61fac1c035a4c92c", lambda s: jmp(0x60644B6F, s["t_want"]) + b"\xcb" * 8),   # the UP arrow's test (l6l_arrow.S want): Film's picture too
    (0x60F51CA8, "04000500", "05000400"),                 # ... {0, 1, 2, 5, 4} (was {0, 1, 2, 4, 5}): Custom Features last
    (0x60F51CB4, "04000500", "05000400"),                 # ... {0, 1, 2, 3, 5, 4} (was {0, 1, 2, 3, 4, 5}): the same
    (0x60C8DB51, "04", "09"), (0x60C8DDF2, "04", "09"),   # tab 4's rows by the generic code, as tabs 0-2 and 5, not the Accessory Port's
    # tab 4's handler lists (record 0x60f51098): pickers (A) = cf_style, B = the status rows (type 0)
    (0x60F510A8, bytes(8), lambda s: struct.pack("<II", s["cf_style"], 7)),
    (0x60F510B0, struct.pack("<II", 0x60F4DF4C, 3), lambda s: struct.pack("<II", s["cf_none"], 1 + LOOKS + LOOKS_UI)),
    (0x60F5028C, struct.pack("<II", 0, 0x46), struct.pack("<II", 3, 2290)),   # the page Extra Look Packs (record 0x60f50e38, state 0x0e1f, unused in stock): its picker row
    (FOCAL, b"\xdd" + struct.pack("<i", 0x60076BC6 - FOCAL) + b"\xc0\x0c", lambda s: b"\xdd" + struct.pack("<i", s["t_focal"] - FOCAL) + b"\x00\x04"),   # call t_focal,[],4 (notes/72), not the menu's
    # the Magnify frames at any tele-converter factor (notes/65), not the menu's
    (SPREAD[0], "9988cd6155f034", call_spread(SPREAD[0])),
    (SPREAD[1] - 2, "88f1dd99cd6146f034", lambda s: b"\xf1\xdd" + call_spread(SPREAD[1])(s)),
    (0x607B1507, "1cf2d0f26c", "8001cbcbcb"), (0x607B1518, "c8", "ca"),   # the overview box: the corners hold the factor, so as without the converter
    # actions (C) stay the Accessory Port's in the record: the block puts its own in their place (ext_act)
]
REC_AT = 0x60E161B8
# what the film looks put into the L6n image (address, length); without them these are Olympus's own bytes, but for what without_looks() puts there
AVM, HLS_CALL, OSD_NEXT, SHOT_NEXT = 0x605F62EB, 0x603F8128, 0x605F6440, 0x6064A62A
LOOK_SPANS = [
    (0x601D6C54, 0x3AC), (HLS_CALL, 0x6D8), (0x60A5F3B0, 0x450), (0x60FE2200, 0x600), (0x61123EA0, 0x160), (0x6068F790, 0x70),   # the engine, in the sections' free ends
    (AVM, 0x605F6660 - AVM), (0x603B9E7C, 115), (0x60644EA0, 77),       # its entry stubs, ap_post and the playback name; nr_get_stub; the wheel's Quit hint (L6m)
    # its hooks (docs/TECHNICAL.md, hook map 2 to 18); hook 1, the half-press task's, stays: Screenshot and the block's loader follow it
    (0x6062CBE0, 4), (0x604DF2B6, 9), (0x604E3A5D, 6), (0x604E3BD6, 7), (0x604E0304, 5), (0x604DE05F, 5), (0x604E036D, 5), (0x60537DE4, 7),
    (0x60C77556, 6), (0x60BD9C4D, 3), (0x604AE733, 8), (0x604AD605, 8), (0x604E35D3, 8), (0x604D2406, 8), (0x604A9FF7, 9), (0x604AD9B7, 8),
    (0x6023FB30, 7), (0x604AB138, 8), (0x60520B34, 8), (0x60BB09B4, 5),   # the last: Film's icon, a hook of the block's
    # white balance in Color Creator (L6j, L6n): stock's wheel tints by the white balance, from Auto; only the engine took that away
    *[(a, 2) for a in (0x60372E8C, 0x60372EC8, 0x60372EDC, 0x60372EA0, 0x60372EB4)]]
TOUCH = 0x606E80EF                             # getTouchAction: call GETTER_W,[],4 (7 B), sent to t_touch
FTAF = 0x6047C960                              # the focus task's read of Full-time AF: call PROP_READ,[d2,d3],12 (7 B), sent to t_ftaf
ZOOM = 0x6014C75A                              # the lens task after each lens status: call FOCAL_STEP,[],4 (7 B), sent to t_zoom (notes/71)
# the lens command for the aperture only (0x60148f1f), "focus as it is": P-MF gives it the lens's position (land.s). This code is in sec1 and may run
# before anything of ours is loaded, so the test of STATE is in it too, where it logged a kind of request that doesn't exist (it still gives that one's packet back)
PV_EDITS = [(0x60148F79, "fcccffff0000f87302", "80fff87302cc8000cb"),       # mov 0xffff,d0 / movhu d0,(2,a3), shorter; bra 0x60148ffe
            # mov (STATE),a1 / cmp 2,a1 / bhi +5 / bra 0x60148f82 / add 25,a1 / jmp (a1): the block's header + 25
            (0x60148FFE, "80014204f0604208fccc06200014dda2b1edfff02c", "fca1" + struct.pack("<I", STATE).hex() + "b502c505cc7aff2119f0f5cbcbcbcb"),
            (0x60148FB9, "ca45", "ca5a")]               # that other kind of request: to 0x60149013, which gives the packet back
assert all(len(a) == len(b) for _, a, b in PV_EDITS)


def without_looks(r):
    """the L6n recipe without the film looks: nothing in LOOK_SPANS, and what the kept parts reached through the engine"""
    r = copy.deepcopy(r)
    inside = lambda a, n: [s for s in LOOK_SPANS if a < s[0] + s[1] and a + n > s[0]]
    keep = []
    for e in r["edits"]:
        a, n = int(e["addr"], 16), len(e["new"]) // 2
        hit = inside(a, n)
        assert all(s <= a and a + n <= s + m for s, m in hit), e["addr"]
        if not hit:
            keep.append(e)
    r["penf_copies"] = []
    assert not any(inside(int(c["to"], 16), c["len"]) for c in r["stock_copies"])
    call = lambda at, to, regs, size: b"\xdd" + struct.pack("<i", to - at) + bytes((regs, size))
    new = [(HLS_CALL, call(HLS_CALL, 0x602D4211, 0xF0, 0x54) + b"\xca" + bytes((HLS_EXIT - HLS_CALL - 7,))),   # the call hook 1 replaced (Wait_Event), bra HLS_EXIT
           (HLS_EXIT, jmp(HLS_EXIT, SHOT_TRY)), (SHOT_NEXT, jmp(SHOT_NEXT, 0x606CD4AF)),                # ... Screenshot, then back (was ap_post)
           (AVM, b"avm\n\0"), (OSD_NEXT, b"\x82" + call(OSD_NEXT + 1, 0x60BC57F7, 0, 0) + jmp(OSD_NEXT + 8, 0x60BC57E6))]   # GetString's first two instructions, which hook 9 replaced
    r["edits"] = keep + [{"addr": hex(a), "new": b.hex()} for a, b in new]
    return r


def run(*a):
    subprocess.run([str(x) for x in a], check=True)


def asm(src, name, arch=False, **syms):
    o = OBJ / f"{name}.o"
    text = ("\t.am33_2\n" if arch else "") + src.read_text(encoding="utf8")
    s = OBJ / f"{name}.s"
    s.write_text(text, encoding="utf8", newline="\n")
    run(MN / "mn10300-elf-as.exe", "-I", src.parent, "-I", CC, "-I", OBJ, *[f"--defsym={k}={v}" for k, v in syms.items()], s, "-o", o)
    return o


def symbols(elf):
    t = subprocess.check_output([str(MN / "mn10300-elf-nm.exe"), str(elf)], text=True)
    return {p[2]: int(p[0], 16) for p in map(str.split, t.splitlines()) if len(p) == 3}


def section(elf, name):
    b = OBJ / "sec.bin"
    b.unlink(missing_ok=True)
    run(MN / "mn10300-elf-objcopy.exe", "-O", "binary", "-j", name, elf, b)
    return b.read_bytes()


def link(objs, name, script, start, syms):
    """objs -> the packed blob and its symbols; .work starts after the packed blob, at the next 64 B"""
    work, elf, raw, blob, meta = start, OBJ / f"{name}.elf", OBJ / f"{name}.raw", OBJ / f"{name}.bin", OBJ / f"{name}.json"
    args = ["--size", EXT2_SIZE, "--magic", "E11Y"] if name == "block2" else []
    for _ in range(3):
        (OBJ / f"{name}.ld").write_text(script % work)
        run(MN / "mn10300-elf-ld.exe", "--emit-relocs", "-T", OBJ / f"{name}.ld", *[f"--defsym={k}={v:#x}" for k, v in syms.items()], *objs, "-o", elf)
        run(MN / "mn10300-elf-objcopy.exe", "-O", "binary", "-j", ".header", "-j", ".text", elf, raw)
        run(sys.executable, "-I", CC / "pack_flash_ext.py", "--elf", elf, "--bin", raw, "--out", blob, "--meta", meta, *args)
        used = json.loads(meta.read_text())["used_size"]
        work, was = (used + 63) & ~63, work
    assert work == was
    return blob.read_bytes(), symbols(elf), used


def check_calls():
    """a call or jmp to an .equ of a stock address gets no relocation and lands elsewhere in the camera: such names belong in FW"""
    src = {f.name: f.read_text(encoding="utf8") for d in ("ext", "premf") for f in (CC / d).glob("*.s") if f.name != "stubs.s"}
    equ = {n for t in src.values() for n in re.findall(r"\.equ\s+(\w+),\s*0x[4-9a-f]\w{7}\b", t, re.I)}
    hit = [(f, m[1]) for f, t in src.items() for m in re.finditer(r"^\s*(?:\w+:)?\s*(?:call|jmp)\s+(\w+)", t, re.M) if m[1] in equ or re.match(r"0x\w{8}$", m[1])]
    assert not hit, f"call or jmp to an .equ: {hit}"


def build_block2():
    check_calls()
    objs = [asm(CC / "ext" / f, "b2_" + f[:-2], CF_SW=CONST["CF_SW"], PK_ROW=CONST["PK_ROW"], LOOKS_UI=LOOKS_UI) for f in ("block2.s", *(("lookinfo.s", "packs.s", "packpage.s") if LOOKS_UI else ()))]
    script = ("SECTIONS {\n . = 0;\n .header : { *(.header) }\n .text : { *(.text) *(.rodata*) }\n"
              " .work %#x (NOLOAD) : { work2 = .; *(.work); . = ALIGN(4); work2_end = .; }\n}\n")
    size = 0
    for _ in range(2):
        blob, s, used = link(objs, "block2", script, 0x5000, {**FW, "work2_words": size // 4})
        size = s["work2_end"] - s["work2"]
    assert s["work2_end"] <= EXT2_SIZE and s["work2"] >= used and size >= 4    # b2_init clears at least one word
    at = s["land_ev"] - 2                      # premf_pv calls it there
    assert blob[at] == 0xCA and at + struct.unpack_from("<b", blob, at + 1)[0] == s["land_pv"]
    print(f"block 2: {used} B stored + {size} B at run time; {EXT2_SIZE - s['work2_end']} B left of {EXT2_SIZE}")
    return blob, s, used


def build_block(flash_op):
    objs = []
    (OBJ / "build_str.inc").write_text(f's_build:\t.asciz\t"{VERSION}"\n', encoding="utf8")
    icons = dict(ICON_SIZE=(CC / "premf/pmf_icon.rle").stat().st_size - 4, ICON2_SIZE=(CC / "premf/pmf_thin.rle").stat().st_size - 4,
                 FILM_SIZE=(CC / "ext/film_icon.rle").stat().st_size - 4)
    for src, arch in ((CC / "ext/block.s", 0), (CC / "ext/block2_load.s", 0), (CC / "hud_dof.s", 1), (CC / "premf/premf_af.s", 1), (CC / "premf/premf_screen.s", 0),
                      (CC / "premf/premf_state.s", 0), (CC / "premf/premf_panel.s", 0), (CC / "premf/premf_ctor.s", 0)):
        o = asm(src, src.stem, arch and ".am33_2" not in src.read_text(encoding="utf8"), **CONST, **icons)
        run(MN / "mn10300-elf-objcopy.exe", *[f"--redefine-sym={k}={v}" for k, v in ALIAS.items()], o)
        objs.append(o)
    script = ("SECTIONS {\n . = 0;\n .header : { *(.header) }\n .text : { *(.text) *(.text2) *(.rodata*) }\n"
              " .work %#x (NOLOAD) : { *(.work) }\n}\n")
    blob, s, used = link(objs, "block", script, 0x3C00, {**FW, "BML_FLASH_OP": flash_op})
    assert s["ext_entries"] == 32 and s["work_end"] <= EXT_SIZE and s["work"] >= used, (hex(s["work_end"]), used)
    print(f"block: {used} B stored + {s['work_end'] - s['work']} B of tables built at load; {EXT_SIZE - s['work_end']} B left of {EXT_SIZE}")
    return blob, s, used


def build_image_code(flash_op):
    """loader + stubs; flash_op = the read function the loader calls -> ({address: bytes}, symbols)"""
    o1 = asm(CC / "ext/stubs.s", "stubs", LOOKS=LOOKS, LOOKS_UI=LOOKS_UI)
    o2 = asm(CC / "flash_ext_loader.s", "loader", EXT_BLOCK=1)
    elf, s2 = OBJ / "image.elf", hud.CAVE3_TEXT
    at = {".text": HUD_JMP, ".s1a": S1A + S1_OFF, ".s1b": S1B + S1_OFF, ".s2": s2, ".s3a": S3A, ".s3b": S3B, ".s3c": S3C, ".s0": S0}
    run(MN / "mn10300-elf-ld.exe", f"-Ttext={HUD_JMP:#x}", "-e", "t_gui", *[f"--section-start={k}={v:#x}" for k, v in at.items() if k != ".text"],
        *[f"--defsym={k}={v:#x}" for k, v in IMG_FW.items()], f"--defsym=BML_FLASH_OP={flash_op:#x}", o1, o2, "-o", elf)
    s = symbols(elf)
    code = {v: section(elf, k) for k, v in at.items()}
    room = {HUD_JMP: hud.CAVE1_STR + hud.CAVE1_LEN - HUD_JMP, S1A + S1_OFF: S1_LEN - S1_OFF, S1B + S1_OFF: S1_LEN - S1_OFF,
            s2: hud.CAVE3_STR + hud.CAVE3_LEN - s2,
            S3A: hud.CAVE7_STR + hud.CAVE7_LEN - S3A, S3B: hud.CAVE5_STR + hud.CAVE5_LEN - S3B,
            S3C: hud.CAVE6_STR + hud.CAVE6_LEN - S3C, S0: S0_LEN}
    for a, b in code.items():
        assert len(b) <= room[a], f"{a:#x}: {len(b)} B in {room[a]}"
        print(f"  {a:#x}: {len(b)} of {room[a]} B")
    assert load_index(s["t_hls"]) <= 4, "the loader's trigger runs during start-up: not in sec4"
    assert not LOOKS or load_index(s["t_find"]) <= load_index(0x603F8304), "find_look's hook would run before its code is loaded"
    assert all(load_index(s[n]) <= load_index(a) for a, n, _ in SITES if n in ("t_comp", "t_evnum", "t_ring", "t_frame_at", "t_minss", "t_frame")) and load_index(s["t_spread"]) <= load_index(SPREAD[0]) and load_index(s["t_zoom"]) <= load_index(ZOOM) and load_index(s["t_button"]) <= load_index(BUTTON) and load_index(s["t_focal"]) <= load_index(FOCAL), "called before their code is loaded"
    assert s["t_gui"] == HUD_JMP and s["t_get"] >> 9 == (S1A + S1_OFF) >> 9
    return code, s


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    OBJ.mkdir(parents=True, exist_ok=True)
    r = json.loads((ROOT / "patch" / f"{BASE_STEP}.json").read_text())
    base = int(r["base"], 16)
    off = lambda a: a - base
    em5, pf = l6j.EM5II.read_bytes(), l6j.PENF.read_bytes()
    assert sha(em5) == r["inputs"]["em5ii"]["sha256"] and sha(pf) == r["inputs"]["penf"]["sha256"], "not the official files"
    oem = l6j.repack.parse(em5)[0]
    stock, penf = oem.payload, l6j.repack.parse(pf)[0].payload
    old = l6j.build(r, oem, penf)
    assert sha(old) == r["patched_main_sha256"], f"{BASE_STEP} recipe does not rebuild"
    if not LOOKS:
        assert old[off(SHOT_NEXT):off(SHOT_NEXT) + 5] == jmp(SHOT_NEXT, 0x605F63D0) and stock[off(HLS_CALL):off(HLS_CALL) + 0x6D8] == b"\xff" * 0x6D8
        assert stock[off(0x606CD4A8):off(0x606CD4AF)] == b"\xdd" + struct.pack("<i", 0x602D4211 - 0x606CD4A8) + b"\xf0\x54"      # hook 1's
        assert stock[off(0x60BC57E0):off(0x60BC57E6)].hex() == "82cd16000000"                                                  # hook 9's
        r = without_looks(r)
        old = l6j.build(r, oem, penf)

    blob2, bs2, used2 = build_block2()
    ram_blob, _, _ = build_block(RAM_COPY)               # the RAM test's: its call of the flash read differs, and so its CRC
    blob, bs, used = build_block(0x60073BD2)
    diff = [i for i in range(EXT_SIZE) if blob[i] != ram_blob[i]]
    assert 0 < len(diff) <= 4 + 2 * 4 and len({i & ~3 for i in diff if i >= 16}) <= 6, diff

    # the bar's seven help texts: our bytes out, the stock text back; the first and third keep their prefix and get our code
    caves = [(getattr(hud, f"CAVE{i}_STR"), getattr(hud, f"CAVE{i}_LEN")) for i in range(1, 8)]

    def image(flash_op):
        r2 = copy.deepcopy(r)
        r2["step"], keep = STEP, []
        for e in r2["edits"]:
            a, n = int(e["addr"], 16), len(e["new"]) // 2
            hit = [c for c in caves if a < c[0] + c[1] and a + n > c[0]]
            assert all(a >= c[0] and a + n <= c[0] + c[1] for c in hit), e["addr"]
            if not hit and a != HLS_EXIT and not (0x60BB43DC <= a < 0x60BB43E3) and a != 0x60BC57E0:
                keep.append(e)
        for c in r2["stock_copies"] + r2["penf_copies"]:
            a = int(c["to"], 16)
            assert all(a >= x + n or a + c["len"] <= x for x, n in caves + [(S1A, S1_LEN), (S1B, S1_LEN)]), c
        r2["edits"] = keep
        clean = l6j.build(r2, oem, penf)
        code, s = build_image_code(flash_op)
        new = []

        def put(a, b, want=None):
            b = bytes(b)
            assert want is None or old[off(a):off(a) + len(want)] == want, f"{a:#x}: {old[off(a):off(a) + 8].hex()}"
            new.append((a, b))
        put(hud.CAVE1_STR, hud.CAVE1_KEEP)
        put(hud.CAVE3_STR, hud.CAVE3_KEEP)
        put(hud.CAVE5_STR, hud.CAVE5_KEEP)
        put(hud.CAVE6_STR, hud.CAVE6_KEEP)
        put(hud.CAVE7_STR, hud.CAVE7_KEEP)
        for a in (S1A, S1B):
            assert stock[off(a):off(a) + S1_LEN].startswith(b"api dbglvl") and old[off(a):off(a) + S1_LEN] == stock[off(a):off(a) + S1_LEN]
            put(a, S1_KEEP)
        for a, b in code.items():
            put(a, b, b"\xff" * len(b) if a == S0 else None)
        for a, name, want in SITES:
            want = bytes.fromhex(want) if isinstance(want, str) else want
            put(a, jmp(a, s[name]) + (b"\xcb\xcb" if name == "t_gui" else b"\xcb" * (SITE_LEN[a] - 5)), want)
        for a, was, ours in MENU_EDITS:
            was = bytes.fromhex(was) if isinstance(was, str) else was
            ours = ours(s) if callable(ours) else bytes.fromhex(ours) if isinstance(ours, str) else ours
            put(a, ours, was)
        put(TOUCH + 1, struct.pack("<i", s["t_touch"] - TOUCH), struct.pack("<i", 0x602D6BC4 - TOUCH) + b"\0\4")
        put(FTAF + 1, struct.pack("<i", s["t_ftaf"] - FTAF), struct.pack("<i", 0x60076BC6 - FTAF))
        put(ZOOM, b"\xdd" + struct.pack("<i", s["t_zoom"] - ZOOM), b"\xdd" + struct.pack("<i", IMG_FW["FOCAL_STEP"] - ZOOM) + b"\0\4")
        put(BUTTON, b"\xdd" + struct.pack("<i", s["t_button"] - BUTTON), b"\xdd" + struct.pack("<i", IMG_FW["IS_ON"] - BUTTON) + b"\xa0\x18")
        for a, was, ours in PV_EDITS:
            put(a, bytes.fromhex(ours), bytes.fromhex(was))
        assert old[off(TOUCH)] == old[off(FTAF)] == 0xDD and load_index(s["t_ftaf"]) <= load_index(FTAF)
        slot = 0x60F0 & 511
        while struct.unpack_from("<I", stock, off(HASH + 8 * slot))[0]:
            slot = (slot + 1) & 511
        put(HASH + 8 * slot, struct.pack("<II", 0x60F0, s["t_ctor"]), bytes(4))
        put(PANEL_SLOT, struct.pack("<I", s["t_case"]), stock[off(PANEL_SLOT):off(PANEL_SLOT) + 4])
        assert stock[off(PANEL_SLOT2):off(PANEL_SLOT2) + 4] == stock[off(PANEL_SLOT2 - 4):off(PANEL_SLOT2)]    # 226, as 225: no panel of the camera's
        put(PANEL_SLOT2, struct.pack("<I", s["t_case"]), stock[off(PANEL_SLOT2):off(PANEL_SLOT2) + 4])
        put(MEMBERS, struct.pack("<HH", 2001, 2000), struct.pack("<H", 2000))
        put(MEMBERS2, struct.pack("<HH", 2002, 2000), struct.pack("<HH", 2000, 0))
        r2["edits"] += [{"addr": hex(a), "new": b.hex()} for a, b in new]
        img = bytearray(clean)
        taken = set()
        for a, b in new:
            span = set(range(a, a + len(b)))
            assert not span & taken, f"{a:#x} overlaps"
            taken |= span
            img[off(a):off(a) + len(b)] = b
        assert l6j.build(r2, oem, penf) == bytes(img)
        return r2, img, s

    # RAM test: the block in the gap, the loader's read replaced by a copy from there
    rc = asm(CC / "ext/ram_copy.s", "ram_copy", RAM_SRC=(RAM_SRC & 0x1FFFFFFF) | 0xA0000000, EXT_FLASH=EXT_FLASH, RAM_SRC2=(RAM_SRC2 & 0x1FFFFFFF) | 0xA0000000, EXT2_FLASH=EXT2_FLASH)
    run(MN / "mn10300-elf-ld.exe", f"-Ttext={RAM_COPY:#x}", "-e", "ram_copy", rc, "-o", OBJ / "ram_copy.elf")
    rcb = section(OBJ / "ram_copy.elf", ".text")
    _, ram, s = image(RAM_COPY)
    r2, img, s2 = image(0x60073BD2)
    n = sum(a != b for a, b in zip(ram, img))
    assert s == {**s2, "BML_FLASH_OP": RAM_COPY} and n <= 4, n
    diff = [i for i in range(len(ram)) if ram[i] != old[i]]
    print(f"image: {len(diff)} bytes differ from {BASE_STEP}")

    ramd = OUT / "ram"
    ramd.mkdir(exist_ok=True)
    for f in ramd.iterdir():
        f.unlink()
    gap = bytearray(b"\xff" * 0x4200)
    gap[:len(blob)] = ram_blob
    gap[RAM_COPY - RAM_SRC:RAM_COPY - RAM_SRC + len(rcb)] = rcb
    assert all(b == 0xFF for b in old[off(RAM_SRC):off(RAM_SRC) + len(gap)])
    # order: the block, the stubs and loader, then whatever jumps to them, the GUI filter's sector and the loader's trigger last
    secs = sorted({(base + i) & ~0x1FF for i in diff})
    code_secs = {(a + k) & ~0x1FF for a, ln in ((HUD_JMP, 981), (S1A, 224), (hud.CAVE3_TEXT, 301), (hud.CAVE5_STR, hud.CAVE5_LEN), (hud.CAVE6_STR, hud.CAVE6_LEN), (hud.CAVE7_STR, hud.CAVE7_LEN)) for k in range(0, ln, 1)}
    free = {(c + k) & ~0x1FF for c, ln in caves for k in range(ln)} - code_secs
    last = [HLS_EXIT & ~0x1FF]
    sites = [x for x in secs if x not in code_secs and x not in free and x not in last]
    assert len(secs) == len(set(secs))
    # t_gui takes the old bar's entry address, so its sector first: the flashed bar is then off before its other parts go
    first = HUD_JMP & ~0x1FF
    assert s["t_img"] <= first + 512
    order = [first] + [x for x in secs if x in code_secs and x != first] + sites + last
    cmds, files = [], []

    def out(a, b):
        name = "XC" + ab[len(files)] if len(files) < len(ab) else f"XD{len(files) - len(ab):02X}"   # XC*, then XD**
        (ramd / name).write_bytes(b)
        c = f"file memload {name} {(a & 0x1FFFFFFF) | 0xA0000000:x} {len(b)}"
        assert len(c) <= 30, c
        cmds.append(c)
        files.append({"name": name, "addr": hex(a), "len": len(b)})
    ab = "0123456789ABCDEFGHIJKLMNOPQRSTUV"
    pieces, o = [], 0
    end_blob = (used + 511) & ~511
    for ln in (5120,) * 4:
        if o < end_blob:
            m = min(5120, end_blob - o)
            pieces.append((o, m if m in (5120, 2048, 1024, 512) else None))
            o += 5120
    for o, m in pieces:
        left = min(5120, end_blob - o)
        for z in (5120, 2048, 1024, 512):
            while left >= z:
                out(RAM_SRC + o, gap[o:o + z])
                o, left = o + z, left - z
    out(RAM_COPY, gap[RAM_COPY - RAM_SRC:RAM_COPY - RAM_SRC + 512])
    for x in order:
        out(x, ram[off(x):off(x) + 512])
    if LOOKS:
        (ramd / "commands.txt").write_text("\n".join(cmds) + "\n", newline="\n")
        (OUT / "ram.json").write_text(json.dumps(files, indent=1))
        print(f"ram/: {len(files)} slices ({len(free & set(secs))} sectors of freed help text not needed)")
    else:      # the slices would leave the flashed engine's hooks live over a partly erased engine
        for f in (*ramd.iterdir(), OUT / "ram.json"):
            f.unlink(missing_ok=True)
        print("ram/: none; without the looks there is no RAM test (notes/69)")

    # om-emu cannot read the flash tail: a whole image to start it from, with the RAM test's block and copy routine
    emu = bytearray(ram)
    emu[off(RAM_SRC):off(RAM_SRC) + len(gap)] = gap
    assert all(b == 0xFF for b in old[off(RAM_SRC2):off(RAM_SRC2) + EXT2_SIZE]) and RAM_SRC2 >= RAM_SRC + len(gap) and RAM_SRC2 + EXT2_SIZE <= 0x60411000
    emu[off(RAM_SRC2):off(RAM_SRC2) + EXT2_SIZE] = blob2
    (OUT / "emu.bin").write_bytes(emu)

    # the flashable image: the block in the blank tail
    t = EXT_FLASH - FLASH_BASE
    assert all(b == 0xFF for b in img[t:t + EXT_SIZE]), "the flash tail is not blank"
    img[t:t + used] = blob[:used]
    t2 = EXT2_FLASH - FLASH_BASE
    assert all(b == 0xFF for b in img[t2:t2 + EXT2_SIZE]), "the second block's place is not blank"
    img[t2:t2 + used2] = blob2[:used2]
    # one 80-B widget record in the block equals the stock one at 0x60e161b8: the recipe copies it from the user's own file
    rec = bytes(oem.payload[REC_AT - base:REC_AT - base + 80])
    k = blob[:used].find(rec)
    assert k > 0 and blob[:used].count(rec) == 1, "the stock widget record"
    r2["stock_copies"].append({"to": hex(base + t + k), "from": hex(REC_AT), "len": 80, "what": "widget record in the feature block"})
    assert blob2.count(rec) == 0
    r2["edits"] += [{"addr": hex(base + t2), "new": blob2[:used2].hex()}, {"addr": hex(base + t), "new": blob[:k].hex()}, {"addr": hex(base + t + k + 80), "new": blob[k + 80:used].hex()}]
    r2["notes"] = (f"{STEP} = L6n with the distance bar moved into a feature block in the flash tail, together with Preset MF (P-MF), an AF mode "
                   "that keeps the lens at a saved distance. The image keeps a loader and guarded hooks; without a valid block they do "
                   "what the stock code did (notes/31, 45, 46). Against L6o: P-MF follows the Fn lever and is offered in both its positions, each with its own distance; the touch screen neither focuses nor, as a shutter, refocuses (notes/45 §33-35); one lens command at a time, none to a lens that is not ready (§36); the lens is moved to a position from its own table, as autofocus moves it (§37) for lenses that don't answer the distance command (§40); the Preset MF screen takes infinity from a half-press (§38) and shows the lens's focus as it is (§39). Against L6w: P-MF is also offered in the menu's AF Mode list (Custom Menu A), which showed a blank row (notes/45 §44). Against L6y: a lens moved by position whose own distance afterwards is more than 1/16 off the one set is moved again, with its table's nearest focus scaled by the difference (notes/45 §45). Against L7a: INFO on the Color Creator wheel shows and hides the selected look's settings (notes/51); only the feature block differs. Against L7b: a second block of up to 32 KiB, loaded by the first from flash 0x41420000, holds the look info panel (notes/46), where every setting of a look can be changed until power-off (notes/52, 53, 55). One new hook in the image, its code in the second block: on a look the Color Creator wheel is grey (notes/54). Against L11b: a list of looks in the wheel's place, changed looks saved on the card as My Looks, and the picture mode Film (notes/57, 58, 59); the grey wheel's hook is gone. Against L14e: after a move by distance P-MF gives the lens its own position back as autofocus's command, so that aperture preview keeps it there, sends the distance again after a zoom, and Full-time AF is off in P-MF (notes/45 §46); a look can be saved in My Looks without a change (notes/58).")
    update = l6j.repack.reconstruct([l6j.repack.replace_payload(oem, bytes(img))])
    assert l6j.repack.parse(update)[0].payload == bytes(img) == l6j.build(r2, oem, penf)
    if not LOOKS_UI:
        r2["notes"] = (f"{STEP}: with Hide Info on Half-Press (notes/62), Distance Bar as MF Assist (notes/49) and exposure compensation in M with Auto ISO (notes/63), the Digital Tele-converter's factor (notes/65), Minimum Shutter Speed (notes/66), "
                       + ("and without the list of looks, its editor, extra packs, My Looks and Film, which the text below still describes. " if LOOKS else
                          "and without the film looks: no look engine, LOOKS.BIN is not read, Color Creator is Olympus's. The text below still describes them. ")) + r2["notes"]
    r2["patched_main_sha256"], r2["update_sha256"] = sha(img), sha(update)
    (OUT / "image.bin").write_bytes(img)
    (OUT / f"{STEP}.json").write_text(json.dumps(r2, indent=1) + "\n")     # copied to patch/ once flashed and passed
    (OUT / "symbols.json").write_text(json.dumps({"block": {k: v for k, v in bs.items() if v < EXT_SIZE}, "block2": {k: v for k, v in bs2.items() if v < EXT2_SIZE}, "image": s2}, indent=1))
    print(f"image.bin sha256 {sha(img)[:16]} (the update file: preflash.py)")


if __name__ == "__main__":
    main()
