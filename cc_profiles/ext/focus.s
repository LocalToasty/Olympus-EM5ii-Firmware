/* SPDX-License-Identifier: Apache-2.0
 * focus.s — in the second block: S-AF turns round when the sharpness falls (notes/61), and a log of the readings.
 *
 * af_frame stands for the camera's verdict on a frame of the focus sweep (0x60459827(a0 = the focus task's state),
 * [d2,d3,a2,a3],16), which it calls first. The camera's own test of a sweep that goes the wrong way needs a clear signal; far out of focus
 * a slow lens gives none, and the sweep runs to the end stop. Ours, for a focus area still undecided (state 0x20) after 8 frames: the
 * last four readings on average more than 1/16 below the first four = the wrong way (0x22), the camera's own state for it. On the camera the
 * wrong way costs 15 to 40 % in 8 frames, and noise on a blurred subject up to 6 % (notes/61; L16a had 1/32 and took noise for it).
 * What follows (turning round, finding the peak) is the camera's. With Custom Features > Reduce AF Hunting Off nothing is changed.
 */
	.equ	AR_N,		0x26			/* of the sweep's work area: how many focus areas */
	.equ	AR_K,		0x30			/* frames, */
	.equ	AR_SINCE,	0x32			/* and since the sweep began */
	.equ	AREA0,		0x77c			/* the first area; 0x420 each: */
	.equ	AREA_LEN,	0x420
	.equ	A_STATE,	6
	.equ	A_RING,		0x28			/* the last 8 readings, by frame; 0x20 per filter */
	.equ	AF_AREAS,	12
	.equ	CF_AF_BIT,	16
	.equ	LOG_AT,		3072			/* in the slot: the list's descriptors, then the log (written uncached; 64-B lines apart) */
	.equ	LOG_HEAD,	LOG_AT + 64
	.equ	LOG_N,		414
	.equ	SLOT_LEN,	16384
	.equ	LOG_WORDS,	(SLOT_LEN - LOG_AT) / 4

	.text
/* a0 = where the camera's first two instructions would have run */
af_stock:
	add	-368,sp				/* the six bytes the jmp at 0x60459827 replaced */
	mov	a0,(60,sp)
	jmp	AF_BACK

	.global	af_frame
af_frame:
	mov	mdr,d1				/* the three callers of t_af (stubs.s) */
	extbu	d1
	cmp	0x45,d1
	beq	af_run
	cmp	0x4b,d1
	beq	af_plan
	cmp	0x06,d1
	beq	af_rls
	add	-16,sp				/* (0) the callees' return slot: the frame we are given has none. (4) what it gave, (8) 0x8000 = turned here,
						   (12) the frame's step */
	mov	a0,a2
	mov	(12,a2),a0
	movhu	(6,a0),d0			/* the step this frame is judged by; the camera moves it on in the call */
	mov	d0,(12,sp)
	mov	a2,a0
	call	af_stock,[d2,d3,a2,a3],16
	mov	d0,(4,sp)
	clr	d0
	mov	d0,(8,sp)
	mov	(12,a2),a3			/* a3 = the sweep's work area */
	movhu	(4,a3),d0
	cmp	0x200,d0			/* in a sweep */
	bne	9f
	clr	d2				/* d2 = the area's number, a2 = it */
	mov	a3,a2
	add	AREA0,a2
1:	movhu	(AR_N,a3),d0
	cmp	d0,d2
	bcc	7f
	cmp	AF_AREAS,d2
	bcc	7f
	movhu	(AR_K,a3),d3
	and	7,d3				/* d3 = this frame's place in the ring */
	mov	d3,d0
	asl2	d0
	add	A_RING,d0
	mov	(d0,a2),d1
	lsr	2,d1
	mov	d2,d0
	asl2	d0
	mov	af_sum,a0
	add	d0,a0				/* a0 -> the first four's average */
	movhu	(AR_SINCE,a3),d0
	cmp	0,d0
	bne	2f
	mov	d1,(a0)
	cmp	0,d2				/* the row, as this sweep began: only for the log */
	bne	5f
	mov	0x9192,d0
	mov	2,d1
	mov	0,a0
	call	PROP_READ,[d2,d3],12
	clr	d1
	btst	CF_AF_BIT,d0
	beq	6f
	mov	0x4000,d1
