/* SPDX-License-Identifier: Apache-2.0
 * stubs.s — what the flashed image keeps of the feature block's hooks (notes/31). STATE (0xa1c18af4) is 0 from
 * power-on, 2 once live view is up (t_gui), 1 when the loader found no block, else the block's cached address. Until it is an address, every hook does
 * what the stock code did. A stub sits in a section loaded no later than its hook's (notes/23): .s0 sec0, .s1 sec1, .s2 sec2,
 * .text sec4.
 */
	.am33_2
	.equ	CF_FIRST, 2287			/* Custom Features' first row (block.s, notes/49) */
	.equ	CF_HALF, 2317			/* its row Hide Info on Half-Press: 2293-2297 are Olympus's rows */
	.equ	CF_TELE, 2318			/* its row Digital Tele-converter: CF_HALF + 1, which t_substyle uses */
	.equ	CF_SS, 2308			/* its row Minimum Shutter Speed: no row or setting of Olympus's has the id */
	.equ	CF_HYB, 2366			/* its row Hybrid Digital TC: the same (2365 is Calibrate Lens's) */
	.equ	PAGE_ST, 0x1f			/* the page Extra Look Packs is GUI state 0x0e1f, which no stock menu opens */
	.macro	GO n				/* entry n of the block, or fall through with nothing changed */
	add	-8,sp
	mov	a0,(4,sp)
	mov	(STATE),a0
	cmp	2,a0
	bls	9f
	add	32+16*\n,a0
	jmp	(a0)
9:	mov	(4,sp),a0
	add	8,sp
	.endm

	.text
	.global	t_gui, t_img, t_str, t_idx, t_lvcode, t_bar, t_case, t_ctor, t_afmenu
	.global	t_menu, t_substyle, t_subitems, t_act, cf_style
t_gui:	GO	0				/* 0x60bb43dc, in the menu task's loop: its state machine exists here */
	add	-12,sp
	mov	d0,(4,sp)
	mov	a0,(8,sp)
	mov	(STATE),d0
	cmp	0,d0
	bne	1f
	mov	(0x615e9970),a0			/* not cleared at power-on (only .bss is), so read in this task only */
	movhu	(a0),d0
	cmp	0x0801,d0			/* GUI state 0x0108, big-endian: live view */
	bne	1f
	mov	2,d0
	mov	d0,(STATE)
1:	mov	(4,sp),d0
	mov	(8,sp),a0
	add	12,sp
	call	EVENT_FILTER,[d2,a2,a3],168
	jmp	ARROW_POST
t_img:	GO	1				/* 0x60bc57a3: the jmp covers the bne's first byte, so it is done here */
	mov	d0,d1
	exthu	d1
	cmp	0,d1
	bne	1f
	jmp	IMG_BACK
1:	jmp	IMG_ID
t_str:	GO	2				/* 0x60bc57e0: L6's hook */
	jmp	OSD_NEXT
t_idx:	GO	3				/* 0x60cd8fa0: the same with its beq */
	mov	d0,d2
	mov	a0,a2
	cmp	0,a2
	beq	1f
	jmp	IDX_BACK
1:	jmp	IDX_OUT
t_lvcode: GO	4				/* 0x60c53a6c: up to the beq, which a jmp leaves its flags */
	movbu	(a3),d0
	mov	a0,a2
	cmp	0,d0
	jmp	LV_BACK
t_bar:	GO	5				/* 0x60c7df22 */
	mov	0,a0
	clr	d1
	clr	d3
	exthu	d0
	jmp	BAR_BACK
t_case:	mov	(STATE),a0			/* reached only through the block's own GUI state */
	add	32+16*11,a0
	jmp	(a0)
t_ctor:	mov	(STATE),a0
	add	32+16*12,a0
	jmp	(a0)
t_afmenu: GO	14				/* 0x60cddb23: the menu's AF Mode record */
	mov	(8,sp),a0
	mov	d1,(a0)
	mov	d1,(16,sp)
	jmp	AFM_BACK

