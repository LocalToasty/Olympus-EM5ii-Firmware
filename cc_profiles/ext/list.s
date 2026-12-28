/* SPDX-License-Identifier: Apache-2.0
 * list.s — the looks as a list of names: a screen of our own, GUI state 0x0206 (SS_REC child 6), panel 226 (notes/57). Included by lookinfo.s,
 * whose label helpers it shares: its widgets follow the info panel's in li_w.
 *
 * It opens where the Color Creator wheel would (Fn2's Multi Function and UP in the picture mode bar both come through state 0x0201, whose
 * enter hook has set the picture mode by then): ls_direct. Rear dial, UP, DOWN: the look; front dial: the slot (ls_slot); OK: out; MENU: out, with the picture mode it was opened from. The choice is written as the wheel
 * writes it: settings 617 (slot) and 618 (Vivid). Slot 0, stock Color Creator, is not in it:
 * with looks loaded the mode is Film (its icon: premf_img, its name: pk_str).
 */
	.equ	LS_STATE,	0x0206
	.equ	SAVED_MODE,	1512			/* where state 0x0201 keeps the picture mode it found */
	.equ	LROW,		9
	.equ	LPITCH,		41
	.equ	LY,		58			/* the first row's top */
	.equ	LTRK,		60			/* the scroll bar's top and height */
	.equ	LTRKH,		360
	/* widgets, in drawing order */
	.equ	LW_BOX,		NWID
	.equ	LW_LINE,	NWID + 1
	.equ	LW_MARK,	NWID + 2
	.equ	LW_TRK,		NWID + 3
	.equ	LW_THM,		NWID + 4
	.equ	LW_FOOT,	NWID + 5
	.equ	LW_HEAD,	NWID + 6
	.equ	LW_NUM,		NWID + 7		/* 9 */
	.equ	LW_NAM,		NWID + 16		/* 9 */
	.equ	LW_QUIT,	NWID + 25
	.equ	LW_WHL,		NWID + 26
	.equ	LW_DEL,		NWID + 27		/* what the bin does */
	.equ	LW_LOOK,	NWID + 28		/* what the rear dial does */
	.equ	LS_N,		29
	.equ	LNAMW,		210			/* a name's width */

	.text
/* state 0x0201's handler for EVT_DIRECT (0xa309), stock's only says 0x0202: the list if it is Color Creator and there are looks */
	.global	ls_list, ls_direct, ls_enter, ls_key, ls_build, ls_exit
ls_direct:
	movhu	(FN_SEL),d0
	cmp	FN_CC,d0
	bne	1f
	mov	(PACK),d0
	cmp	0,d0
	beq	2f
	mov	LS_STATE,d0
	retf	[],0
2:	add	-4,sp				/* Olympus's own wheel, which knows 0..29 only: a higher look number is from a card with looks */
	mov	617,d0
	call	GETTER_W,[],4
	cmp	29,d0
	ble	3f
	mov	617,d0
	clr	d1
	call	AF_W,[d2,d3],12
3:	mov	0x0202,d0
	ret	[],4
1:	mov	0x0202,d0
	retf	[],0

/* enter hook of state 0x0206 */
ls_enter:
	add	-8,sp
	mov	(PACK),a0
	call	ed_init,[],0
	clr	d0
	mov	d0,(ls_ok)
	mov	d0,(li_panel)
	mov	d0,(gr_open)
	mov	d0,(gr_eat)
	mov	d0,(sv_msg)
	mov	d0,(sv_ask)
	mov	617,d0
	call	GETTER_W,[],4
	mov	d0,(ls_want)
	call	ls_fit,[],0
	add	-4,d0				/* the look in the middle, as far as the list allows */
	mov	d0,(ls_top)
	mov	LS_PANEL,d0			/* made a moment later: ls_build, which then shows all this */
	mov	1,d1
	call	SHOWPANEL,[d2,d3,a2,a3],80
	clr	d0
	ret	[],8

/* exit hook of state 0x0206, whatever closes it: the panel is going, so none of our widgets may be touched again */
ls_exit:
	add	-4,sp
	mov	(sv_msg),d0			/* a message's time (save.s) */
	cmp	0,d0
	beq	1f
	mov	TM_MSG,d0
	call	TIMER_STOP,[d2],8
