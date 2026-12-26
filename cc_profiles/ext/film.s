/* SPDX-License-Identifier: Apache-2.0
 * film.s — two more pictures of Film's icon, made once from the ones we have (notes/59): image 3440, the one the picture mode
 * bar is on, is the icon with 7 clear points left and right and 5 above and below, its white in the green of that row; image 3463,
 * the menu row's, is the symbol of the texts in other colours. Both keep the runs of what they are made from.
 */
	.equ	FM_BITS,	64			/* in the area: two records, two handle words, the bitmaps */
	.equ	FM_BITS2,	64 + 2048
	.text
/* film_make(a0 = the area, uncached; a1 = the icon's bitmap): a0 = the handle words. From the first block, on a GUI message */
	.global	film_make
film_make:
	movm	[d2,d3,a2,a3],(sp)
	add	-20,sp				/* (4) (8) the word pair read, (12) codes left in it */
	mov	a0,a3
	mov	a1,a2
	inc4	a2
	clr	d0
	mov	d0,(12,sp)
	mov	64 << 16 | 0x0e,d0
	mov	8 << 16 | 48,d1
	mov	FM_BITS,a1
	call	fm_rec,[],0
	mov	0x0303f02f,d0
	mov	d0,(a1)
	mov	80,d0
	call	fm_pad,[],0
	clr	d2				/* d2 = the icon's row, d3 = x */
1:	call	fm_side,[],0
	clr	d3
2:	mov	(12,sp),d0
	cmp	0,d0
	bne	3f
	mov	(a2),d0
	mov	d0,(4,sp)
	mov	(4,a2),d0
	mov	d0,(8,sp)
	add	8,a2
	mov	6,d0
3:	add	-1,d0
	mov	d0,(12,sp)
	mov	(4,sp),d0			/* the next 10 bits */
	mov	d0,a0
	lsr	10,d0
	mov	(8,sp),d1
	mov	d1,a1
	asl	22,d1
	or	d1,d0
	mov	d0,(4,sp)
	mov	a1,d1
	lsr	10,d1
	mov	d1,(8,sp)
	mov	a0,d0
	and	1023,d0
	mov	d0,d1
	and	3,d1
	inc	d1
	add	d1,d3
	mov	d0,d1
	lsr	2,d1
	cmp	5,d1				/* white and the two greys next to it; the rim keeps its colours */
	beq	5f
	cmp	6,d1
	beq	6f
	cmp	4,d1
	bne	8f
	mov	d2,d1
	lsr	1,d1
	mov	d1,a0
	add	fm_green,a0
	movbu	(a0),d1
	bra	7f
5:	mov	0x68,d1
	bra	7f
6:	mov	0x64,d1
7:	asl2	d1
	and	3,d0
	or	d1,d0
8:	call	fm_put,[],0
	cmp	50,d3
	bcs	2b
	call	fm_side,[],0
	inc	d2
	cmp	38,d2
	bcs	1b
	mov	80,d0
	call	fm_pad,[],0
	call	fm_end,[],0

	mov	a3,a0
	add	20,a0
	mov	44 << 16 | 0x0e,d0
	mov	8 << 16 | 32,d1
	mov	FM_BITS2 - 20,a1
	call	fm_rec,[],0
	mov	0x0302b01f,d0
	mov	d0,(a1)
	mov	film_symb + 4,a2
	mov	film_symn,d2
1:	movbu	(a2),d0
	and	15,d0
	call	fm_nib,[],0
	movbu	(a2),d0
	lsr	4,d0
	call	fm_nib,[],0
	inc	a2
	add	-1,d2
	bne	1b
	call	fm_end,[],0
	mov	a3,a0
	mov	a3,(40,a0)
	add	20,a3
	mov	a3,(44,a0)
	add	40,a0
	ret	[d2,d3,a2,a3],36

/* a record at a0 (d0, d1 = its first words), its bitmap a1 further on: a1 = it */
fm_rec:
	mov	d0,(a0)
	mov	d1,(4,a0)
	add	a0,a1
	mov	a1,(16,a0)
	mov	a0,(fm_at)
	clr	d0
	mov	d0,(8,a0)
	mov	d0,(fm_k)
	mov	a1,a0
	inc4	a0
	mov	a0,(fm_ptr)
	retf	[],0

