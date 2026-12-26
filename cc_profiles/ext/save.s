/* SPDX-License-Identifier: Apache-2.0
 * save.s — My Looks: a changed look saved as one of the user's own (notes/58). Included by lookinfo.s.
 *
 * My Looks is an ordinary look pack, E118MOD\MYLOOKS.BIN, at +3 on the rear dial (packs.s); LOOKS.BIN and the other packs are never written.
 * A save starts from the file on the card as it is now, not from memory: the card may be another one. The new file goes to MYLOOKS.BAK first, is
 * read back, and only then to MYLOOKS.BIN, so at any moment one of the two is good. The backup is read only if MYLOOKS.BIN is there but
 * damaged: with MYLOOKS.BIN deleted, My Looks is gone, as the user meant. A file that can't be read and has no good backup is left alone.
 *
 * A B&W look's filter lies in bytes 0..2 for the look engine, where the Control Panel wants hues and refuses the file. In the file it lies in
 * 38..40, a colour look's saturations, which the Control Panel lets a B&W look have; pk_mono (packs.s) puts it back as a pack is read.
 *
 * All of it runs in the menu's task, in the key's own handler; the camera's file routines hand the work to its file task and wait.
 */
	.equ	PK_MAX,		2624			/* as packs.s */
	.equ	MY_NO,		5			/* My Looks among the six packs */
	.equ	MY_VIVID,	3
	.equ	CF_BITS,	0x9192			/* Custom Features' setting (block.s cf_bits) */

	.text
/* d0 = 1 if the look showing differs from its own. Uses d1, a0, a1 */
sv_any:
	add	-4,sp
	mov	(li_ro),d0
	cmp	0,d0
	bne	8f
	call	ed_own,[],0
	mov	16,d1
1:	mov	(a0),d0
	mov	(NREC,a0),a1
	cmp	d0,a1
	bne	2f
	inc4	a0
	add	-1,d1
	bne	1b
8:	clr	d0
	ret	[],4
2:	mov	1,d0
	ret	[],4

/* d0 (> 0) words from a1 to a0. Uses d1; both end past them */
sv_words:
	mov	(a1),d1
	inc4	a1
	mov	d1,(a0)
	inc4	a0
	add	-1,d0
	bne	sv_words
	retf	[],0

/* RIGHT or OK on the row Save */
sv_go:
	movm	[d2,d3,a2,a3],(sp)
	add	-12,sp				/* (4) the look's number (gr_idx) (8) 1 = MYLOOKS.BIN was damaged */
	clr	d0
	mov	d0,(8,sp)
	mov	(POOL_USED),d0			/* a photo in work may be using My Looks */
	mov	(sv_buf),d1
	or	d1,d0
	beq	1f
	mov	sv_t1,a0
	mov	sv_t2,a1
	bra	.Lsv_say
1:	call	gr_idx,[],0
	mov	d0,(4,sp)
	call	pk_first,[],0			/* the packs' memory, and the others read, if that was not yet */
	cmp	0,d0
	beq	.Lsv_mem
	mov	8192,d0
	call	SCHEAP_PHYALLOC,[],4
	cmp	0,a0
	beq	.Lsv_mem
	mov	a0,(sv_buf)			/* the file as it is, behind it the new one */
	mov	a0,a2
	mov	pk_my,a0
	call	pk_read,[],0
	cmp	0,d0
	bne	2f
	mov	(pk_err),d0
	cmp	1,d0
	beq	1f
	mov	1,d0				/* damaged: the backup */
	mov	d0,(8,sp)
	mov	pk_bak,a0
	call	pk_read,[],0
	cmp	0,d0
	bne	2f
	mov	sv_t5,a0
	mov	sv_t6,a1
	bra	.Lsv_free
1:	mov	pk_std,a0			/* none: if the card can be read at all. LOOKS.BIN's header will do for ours */
	call	pk_read,[],0
	cmp	0,d0
	beq	.Lsv_card
	clr	d2
	bra	3f
