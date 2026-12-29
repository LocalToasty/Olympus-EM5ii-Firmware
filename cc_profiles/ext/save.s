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
	.equ	MY_VIVID,	3

	.equ	EV_DEL,		0x9016			/* the bin; its release does not come here */
	.equ	OP_ADD,		0			/* a new look, OP_UPD: over the one showing, OP_DEL: without it */
	.equ	OP_UPD,		1
	.equ	OP_DEL,		2

	.text
/* d0 = 1 if the look showing (sv_anyi: look d0, by gr_idx's number) differs from its own. Uses d1, a0, a1 */
sv_any:
	add	-8,sp
	mov	(li_ro),d0
	cmp	0,d0
	bne	8f
	call	gr_idx,[],0
	bra	1f
sv_anyi:
	add	-8,sp
1:	mov	d0,(4,sp)
	call	ed_owni,[],0
	mov	a0,a1
	mov	(4,sp),d0
	call	ed_wanti,[],0
	call	sv_same,[],0
	xor	1,d0
	ret	[],8
8:	clr	d0
	ret	[],8

/* d0 (> 0) words from a1 to a0. Uses d1; both end past them */
sv_words:
	mov	(a1),d1
	inc4	a1
	mov	d1,(a0)
	inc4	a0
	add	-1,d0
	bne	sv_words
	retf	[],0

/* d0 = 1 if the look showing on the list is one of My Looks (and may be changed) */
sv_mine:
	mov	(li_have),d0
	cmp	0,d0
	beq	1f
	mov	(li_pk),d0
	cmp	MY_NO + 1,d0
	bne	1f
	mov	1,d0
	retf	[],0
1:	clr	d0
	retf	[],0

/* d0 = 1 if the row Save has something to do: any look of another slot, changed or not (issue 11: My Looks as favourites); in My Looks a changed one.
 * The row is only there for a look that can be changed (li_have, not li_ro) */
sv_ok:
	add	-4,sp
	call	sv_mine,[],0
	xor	1,d0
	bne	9f
	call	sv_any,[],0
9:	ret	[],4

/* RIGHT or OK on the row Save: at once from another pack; in My Looks it asks first. sv_del: the bin */
sv_go:
	add	-4,sp
	call	sv_mine,[],0
	cmp	0,d0
	beq	1f
	mov	1,d0
	call	sv_quest,[],0
	ret	[],4
1:	mov	OP_ADD,d0
	call	sv_do,[],0
	ret	[],4
sv_del:
	add	-4,sp
	call	sv_mine,[],0
	mov	(gr_open),d1			/* (not over an open row) */
	xor	1,d0
	or	d1,d0
	bne	1f
	mov	2,d0
	call	sv_quest,[],0
1:	ret	[],4

/* sv_part: d2 items of d3 words each from a1 to a0 (which ends past them): all of them, or without item sv_k, or for a look (16 words) with the changed one there */
sv_part:
	cmp	0,d2
	bne	1f
	retf	[],0
1:	movm	[d2,a2,a3],(sp)
	add	-8,sp
	clr	d0
	mov	d0,(4,sp)
1:	mov	(sv_op),d0
	cmp	OP_ADD,d0
	beq	5f
	mov	(sv_k),d1
	mov	(4,sp),d0
	cmp	d0,d1
	bne	5f
	mov	(sv_op),d0
	cmp	OP_DEL,d0
	beq	7f
	cmp	16,d3
	bne	5f
	mov	a0,a2
	mov	a1,a3
	call	ed_want,[],0
	mov	a0,a1
	mov	a2,a0
	mov	16,d0
	call	sv_words,[],0
	mov	a3,a1
	bra	7f
5:	mov	d3,d0
	call	sv_words,[],0
	bra	8f
7:	mov	d3,d0
	asl2	d0
	add	d0,a1
8:	mov	(4,sp),d0
	inc	d0
	mov	d0,(4,sp)
	add	-1,d2
	bne	1b
	ret	[d2,a2,a3],20