1:	clr	d0
	mov	d0,(li_panel)
	mov	d0,(li_mode)
	mov	d0,(gr_open)
	mov	d0,(gr_eat)
	mov	d0,(ls_ok)
	mov	d0,(sv_msg)
	mov	d0,(sv_ask)
	ret	[],4

/* ls_list(d0 = Vivid): a0 = the records there, d0 = how many (slots 1..). As the look engine picks them: packs.s */
ls_list:
	movm	[d2],(sp)
	add	-4,sp
	mov	d0,d2
	call	pk_of,[],0
	cmp	0,a0
	bne	2f
	cmp	-4,d2
	bne	1f
	mov	want_rec + 64 * NCOL,a0		/* the B&W stocks */
	mov	NGR - NCOL,d0
	bra	9f
1:	mov	(PACK),a0
2:	movhu	(24,a0),d0
	add	64,a0
	cmp	NCOL,d0
	bls	9f
	mov	NCOL,d0				/* as many as a file can have: more than the 29 of Olympus's wheel (notes/59) */
9:	ret	[d2],8

/* ls_ix(d0 = Vivid): d0 = its place in the list, 0 = B&W, 1..3, 4 = My Looks, always the last. Uses a0 */
ls_ix:	and	7,d0
	mov	d0,a0
	add	ls_ixs,a0
	movbu	(a0),d0
	retf	[],0
ls_ixs:	.byte	1, 2, 3, 4, 0, 1, 1, 1
ls_ord:	.byte	-4, 0, 1, 2, 3
	.balign	2

/* ls_slot(d0 = Vivid, d1 = -1, 0, 1) -> d0 = the Vivid of the next slot that way with looks in it, the same if there is none. B&W and 1 always have some,
   2 and 3 only while they are on (pk_tabs). d1 = 0: the same, or slot 1 if it has none */
ls_slot:
	movm	[d2,d3,a2],(sp)
	add	-4,sp
	mov	d0,a2
	mov	d1,d3
	call	ls_ix,[],0
	mov	d0,d2				/* d2 = the slot */
	cmp	0,d3
	bne	1f
	mov	(pk_on),d0			/* (0: the packs are not read yet) */
	cmp	0,d0
	beq	8f
	bra	2f
1:	add	d3,d2
	cmp	4,d2				/* below 0 as well */
	bhi	8f
2:	mov	d2,a0
	add	ls_ord,a0
	movbu	(a0),d0
	extb	d0
	cmp	1,d2
	bls	9f
	call	pk_of,[],0
	cmp	0,a0
	beq	3f
	mov	d2,a0
	add	ls_ord,a0
	movbu	(a0),d0
	extb	d0
	bra	9f
3:	cmp	0,d3
	bne	1b
	clr	d0				/* slot 1 */
	bra	9f
8:	mov	a2,d0
9:	ret	[d2,d3,a2],16

/* ls_fit: the slot := the one last chosen (the first, if none), or the pack's last look if it has fewer. d0 = the slot */
ls_fit:
	movm	[d2],(sp)
	add	-4,sp
	mov	618,d0
	call	GETTER_W,[],4
	extb	d0
	mov	d0,d2
	clr	d1
	call	ls_slot,[],0
	cmp	d0,d2
	beq	1f
	mov	d0,d2
	mov	d0,d1
	mov	618,d0
	call	AF_W,[d2,d3],12
	mov	d2,d0
1:	call	ls_list,[],0
	mov	(ls_want),d2
	cmp	d0,d2
	bls	1f
	mov	d0,d2
1:	cmp	0,d2				/* slot 0 is not in the list */
	bne	1f
	inc	d2
1:	mov	617,d0
	call	GETTER_W,[],4
	cmp	d2,d0
	beq	2f
	mov	617,d0
	mov	d2,d1
	call	AF_W,[d2,d3],12
2:	mov	d2,d0
	ret	[d2],8