6:	mov	d1,(af_row)
	bra	5f
2:	cmp	4,d0
	bcc	3f
	mov	(a0),d0
	add	d1,d0
	mov	d0,(a0)
	bra	5f
3:	cmp	7,d0
	bcs	5f
	movhu	(A_STATE,a2),d0
	cmp	0x20,d0
	bne	5f
	mov	(12,sp),d0
	cmp	0x240,d0			/* a frame of the sweep itself */
	bne	5f
	mov	4,d1
	mov	0,a1				/* a1 = the last four's */
4:	mov	d3,d0
	asl2	d0
	add	A_RING,d0
	mov	(d0,a2),d0
	lsr	2,d0
	add	d0,a1
	add	-1,d3
	and	7,d3
	add	-1,d1
	bne	4b
	mov	(a0),d0
	mov	d0,d1
	lsr	4,d1
	sub	d1,d0
	mov	a1,d1
	cmp	d0,d1
	bcc	5f
	mov	0x9192,d0			/* the row's bit: CF_PROP, as cf_bits (block.s) */
	mov	2,d1
	mov	0,a0
	call	PROP_READ,[d2,d3],12
	mov	d0,d1
	lsr	8,d1
	and	0xff,d1
	cmp	0x50,d1
	bne	5f
	btst	CF_AF_BIT,d0
	beq	5f
	mov	0x22,d0
	movhu	d0,(A_STATE,a2)
	mov	0x8000,d0
	mov	d0,(8,sp)
5:	inc	d2
	add	AREA_LEN,a2
	bra	1b

/* the log, 32 B a frame: number, {k, since} u16, position, the first area's readings (three filters), {its state | areas << 8, direction | row on 0x4000 |
   turned here 0x8000} u16, time in us */
7:	call	af_rec,[],0			/* a1 = the record */
	mov	(AR_K,a3),d0
	mov	d0,(4,a1)
	mov	(0x20,a3),d0
	mov	d0,(8,a1)
	movhu	(AR_K,a3),d1
	and	7,d1
	asl2	d1
	mov	a3,a0
	add	AREA0 + A_RING,a0
	add	d1,a0
	mov	(a0),d0
	mov	d0,(12,a1)
	mov	(0x20,a0),d0
	mov	d0,(16,a1)
	mov	(0x40,a0),d0
	mov	d0,(20,a1)
	movhu	(AR_N,a3),d0
	asl	8,d0
	movhu	(AREA0 + A_STATE,a3),d1
	or	d1,d0
	movhu	d0,(24,a1)
	movhu	(0x0a,a3),d0
	mov	(8,sp),d1
	or	d1,d0
	mov	(af_row),d1
	or	d1,d0
	movhu	d0,(26,a1)
	mov	a1,a3
	call	GET_USEC,[],4
	mov	d0,(28,a3)
9:	mov	(4,sp),d0
	add	16,sp
	ret	[d2,d3,a2,a3],16

/* The sweep's plan (0x6046277d(a0 = state, d0 = 2 for a retry with a fixed direction), [d2,d3,a2,a3],96), which the camera makes from the lens's
 * position alone: from the lower half of the range (infinity's side) towards near, else towards far. Half of the 20 mm's range is 0.36 m: from 1 m or
 * 0.5 m it goes to near first, away from nearly everything. Ours, on a lens with a range over 8192 only (the 20 mm: 16309) and with the row On: from
 * the second quarter towards far, the run-up on the other side; all as the camera sets it from the upper half. (0,sp) = the callees' return slot */
	.equ	AR_DIR,		0x0a			/* 1 = towards near */
	.equ	AR_FROM,	0x1c			/* where the sweep starts, after the run-up */
	.equ	AR_POS,		0x2c
	.equ	AR_LO,		0x64
	.equ	AR_HI,		0x68
	.equ	AR_RUNUP,	0xbc