2:	movhu	(24,a2),d2			/* d2 = its looks */
	cmp	NCOL,d2
	bcs	3f
	mov	sv_t7,a0
	mov	sv_t8,a1
	bra	.Lsv_free

3:	mov	a2,a3				/* the new file: header and records */
	add	PK_MAX,a3
	mov	a3,a0
	mov	a2,a1
	mov	d2,d0
	asl2	d0
	asl2	d0
	add	16,d0
	call	sv_words,[],0
	mov	a0,(sv_rec)			/* the new record */
	mov	(4,sp),d0
	asl	6,d0
	mov	d0,a1
	add	want_rec,a1
	mov	16,d0
	call	sv_words,[],0
	mov	d2,d3				/* the extensions; an old pack has none: zeros */
	asl2	d3
	beq	6f
	movhu	(4,a2),d0
	cmp	4,d0
	beq	5f
4:	clr	d0
	mov	d0,(a0)
	inc4	a0
	add	-1,d3
	bne	4b
	bra	6f
5:	mov	d2,d0
	asl	6,d0
	mov	a2,a1
	add	64,a1
	add	d0,a1
	mov	d3,d0
	call	sv_words,[],0
6:	mov	(4,sp),d0
	call	sv_ext,[],0			/* a1 = the look's own */
	mov	4,d0
	call	sv_words,[],0

	call	sv_name,[],0
	call	sv_mono,[],0

	inc	d2				/* d2 = how many now; the header */
	mov	d2,(sv_n)
	mov	4,d0
	movhu	d0,(4,a3)
	mov	64,d0
	movhu	d0,(6,a3)
	movhu	d0,(26,a3)
	mov	d2,d3
	asl	6,d3
	mov	d3,(12,a3)
	movhu	d2,(24,a3)
	mov	16,d0
	movhu	d0,(36,a3)
	add	64,d3				/* d3 = the length without the extensions */
	mov	d2,d1
	asl	4,d1
	mov	d3,d0
	add	d1,d0
	mov	d0,(sv_size)
	mov	a3,a0
	add	d3,a0
	mov	-1,d0
	call	pk_crc,[],0
	not	d0
	mov	d0,(32,a3)
	mov	-1,d0
	mov	a3,a0
	mov	16,d1
	call	pk_crc,[],0
	mov	a3,a0
	add	20,a0
	mov	d3,d1
	add	-20,d1
	call	pk_crc,[],0
	not	d0
	mov	d0,(16,a3)

	mov	pk_bak,a2			/* the good one of the two is written last */
	mov	pk_my,a3
	mov	(8,sp),d0
	cmp	0,d0
	beq	7f
	mov	pk_my,a2
	mov	pk_bak,a3
7:	mov	a2,a0				/* a longer old file would keep its end: the firmware's open never cuts one off. The second is always
						 * shorter than the new, so it need not go first: there is no moment without a good file */
	call	FILEIF_REMOVE,[d2,a2,a3],24	/* (no matter if there was none) */
	mov	a2,a0
	call	sv_put,[],0
	cmp	0,d0
	beq	.Lsv_card
	mov	a3,a0
	call	sv_put,[],0
	cmp	0,d0
	beq	.Lsv_card

	mov	(4,sp),d2			/* saved: the look itself as it was */
	mov	d2,d0
	asl	6,d0
	mov	d0,a0
	add	own_rec,a0
	mov	a0,a1
	add	NREC,a0
	mov	16,d0
	call	sv_words,[],0
	mov	d2,a0
	add	sat_d,a0
	clr	d0
	movbu	d0,(a0)
	mov	d0,(li_sel)
	inc	d0
	mov	d0,(gr_pend)
	call	gr_apply,[],0
	mov	li_buf,a3			/* "01: Velvia v2" */
	mov	(sv_n),d0
	call	ls_two,[],0
	add	2,a3
	mov	0x3a,d0
	movbu	d0,(a3)
	mov	0x20,d0
	movbu	d0,(1,a3)
	add	2,a3
	mov	(sv_rec),a1
	add	48,a1
	call	ls_name,[],0
	mov	W_MT + 1,d0
	mov	li_buf,a1
	call	li_text,[],0
	call	sv_pub,[],0			/* and there it is */
	cmp	0,d0
	beq	8f				/* (a photo began meanwhile: b2_ev does it later) */
	mov	(sv_n),d0
	mov	d0,(ls_want)
	mov	618,d0
	mov	MY_VIVID,d1
	call	AF_W,[d2,d3],12
	call	ls_fit,[],0