/* every key and dial in state 0x0206: d0 = the code; returns the next state, 0 = stay */
ls_key:
	mov	(32,sp),a1			/* the message, as premf_dial gets it */
	movm	[d2,d3,a2,a3],(sp)
	add	-12,sp				/* (4) MENU's mode (8) the message */
	mov	d0,d2
	mov	a1,(8,sp)
	call	sv_key,[],0			/* a message goes, a question takes the keys (save.s) */
	cmp	0,d0
	bne	.Lk_stay
	mov	d2,d0
	call	gr_key,[],0			/* the settings panel first (grain.s): with it up the arrows are its own, and OK, MENU, INFO while */
	cmp	0,d0				/* a row is open; a dial closes the row and goes on to the list */
	bne	.Lk_stay
	mov	-1,d3
	cmp	EV_UP,d2
	beq	.Lk_look
	mov	1,d3
	cmp	EV_DOWN,d2
	beq	.Lk_look
	cmp	EV_INFO,d2
	beq	.Lk_info
	cmp	EV_DEL,d2
	beq	.Lk_del
	cmp	EV_MENU,d2
	beq	.Lk_menu
	cmp	EV_OK,d2
	beq	.Lk_out
	cmp	0x972b,d2			/* a half-press */
	beq	.Lk_out
	cmp	0x9030,d2			/* the mode dial, the power switch (block.s ss_codes_ours) */
	beq	.Lk_out
	cmp	0x9033,d2
	beq	.Lk_out
	cmp	0x9734,d2
	beq	.Lk_out
	cmp	EV_SUB,d2
	beq	1f
	cmp	EV_MAIN,d2
	bne	.Lk_stay
1:	mov	(8,sp),a1
	mov	(a1),d1				/* only if it is this message */
	cmp	d2,d1
	bne	.Lk_stay
	mov	(12,a1),d3			/* -1 or 1, twice that for a fast turn */
	cmp	EV_SUB,d2			/* the front dial: one slot at a time */
	beq	.Lk_pack
	not	d3				/* the rear dial: the look, the way it goes through the menus */
	inc	d3
.Lk_look:
	mov	618,d0
	call	GETTER_W,[],4
	extb	d0
	call	ls_list,[],0
	mov	d0,d2				/* d2 = the last entry */
	mov	617,d0
	call	GETTER_W,[],4
	add	d3,d0
	cmp	1,d0				/* round, as the wheel; 1..d2 */
	bge	2f
	add	d2,d0
	bra	3f
2:	cmp	d2,d0
	ble	3f
	sub	d2,d0
3:	mov	d0,(ls_want)
	bra	5f
.Lk_pack:
	mov	618,d0
	call	GETTER_W,[],4
	extb	d0
	mov	d0,d2
	mov	1,d1
	cmp	0,d3
	bgt	4f
	mov	-1,d1
4:	call	ls_slot,[],0
	cmp	d2,d0
	beq	.Lk_stay
	mov	d0,d1
	mov	618,d0
	call	AF_W,[d2,d3],12
5:	call	ls_fit,[],0
	call	ls_show,[],0
	bra	6f
.Lk_info:					/* the settings beside the list, shown or hidden; the wheel shares the switch */
	mov	(li_have),d0
	cmp	0,d0
	beq	.Lk_stay
	mov	(li_on),d0
	xor	1,d0
	mov	d0,(li_on)
6:	call	li_update,[],0
	call	ls_foot,[],0
.Lk_stay:
	clr	d0
	ret	[d2,d3,a2,a3],28
.Lk_del:	
	call	sv_del,[],0
	bra	.Lk_stay
.Lk_menu:					/* the picture mode from before, as the wheel's MENU does it (0x60ccd2bf): the saved one is */
	call	MODE_OBJ,[],4			/* the menu's number, not the stored one, so through the menu's own settings object */
	mov	(a0),a1
	mov	0x6f,d0
	mov	(a1),a1
	calls	(a1)				/* may it be changed now? */
	cmp	1,d0
	bne	.Lk_out
	call	GUI_SET,[],4			/* the menu's settings object: (0) set, (8) get, (36) is it allowed */
	mov	(a0),a2
	mov	sp,a1
	mov	(8,a2),a2
	inc4	a1
	mov	SAVED_MODE,d0
	calls	(a2)				/* (4,sp) := the saved one */
	call	GUI_SET,[],4
	mov	(a0),a1
	mov	(4,sp),d1
	mov	(36,a1),a1
	mov	0x6f,d0
	calls	(a1)				/* may it be that one? */
	cmp	1,d0
	beq	6f
	mov	1,d0				/* else mode 1, as stock */
	mov	d0,(4,sp)