/* Custom Features (notes/49): the hidden Accessory Port tab (4) becomes ours. Its rows are settings CF_FIRST.. (2287-2292; only
   the stock menu's own Accessory Port rows use those ids) and CF_HALF. CF_FIRST..+3 and CF_HALF are Off/On pickers, +3 on a page of its own (PAGE_ST), CF_HYB too, CF_TELE one of ten, CF_SS of five; what a choice does is in the
   block (t_act), and kept in property 0x919[2], CF_SS and CF_HYB in [3] */
t_menu:	GO	15				/* 0x60c8d569, the main menu's builder: the tab descriptor */
	add	0x60f6fb4c,d0
	jmp	MENU_CONT
t_substyle:					/* 0x60c8e0e0: a picker row's style. Ours: 1, the stock Off/On style */
	mov	(8,sp),d0
	add	-CF_FIRST,d0
	cmp	4,d0
	bcs	2f
	cmp	CF_SS - CF_FIRST,d0
	beq	2f
	cmp	CF_HYB - CF_FIRST,d0
	beq	2f
	add	-(CF_HALF - CF_FIRST),d0
	cmp	1,d0
	bhi	1f
2:	mov	1,d0
	movhu	d0,(30,sp)
	mov	(8,sp),d0
	movhu	d0,(28,sp)
	jmp	SUBSTYLE_HIT
1:	add	SUBSTYLE_TBL,a1
	jmp	SUBSTYLE_CONT
t_subitems: GO	22				/* 0x60c6cf67: a page's rows or a picker's choices (ext_subitems) */
	mov	a0,(4,sp)
	mov	a0,d0
	add	70,d0
	jmp	SUBITEMS_CONT
t_act:	GO	21				/* 0x60c68827, a row's or a choice's action: our tab's list is in the second heap block (B_CF_ACTS) */
	mov	a0,a2
	mov	a1,(20,sp)
	mov	a0,(8,sp)
	jmp	ACT_BACK
	.global	t_half
t_half:	GO	23				/* 0x60ca0e41, live view's layout: Hide Info on Half-Press */
	mov	(4,sp),a1
	mov	(a1),d0
	cmp	3,d0
	jmp	HALF_BACK
	.balign	4
cf_style:					/* tab 4's list A, 12 B each (0x60c469b2 steps 12): (3 = a picker row, its id, 0) */
	.long	3, CF_FIRST, 0, 3, CF_FIRST+1, 0, 3, CF_FIRST+2, 0
	.long	3, CF_HALF, 0, 3, CF_TELE, 0, 3, CF_HYB, 0, 3, CF_SS, 0
	.global	cf_none
cf_none:					/* its list B: Extra Look Packs opens its page (type 1: state 14, PAGE_ST), the two status rows nothing (0) */
	.if	LOOKS_UI
	.long	1, CF_FIRST+3, 0, 14, PAGE_ST, 0
	.endif
	.if	LOOKS
	.long	0, CF_FIRST+4, 0, 15, 2, 0
	.endif
	.long	0, CF_FIRST+5, 0, 15, 2, 0

	.section .s1a, "ax"
	.global	t_get, t_set
t_get:	GO	6				/* 0x602d6bcd */
	mov	d0,d2
	clr	d0
	mov	d0,(4,sp)
	exthu	d2
	jmp	GET_BACK
	.if	LOOKS
	.global	t_sym
t_sym:	GO	18				/* 0x60bb09b4: a symbol in a text, up to the jmp whose first byte ours covers */
	mov	(d0,a0),d1
	mov	d1,(16,sp)
	jmp	SYM_BACK
	.endif
	.global	t_ftaf
t_ftaf:	mov	(STATE),a1			/* in place of the focus task's call of the property read for Full-time AF, 0x6047c960 (a1 is free there): */
	cmp	2,a1				/* the jump at +20 in the block's header, which keeps this short */
	bls	1f
	add	20,a1
	jmp	(a1)
1:	jmp	PROP_READ
	.global	t_focal