/* sv_do(d0 = OP_*) with the look showing */
sv_do:
	movm	[d2,d3,a2,a3],(sp)
	add	-12,sp				/* (4) the look's number (gr_idx) (8) for a moment */
	mov	d0,d2
	mov	(POOL_USED),d0			/* a photo in work may be using My Looks */
	mov	(sv_buf),d1
	or	d1,d0
	beq	1f
	mov	sv_t1,a0
	mov	sv_t2,a1
	bra	.Lsv_say
1:	mov	d2,(sv_op)
	call	gr_idx,[],0
	mov	d0,(4,sp)
	mov	(li_slot),d0
	add	-1,d0
	mov	d0,(sv_k)
	call	pk_first,[],0			/* the packs' memory, and the others read, if that was not yet */
	cmp	0,d0
	beq	.Lsv_mem
	mov	8192,d0
	call	SCHEAP_PHYALLOC,[],4
	cmp	0,a0
	beq	.Lsv_mem
	mov	a0,(sv_buf)			/* the file as it is, behind it the new one */
	mov	a0,a2
	call	pk_mine,[],0
	cmp	0,d0
	bne	2f
	mov	(pk_err),d0
	cmp	1,d0
	beq	1f
	mov	sv_t5,a0
	mov	sv_t6,a1
	bra	.Lsv_free
1:	mov	(sv_op),d0
	cmp	OP_ADD,d0
	bne	.Lsv_other
	mov	pk_std,a0			/* none: if the card can be read at all. LOOKS.BIN's header will do for ours */
	call	pk_read,[],0
	cmp	0,d0
	beq	.Lsv_card
	clr	d2
	bra	5f
2:	movhu	(24,a2),d2			/* d2 = its looks */
	mov	(sv_op),d0
	cmp	OP_ADD,d0
	bne	3f
	cmp	NCOL,d2
	bcs	4f
	mov	sv_t7,a0
	mov	sv_t8,a1
	bra	.Lsv_free
3:	mov	(sv_k),d0			/* one of them changes or goes: is it the one that shows? */
	cmp	d2,d0
	bcc	.Lsv_other
	asl	6,d0
	mov	a2,a3
	add	64,a3
	add	d0,a3
	call	ed_own,[],0
	mov	a3,a1
	call	sv_same,[],0
	cmp	0,d0
	beq	.Lsv_other
4:	movhu	(4,a2),d0			/* an old pack has no extensions: zeros */
	cmp	4,d0
	beq	5f
	mov	d2,d0
	asl	6,d0
	mov	a2,a0
	add	64,a0
	add	d0,a0
	mov	d2,d1
	asl2	d1
	clr	d0
4:	mov	d0,(a0)
	inc4	a0
	add	-1,d1
	bne	4b

5:	mov	a2,a3				/* the new file: header, records, extensions */
	add	PK_MAX,a3
	mov	a3,a0
	mov	a2,a1
	mov	16,d0
	call	sv_words,[],0
	mov	16,d3
	call	sv_part,[],0
	mov	(sv_op),d0
	cmp	OP_ADD,d0
	bne	6f
	mov	a0,(sv_rec)
	mov	a0,(8,sp)
	call	ed_want,[],0
	mov	a0,a1
	mov	(8,sp),a0
	mov	16,d0
	call	sv_words,[],0
6:	mov	d2,d0
	asl	6,d0
	mov	a2,a1
	add	64,a1
	add	d0,a1
	mov	4,d3
	call	sv_part,[],0
	mov	(sv_op),d0
	cmp	OP_DEL,d0
	beq	7f
	cmp	OP_UPD,d0
	beq	8f
	mov	(4,sp),d0
	call	sv_ext,[],0			/* a1 = the look's own */
	mov	4,d0
	call	sv_words,[],0
	call	sv_name,[],0
	inc	d2
	bra	9f
7:	add	-1,d2
	bra	9f
8:	mov	(sv_k),d0
	asl	6,d0
	add	64,d0
	add	a3,d0
	mov	d0,(sv_rec)
9:	mov	d2,(sv_n)			/* d2 = how many now */
	cmp	0,d2
	beq	.Lsv_last
	mov	a3,a0
	add	64,a0
	mov	d2,d0
	call	sv_mono,[],0

	mov	4,d0				/* the header */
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
	mov	(pk_via),d0
	cmp	0,d0
	beq	1f
	mov	pk_my,a2
	mov	pk_bak,a3