6:	call	GUI_SET,[],4
	mov	0x6f,d0
	clr	d1
	mov	(4,sp),a1
	mov	(a0),a2
	mov	(a2),a2
	calls	(a2)
.Lk_out:
	mov	16,d0				/* and out as the wheel goes */
	mov	3,d1
	call	POST_CA,[d2,d3,a2],48
	mov	0x0104,d0
	ret	[d2,d3,a2,a3],28

/* the bottom line's right end: what INFO does */
ls_foot:
	add	-4,sp
	mov	s_info,a1
	mov	(li_on),d0
	cmp	0,d0
	beq	1f
	mov	s_hide,a1
1:	mov	LW_WHL,d0
	call	li_text,[],0
	call	sv_mine,[],0			/* and, in My Looks, the bin */
	mov	d0,d1
	mov	LW_DEL,d0
	call	li_vis,[],0
	ret	[],4

/* ls_show: the screen as the two settings are. Only what differs is drawn */
ls_show:
	movm	[d2,d3,a2,a3],(sp)
	add	-24,sp				/* (4) the records (8) the slot (12) the last entry (20) gr_idx's number of slot 0, below 0: no copies */
	mov	(ls_ok),d0
	cmp	0,d0
	beq	.Ls_end
	mov	617,d0
	call	GETTER_W,[],4
	mov	d0,(8,sp)
	mov	618,d0
	call	GETTER_W,[],4
	extb	d0
	mov	d0,d3
	call	ls_list,[],0
	mov	a0,(4,sp)
	mov	d0,(12,sp)

	mov	NCOL - 1,d2			/* the numbers of its looks */
	cmp	-4,d3
	beq	1f
	mov	-1,d2
	mov	d3,d0
	call	pk_of,[],0
	cmp	0,a0
	beq	1f
	mov	-2,d2
	mov	(ed_pw),d0
	cmp	0,d0
	beq	1f
	mov	d3,d0
	call	pk_no,[],0
	asl	5,d0
	add	IX_PK - 33,d0
	mov	d0,d2
1:	mov	d2,(20,sp)

	mov	li_buf,a3			/* the heading: the front dial and the slot */
	mov	s_front,a1
	call	li_cats,[],0
	call	li_word,[],0
	mov	LW_HEAD,d0
	mov	li_buf,a1
	call	li_text,[],0

	mov	(8,sp),d1			/* the window: the look and, if there is one, a neighbour on each side */
	mov	(ls_top),d2
	mov	d1,d0
	add	-1,d0
	cmp	d0,d2
	ble	1f
	mov	d0,d2
1:	mov	d1,d0
	add	2 - LROW,d0
	cmp	d0,d2
	bge	1f
	mov	d0,d2
1:	mov	(12,sp),d0
	add	1 - LROW,d0
	cmp	d0,d2
	ble	1f
	mov	d0,d2
1:	cmp	1,d2
	bge	1f
	mov	1,d2
1:	mov	d2,(ls_top)

	mov	(8,sp),d0			/* the bar on the look's row, under the words */
	sub	d2,d0
	mov	(ls_row),d1
	cmp	d0,d1
	beq	2f
	mov	d0,(ls_row)
	mov	LW_MARK,d0			/* hidden first: only then is its old place drawn again, and the new one at all */
	clr	d1
	call	li_vis,[],0
	mov	(ls_row),d0
	mov	LPITCH,d1
	mulu	d1,d0
	add	LY - 1,d0
	or	35 << 16,d0
	mov	LW_MARK,d1
	call	li_place,[],0
2:
	clr	d3				/* d3 = the row, d2 = its slot */
3:	mov	(12,sp),d0
	mov	li_buf,a3
	clr	d1
	movbu	d1,(a3)
	cmp	d0,d2
	bgt	4f				/* past the last: empty */
	mov	d2,d0
	call	ls_two,[],0