t_focal:				/* in place of the shot record's call of the property read for the IBIS focal length, 0x60240cd7, made only when the lens gives none: Exif gets it too (notes/72) */
	call	PROP_READ,[d2,d3],12		/* tenths of a mm, always whole mm */
	mov	(8,sp),a0			/* the caller's (4,sp), the record */
	add	2388,a0				/* Exif FocalLength, mm over 1 as with a lens: stock makes the stabiliser's tenths of it, should it come by again */
	mov	d0,a1
	clr	d1
	mov	d1,mdr
	mov	10,d1
	divu	d1,d0
	mov	d0,(a0)
	mov	1,d1
	mov	d1,(4,a0)
	mov	a1,d0				/* as read: the record's own copy for the stabiliser */
	ret	[],4
	.section .s1b, "ax"
	.global	t_want
/* the test of the UP arrow over the picture mode bar (l6l_arrow.S want, d0 = the slot's picture): is it the one 3440 has now, stock's or Film's? */
t_want:	mov	d0,d2
	mov	3440,d0
	call	IMG_GET,[],0
	cmp	a0,d2
	bne	1f
	jmp	WANT_YES
1:	jmp	WANT_NO
t_set:	GO	7				/* 0x602d6c2e */
	mov	d1,a2
	mov	d0,d2
	clr	d0
	mov	d0,(4,sp)
	exthu	d2
	jmp	SET_BACK
	.global	t_frame
t_frame: GO	26				/* 0x60ca3ff6, live view's green Magnify frame: Hide Info on Half-Press hides it too */
	mov	(1236,a3),d0
	cmp	1,d0
	jmp	FRAME_BACK

	.if	LOOKS
	.global	t_find
t_find:	GO	19				/* 0x603f8304, find_look: which pack (packs.s) */
	mov	(0xa1c18afc),a0
	jmp	FIND_BACK
	.endif

	.section .s2, "ax"
	.global	t_lock, t_judge, t_mfs, t_hls, t_touch, t_stack, t_rec
t_lock:	GO	8				/* 0x6047d4f0 */
	mov	(0xa1c1ce60),a0
	clr	d1
	movbu	d0,(5,a0)
	jmp	LOCK_BACK
t_judge: GO	9				/* 0x6047e226 */
	movbu	(6,a0),d1
	cmp	d2,d1
	beq	1f
	jmp	JUDGE_NOT
1:	jmp	JUDGE_MF
t_mfs:	GO	10				/* 0x6076f662 */
	call	IS_MFS,[d2],16
	jmp	MFS_BACK
/* hls_hook's exit, in the HLS event task. Its events start during start-up, when sec4 (the loader, the GUI) may not be in
   RAM yet: this part is in sec2, as the exit's old target was, reads nothing but the state word (.bss, cleared by c_start)
   and goes to sec4 only once t_gui has marked live view as up. So the loader cannot stop the camera from starting. */
t_hls:	add	-12,sp
	mov	d0,(8,sp)
	mov	(STATE),a0
	cmp	2,a0
	bcs	2f
	bne	1f
	clr	d0				/* ext_load runs from 0 only, and sets 1 at once */
	mov	d0,(STATE)
	call	ext_load,[],0
	mov	(STATE),a0
	cmp	2,a0
	bcs	2f
	mov	(8,sp),d0
1:	add	32+16*20,a0			/* the block's part of this event (ext_hls) */
	calls	(a0)
2:	mov	(8,sp),d0
	add	12,sp
	jmp	HLS_NEXT
t_touch: GO	13				/* in place of getTouchAction's call of the settings getter, 0x606e80ef */
	jmp	GETTER_W
/* 0x60413af3, fcs_check_focus_stacking_enable: the lens wasn't found in Olympus's list (Z) or was (NZ). The block may let any
   lens that offers focus bracketing stack (notes/49) */
t_stack: GO	16
	mov	(a1),d0
	cmp	d0,d1
	beq	1f
	mov	1,d0
	jmp	STACK_YES
1:	jmp	STACK_NO
/* 0x60555877: a movie's time limit by type (d0; a0 = where). The block may lift it for types 3, 4 and 6 (notes/49) */
t_rec:	GO	17
	cmp	6,d0
	beq	1f
	cmp	3,d0
	jmp	REC_BACK