1:	mov	a2,a0				/* a longer old file would keep its end: the firmware's open never cuts one off */
	call	FILEIF_REMOVE,[d2,a2,a3],24	/* (no matter if there was none) */
	mov	a2,a0
	call	sv_put,[],0
	cmp	0,d0
	beq	.Lsv_card
	mov	(sv_op),d0			/* the second is shorter than the new, but not after a delete: then it has to go first as well, */
	cmp	OP_DEL,d0			/* and until it is back MYLOOKS.NEW says that the backup counts (pk_mine) */
	bne	2f
	mov	pk_mrk,a0
	mov	sv_w,a1
	call	FILEIF_FOPEN,[],4
	cmp	0,a0
	beq	.Lsv_card
	call	FILEIF_FCLOSE,[d2,a2,a3],0x10
	mov	pk_mrk,a0
	call	pk_there,[],0
	cmp	0,d0
	beq	.Lsv_card
	mov	a3,a0
	call	FILEIF_REMOVE,[d2,a2,a3],24
2:	mov	a3,a0
	call	sv_put,[],0
	cmp	0,d0
	beq	.Lsv_card
	mov	pk_mrk,a0
	call	FILEIF_REMOVE,[d2,a2,a3],24
	bra	3f
.Lsv_last:					/* the last one goes: no file at all, as before the first save */
	mov	pk_my,a0
	call	FILEIF_REMOVE,[d2,a2,a3],24
	mov	pk_my,a0
	call	pk_there,[],0
	cmp	0,d0
	bne	.Lsv_card
	mov	pk_bak,a0
	call	FILEIF_REMOVE,[d2,a2,a3],24
	mov	pk_mrk,a0
	call	FILEIF_REMOVE,[d2,a2,a3],24

3:	mov	(sv_op),d2			/* done. d2 = OP_* */
	cmp	OP_ADD,d2
	bne	4f
	call	ed_own,[],0			/* saved: the look itself as it was */
	mov	a0,a1
	call	ed_want,[],0
	mov	16,d0
	call	sv_words,[],0
	mov	(4,sp),d0
	mov	d0,a0
	add	sat_d,a0
	clr	d0
	movbu	d0,(a0)
	inc	d0
	mov	d0,(gr_pend)
	call	gr_apply,[],0
4:	mov	li_buf,a3			/* the message's second line: "01: Velvia v2"; of a deleted one just the name */
	cmp	OP_DEL,d2
	bne	5f
	call	ed_own,[],0
	mov	a0,a1
	bra	7f
5:	mov	(sv_n),d0
	cmp	OP_ADD,d2
	beq	6f
	mov	(sv_k),d0
	inc	d0
6:	call	ls_two,[],0
	add	2,a3
	mov	0x3a,d0
	movbu	d0,(a3)
	mov	0x20,d0
	movbu	d0,(1,a3)
	add	2,a3
	mov	(sv_rec),a1
7:	add	48,a1
	call	ls_name,[],0
	mov	W_MT + 1,d0
	mov	li_buf,a1
	call	li_text,[],0
	mov	(li_slot),d3			/* where to: the new one; else the same place */
	cmp	OP_ADD,d2
	bne	8f
	mov	(sv_n),d3
8:	call	sv_pub,[],0			/* and there it is */
	cmp	0,d0
	beq	9f				/* (a photo began meanwhile: b2_ev does it later) */
	mov	d3,(ls_want)
	cmp	OP_ADD,d2
	bne	9f
	mov	618,d0
	mov	MY_VIVID,d1
	call	AF_W,[d2,d3],12
9:	call	sv_redo,[],0
	mov	sv_t0,a0
	cmp	OP_ADD,d2
	beq	1f
	mov	sv_d1,a0
	cmp	OP_UPD,d2
	beq	1f
	mov	sv_d2,a0
1:	mov	0,a1
	bra	.Lsv_say