4:	mov	d3,d0
	add	LW_NUM,d0
	mov	li_buf,a1
	call	li_text,[],0
	mov	li_buf,a3
	mov	(12,sp),d0
	cmp	d0,d2
	bgt	5f
	mov	d2,d0
	add	-1,d0
	asl	6,d0
	mov	(4,sp),a1
	add	d0,a1
	add	48,a1
	call	ls_name,[],0
	clr	d0
	mov	(20,sp),d1			/* a * if it has been changed */
	cmp	-2,d1
	beq	4f
	mov	d1,d0
	add	d2,d0
	call	sv_anyi,[],0
4:	mov	LNAMW,d1
	cmp	0,d0
	beq	4f
	add	-13,d1
4:	mov	d0,(16,sp)
	mov	li_buf,a0
	call	ls_cut,[],0
	mov	(16,sp),d0
	cmp	0,d0
	beq	5f
	mov	0x2a,d0
	movbu	d0,(a3)
	inc	a3
	clr	d0
	movbu	d0,(a3)
5:	mov	li_buf,a1
	cmp	a1,a3				/* (nothing written) */
	bne	6f
	clr	d0
	movbu	d0,(a3)
6:	mov	d3,d0
	add	LW_NAM,d0
	call	li_text,[],0
	mov	(8,sp),d0			/* the chosen one: number white, name yellow */
	mov	C_OFF,d1
	cmp	d0,d2
	bne	7f
	mov	C_WHITE,d1
7:	mov	d3,d0
	add	LW_NUM,d0
	call	ls_col,[],0
	mov	(8,sp),d0
	mov	C_WHITE,d1
	cmp	d0,d2
	bne	7f
	mov	C_ON,d1
7:	mov	d3,d0
	add	LW_NAM,d0
	call	ls_col,[],0
	inc	d2
	inc	d3
	cmp	LROW,d3
	bne	3b

	mov	(12,sp),d2			/* the scroll bar: d2 = how many entries, d3 = those above */
	mov	(ls_top),d3
	add	-1,d3
	mov	d2,d0
	asl	8,d0
	or	d3,d0
	mov	(ls_thm),d1
	cmp	d0,d1
	beq	.Ls_end
	mov	d0,(ls_thm)
	mov	LW_TRK,d0
	call	ls_long,[],0
	mov	LW_THM,d0
	clr	d1
	call	li_vis,[],0
	cmp	LROW,d2
	bls	.Ls_end
	mov	LTRKH * LROW,d0
	clr	d1
	mov	d1,mdr
	divu	d2,d0
	asl	16,d0
	mov	d0,(16,sp)
	mov	LTRKH,d0
	mulu	d3,d0
	clr	d1
	mov	d1,mdr
	divu	d2,d0
	add	LTRK,d0
	mov	(16,sp),d1
	or	d1,d0
	mov	LW_THM,d1
	call	li_place,[],0
.Ls_end:
	ret	[d2,d3,a2,a3],40

/* ls_col(d0 = label, d1 = colour): drawn anew if it is another one (its text alone would not do that) */
ls_col:	movm	[d2],(sp)
	add	-4,sp
	mov	d0,d2
	call	li_wp,[],0
	mov	(0x84,a0),d0
	cmp	d0,d1
	beq	1f
	mov	d1,(0x84,a0)
	mov	d2,d0
	clr	d1
	call	li_vis,[],0
	mov	d2,d0
	mov	1,d1
	call	li_vis,[],0
1:	ret	[d2],8

/* widget d0 shown if the list (d2 entries) is longer than the screen */
ls_long:
	add	-4,sp
	clr	d1
	cmp	LROW,d2
	bls	1f
	inc	d1
1:	call	li_vis,[],0
	ret	[],4

/* ls_two(d0 = 0..99): two figures and a 0 at a3. Uses d0, d1 */
ls_two:	clr	d1
1:	cmp	10,d0
	bcs	2f
	add	-10,d0
	inc	d1
	bra	1b
2:	add	0x30,d1
	movbu	d1,(a3)
	add	0x30,d0
	movbu	d0,(1,a3)
	clr	d0
	movbu	d0,(2,a3)
	retf	[],0

/* ls_name(a1 = a record's name): up to 12 printable characters, no blanks at the end, and a 0 at a3, which ends on the 0 */
ls_name:
	mov	12,d1
1:	movbu	(a1),d0
	inc	a1
	cmp	0x20,d0
	bcs	2f
	cmp	0x7f,d0
	bcc	2f
	movbu	d0,(a3)
	inc	a3
	add	-1,d1
	bne	1b