8:	call	ls_show,[],0
	call	li_update,[],0
	call	ls_foot,[],0
	mov	sv_t0,a0
	mov	0,a1
	bra	.Lsv_say
.Lsv_mem:
	mov	sv_t5,a0
	mov	sv_t9,a1
	bra	.Lsv_say
.Lsv_card:
	mov	sv_t5,a0
	mov	sv_t3,a1
.Lsv_free:
	movm	[a2,a3],(sp)
	add	-4,sp
	mov	a0,a2
	mov	a1,a3
	mov	(sv_buf),a0
	call	SCHEAP_PHYFREE,[],4
	clr	d0
	mov	d0,(sv_buf)
	mov	a2,a0
	mov	a3,a1
	add	4,sp
	movm	(sp),[a2,a3]
.Lsv_say:
	call	sv_show,[],0
	ret	[d2,d3,a2,a3],28

/* sv_pub: My Looks in memory := the new file, if no photo is in work (d0 = 1), and the rear dial on */
sv_pub:
	mov	(POOL_USED),d0
	cmp	0,d0
	beq	1f
	clr	d0
	retf	[],0
1:	movm	[d2,a2],(sp)
	add	-4,sp
	mov	(pk_mem),a2
	add	MY_NO * PK_MAX,a2
	mov	a2,a0
	mov	(sv_buf),a1
	add	PK_MAX,a1
	mov	PK_MAX / 4,d0
	call	sv_words,[],0
	mov	(sv_buf),a0
	call	SCHEAP_PHYFREE,[],4
	clr	d0
	mov	d0,(sv_buf)
	call	pk_mono,[],0
	mov	a2,(pk_at + 4 * MY_NO)
	clr	d0
	movbu	d0,(pk_why + MY_NO)
	mov	CF_BITS,d0			/* Custom Features > Extra Look Packs on, or the dial would not reach it */
	mov	2,d1
	mov	0,a0
	call	PROP_READ,[d2,d3],12
	mov	d0,d1
	lsr	8,d1
	and	0xff,d1
	cmp	0x50,d1
	beq	2f
	mov	1,d0
2:	and	0xff,d0
	btst	8,d0
	bne	3f
	or	8,d0
	add	0x5000,d0
	mov	d0,a1
	mov	CF_BITS,d0
	mov	2,d1
	mov	0,a0
	call	PROP_WRITE,[d2],28
3:	mov	1,d0
	call	pk_tabs,[],0
	mov	1,d0
	ret	[d2,a2],12

/* sv_put(a0 = path): the new file there, read back. d0 = 1 if it is good */
sv_put:
	movm	[d2,d3,a2,a3],(sp)
	add	-12,sp
	mov	a0,(4,sp)
	mov	sv_w,a1
	call	FILEIF_FOPEN,[],4
	cmp	0,a0
	beq	8f
	mov	a0,a3
	mov	(sv_buf),a0
	add	PK_MAX,a0
	mov	1,d0
	mov	(sv_size),d1
	mov	a3,a1
	call	FILEIF_FWRITE,[d2,d3,a2,a3],0x18
	mov	d0,d2
	mov	a3,a0
	call	FILEIF_FCLOSE,[d2,a2,a3],0x10
	mov	(sv_size),d3
	cmp	d2,d3
	bne	8f
	mov	(sv_buf),a2			/* (what was read before is not needed any more) */
	mov	(4,sp),a0
	call	pk_read,[],0
	cmp	0,d0
	beq	8f
	mov	a2,a3
	add	PK_MAX,a3
	lsr	2,d3
1:	mov	(a2),d0
	mov	(a3),d1
	cmp	d0,d1
	bne	8f
	inc4	a2
	inc4	a3
	add	-1,d3
	bne	1b
	mov	1,d0
	ret	[d2,d3,a2,a3],28