1:	jmp	REC_1740

/* Hybrid Digital TC (notes/71): called in place of FOCAL_STEP at 0x6014c75a, in the lens task, after each lens status; goes on to it. With the option and the Digital
   Tele-converter on, the last third of the zoom range turns the converter's factor from 1x to its row's. Loaded with the lens driver, in the free end of its section.
   The factor never falls while zooming in, and only the ring moves it (notes/71):
   - switched on, it is the whole factor, held below the last third;
   - zooming out, it falls by the ring's way, at most twice as fast as the ring's own curve, until it meets that;
   - at power-on it is the curve's at once, so a camera switched on at the wide end starts at 1x. So this runs before the block is loaded too (STATE 0), but not if loading failed.
   ZHOLD (a .bss word, free without the film looks): 0 = no zoom since power-on, ZOFF = the converter was off or the option just set (cf_set), else bits 0-7 the factor written last (another one
   now: somebody set it anew), 8-15 the place, 16-30 the factor - 100 in 1/256, 31 held.
   It writes the property and not setting 33: no rules, no screen update */
	.section .s0, "ax"
	.global	t_zoom
	.equ	ZHOLD, 0xa1c18afc
	.equ	ZOFF, 0x100
t_zoom:	call	zoom,[d2,d3,a2,a3],40
	jmp	FOCAL_STEP
zoom:	call	option,[],4
	cmp	0,d0
	beq	9f
	mov	33729,d0			/* setting 34: the converter is on */
	clr	d1
	call	prop,[d2,d3],12
	cmp	1,d0
	bne	zoff
	call	row,[],4
	mov	d0,(4,sp)			/* (4,sp) = the factor - 100, in percent: 10 to 100 */
	mov	(0xa1c00608),a2			/* the lens record */
	cmp	0,a2
	beq	9f
	movbu	(614,a2),d3			/* how many zoom steps */
	add	-1,d3
	blt	9f				/* none: the lens has not told yet */
	beq	prime
	movbu	(8,a2),d2			/* d2 = the place: the step now, */
	mov	0,a3				/* a3 = play: one encoder value is trembling */
	mov	33116,a0			/* (34142,a2) would become a 24-bit form that om-emu does not know */
	add	a2,a0
	movbu	(1026,a0),d0			/* record + 34142: the lens has a fine encoder */
	cmp	0,d0
	beq	3f
	movbu	(a0),d1				/* its value at the first step */
	movbu	(d3,a0),d0			/* and at the last */
	sub	d1,d0
	mov	d0,a1				/* below 0: it counts down */
	cmp	0,d0
	bge	1f
	not	d0
	inc	d0
1:	cmp	8,d0				/* too coarse: by steps */
	blt	3f
	cmp	d3,d2
	blt	2f
	mov	d0,d2				/* the long end */
	bra	5f
2:	mov	d2,d3
	movbu	(18,a2),d2			/* or the encoder's way from the wide end */
	cmp	0,d2
	bne	4f
	cmp	0,d3
	beq	5f
	bra	9f				/* a short status, place not known: stay */
4:	sub	d1,d2
	cmp	0,a1
	bge	6f
	not	d2
	inc	d2
6:	cmp	0,d2
	bge	5f
	clr	d2
5:	mov	1,a3
	mov	d0,d3
	lsr	5,d0				/* a lens may stop a little short of its last value */
	sub	d0,d3
	cmp	d3,d2
	ble	1f
	mov	d3,d2
1:	add	-1,d3
3:	mov	d3,(20,sp)			/* d3 = the whole way */
	mov	33650,d0			/* setting 33: the factor now */
	clr	d1
	call	prop,[d2,d3],12
	mov	d0,a2				/* a2 = it */
	mov	(ZHOLD),d1
	cmp	0,d1
	beq	4f
	mov	d1,d0
	extbu	d0
	cmp	a2,d0
	bne	5f
	mov	d1,d0				/* as we left it */
	lsr	31,d0
	mov	d0,(12,sp)			/* (12,sp) = held */
	mov	d1,d0
	add	d0,d0
	lsr	17,d0
	mov	d1,a0				/* the row's factor may have got smaller */
	mov	(4,sp),d1
	asl	8,d1
	cmp	d1,d0
	ble	1f
	mov	d1,d0