2:	cmp	12,d1				/* without the blanks at its end */
	beq	3f
	movbu	(-1,a3),d0
	cmp	0x20,d0
	bne	3f
	add	-1,a3
	inc	d1
	bra	2b
3:	clr	d0
	movbu	d0,(a3)
	retf	[],0

/* ls_wid(a0 = printable characters, a3 = their end): d0 = their width on the screen in pixels, at most. Uses d1, a1 */
ls_wid:
	movm	[a2],(sp)
	mov	ls_wids - 0x20,a2
	mov	a0,a1
	mov	-3,d1
1:	cmp	a1,a3
	beq	2f
	movbu	(a1),d0
	movbu	(d0,a2),d0
	add	d0,d1
	inc	a1
	bra	1b
2:	mov	d1,d0
	ret	[a2],4

/* ls_cut(a0, a3 = as above, d1 = the room there is): if they are too wide, "..." for the last ones; a3 = the end. Uses d0, d1, a1 */
ls_cut:
	movm	[d2,a2],(sp)
	add	-4,sp
	mov	d1,d2
	call	ls_wid,[],0
	cmp	d2,d0
	ble	9f
	add	-21,d2				/* the three dots */
	mov	ls_wids - 0x20,a2
1:	add	-1,a3
	movbu	(a3),d1
	movbu	(d1,a2),d1
	sub	d1,d0
	cmp	d2,d0
	bgt	1b
	movbu	(-1,a3),d1			/* no blank before them */
	cmp	0x20,d1
	beq	1b
	mov	0x2e,d0
	movbu	d0,(a3)
	movbu	d0,(1,a3)
	movbu	d0,(2,a3)
	add	3,a3
	clr	d0
	movbu	d0,(a3)
9:	ret	[d2,a2],12

/* ls_build(a0 = the new panel): its widgets. From premf_build, which jumps here with the constructor's frame */
ls_build:
	movm	[d2,d3,a2,a3],(sp)
	add	-12,sp
	mov	a0,a3
	mov	-1,d0
	mov	d0,(ls_row)
	mov	d0,(ls_thm)
	mov	(af_mem),a2			/* DESC * LS_N there (focus.s) */
	.if	DESC * LS_N > 3072
	.error	"the descriptors reach the log"
	.endif
	clr	d3				/* d3 = the widget */
	mov	ls_items,a0
1:	mov	a0,(4,sp)			/* the item: as li_items; more than one: LPITCH apart */
	clr	d2				/* d2 = k of count */
2:	mov	a2,a0
	mov	lab_tmpl,a1
	mov	DESC_W,d0
3:	mov	(a1),d1
	inc4	a1
	mov	d1,(a0)
	inc4	a0
	add	-1,d0
	bne	3b
	mov	d3,d0
	add	ID0 + NWID,d0
	movhu	d0,(2,a2)
	mov	a2,d0
	add	88,d0
	mov	d0,(4,a2)
	mov	(4,sp),a1
	movbu	(8,a1),d0
	mov	d0,(0x18,a2)
	movbu	(9,a1),d0
	movbu	d0,(0x24,a2)
	movbu	(10,a1),d0
	cmp	0,d0
	beq	4f
	mov	d0,(0x38,a2)			/* filled */
	clr	d0
	movhu	d0,(0x34,a2)
4:	movhu	(a1),d0
	movhu	d0,(88,a2)
	movhu	d0,(96,a2)
	mov	LPITCH,d0
	mulu	d2,d0
	movhu	(2,a1),d1
	add	d1,d0
	movhu	d0,(90,a2)
	movhu	d0,(98,a2)
	movhu	(4,a1),d0
	movhu	d0,(92,a2)
	movhu	d0,(100,a2)
	movhu	(6,a1),d0
	movhu	d0,(94,a2)
	movhu	d0,(102,a2)
	mov	a2,a1
	call	create_hud_widget,[],0
	cmp	0,a0
	beq	9f				/* (ls_ok stays 0: an empty screen, which the keys still leave) */
	mov	d3,d0
	add	NWID,d0
	asl2	d0
	add	li_w,d0
	mov	d0,a1
	mov	a0,(a1)
	mov	d3,d0				/* all but the bars that ls_show places */
	add	NWID,d0
	mov	1,d1
	cmp	LW_MARK,d0
	beq	5f
	cmp	LW_DEL,d0
	beq	5f
	cmp	LW_TRK,d0
	beq	5f
	cmp	LW_THM,d0
	bne	6f