.Lsv_mem:
	mov	sv_t5,a0
	mov	sv_t9,a1
	bra	.Lsv_say
.Lsv_other:					/* another card, or a file changed on a computer: not over a look that is not this one */
	mov	sv_t5,a0
	mov	sv_ta,a1
	bra	.Lsv_free
.Lsv_card:
	mov	sv_t5,a0
	mov	sv_t3,a1
.Lsv_free:
	mov	a0,a2
	mov	a1,a3
	mov	(sv_buf),a0
	call	SCHEAP_PHYFREE,[],4
	clr	d0
	mov	d0,(sv_buf)
	mov	a2,a0
	mov	a3,a1
.Lsv_say:
	call	sv_show,[],0
	ret	[d2,d3,a2,a3],28

/* the list and the settings anew: the slot may be past the end now */
sv_redo:
	add	-4,sp
	call	ls_fit,[],0
	call	ls_show,[],0
	call	li_update,[],0
	call	ls_foot,[],0
	ret	[],4

/* sv_pub: My Looks in memory := the new file, if no photo is in work (d0 = 1), and the rear dial on. Changes to its other looks that are not saved yet stay */
sv_pub:
	mov	(POOL_USED),d0
	cmp	0,d0
	beq	1f
	clr	d0
	retf	[],0
1:	movm	[d2,d3,a2,a3],(sp)
	add	-16,sp				/* (4) how many there were (8) their own copy (12) sat_d's first */
	mov	(sv_n),d0
	cmp	0,d0
	bne	1f
	mov	d0,(pk_at + 4 * MY_NO)		/* none left */
	inc	d0
	movbu	d0,(pk_why + MY_NO)
	bra	.Lsp_on
1:	mov	(sv_buf),a2
	add	PK_MAX,a2
	call	pk_mono,[],0
	mov	(ed_pw),a3
	cmp	0,a3
	beq	.Lsp_live
	add	MY_NO * PK_MAX,a3		/* a3 = the copy to change */
	mov	(ed_po),a0
	add	MY_NO * PK_MAX,a0
	mov	a0,(8,sp)
	movhu	(24,a0),d0
	mov	(pk_at + 4 * MY_NO),d1
	cmp	0,d1
	bne	2f
	clr	d0
2:	mov	d0,(4,sp)
	mov	a3,a0
	mov	a2,a1
	mov	16,d0
	call	sv_words,[],0
	clr	d2				/* d2 = its place now, d3 = before */
3:	mov	d2,d3
	mov	(sv_op),d0
	cmp	OP_DEL,d0
	bne	4f
	mov	(sv_k),d0
	cmp	d0,d2
	bcs	4f
	inc	d3
4:	mov	d2,d0				/* a1 = the new record */
	asl	6,d0
	mov	a2,a1
	add	64,a1
	add	d0,a1
	clr	d0
	mov	d0,(12,sp)			/* its saturation's shift */
	mov	(4,sp),d0
	cmp	d0,d3
	bcc	6f
	mov	d3,d0
	asl	6,d0
	mov	(8,sp),a0
	add	64,a0
	add	d0,a0
	call	sv_same,[],0
	cmp	0,d0
	beq	6f
	mov	d3,d0				/* it was there before: with its change, if there is one */
	asl	6,d0
	mov	a3,a1
	add	64,a1
	add	d0,a1
	mov	d3,d0
	mov	d0,a0
	add	sat_d + IX_PK + 32 * MY_NO,a0
	movbu	(a0),d0
	mov	d0,(12,sp)
6:	mov	d2,d0
	mov	d0,a0
	add	sat_d + IX_PK + 32 * MY_NO,a0
	mov	(12,sp),d0
	movbu	d0,(a0)
	mov	d2,d0
	asl	6,d0
	mov	a3,a0
	add	64,a0
	add	d0,a0
	mov	16,d0
	call	sv_words,[],0
	inc	d2
	mov	(sv_n),d0
	cmp	d0,d2
	bne	3b
	mov	d2,d0				/* the extensions */
	asl	6,d0
	add	64,d0
	mov	a3,a0
	add	d0,a0
	mov	a2,a1
	add	d0,a1
	mov	d2,d0
	asl2	d0
	call	sv_words,[],0
	mov	(8,sp),a0
	mov	a2,a1
	mov	PK_MAX / 4,d0
	call	sv_words,[],0
