/* SPDX-License-Identifier: Apache-2.0
 * land.s — in the second feature block: what P-MF does after a move by distance (notes/45 §46). Included by block2.s.
 *
 * Aperture preview sends the lens command 0x60 with "focus as it is", and the lens then goes back to
 * where autofocus last took it (seen on the camera). Inferred: to the last position a 0x60 gave it, and P-MF's DST_ABS is
 * another command. So once per drive, when the lens has stood still for a while, P-MF sends it its own position as a 0x60.
 * That position is wrong after a zoom: then the distance is sent again first.
 *
 * premf_tick calls it (calls) on every message in live view, the lens ready and no drive unanswered. a2 = the lens record,
 * a0 = premf_land: 0 nothing to do, else 3 + the messages the lens has stood still for, bit 7 = the zoom has moved;
 * (-1,a0) = the zoom step, (-5,a0) = the position last seen. -> d0 = 0 nothing, 1 the distance again, 2 give (-5,a0).
 * premf_drive's start sets it to 0, its answer to 3; the answer to the position sets it to 0.
 */
	.equ	LAND_START, 3
	.equ	LAND_STILL, 10			/* 7 messages in the same place: about a second */
	.text
	.global	land_ev
land_ev:
	add	-12,sp
	mov	a0,(4,sp)
	movbu	(8,a2),d0
	movbu	(-1,a0),d1
	cmp	d0,d1
	beq	1f
	movbu	d0,(-1,a0)
	mov	0x80 + LAND_START,d0
	bra	5f
1:	movbu	(a0),d0
	btst	0x7f,d0
	beq	8f
	movhu	(38,a2),d1
	movhu	(-5,a0),d0
	movhu	d1,(-5,a0)
	cmp	d0,d1
	bne	4f
	movbu	(4,a2),d0			/* bit 2: it moves */
	btst	4,d0
	bne	4f
	movbu	(a0),d0
	inc	d0
	mov	d0,d1
	and	0x7f,d1
	cmp	LAND_STILL,d1
	bcs	5f				/* (the last one isn't kept: until it is sent, every message tries) */
	btst	0x80,d0
	bne	7f
	movhu	(-5,a0),d0
	cmp	0x8000,d0			/* no position known */
	beq	3f
	clr	d0
	call	LENS_NATIVE,[],4		/* an adapted lens: no position of this kind */
	exthu	d0
	cmp	0,d0
	beq	3f
	mov	2,d0
	bra	9f
3:	mov	(4,sp),a0
	clr	d0
	bra	5f
4:	movbu	(a0),d0				/* it moves: from the start */
	and	0x80,d0
	add	LAND_START,d0
5:	movbu	d0,(a0)
8:	clr	d0
	bra	9f
7:	mov	1,d0
9:	add	12,sp
	rets