5:	clr	d1
6:	call	li_vis,[],0
	add	DESC,a2
	inc	d3
	inc	d2
	mov	(4,sp),a0
	movbu	(11,a0),d0
	cmp	d2,d0				/* count - 1 >= k: another */
	bcc	2b
	add	12,a0
	cmp	LS_N,d3
	bne	1b
	mov	LW_QUIT,d0
	mov	s_quit,a1
	call	li_text,[],0
	mov	LW_DEL,d0
	mov	s_del,a1
	call	li_text,[],0
	mov	LW_LOOK,d0
	mov	s_rear,a1
	call	li_text,[],0
	mov	1,d0
	mov	d0,(ls_ok)
	call	ls_show,[],0
	call	li_build,[],0			/* the settings panel, over it (a3 = the panel) */
	cmp	0,d0
	beq	9f
	mov	W_HINT,d0			/* the wheel's words */
	clr	d1
	call	li_vis,[],0
	mov	W_DF,d0
	clr	d1
	call	li_vis,[],0
	mov	W_DR,d0
	clr	d1
	call	li_vis,[],0
	call	li_update,[],0
	call	ls_foot,[],0
9:	ret	[d2,d3,a2,a3],28

	.balign	4
ls_items:
	ITEM	40, 12, 268, 418, C_WHITE, 0, 17, 1	/* the box: black, 140 of 255 */
	ITEM	54, 50, 240, 1, C_WHITE, 0, 69, 1
	ITEM	46, LY - 1, 250, 35, C_WHITE, 0, 21, 1	/* the bar on the chosen look */
	ITEM	300, LTRK, 3, LTRKH, C_WHITE, 0, 45, 1	/* the scroll bar */
	ITEM	300, LTRK, 3, LTRKH, C_WHITE, 0, C_WHITE, 1
	ITEM	0, 440, 720, 40, C_WHITE, 0, 17, 1	/* the bottom line's ground */
	ITEM	74, 15, 220, 32, C_WHITE, 0, 0, 1	/* the pack */
	ITEM	48, LY, 39, 32, C_OFF, 0, 0, LROW	/* numbers */
	ITEM	87, LY, LNAMW, 32, C_WHITE, 0, 0, LROW	/* names */
	ITEM	20, 443, 220, 32, C_WHITE, 0, 0, 1
	ITEM	400, 443, 300, 32, C_WHITE, 2, 0, 1
	ITEM	280, 443, 170, 32, C_WHITE, 1, 0, 1
	ITEM	160, 443, 130, 32, C_WHITE, 0, 0, 1
s_front:	.asciz	"@A07C@ "
s_rear:		.asciz	"@A066@ Look"
s_info:		.asciz	"Info @A028@"
	/* each character of the camera's font with the space behind it, pixels; the same in all its languages. cc_profiles/gui_font.py */
ls_wids:	.byte	11,7,12,19,17,23,19,7,10,10,13,16,7,12,7,13,19,12,18,18,19,18,19,18,19,19,7,7,15,16,15,16,22,20,17,18,19,16,15,19,17,6,12,18,15,21,17,20
	.byte	17,20,17,17,18,17,18,25,18,18,17,9,13,9,16,15,8,16,16,15,16,16,11,16,16,6,9,15,6,20,14,16,15,15,11,14,11,14,16,22,16,16,15,10,5,10,25
s_quit:		.asciz	"Quit @A025@"
s_del:		.asciz	"Delete @A051@"
	.balign	4

	.section .work, "aw", @nobits
	.balign	4
ls_ok:		.space	4			/* its widgets are made */
ls_want:	.space	4			/* the slot chosen; a shorter pack shows its last, a longer one this again */
ls_top:		.space	4			/* the first entry on the screen */
ls_row:		.space	4			/* as drawn: the bar's row, the scroll bar (entries << 8 | first) */
ls_thm:		.space	4
	.text