.Lsp_live:
	mov	(pk_mem),a0
	add	MY_NO * PK_MAX,a0
	mov	a0,(pk_at + 4 * MY_NO)
	mov	a2,a1
	mov	PK_MAX / 4,d0
	call	sv_words,[],0
	clr	d0
	movbu	d0,(pk_why + MY_NO)
.Lsp_on:
	mov	(sv_buf),a0
	call	SCHEAP_PHYFREE,[],4
	clr	d0
	mov	d0,(sv_buf)
	mov	1,d0
	mov	d0,(gr_pend)
	mov	(pk_on),d0			/* the other packs stay on (2) or off */
	and	2,d0
	call	pk_tabs,[],0
	call	gr_apply,[],0			/* the other changes back over it */
	mov	1,d0
	ret	[d2,d3,a2,a3],32

/* sv_same(a0, a1 = two records): d0 = 1 if they are the same. Keeps a0, a1. Uses d1 */
sv_same:
	movm	[d2],(sp)
	mov	60,d1
1:	mov	(d1,a0),d0
	mov	(d1,a1),d2
	cmp	d0,d2
	bne	2f
	add	-4,d1
	bge	1b
	mov	1,d0
	ret	[d2],4
2:	clr	d0
	ret	[d2],4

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

/* a1 = the extension (16 B) of look d0 (gr_idx) in its own pack; zeros if it has none. Keeps a0. Uses d0, d1 */
sv_ext:
	add	-4,sp
	cmp	IX_PK,d0
	bcs	1f
	add	-IX_PK,d0
	mov	d0,a1
	lsr	5,d0
	mov	PK_MAX,d1
	mulu	d1,d0
	mov	(ed_po),d1
	add	d0,d1
	mov	a1,d0
	mov	d1,a1
	and	31,d0
	bra	2f
1:	cmp	NCOL,d0				/* a B&W stock */
	bcc	8f
	mov	(PACK),a1
2:	movhu	(4,a1),d1
	cmp	4,d1
	bne	8f
	movhu	(24,a1),d1
	asl	6,d1
	add	64,a1
	add	d1,a1
	asl	4,d0
	add	d0,a1
	ret	[],4
8:	mov	sv_zero,a1
	ret	[],4

/* sv_mono(a0 = a pack's first record, d0 = how many): B&W looks as the Control Panel takes them: see above. Uses d1, a1 */
sv_mono:
	mov	d0,a1
1:	movbu	(45,a0),d0
	cmp	1,d0
	bne	2f
	mov	2,d0
	movbu	d0,(46,a0)
	movbu	(a0),d0
	movbu	(1,a0),d1
	add	d1,d0
	movbu	(2,a0),d1
	add	d1,d0
	cmp	128,d0				/* no weights: hues, or nothing */
	bne	2f
	clr	d1
	mov	d1,(40,a0)			/* 40..44; 38, 39 below */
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
2:	add	64,a0
	add	-1,a1
	cmp	0,a1
	bne	1b
	retf	[],0

/* the new record's name: an unchanged look's stays, if My Looks has none like it; else the look's with v2, or the first number My Looks has not yet (a2 = the file as it is, d2 = its looks): "Velvia v2",
 * without the blank ("Portra 400v2") or with fewer letters if it gets longer than 12; a number at its end stays. The Control Panel wants no two alike, whatever the case */
sv_name:
	movm	[d2,d3,a2,a3],(sp)
	add	-20,sp				/* (4) the number, 1 = none (8) the name's length (12) records (16) the length with a number of ours */
	mov	d2,(12,sp)
	call	sv_any,[],0
	inc	d0
	mov	d0,(4,sp)
	mov	(sv_rec),a3
	add	48,a3
	mov	li_u16,a0			/* the look's own name */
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
	mov	li_u16 - 1,a0
	add	d2,a0
	movbu	(a0),d0
	cmp	0x20,d0
	bne	3f
	add	-1,d2
	bra	2b
