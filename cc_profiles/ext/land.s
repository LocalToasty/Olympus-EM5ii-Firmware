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
 *
 * land_pv (L15b, L15c): the lens command that takes only the aperture somewhere (0x60148f1f: preview, live view's exposure) says
 * "focus as it is". In P-MF it says "focus where the lens stands" instead, so it doesn't depend on what the lens remembers. Not while the
 * lens is on its way: then (-1,a0) = 0xff, no zoom step, and land_ev sends the distance again once the lens stands still. The same,
 * beside the position, until the landing is done: the position may still be the one before the move. After it, premf_land = WATCH + messages: if the lens leaves pv_pos all
 * the same, the distance again. It runs in whatever task sends the command, interrupts masked: it reads memory only.
 */
	.equ	WATCH, 0x40
	.equ	WATCH_END, WATCH + 12
	.equ	LAND_START, 3
	.equ	LAND_SOON, LAND_STILL - 2
	.equ	LAND_STILL, 10			/* 7 messages in the same place: about a second */
	.text
	.global	land_ev
/* a0 = premf_land, a3 = the packet's focus action (packet + 24), d3 = the lens record. May use d0, d1, a0, a1 */
land_pv:
	movbu	(PMF_FL),d0
	btst	2,d0				/* the Preset MF screen: AF works there */
	bne	9f
	btst	9,d0				/* P-MF has driven the lens */
	beq	9f
	add	-8,sp
	mov	a0,(4,sp)
	clr	d0
	call	LENS_NATIVE,[],4
	mov	(4,sp),a0
	add	8,sp
	exthu	d0
	cmp	0,d0
	beq	9f
	mov	d3,a1
	movbu	(-6,a0),d0			/* premf_busy */
	cmp	0,d0
	bne	7f
	movbu	(4,a1),d0
	btst	4,d0
	bne	7f
	movhu	(38,a1),d1
	cmp	0x8000,d1
	beq	9f
	movhu	d1,(16,a3)
	clr	d0
	movbu	d0,(18,a3)			/* goes out with the position: 0, as premf_go's. The stock code leaves old memory there (L15b sent it) */
	mov	3,d0				/* LENS_FCS_ACT_MODE_ABS */
	movbu	d0,(a3)
	movbu	(a0),d0
	cmp	0,d0
	beq	6f
	btst	WATCH,d0
	beq	7f
6:	mov	d1,(pv_pos)
	mov	WATCH,d0
	movbu	d0,(a0)
	bra	9f
7:	mov	0xff,d0
	movbu	d0,(-1,a0)
9:	rets
	bra	land_pv				/* 2 bytes, at land_ev - 2: the first block knows land_ev only (make_ext.py checks) */
land_ev:
	add	-12,sp
	mov	a0,(4,sp)
	movbu	(8,a2),d0
	movbu	(-1,a0),d1
	cmp	d0,d1
	beq	1f
	movbu	d0,(-1,a0)
	mov	0x80 + LAND_START,d0
	cmp	0xff,d1				/* land_pv asked for it: soon */
	bne	5f
	mov	0x80 + LAND_SOON,d0
	bra	5f
1:	movbu	(a0),d0
	btst	0x7f,d0
	beq	8f
	btst	WATCH,d0
	beq	2f
	movhu	(38,a2),d1
	mov	(pv_pos),a1			/* (a word: movhu into an address register is not an instruction om-emu knows) */
	sub	a1,d1
	add	3,d1
	exthu	d1
	cmp	6,d1
	bhi	6f
	inc	d0
	cmp	WATCH_END,d0
	bcs	5f
	clr	d0
	bra	5f
6:	mov	0x80 + LAND_SOON,d0
	bra	5f
2:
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
	.section .work, "aw", @nobits
	.balign	4
pv_pos:	.space	4				/* where the lens stood at the last such command */
	.text