/* the last word pair filled up, and the size to the record */
fm_end:
	add	-4,sp
1:	mov	(fm_k),d0
	cmp	0,d0
	beq	2f
	clr	d0
	call	fm_put,[],0
	bra	1b
2:	mov	(fm_at),a0
	mov	(16,a0),d1
	mov	(fm_ptr),d0
	sub	d1,d0
	add	-4,d0
	mov	d0,(12,a0)
	ret	[],4

/* d0 x 4 clear points */
fm_pad:
	movm	[d2],(sp)
	add	-4,sp
	mov	d0,d2
1:	mov	3,d0
	call	fm_put,[],0
	add	-1,d2
	bne	1b
	ret	[d2],8

fm_side:	/* 7 clear points */
	add	-4,sp
	mov	3,d0
	call	fm_put,[],0
	mov	2,d0
	call	fm_put,[],0
	ret	[],4

/* a code of the symbol: its shades 3, 2, 1 are colours 0x16, 0x17, 0x18 */
fm_nib:
	mov	d0,d1
	lsr	2,d1
	beq	fm_put
	and	3,d0
	not	d1				/* 0x19 - shade */
	add	0x1a,d1
	asl2	d1
	or	d1,d0
/* a code, colour << 2 | run - 1: six to a word pair, the first lowest */
fm_put:
	movm	[d2],(sp)
	asl	22,d0
	mov	(fm_hi),d1
	mov	d1,d2
	lsr	10,d2
	or	d2,d0
	mov	d0,(fm_hi)
	asl	22,d1
	mov	(fm_lo),d2
	lsr	10,d2
	or	d2,d1
	mov	d1,(fm_lo)
	mov	(fm_k),d2
	inc	d2
	cmp	6,d2
	bne	1f
	lsr	4,d1
	mov	d0,d2
	asl	28,d2
	or	d2,d1
	lsr	4,d0
	mov	(fm_ptr),a0
	mov	d1,(a0)
	mov	d0,(4,a0)
	add	8,a0
	mov	a0,(fm_ptr)
	clr	d2
1:	mov	d2,(fm_k)
	ret	[d2],4

/* film_live, on every GUI message: the live view made before the looks were loaded (at power-on) has stock's icon until its picture is set
   again. Each panel is looked at once, as it comes up. Changes d0, d1, a0, a1 only */
	.global	film_live
film_live:
	add	-4,sp
	mov	(0xa1c18afc),d0
	cmp	0,d0
	beq	9f
	call	GetGScreen,[],0
	cmp	0,a0
	beq	9f
	mov	(412,a0),a0			/* the panel showing */
	mov	(fm_pan),a1
	cmp	a0,a1
	beq	9f
	mov	a0,(fm_pan)
	cmp	0,a0
	beq	9f
	mov	164,d0				/* the live view's picture mode icon */
	mov	GPanel_GetChild,a1
	calls	(a1)
	cmp	0,a0
	beq	9f
	mov	(172,a0),d1			/* its picture: an address in the table of all pictures */
	mov	(0x615f553c),d0
	add	4 * 3021,d0
	cmp	d0,d1
	beq	1f
	add	4 * (3422 - 3021),d0
	cmp	d0,d1
	bne	9f
1:	clr	d0
	mov	3021,d1
	call	IMG_SET,[d2,a2],12
9:	ret	[],4

fm_green:	/* of every two rows, as the bar's other icons */
	.byte	0x63, 0x63, 0x65, 0x66, 0x67, 0x67, 0x69, 0x69, 0x6a, 0x6a, 0x6b, 0x6b, 0x6b, 0x6d, 0x6d, 0x6e, 0x6e, 0x6f, 0x6f
	.balign	4

	.section .work, "aw", @nobits
	.balign	4
fm_pan:		.space	4
fm_at:		.space	4
fm_ptr:		.space	4
fm_lo:		.space	4
fm_hi:		.space	4
fm_k:		.space	4
	.text