3:	mov	d2,(16,sp)
	mov	d2,d3				/* and without a number of ours: "Velvia v2" becomes "Velvia v3" */
	clr	d1
1:	cmp	0,d3
	beq	3f
	mov	li_u16 - 1,a0
	add	d3,a0
	movbu	(a0),d0
	cmp	0x30,d0
	bcs	2f
	cmp	0x3a,d0
	bcc	2f
	add	-1,d3
	inc	d1
	bra	1b
2:	cmp	0,d1
	beq	3f
	cmp	2,d1
	bhi	3f
	or	0x20,d0
	cmp	0x76,d0
	bne	3f
1:	add	-1,d3
	beq	3f
	mov	li_u16 - 1,a0
	add	d3,a0
	movbu	(a0),d0
	cmp	0x20,d0
	beq	1b
	mov	d3,d2
3:	mov	d2,(8,sp)
.Lsn_try:
	clr	d1
	mov	(16,sp),d2
	mov	(4,sp),d0
	cmp	1,d0
	beq	3f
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
.Lsn_cut:
	mov	(8,sp),d0
	cmp	d2,d0
	bls	.Lsn_fit
	mov	li_u16 - 1,a0			/* a letter less, the last before the number at its end: "Kodachrome64" becomes "Kodachro64v2" */
	add	d0,a0
	add	-1,d0
	mov	d0,(8,sp)
	clr	d3
1:	movbu	(a0),d0
	movbu	d3,(a0)
	cmp	0x30,d0
	bcs	.Lsn_cut
	cmp	0x3a,d0
	bcc	.Lsn_cut
	mov	d0,d3
	add	-1,a0
	cmp	li_u16 - 1,a0
	bne	1b
	bra	.Lsn_cut
.Lsn_fit:
	mov	d0,d2
3:	clr	d0				/* 48..60 empty; 61 and 62 are the tints */
	mov	d0,(a3)
	mov	d0,(4,a3)
	mov	d0,(8,a3)
	movbu	d0,(12,a3)
	mov	li_u16,a1
	mov	a3,a0
	cmp	0,d2
	beq	5f
4:	movbu	(a1),d0
	inc	a1
	movbu	d0,(a0)
	inc	a0
	add	-1,d2
	bne	4b
5:	mov	(4,sp),d0
	cmp	1,d0
	beq	.Lsn_cmp
	cmp	0,d1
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

.Lsn_cmp:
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
	ret	[d2,d3,a2,a3],36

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

/* sv_show(a0, a1 = two lines; a1 = 0: the second is there already): the message over the settings, until the next key or dial, or MSG_MS */
	.equ	MSG_MS,		4000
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
	mov	TM_MSG,d0			/* and for so long, at most (b2_ev) */
	mov	MSG_MS,d1
	call	TIMER_START,[d2,d3],12
	ret	[a2],8

	.equ	Q_W,		336			/* the width of its text */
	.equ	Q_Y,		186			/* the question's box: its top; lines 32 apart */
/* sv_quest(d0 = 1: "Velvia v2 has changed", Update, Save as, Cancel; 2: "Delete Velvia v2?", Cancel, Delete) */
sv_quest:
	movm	[d2,d3,a2,a3],(sp)
	add	-4,sp
	mov	d0,(sv_ask)
	mov	d0,d2
	clr	d0
	mov	d0,(sv_pick)
	mov	li_buf,a3
	cmp	1,d2
	beq	1f
	mov	sv_q2,a1
	call	li_cats,[],0
1:	call	ed_own,[],0
	mov	a0,a1
	add	48,a1
	mov	a3,a2
	call	ls_name,[],0
	mov	a2,a0
	mov	Q_W - 111,d1			/* "Delete " and "?" */
	cmp	1,d2
	bne	2f
	call	ls_wid,[],0
	mov	sv_q1,a1
	cmp	Q_W - 177,d0			/* " has changed" */
	ble	1f
	mov	a2,a0
	mov	Q_W - 120,d1			/* or else " changed" */
	call	ls_cut,[],0
	mov	sv_q1b,a1