af_plan:
	mov	a0,a2
	mov	d0,(4,sp)
	clr	d0
	mov	d0,(af_rn)
	mov	d0,(af_ours)
	mov	(4,sp),d0
	exthu	d0
	mov	d0,(af_try)			/* 2 = a retry: af_end leaves it the whole range */
	call	AF_PLAN,[d2,d3,a2,a3],96
	mov	d0,(8,sp)
	mov	(4,sp),d0
	exthu	d0
	cmp	2,d0
	beq	9f
	mov	(12,a2),a3
	movhu	(AR_DIR,a3),d0
	cmp	1,d0
	bne	9f
	mov	(AR_LO,a3),d1
	mov	(AR_HI,a3),d0
	sub	d1,d0
	cmp	8192,d0
	ble	9f
	asr	2,d0
	add	d1,d0
	mov	(AR_POS,a3),d2			/* d2 = the lens */
	cmp	d0,d2
	ble	9f
	mov	(AR_RUNUP,a3),d3
	mov	d2,d0
	sub	d3,d0
	mov	(AR_FROM,a3),d1
	cmp	d0,d1				/* only a plan we know */
	bne	9f
	mov	0x9192,d0
	mov	2,d1
	mov	0,a0
	call	PROP_READ,[d2,d3],12
	mov	d0,d1
	lsr	8,d1
	and	0xff,d1
	cmp	0x50,d1
	bne	9f
	btst	CF_AF_BIT,d0
	beq	9f
	add	d3,d2
	mov	(AR_HI,a3),d0
	cmp	d0,d2
	ble	1f
	mov	d0,d2
1:	mov	d2,(AR_FROM,a3)
	mov	d2,(0x8c,a3)
	clr	d0
	movhu	d0,(AR_DIR,a3)
	mov	2,d0
	movhu	d0,(0x12,a3)
	mov	d0,(af_ours)
9:	mov	(8,sp),d0
	ret	[d2,d3,a2,a3],96

/* The wait for a frame (0x604162c7(a0 = state) -> d0 = 0, [d2,d3,a2,a3],120), which leaves its sharpness readings at state + 0x2c, 0x180 a filter, a word
 * an area. During the run-up (step 0x110) the camera has them too but does not look: ours logs each:
 * the log's record with 0xfff0 for "since", the readings as they are, the lens's last known position, direction 0x2000 when changed here.
 * And when the first direction is ours (af_plan: towards far, so the run-up goes towards near): once the last two readings are on average more than
 * 1/32 over the first two, the subject is on the run-up's side. Then the lens goes on that way: the same start of the sweep, the other direction, sent by
 * the camera's own start (0x6045e237), as its turns send a new move to a moving lens. Wrong = what the camera would have done */
	.equ	AF_RAW,		0x2c
af_run:
	mov	a0,a2
	mov	a0,(8,sp)
	call	AF_WAIT,[d2,d3,a2,a3],120
	mov	d0,(4,sp)
	extbu	d0
	cmp	0,d0
	bne	9f
	mov	(12,a2),a3
	movhu	(4,a3),d0
	cmp	0x200,d0
	bne	9f
	movhu	(6,a3),d0
	cmp	0x110,d0
	bne	af_end
	movhu	(AREA0+4,a3),d0			/* the first area's number */
	cmp	95,d0
	bhi	9f
	asl2	d0
	add	AF_RAW,d0
	add	d0,a2				/* a2 -> its readings */
	mov	(a2),d2
	clr	d3				/* d3 = 0x2000: the direction changed */
	mov	(af_rn),d1
	cmp	1,d1
	bhi	2f
	beq	1f
	mov	d2,(af_first)
	bra	3f
1:	mov	(af_first),d0
	lsr	1,d0
	lsr	1,d2
	add	d2,d0
	mov	d0,(af_first)
	mov	(a2),d2
	bra	3f
2:	mov	d2,d0
	lsr	1,d0
	mov	(af_last),a0
	add	a0,d0				/* the last two's average */
	mov	(af_first),a0
	mov	a0,d1
	lsr	5,d1
	add	a0,d1
	cmp	d1,d0
	bls	3f
	mov	(af_ours),d0
	cmp	0,d0
	beq	3f
	mov	0x2000,d3
