# Renders the main scene to a PNG (more args: hangt, legend, lobbyrun [abandon], adv fire, firstvisit)
# (needs a display, e.g. xvfb-run + --rendering-method gl_compatibility):
#   xvfb-run -a godot --path godot --rendering-method gl_compatibility -s res://tools/screenshot.gd -- out.png [q,r] [sheet] [move] [sol] [ld:building,instance] [tt] [tt:knowledgeId] [storm] [adv] [cant]
extends SceneTree


func _init() -> void:
	var args := OS.get_cmdline_user_args()
	var out: String = args[0] if args.size() > 0 else "/tmp/nouron.png"
	root.size = Vector2i(720, 1280)
	var main: Control = load("res://scenes/main.tscn").instantiate()
	main.save_path = "user://screenshot_save.json"
	root.add_child(main)
	await process_frame
	main.colony = NColony.create(11)
	if not "lobby" in args:
		main.colony.run_started = true
		main._close_lobby()
	main._refresh()
	if not "firstvisit" in args:  # the one-time intro cards would cover the screens; "firstvisit" keeps them
		for scr in ["techtree", "hangar", "nexusdb"]:
			main.colony.first_visit(scr)
	for a in args.slice(1):
		if a.begins_with("ld:"):
			var ids := a.substr(3).split(",")
			main._ask_leveldown(int(ids[0]), int(ids[1]))
		elif "," in a:
			var p := a.split(",")
			main._on_tile_tapped(int(p[0]), int(p[1]))
		elif a == "log":
			main.colony.invest(NColony.CC, 1)
			main._open_log()
			if "logtip" in args:
				for b in main._current_sheet.find_children("*", "Button", true, false):
					if b.has_meta("chip"):
						await process_frame
						b.pressed.emit()
						break
		elif a == "navopen":
			main._open_techtree()
			main._nav._tap(main._nav.GROUPS[4])
			await process_frame
			await process_frame
		elif a == "lobby":
			main._close_lobby()
			NHistory.reset()
			main._show_lobby()
		elif a == "sheet":
			main._open_sheet()
		elif a == "move":
			main._move_mode = true
			main._refresh()
		elif a == "tt" or a.begins_with("tt:"):
			main._open_techtree()
			if a.begins_with("tt:"):
				main.get_child(main.get_child_count() - 1)._on_select(a.substr(3))
		elif a == "cant":
			var col: NColony = main.colony
			col.buildings.append(NColony._new_row(52, 1, 1, 0, 2))
			col.advisors.append({"key": "trader", "rank": 2, "active_ticks": 0})
			col.tick = 20
			col.credits = 2000
			for t in range(21, 40):
				NBar.generate(col, t)
				col.tick = t
			NMerchant.spawn(col, col.tick)
			col.buildings.append(NColony._new_row(31, 1, 1, 0, 3))
			NBarConcern.create(col, "mechanic", col.tick)
			main._refresh()
			col.first_visit("cantina")
			main._open_cantina()
		elif a == "cantp" or a == "cantd" or a == "cantoffer" or a.begins_with("cantk:"):
			var cs = main.get_child(main.get_child_count() - 1)
			if a == "cantp":
				cs.go_to(1)
			elif a == "cantoffer":
				var oc: NColony = main.colony
				oc.bar_offers.append({"id": 999, "give_resource": 1, "give_amount": 800, "get_resource": 4, "get_amount": 50, "expires_tick": oc.tick + 3, "accepted": false, "negotiated": false, "roll_key": 7, "visit": -1})
				cs.open_figure("offer_999")
			elif a.begins_with("cantk:"):
				for k in cs._figure_buttons:
					if str(k).begins_with(a.trim_prefix("cantk:")):
						cs.open_figure(k)
						break
			else:
				cs.open_figure("bartender")
		elif a == "run":
			var rc: NColony = main.colony
			rc.run_phase = 2
			rc.phase2_start = 0
			rc.tick = 8
			rc.buildings.append(NColony._new_row(54, 1, 1, 0, 2))
			rc.objectives = []
			for k in NRun.select(rc.rng_seed, "sciencelab"):
				rc.objectives.append({"key": k, "target": int(NRun.task(k)["target"]), "current": 3, "streak": 0, "best": 0, "done_at": -1})
			rc.objectives.append({"key": "task_nexus_repayment", "target": 8, "current": 0, "streak": 0, "best": 0, "done_at": -1})
			main._refresh()
			main._open_run()
		elif a == "hang":
			var hc: NColony = main.colony
			hc.buildings.append(NColony._new_row(44, 1, 3, 0, 2))
			NHangar.ensure_gift_drone(hc)
			NHangar.request_ship(hc, 47, false, 0)
			hc.credits = 3000
			hc.resources[NColony.ORGANIKA] = 100
			hc.ap_left = 4
			main._refresh()
			main._open_hangar()
			main.get_child(main.get_child_count() - 1)._open_bay = 0
			main.get_child(main.get_child_count() - 1).rebuild()
			if "hangt" in args:
				main.get_child(main.get_child_count() - 1)._tab = "training"
				main.get_child(main.get_child_count() - 1).rebuild()
		elif a == "arch":
			NCodex.record_progress("smuggler")
			main._open_archive()
			var sh = main.get_child(main.get_child_count() - 1)
			sh._tab = "buildings"
			sh._open["b_building_commandCenter"] = true
			sh.rebuild()
		elif a == "adv":
			main._open_advisors()
			NAdvisor.hire(main.colony, "engineer")
			main.get_child(main.get_child_count() - 1).rebuild()
		elif a == "legend":
			main._show_legend()
		elif a == "lobbyrun":
			main._show_lobby()
			main._lobby.active = true
			main._lobby.rebuild()
			if "abandon" in args:
				main._lobby._confirm.popup_centered()
		elif a == "fire":
			var sh = main.get_child(main.get_child_count() - 1)
			sh._fire_key = "engineer"
			sh._confirm.title = NConfig.text("advisors.dialog_fire_title")
			sh._confirm.dialog_text = NConfig.text("advisors.dialog_fire_confirm")
			sh._confirm.popup_centered()
		elif a == "storm":
			main.colony.storm_warning_tick = main.colony.tick
			main._refresh()
		elif a == "sol":
			main._on_end_sol()
		elif a == "intro" or a == "intro2":
			var iv := NSolReportView.new()
			iv.instant = true
			iv.setup(NSolReport.intro(main.colony))
			if a == "intro2":
				iv._next()
			main.add_child(iv)
		elif a == "cc" or a == "cc0":
			main.colony.buildings.append(NColony._new_row(NColony.BIO, 1, 0, -1, 0))
			main.colony.ap_left = 4
			main._selected = Vector2i.ZERO
			main.colony.invest(NColony.CC, 1)
			if a == "cc0":
				main.colony.invest(NColony.CC, 1)
				main.colony.ap_left = 0
			main._refresh()
		elif a.begins_with("info:"):
			main._open_info(a.substr(5))
		elif a == "built":
			main.colony.buildings.append(NColony._new_row(31, 1, 1, -1, 1))
			main._refresh()
		elif a == "report" or a == "report2" or a == "report3":
			var rb := NSolReport.snapshot(main.colony)
			main.colony.ap_left = 0
			main.colony.end_sol()
			var v := NSolReportView.new()
			v.instant = true
			v.setup(NSolReport.build(main.colony, rb))
			v.screen = {"report": "report", "report2": "goals", "report3": "launch"}[a]
			v._build()
			main.add_child(v)
	for i in 4:
		await process_frame
	root.get_texture().get_image().save_png(out)
	DirAccess.remove_absolute("user://screenshot_save.json")
	quit()