1:
	call	li_cats,[],0
	bra	3f
2:	call	ls_cut,[],0
	mov	0x3f,d0
	movbu	d0,(a3)
	clr	d0
	movbu	d0,(1,a3)
3:	mov	W_MT,d0
	mov	li_buf,a1
	call	li_text,[],0
	mov	5,d3				/* d3 = its lines + 1 */
	sub	d2,d3
	mov	d3,d0				/* the box: 10 + 32 a line */
	asl	5,d0
	add	10,d0
	asl	16,d0
	or	Q_Y,d0
	mov	W_MF,d1
	call	li_place,[],0
	mov	d3,d0
	asl	5,d0
	add	6,d0
	asl	16,d0
	or	Q_Y + 2,d0
	mov	W_MG,d1
	call	li_place,[],0
	call	sv_bar,[],0
	mov	sv_w1,a2			/* the answers */
	cmp	1,d2
	beq	4f
	mov	sv_w2,a2
4:	clr	d2
5:	cmp	0,d2
	beq	6f
	mov	(a2),a1
	inc4	a2
	mov	d2,d0
	add	W_MT,d0
	call	li_text,[],0
6:	mov	d2,d0
	asl	5,d0
	add	Q_Y + 5,d0
	or	32 << 16,d0
	mov	d2,d1
	add	W_MT,d1
	call	li_place,[],0
	inc	d2
	cmp	d3,d2
	bne	5b
	ret	[d2,d3,a2,a3],20

/* the bar on the answer sv_pick */
sv_bar:
	add	-4,sp
	mov	W_MB,d0
	clr	d1
	call	li_vis,[],0
	mov	(sv_pick),d0
	asl	5,d0
	add	Q_Y + 5 + 32,d0
	or	32 << 16,d0
	mov	W_MB,d1
	call	li_place,[],0
	ret	[],4

/* sv_label: the row Save's words; with the bar on it, the key too */
sv_label:
	add	-4,sp
	mov	sv_row,a1
	mov	(li_pk),d0
	cmp	MY_NO + 1,d0			/* in My Looks it asks how */
	bne	1f
	mov	sv_rowm,a1
1:	mov	(li_sel),d0
	cmp	R_SAVE,d0
	bne	1f
	add	48,a1
1:	mov	W_SAVE,d0
	call	li_text,[],0
	ret	[],4

/* the message or the question goes */
sv_hide:
	movm	[d2],(sp)
	add	-4,sp
	mov	(sv_msg),d0
	cmp	0,d0
	beq	1f
	mov	TM_MSG,d0
	call	TIMER_STOP,[d2],8
1:	clr	d0
	mov	d0,(sv_msg)
	mov	d0,(sv_ask)
	mov	NWID - 1,d2
1:	mov	d2,d0
	clr	d1
	call	li_vis,[],0
	add	-1,d2
	cmp	W_MF - 1,d2
	bne	1b
	ret	[d2],8

/* sv_key(d2 = a code), before all else on the list: d0 = 1 if it was a question's. A message goes with the next press or turn of a dial */
sv_key:
	mov	(sv_ask),d0
	cmp	0,d0
	bne	3f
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
	add	-4,sp
	call	sv_hide,[],0
	cmp	EV_OK,d2			/* OK, MENU, INFO: that was all; the arrows and dials go on */
	beq	1f
	cmp	EV_MENU,d2
	beq	1f
	cmp	EV_INFO,d2
	bne	8f
1:	mov	d2,d0
	inc	d0
	mov	d0,(gr_eat)
	bra	.Lsk_ours
8:	clr	d0
	ret	[],4
9:	clr	d0
	retf	[],0

3:	add	-4,sp
	cmp	EV_REPEAT,d2
	beq	.Lsk_ours
	mov	(gr_eat),d0
	cmp	d0,d2
	bne	1f
	clr	d0
	mov	d0,(gr_eat)
	bra	.Lsk_ours
1:	cmp	EV_SUB,d2			/* a dial: no answer, and it turns */
	beq	2f
	cmp	EV_MAIN,d2
	bne	1f
2:	call	sv_hide,[],0
	bra	8b