8:	clr	d0
	ret	[d2,d3,a2,a3],28

/* a1 = the extension (16 B) of look d0 (gr_idx) in LOOKS.BIN; zeros if it has none. Keeps a0. Uses d0, d1 */
sv_ext:
	cmp	NCOL,d0				/* a B&W stock */
	bcc	8f
	mov	(PACK),a1
	movhu	(4,a1),d1
	cmp	4,d1
	bne	8f
	movhu	(24,a1),d1
	asl	6,d1
	add	64,a1
	add	d1,a1
	asl	4,d0
	add	d0,a1
	retf	[],0
8:	mov	sv_zero,a1
	retf	[],0

/* the new record of a B&W look as the Control Panel takes it: see above */
sv_mono:
	mov	(sv_rec),a0
	movbu	(45,a0),d0
	cmp	1,d0
	bne	9f
	mov	2,d0
	movbu	d0,(46,a0)
	clr	d1
	mov	d1,(40,a0)			/* 40..44, and 38, 39 below */
	movbu	d1,(44,a0)
	movbu	(a0),d0
	movbu	d0,(38,a0)
	movbu	(1,a0),d0
	movbu	d0,(39,a0)
	movbu	(2,a0),d0
	movbu	d0,(40,a0)
	mov	d1,(a0)
	mov	d1,(4,a0)
	mov	d1,(8,a0)
9:	retf	[],0

/* the new record's name: the look's with v2, or the first number My Looks has not yet (a2 = the file as it is, d2 = its looks): "Velvia v2",
 * without the blank ("Portra 400v2") or with less of the name if it gets longer than 12. The Control Panel wants no two alike, whatever the case */
sv_name:
	movm	[d2,d3,a2,a3],(sp)
	add	-16,sp				/* (4) the number (8) the name's length (12) records */
	mov	d2,(12,sp)
	mov	2,d0
	mov	d0,(4,sp)
	mov	(sv_rec),a3
	add	48,a3
	mov	own_buf,a0			/* the look's own name */
	mov	a3,a1
	clr	d2
1:	movbu	(a1),d0
	cmp	0x20,d0
	bcs	2f
	movbu	d0,(a0)
	inc	a0
	inc	a1
	inc	d2
	cmp	12,d2
	bne	1b
2:	cmp	0,d2				/* without the blanks at its end */
	beq	3f
	mov	own_buf - 1,a0
	add	d2,a0
	movbu	(a0),d0
	cmp	0x20,d0
	bne	3f
	add	-1,d2
	bra	2b
3:	mov	d2,(8,sp)
.Lsn_try:
	mov	(8,sp),d2
	mov	2,d3				/* d3 = "v2" 's length, or "v10" 's */
	mov	(4,sp),d0
	cmp	10,d0
	bcs	1f
	inc	d3
1:	clr	d1				/* d1 = 1: a blank between */
	mov	d2,d0
	add	d3,d0
	cmp	12,d0
	bcc	2f
	inc	d1
	bra	3f
2:	mov	12,d2				/* only what fits of it */
	sub	d3,d2
	mov	(8,sp),d0
	cmp	d2,d0				/* (shorter than that already) */
	bcc	3f
	mov	d0,d2
3:	clr	d0				/* 48..60 empty; 61 and 62 are the tints */
	mov	d0,(a3)
	mov	d0,(4,a3)
	mov	d0,(8,a3)
	movbu	d0,(12,a3)
	mov	own_buf,a1
	mov	a3,a0
	cmp	0,d2
	beq	5f
4:	movbu	(a1),d0
	inc	a1
	movbu	d0,(a0)
	inc	a0
	add	-1,d2
	bne	4b
5:	cmp	0,d1
	beq	6f
	mov	0x20,d0
	movbu	d0,(a0)
	inc	a0
6:	mov	0x76,d0
	movbu	d0,(a0)
	inc	a0
	mov	(4,sp),d0
	clr	d1
7:	cmp	10,d0
	bcs	8f
	add	-10,d0
	inc	d1
	bra	7b
