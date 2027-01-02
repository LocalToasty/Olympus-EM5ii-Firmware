/* SPDX-License-Identifier: Apache-2.0
 * minss.s — in the second block: Custom Features' Minimum Shutter Speed (notes/66). Runs in the exposure task. */
	.text
	.balign	4
/* 0x605b46da, the exposure plan (notes/66): d0 = log2 of 2 x the focal length, 256 per EV and at least 5 EV (1/32); a2 = the plan's settings, a0 = a2 + 16. Stock now keeps it
   between Flash Slow Limit and the flash sync speed. In P and A, with no flash to fire, no movie and no High Res Shot, a choice other than Stock is the limit instead.
   d1, d2, a0 and a2 are free after it */
	.global	ss_plan
ss_plan:
	add	-8,sp
	mov	d0,(4,sp)
	movbu	(6,a2),d1			/* a flash will fire */
	cmp	0,d1
	bne	8f
	movbu	(3,a2),d1			/* the program planned: 3 P, 4 A */
	add	-3,d1
	cmp	1,d1
	bhi	8f
	mov	0xc011,d0			/* the shooting mode (setting 24) must be it too: iAUTO, 7, plans as P */
	clr	d1
	mov	0,a0
	call	PROP_READ,[d2,d3],12
	exthu	d0
	movbu	(3,a2),d1
	cmp	d1,d0
	bne	8f
	mov	0x9192,d0			/* the choice: element 3, "S" + value (block.s, ss_get) */
	mov	3,d1
	mov	0,a0
	call	PROP_READ,[d2,d3],12
	exthu	d0
	and	0xfff7,d0			/* without Hybrid Digital TC's bit */
	mov	d0,d2
	add	-0x5301,d2			/* 0 to 3; Stock and anything else: more */
	cmp	3,d2
	bhi	8f
	.irp	p, 0xea51, 0xf0c1		/* movie, High Res Shot */
	mov	\p,d0
	clr	d1
	mov	0,a0
	call	PROP_READ,[d2,d3],12
	extbu	d0
	cmp	0,d0
	bne	8f
	.endr
	mov	(4,sp),d0			/* 1/F: as it came */
	cmp	3,d2
	beq	1f
	add	5,d2				/* 1/30, 1/60, 1/125: 5, 6, 7 EV */
	asl	8,d2
	mov	d2,d0
1:	add	8,sp
	jmp	MINSS_DONE
8:	mov	(4,sp),d0
	add	8,sp
	mov	a2,a0
	add	16,a0
	movhu	(a0),d1				/* what the jmp replaced */
	mov	d0,d2
	exth	d2
	exth	d1
	jmp	MINSS_BACK