3:	lsr	1,d2
	mov	d2,(af_last)
	mov	(af_rn),d1
	inc	d1
	mov	d1,(af_rn)
	call	af_rec,[],0			/* a1 = the record */
	mov	0xfff0,d0
	asl	16,d0
	add	d1,d0
	mov	d0,(4,a1)
	mov	(0x648,a3),d0
	mov	d0,(8,a1)
	mov	(a2),d0
	mov	d0,(12,a1)
	mov	(0x180,a2),d0
	mov	d0,(16,a1)
	mov	(0x300,a2),d0
	mov	d0,(20,a1)
	movhu	(AR_N,a3),d0
	asl	8,d0
	movhu	d0,(24,a1)
	movhu	(AR_DIR,a3),d0
	or	d3,d0
	movhu	d0,(26,a1)
	mov	a1,a2
	call	GET_USEC,[],4
	mov	d0,(28,a2)
	cmp	0,d3
	beq	9f
	clr	d0
	mov	d0,(af_ours)			/* once */
	mov	1,d0
	movhu	d0,(AR_DIR,a3)
	movhu	d0,(0x12,a3)
	mov	(8,sp),a0
	call	AF_SWEEP,[a2,a3],12
9:	mov	(4,sp),d0
	ret	[d2,d3,a2,a3],120

/* The end of S-AF (0x604573f6, by calls; d2, d3, a2, a3 are the caller's): how the lens makes its last move, back to the peak it ran past. Half-press: the camera drives it
 * and waits until it has stopped. One quick full press (the byte +0xc4 of its request, (116,sp)): the move is only queued with the release, and S-AF gives it 0 ms,
 * while C-AF gives the lenses it marks as slow (bit 0x10 of the lens record's word 0x23c: the 20 mm) 120 ms. Ours, for these lenses with the row On: the byte 0, so the half-press's
 * way. Each quick press is logged: 0xfff1 for "since", 1 or 3 = 2 more when changed, the lens, its target in the second reading's place */
af_rls:
	add	-8,sp				/* (0) the callees' return slot; the caller's sp + 8 */
	mov	(116+8,sp),a0
	add	0xc4,a0
	movbu	(a0),d0
	cmp	1,d0
	bne	9f
	mov	d0,(4,sp)
	clr	d0
	call	LENS_REC,[],4
	cmp	0,a0
	beq	9f
	mov	(0x23c,a0),d0
	btst	0x10,d0
	beq	1f
	mov	0x9192,d0
	mov	2,d1
	mov	0,a0
	call	PROP_READ,[d2,d3],12
	mov	d0,d1
	lsr	8,d1
	and	0xff,d1
	cmp	0x50,d1
	bne	1f
	btst	CF_AF_BIT,d0
	beq	1f
	mov	(116+8,sp),a0
	add	0xc4,a0
	clr	d0
	movbu	d0,(a0)
	mov	3,d0
	mov	d0,(4,sp)
1:	call	af_rec,[],0
	mov	0xfff1,d0
	asl	16,d0
	mov	(4,sp),d1
	add	d1,d0
	mov	d0,(4,a1)
	mov	(52+8,sp),a0
	mov	(a0),a0				/* the work area */
	mov	(0x20,a0),d0
	mov	d0,(8,a1)
	clr	d0
	mov	d0,(12,a1)
	mov	(0x54,a0),d0
	mov	d0,(16,a1)
	clr	d0
	mov	d0,(20,a1)
	mov	d0,(24,a1)
	mov	a1,(4,sp)
	call	GET_USEC,[],4
	mov	(4,sp),a1
	mov	d0,(28,a1)
9:	ret	[],8

/* The rest of af_run's frames: the sweep. Its command sends the lens to its end stop, and the camera turns it when the lens says that it stands there (status 8 = near end,
 * 0x10 = far end, 0x20 = moving; 0x60463305). The 20 mm has 10 % of its way past infinity and 10 % past its nearest focus (the lens record's table: +0x16, +0x20).
 * Ours, for a range over 8192, the row On, no retry: AF_PAST beyond those, with every area still undecided (0x20: nothing is getting sharper), this frame's
 * status says "at the end"; all else is the camera's. The status waits in one of two places (0x60454c62): ar + 0x6ac + 0x18 * (n & 1), n = ar+0x678 */
	.equ	AF_PAST,	384