1:	mov	a0,d1
	mov	d0,(8,sp)			/* (8,sp) = the factor - 100, in 1/256 */
	lsr	8,d1
	extbu	d1
	mov	d1,(16,sp)			/* (16,sp) = the place before */
	cmp	d1,d2
	ble	1f
	mov	a3,d0
	sub	d0,d2
1:	mov	0,a3				/* a3 = 1: go there at once */
	cmp	d3,d2
	ble	7f
	mov	d3,d2
	bra	7f
4:	clr	d0				/* power-on */
	mov	d0,(8,sp)
	mov	d0,(12,sp)
	mov	1,a3
	bra	6f
5:	clr	d1				/* set anew: the whole factor is held */
	mov	0,a3
	mov	(4,sp),d3
	mov	a2,d0
	add	-100,d0
	bge	1f
	clr	d0
1:	cmp	d3,d0
	blt	1f
	mov	d3,d0
	mov	1,d1
1:	asl	8,d0
	mov	d0,(8,sp)
	mov	d1,(12,sp)
	mov	(20,sp),d3
6:	cmp	d3,d2
	ble	1f
	mov	d3,d2
1:	mov	d2,(16,sp)
7:	mov	d2,d1				/* the ring's own: 3 x (factor - 100) x place, 0 to 1, less the first two thirds */
	call	part,[],4
	mov	(4,sp),d1
	asl	9,d1
	sub	d1,d0
	bge	1f
	clr	d0
1:	mov	d0,a1				/* a1 = it */
	mov	(12,sp),d1
	cmp	0,d1
	beq	2f
	mov	(4,sp),d1
	asl	8,d1
	mov	d1,(8,sp)
	cmp	0,d0
	beq	3f				/* held, still below the last third */
	clr	d1
	mov	d1,(12,sp)
2:	mov	(16,sp),d1
	sub	d2,d1
	ble	1f
	add	d1,d1				/* out: twice as fast at most */
	call	part,[],4
	mov	(8,sp),d1
	sub	d0,d1
	mov	d1,(8,sp)
1:	mov	(8,sp),d1
	mov	a1,d0
	cmp	d0,d1
	bge	3f
	mov	d0,(8,sp)
3:	mov	(8,sp),d3
	mov	d3,d1
	add	128,d1
	lsr	8,d1
	add	100,d1				/* d1 = the factor wanted */
	cmp	0,a3
	bne	4f
	cmp	100,a2
	blt	4f
	cmp	200,a2
	bgt	4f
	mov	a2,d0
	sub	d0,d1				/* half of the way, rounded away from 0 */
	ble	1f
	inc	d1
1:	asr	1,d1
	add	d0,d1
4:	asl	16,d3				/* keep it all */
	asl	8,d2
	or	d2,d3
	mov	(12,sp),d0
	asl	31,d0
	or	d0,d3
	or	d1,d3
	mov	d3,(ZHOLD)
zset:	cmp	a2,d1
	beq	9f
	mov	d1,a1
	mov	33650,d0
	clr	d1
	mov	0,a0
	call	PROP_WRITE,[d2],28
9:	ret	[d2,d3,a2,a3],40
zoff:	mov	ZOFF,d0				/* the converter is off */
	mov	d0,(ZHOLD)
	ret	[d2,d3,a2,a3],40
prime:	mov	33650,d0			/* the row's factor */
	clr	d1
	call	prop,[d2,d3],12
	mov	d0,a2
	clr	d0				/* a zoom after it starts as at power-on */
	mov	d0,(ZHOLD)
	mov	(4,sp),d1
	add	100,d1
	bra	zset
