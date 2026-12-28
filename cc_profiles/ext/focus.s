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
7:	mov	(af_mem),a2
	add	0x40000000 + LOG_AT,a2		/* a2 = its head: "AFLG", frames written, place */
	mov	(8,a2),d0
	asl	5,d0
	mov	a2,a1
	add	64,a1
	add	d0,a1				/* a1 = the record */
	mov	(4,a2),d0
	inc	d0
	mov	d0,(4,a2)
	mov	d0,(a1)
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
	mov	(8,a2),d0
	inc	d0
	cmp	LOG_N,d0
	bcs	8f
	clr	d0
8:	mov	d0,(8,a2)
9:	mov	(4,sp),d0
	add	16,sp
	ret	[d2,d3,a2,a3],16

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
	.text