af_end:
	cmp	0x200,d0
	bls	8f
	cmp	0x300,d0
	bcc	8f
	mov	(af_try),d0
	cmp	2,d0
	beq	8f
	movhu	(0x676,a3),d0
	cmp	0,d0
	beq	8f
	mov	(AR_LO,a3),d1
	mov	(AR_HI,a3),d0
	mov	d0,d3
	sub	d1,d0
	cmp	8192,d0
	ble	8f
	movhu	(0x678,a3),d0
	mov	a3,a1
	add	0x6ac,a1
	btst	1,d0
	beq	1f
	add	0x18,a1
1:	mov	(a1),d2				/* d2 = the lens */
	cmp	d1,d2
	blt	8f
	cmp	d3,d2
	bgt	8f
	mov	(8,sp),a0
	mov	(0x1c,a0),a0			/* the lens record */
	movhu	(AR_DIR,a3),d0
	cmp	1,d0
	bne	2f
	movhu	(0x20,a0),d0
	exth	d0
	add	AF_PAST,d0
	cmp	d0,d2
	blt	8f
	mov	8,d3
	bra	3f
2:	movhu	(0x16,a0),d0
	exth	d0
	add	-AF_PAST,d0
	cmp	d0,d2
	bgt	8f
	mov	0x10,d3
3:	movhu	(AR_N,a3),d1
	mov	a3,a0
	add	AREA0 + A_STATE,a0
4:	cmp	0,d1
	beq	5f
	movhu	(a0),d0
	cmp	0x20,d0
	bne	8f
	add	AREA_LEN,a0
	add	-1,d1
	bra	4b
5:	mov	a1,a2
	mov	0x9192,d0
	mov	2,d1
	mov	0,a0
	call	PROP_READ,[d2,d3],12
	mov	d0,d1
	lsr	8,d1
	and	0xff,d1
	cmp	0x50,d1
	bne	8f
	btst	CF_AF_BIT,d0
	beq	8f
	mov	(8,a2),d0
	and	0xffffffdf,d0
	or	d3,d0
	mov	d0,(8,a2)
8:	mov	(4,sp),d0
	ret	[d2,d3,a2,a3],120

/* the next record of the log -> a1; changes d0, a0 */
af_rec:
	mov	(af_mem),a0
	add	0x40000000 + LOG_AT,a0		/* its head: "AFLG", frames written, place */
	mov	(8,a0),d0
	asl	5,d0
	mov	a0,a1
	add	64,a1
	add	d0,a1
	mov	(4,a0),d0
	inc	d0
	mov	d0,(4,a0)
	mov	d0,(a1)
	mov	(8,a0),d0
	inc	d0
	cmp	LOG_N,d0
	bcs	1f
	clr	d0
1:	mov	d0,(8,a0)
	ret	[],0

/* af_init -> d0 = 0, or 1 = no memory. A heap slot: the descriptors of the list of looks (cached), the log (uncached). Every byte is
   written here first, each part through its own alias. As b2_init's last step: its caller's call left the return address at (sp) */
af_init:
	add	-4,sp
	mov	SLOT_LEN,d0
	call	SCHEAP_PHYALLOC,[],4
	cmp	0,a0
	beq	3f
	mov	a0,a1				/* uncached */
	add	-0x40000000,a0
	mov	a0,(af_mem)
	clr	d0
	mov	LOG_AT / 4,d1
1:	mov	d0,(a0)
	inc4	a0
	add	-1,d1
	bne	1b
	add	LOG_AT,a1
	mov	a1,a0
	mov	LOG_WORDS,d1
2:	mov	d0,(a0)
	inc4	a0
	add	-1,d1
	bne	2b
	mov	0x474c4641,d1			/* "AFLG" */
	mov	d1,(a1)
	ret	[],4
3:	mov	1,d0
	ret	[],4

	.include	"cf_icon.inc"			/* the menu tab's icon (block.s cf_icon) */

	.section .work, "aw", @nobits
	.balign	4
	.global	af_mem
af_mem:		.space	4			/* cached: the list's descriptors (ls_build), LOG_AT on the log */
af_sum:		.space	4 * AF_AREAS
af_row:		.space	4
af_rn:		.space	4			/* frames of the run-up */
af_first:	.space	4
af_last:	.space	4
af_ours:	.space	4			/* the first direction is ours */
af_try:		.space	4
	.text