8:	cmp	0,d1
	beq	9f
	add	0x30,d1
	movbu	d1,(a0)
	inc	a0
9:	add	0x30,d0
	movbu	d0,(a0)

	mov	(12,sp),d2			/* is it there already? */
	cmp	0,d2
	beq	.Lsn_done
	mov	a2,a1
	add	64 + 48,a1
1:	mov	a1,(sv_at)
	mov	a3,a0
	mov	12,d3
2:	movbu	(a0),d0
	inc	a0
	call	sv_low,[],0
	mov	d0,d1
	movbu	(a1),d0
	inc	a1
	call	sv_low,[],0
	cmp	d0,d1
	bne	3f
	add	-1,d3
	bne	2b
	mov	(4,sp),d0			/* it is: the next number */
	inc	d0
	mov	d0,(4,sp)
	bra	.Lsn_try
3:	mov	(sv_at),a1
	add	64,a1
	add	-1,d2
	bne	1b
.Lsn_done:
	ret	[d2,d3,a2,a3],32

/* d0 = the letter d0, small; an empty place is a blank */
sv_low:	cmp	0,d0
	bne	1f
	mov	0x20,d0
1:	cmp	0x41,d0
	bcs	2f
	cmp	0x5b,d0
	bcc	2f
	add	0x20,d0
2:	retf	[],0

/* sv_show(a0, a1 = two lines; a1 = 0: the second is there already): the message over the settings, until the next key or dial */
sv_show:
	movm	[a2],(sp)
	add	-4,sp
	mov	a1,a2
	mov	a0,a1
	mov	W_MT,d0
	call	li_text,[],0
	cmp	0,a2
	beq	1f
	mov	W_MT + 1,d0
	mov	a2,a1
	call	li_text,[],0
1:	mov	1,d0
	mov	d0,(sv_msg)
	mov	213 | 82 << 16,d0
	mov	W_MF,d1
	call	li_place,[],0
	mov	215 | 78 << 16,d0
	mov	W_MG,d1
	call	li_place,[],0
	mov	220 | 32 << 16,d0
	mov	W_MT,d1
	call	li_place,[],0
	mov	252 | 32 << 16,d0
	mov	W_MT + 1,d1
	call	li_place,[],0
	ret	[a2],8

/* sv_key(d2 = a code): the message goes with the next press or turn of a dial */
sv_key:
	mov	(sv_msg),d0
	cmp	0,d0
	beq	9f
	mov	d2,d0
	lsr	8,d0
	cmp	0x90,d0
	bne	9f
	mov	(gr_eat),d0			/* the release of the press that saved */
	cmp	d0,d2
	beq	9f
	movm	[d2],(sp)
	add	-4,sp
	clr	d0
	mov	d0,(sv_msg)
	mov	W_MT + 1,d2
1:	mov	d2,d0
	clr	d1
	call	li_vis,[],0
	add	-1,d2
	cmp	W_MF - 1,d2
	bne	1b
	ret	[d2],8
9:	retf	[],0

sv_w:	.asciz	"w"
sv_row:	.asciz	"Save to My Looks"
sv_t0:	.asciz	"Saved to My Looks"
sv_t1:	.asciz	"Not saved yet"
sv_t2:	.asciz	"Photos are being written"
sv_t3:	.asciz	"Check the card"
sv_t5:	.asciz	"Not saved"
sv_t6:	.asciz	"MYLOOKS.BIN is damaged"
sv_t7:	.asciz	"My Looks is full"
sv_t8:	.asciz	"It holds 29 looks"
sv_t9:	.asciz	"No memory free"

	.section .work, "aw", @nobits
	.balign	4
	.global	sv_msg, sv_buf
sv_buf:		.space	4			/* a save's memory; not 0 after it: the new file waits for a photo in work (b2_ev) */
sv_rec:		.space	4			/* the new record in it */
sv_n:		.space	4
sv_size:	.space	4
sv_at:		.space	4
sv_msg:		.space	4			/* the message is showing */
sv_zero:	.space	16
	.text