part:	mov	(8,sp),d0			/* (our caller's (4,sp): factor - 100) x 3 x d1 / d3, in 1/256 */
	asl	8,d0
	mulu	d1,d0
	mov	d0,d1
	add	d0,d0
	add	d1,d0
	clr	d1
	mov	d1,mdr
	divu	d3,d0
	ret	[],4
/* The converter's button (0x60b9b4b5, only it comes here), in place of its call of "is setting 34 on?": 1 = switch it off, else on. While the option has the picture
   nearer to 1x than to the row's factor, off would hardly show, or not at all: then on once more: Olympus's rule sets
   the whole factor anew, t_zoom holds it, and the converter stays on */
	.global	t_button
t_button: call	IS_ON,[d2,a2],24
	cmp	1,d0
	bne	9f
	call	option,[],4
	cmp	0,d0
	beq	8f
	call	row,[],4
	mov	d0,d2
	mov	33650,d0
	clr	d1
	call	prop,[d2,d3],12
	add	-100,d0
	add	d0,d0
	cmp	d2,d0
	bge	8f
	clr	d0
	bra	9f
8:	mov	1,d0
9:	ret	[d2,a2],24
option:	mov	(STATE),d0			/* d0 = not 0: the option is on. Not if the block failed to load */
	cmp	0,d0
	beq	1f
	cmp	2,d0
	bls	2f
1:	mov	0x9192,d0			/* element 3: 0x5300, the option in bit 3 (block.s, e3_get) */
	mov	3,d1
	call	prop,[d2,d3],12
	and	0xfff8,d0
	cmp	0x5308,d0			/* also until the camera has loaded its settings: ZHOLD stays 0 */
	beq	3f
2:	clr	d0
3:	ret	[],4
row:						/* d0 = the row's factor - 100, in percent */
	mov	0x9192,d0			/* element 2: its row's factor (block.s, tele_n) */
	mov	2,d1
	call	prop,[d2,d3],12
	mov	d0,d1
	lsr	12,d1
	lsr	8,d0
	and	15,d0
	beq	1f
	cmp	9,d0
	bhi	1f
	cmp	5,d1
	beq	2f
1:	mov	10,d0
2:	mov	d0,d1
	asl2	d0
	add	d1,d0
	add	d0,d0
	ret	[],4
prop:	mov	0,a0				/* d0 = property, d1 = element -> d0, u16 */
	call	PROP_READ,[d2,d3],12
	exthu	d0
	ret	[d2,d3],12

/* exposure compensation in M with Auto ISO (notes/63): no block needed */
	.section .s3a, "ax"
	.global	t_comp, t_evnum
t_comp:	cmp	0,d0				/* 0x605dd988, the metering's exposure compensation: 0 in M, unless ISO is Auto */
	beq	1f
	cmp	6,d1
	bne	2f
	mov	0x810a,d0			/* setting 6, ISO: 0 = Auto */
	mov	0,a0
	clr	d1
	call	PROP_READ,[d2,d3],12
	exth	d0
	cmp	0,d0
	bne	2f
	mov	0xea51,d0			/* setting 15210, movie: as stock */
	mov	0,a0
	clr	d1
	call	PROP_READ,[d2,d3],12
	extbu	d0
	cmp	0,d0
	bne	2f
1:	clr	d1				/* the stock code goes on with 0 in d1 */
	jmp	COMP_READ
2:	clr	d0
	jmp	COMP_OUT

	.global	t_spread, t_frame_at
/* The corners of the Magnify frame (called at 0x607b2234) and of the frame in the overview box (0x607b1334), 8 words at d1 in 1/200 of the picture, middle 100:
 * Olympus's, spread by the Digital Tele-converter's factor (notes/65). Also does the two moves before the call it replaces. */
t_spread:
	mov	a2,a1
	mov	d2,d0
	mov	d1,a3				/* the same already, or free */
	call	FRAME_CORNERS,[d2,d3,a2,a3],52
	mov	33,d0				/* the factor in percent; 100 with the converter off */
	call	GETTER_W,[],4
	mov	d0,d3
	mov	a3,a0
	mov	8,d2
	mov	100,d1