1:	cmp	EV_DEL,d2
	beq	.Lsk_ours
	cmp	EV_UP,d2			/* what is no key (a half-press, the mode dial) goes on: the screen closes */
	bcs	8b
	cmp	EV_INFO,d2
	bhi	8b
	btst	1,d2				/* (another release) */
	bne	.Lsk_ours
	mov	d2,d0
	inc	d0
	mov	d0,(gr_eat)
	cmp	EV_RIGHT,d2
	beq	.Lsk_ours
	mov	(sv_pick),d1
	cmp	EV_UP,d2
	beq	4f
	cmp	EV_DOWN,d2
	beq	5f
	cmp	EV_OK,d2
	beq	6f
	call	sv_hide,[],0			/* LEFT, MENU, INFO: no */
	bra	.Lsk_ours
4:	cmp	0,d1
	beq	.Lsk_ours
	add	-1,d1
	bra	7f
5:	inc	d1
	mov	(sv_ask),d0			/* 3 answers, or 2 */
	add	d1,d0
	cmp	4,d0
	beq	.Lsk_ours
7:	mov	d1,(sv_pick)
	call	sv_bar,[],0
	bra	.Lsk_ours
6:	mov	(sv_ask),d0			/* OK: 1 Update, 2 Save as, 3 Cancel, 4 Cancel, 5 Delete */
	cmp	1,d0
	beq	1f
	mov	4,d0
1:	add	d1,d0
	mov	d0,(sv_pick)
	call	sv_hide,[],0
	mov	(sv_pick),d1
	mov	OP_UPD,d0
	cmp	1,d1
	beq	1f
	mov	OP_ADD,d0
	cmp	2,d1
	beq	1f
	mov	OP_DEL,d0
	cmp	5,d1
	bne	.Lsk_ours
1:	call	sv_do,[],0
.Lsk_ours:
	mov	1,d0
	ret	[],4

	.balign	4
sv_w1:	.long	sv_upd, sv_as, sv_can
sv_w2:	.long	sv_can, sv_dw
sv_w:	.asciz	"w"
sv_row:	.asciz	"Save to My Looks"		/* each 24 bytes (sv_label) */
	.space	7
sv_rowm: .asciz	"Save"
	.space	19
sv_rowk: .asciz	"Save to My Looks @A026@"
	.asciz	"Save @A026@"
sv_q1:	.asciz	" has changed"
sv_q1b:	.asciz	" changed"
sv_q2:	.asciz	"Delete "
sv_upd:	.asciz	"Update"
sv_as:	.asciz	"Save as"
sv_can:	.asciz	"Cancel"
sv_dw:	.asciz	"Delete"
sv_d1:	.asciz	"Updated"
sv_d2:	.asciz	"Deleted"
sv_ta:	.asciz	"Another MYLOOKS.BIN"
sv_t0:	.asciz	"Saved to My Looks"
sv_t1:	.asciz	"Not saved yet"
sv_t2:	.asciz	"Photos are being written"
sv_t3:	.asciz	"Check the card"
sv_t5:	.asciz	"Not saved"
sv_t6:	.asciz	"MYLOOKS.BIN is damaged"
sv_t7:	.asciz	"My Looks is full"
sv_t8:	.asciz	"It holds 32 looks"
sv_t9:	.asciz	"No memory free"

	.section .work, "aw", @nobits
	.balign	4
	.global	sv_msg, sv_buf, sv_ask, sv_pick, sv_op, sv_k, sv_n
sv_buf:		.space	4			/* a save's memory; not 0 after it: the new file waits for a photo in work (b2_ev) */
sv_rec:		.space	4			/* the new record in it */
sv_n:		.space	4
sv_size:	.space	4
sv_at:		.space	4
sv_op:		.space	4			/* what the save does: OP_* */
sv_k:		.space	4			/* to which look of My Looks, from 0 */
sv_ask:		.space	4			/* a question is showing: 1 Save, 2 Delete */
sv_pick:	.space	4			/* the answer its bar is on */
sv_msg:		.space	4			/* the message is showing */
sv_zero:	.space	16
	.text