1:	mov	(a0),d0				/* (c - 100) * factor + 100, both edges rounded down, so that the frame keeps its size as it moves */
	mul	d3,d0				/* leaves the upper half in mdr for div */
	div	d1,d0
	add	d1,d0
	sub	d3,d0
	mov	d0,(a0)
	inc4	a0
	add	-1,d2
	bne	1b
	ret	[d2,d3],12

	.section .s3b, "ax"
t_evnum:					/* 0x606d3e8d, the EV number and bar in M. Auto ISO: compensation, plus the meter reading (relative to it) at an ISO limit */
	cmp	6,d2
	bne	1f
	mov	6,d0
	call	GETTER_W,[],4
	exth	d0
	cmp	0,d0
	bne	1f
	mov	2,d0
	call	GETTER_W,[],4
	exth	d0
	cmp	0,d0				/* no compensation: as stock */
	beq	1f
	mov	d0,d2				/* free: stock's next instruction overwrites it */
	mov	3004,d0
	call	GETTER_W,[],4
	exth	d0
	mov	d0,d1
	add	84,d1				/* under 1/3 EV (85) either way: on target, no flicker */
	cmp	168,d1
	bhi	2f
	clr	d0
2:	add	d2,d0
	jmp	EVNUM_VAL
1:	mov	3004,d0
	jmp	EVNUM_BACK
	.global	t_ring
t_ring:	GO	24				/* 0x607aff44, the focus ring was turned: the distance bar as MF Assist (notes/49) */
	movm	[d2,a2,a3],(sp)
	add	-16,sp
	jmp	RING_BACK
t_frame_at:	clr	d0				/* 0x607b21ff: Olympus's own frame for the converter only at 2x, which is all it can do; a3 = factor */
	cmp	200,a3
	bne	1f
	call	TELE_ON,[],4
1:	jmp	FRAME_AT

	.section .s3c, "ax"
	.global	cf_ids
	.balign	2
cf_ids:	.hword	CF_FIRST, CF_FIRST+1, CF_FIRST+2	/* tab 4's row ids (record 0x60f53bd8; notes/49) */
	.if	LOOKS
	.hword	CF_FIRST+4
	.endif
	.if	LOOKS_UI
	.hword	CF_FIRST+3
	.endif
	.hword	CF_HALF, CF_TELE, CF_HYB, CF_SS, CF_FIRST+5
	.global	t_minss
t_minss: GO	25				/* 0x605b46da, the slowest shutter speed Auto ISO holds: Minimum Shutter Speed (notes/66) */
	movhu	(a0),d1
	mov	d0,d2
	exth	d2
	exth	d1
	jmp	MINSS_BACK
	.global	t_page, t_slot
/* Olympus's drawer of a menu tab's rows with their values has 7 slots but no pages, so an 8th row overwrote the values of the first. (28,sp) = the row,
   (80,sp) = where to stop, (94,sp) = the row chosen. Up to 7 rows: as stock (notes/49) */
t_page:					/* 0x60c8dbf5, before the loop, a3 = how many rows: from the chosen row's page on, 7 at most */
	mov	a3,d0
	exthu	d0
	clr	d2
	movhu	(96,sp),d3			/* 0: the tab has the focus, not a row: the first page, as the scroll bar shows */
	cmp	0,d3
	beq	2f
	movhu	(94,sp),d1
	cmp	d0,d1				/* none chosen: the first page */
	bcc	2f
1:	mov	d2,d3
	add	7,d3
	cmp	d3,d1
	bcs	2f
	mov	d3,d2
	bra	1b
2:	mov	d2,(28,sp)
	mov	d2,d3
	add	7,d3
	cmp	d3,d0
	bls	3f
	mov	d3,d0
3:	jmp	PAGE_BACK
t_slot:	cmp	7,d2				/* 0x60c8dc38, in the loop: d2 = the row, from here on only its slot */
	bcs	1f
	add	-7,d2
	bra	t_slot
1:	mov	(84,sp),a2
	mov	(4,a0),a1
	jmp	SLOT_BACK
