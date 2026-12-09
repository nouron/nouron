# Datenarchiv: Charakter-Kodex + Nexus-DB (Konzepte, Gebäude, Kenntnisse, Schiffe, Berater).
# Original: frontend/src/routes/(infra)/codex and (game)/nexus-db.
class_name NArchiveSheet
extends Control

signal closed

const TABS := ["codex", "concepts", "buildings", "knowledge", "ships", "advisors"]
const CONCEPTS := ["supply", "trust", "sol", "ap", "decay", "repair", "nexus", "colonists", "focus"]

var colony: NColony
var _tab := "codex"
var _open := {}
var _entry_keys: Array = []
var _body: VBoxContainer
var _tabs: HFlowContainer
var _title: Label
var _tabs_wrap: Control


func setup(c: NColony) -> void:
	colony = c
	set_anchors_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.color = NTheme.BG
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var root := VBoxContainer.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_theme_constant_override("separation", 0)
	add_child(root)
	var head := PanelContainer.new()
	head.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.ACCENT, 0, 0, Vector4(18, 12, 18, 12)))
	root.add_child(head)
	var row := HBoxContainer.new()
	head.add_child(row)
	_title = _label("", 30, NTheme.TEXT, false)
	_title.add_theme_font_override("font", NTheme.display_font(4))
	_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(_title)
	var close := Button.new()
	close.text = NConfig.text("techtree.detail_close")
	close.pressed.connect(func(): closed.emit())
	row.add_child(close)
	var line := ColorRect.new()
	line.color = NTheme.ACCENT
	line.custom_minimum_size = Vector2(0, 4)
	root.add_child(line)
	_tabs = HFlowContainer.new()
	_tabs.add_theme_constant_override("h_separation", 8)
	_tabs.add_theme_constant_override("v_separation", 8)
	var tab_margin := MarginContainer.new()
	tab_margin.add_theme_constant_override("margin_left", 16)
	tab_margin.add_theme_constant_override("margin_right", 16)
	tab_margin.add_theme_constant_override("margin_top", 12)
	tab_margin.add_theme_constant_override("margin_bottom", 8)
	tab_margin.add_child(_tabs)
	_tabs_wrap = tab_margin
	root.add_child(tab_margin)
	var scroll := ScrollContainer.new()
	scroll.scroll_deadzone = 16
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root.add_child(scroll)
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 8)
	scroll.add_child(_body)
	rebuild()


func _tab_name(t: String) -> String:
	return NConfig.text("colony.nav_codex") if t == "codex" else NConfig.text("nexusdb.tab_" + t)


func rebuild() -> void:
	_entry_keys = []
	_title.text = (NConfig.text("colony.nav_codex") if _tab == "codex" else NConfig.text("colony.nav_nexusdb")).to_upper()
	_tabs.visible = _tab != "codex"
	_tabs_wrap.visible = _tabs.visible
	for ch in _tabs.get_children():
		_tabs.remove_child(ch)
		ch.queue_free()
	for t in TABS:
		if t == "codex":
			continue
		var b := Button.new()
		b.theme_type_variation = "Pill"
		b.text = _tab_name(t)
		b.toggle_mode = true
		b.button_pressed = t == _tab
		var t_c: String = t
		b.pressed.connect(func():
			_tab = t_c
			rebuild())
		_tabs.add_child(b)
	for ch in _body.get_children():
		ch.queue_free()
	match _tab:
		"codex":
			_codex()
		"concepts":
			_intro()
			for c in CONCEPTS:
				_entry("c_" + c, NConfig.text("nexusdb.concept_%s_title" % c), [NConfig.text("nexusdb.concept_%s_body" % c)])
		"buildings":
			_intro()
			for r in NConfig.ref_rows("building"):
				_building(r)
		"knowledge":
			_intro()
			for r in NConfig.ref_rows("research"):
				_knowledge(r)
		"ships":
			_intro()
			for r in NConfig.ref_rows("ship"):
				_ship(r)
		"advisors":
			_intro()
			for r in NConfig.ref_rows("personell"):
				if r["name"] != "techs_strategist":
					_advisor(r)


func _toggle(key: String) -> void:
	_open[key] = not _open.get(key, false)
	rebuild()


func _intro() -> void:
	_body.add_child(_margin(_label(NConfig.text("nexusdb.page_subtitle"), 20, NTheme.TEXT_2)))


## Accordion entry: title button, lines when open.
func _entry(key: String, title: String, lines: Array) -> void:
	_entry_keys.append(key)
	var b := Button.new()
	b.text = title.to_upper()
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.custom_minimum_size = Vector2(0, 64)
	b.pressed.connect(func(): _toggle(key))
	var chev := NIcon.label("chevron-up" if _open.get(key, false) else "chevron-down", 22, NTheme.TEXT_2)
	chev.set_anchors_preset(Control.PRESET_FULL_RECT)
	chev.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	chev.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	chev.offset_right = -18
	chev.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(chev)
	_body.add_child(_margin(b))
	if _open.get(key, false):
		for l in lines:
			_body.add_child(_margin(_table(l) if l is Dictionary else _label(str(l), 20, NTheme.TEXT_2)))


## {"caption", "head": [..], "rows": [[..]], "wide": last column grows} -> framed grid like the original's .nexusdb-levels.
func _table(t: Dictionary) -> Control:
	var box := PanelContainer.new()
	box.add_theme_stylebox_override("panel", NTheme.box(NTheme.SURFACE, NTheme.BORDER, 1, 0, Vector4(12, 8, 12, 8)))
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	box.add_child(v)
	v.add_child(_label(str(t["caption"]), 20, NTheme.TEXT, false))
	var g := GridContainer.new()
	g.columns = (t["head"] as Array).size()
	g.add_theme_constant_override("h_separation", 18)
	g.add_theme_constant_override("v_separation", 4)
	for h in t["head"]:
		g.add_child(_label(str(h), 17, NTheme.TEXT_2, false))
	for row in t["rows"]:
		for i in g.columns:
			var cell := _label(str(row[i]) if i < (row as Array).size() else "", 19, NTheme.TEXT, i == g.columns - 1 and bool(t.get("wide", false)))
			if i == g.columns - 1 and bool(t.get("wide", false)):
				cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			g.add_child(cell)
	v.add_child(g)
	return box


func _requires(r: Dictionary) -> String:
	var out := []
	for n in ["", "2"]:
		var id: Variant = r.get("required_building%s_id" % n, null)
		if id != null:
			var nm: String = NConfig.text("techtree." + str(NConfig.ref_building(int(id)).get("name", "")))
			out.append(NConfig.text("nexusdb.building_requires_building", {"name": nm, "level": int(r.get("required_building%s_level" % n, 1))}))
	return ", ".join(out) if not out.is_empty() else NConfig.text("nexusdb.building_requires_none")


func _building(r: Dictionary) -> void:
	var id := int(r["id"])
	var key := str(r["name"])
	var camel := key.trim_prefix("building_")
	var lines := [NConfig.text("buildings.%s_desc" % camel)]
	if NAdvisor.PATH_BUILDINGS.has(id):
		lines.append(NConfig.text("nexusdb.building_focus_note"))
	lines.append("%s: %s" % [NConfig.text("nexusdb.building_requires"), _requires(r)])
	var maxl := int(r.get("max_level", 1) if r.get("max_level", 1) != null else 1)
	lines.append("%s: %d" % [NConfig.text("nexusdb.building_max_level"), maxl])
	var pc := []
	var cost := NBuildingCost.placement_cost(id)
	for res in cost:
		pc.append("%d %s" % [cost[res], "Rg" if int(res) == 3 else "Wk"])
	var rows := [[NConfig.text("nexusdb.building_cost_place"), " + ".join(pc) if not pc.is_empty() else NConfig.text("nexusdb.building_cost_free"), ""]]
	for lvl in range(1, maxl + 1):
		rows.append([str(lvl), str(NBuildingCost.levelup_ap(id, lvl, int(r.get("ap_for_levelup", 0)))), str(NBuildingCost.levelup_regolith(id, lvl))])
	lines.append({"caption": NConfig.text("nexusdb.building_levels"), "head": [NConfig.text("nexusdb.building_col_level"), NConfig.text("nexusdb.building_col_ap"), NConfig.text("nexusdb.building_col_regolith")], "rows": rows})
	lines.append("%s: %d" % [NConfig.text("nexusdb.building_colonists"), int(r.get("supply_cost", 0))])
	_entry("b_" + key, NConfig.text("techtree." + key), lines)


func _knowledge(r: Dictionary) -> void:
	var key := str(r["name"])
	var k := key.trim_prefix("knowledge_")
	var cfg: Dictionary = NConfig.knowledge_all().get(k, {})
	var lines := [NConfig.text("knowledge.%s_desc" % k), "%s: %s" % [NConfig.text("nexusdb.building_requires"), _requires(r)]]
	var costs: Dictionary = cfg.get("levelup_costs", {})
	var trust := int(cfg.get("trust_per_lv", 0))
	lines.append("%s: %d" % [NConfig.text("nexusdb.building_max_level"), costs.size()])
	var krows := []
	for lvl in costs:
		var fx := NTechGraph.knowledge_effects(k, int(lvl))
		if trust != 0:
			fx.append(NConfig.text("nexusdb.effect_trust", {"n": ("+" if trust > 0 else "") + str(trust)}))
		krows.append([str(lvl), str(int(costs[lvl])), ", ".join(fx) if not fx.is_empty() else NConfig.text("nexusdb.knowledge_effect_none")])
	lines.append({"caption": NConfig.text("nexusdb.building_levels"), "head": [NConfig.text("nexusdb.building_col_level"), NConfig.text("nexusdb.building_col_ap"), NConfig.text("nexusdb.knowledge_col_effect")], "rows": krows, "wide": true})
	_entry("k_" + key, NConfig.text("techtree." + key), lines)


func _ship(r: Dictionary) -> void:
	var k := str(r["name"]).trim_prefix("ship_")
	var cfg := NConfig.ship(k)
	_entry("s_" + k, NConfig.text("ships." + k), [NConfig.text("ships.%s_desc" % k), "%s: %s" % [NConfig.text("nexusdb.building_requires"), _requires(r)],
		"%s: %d Cr" % [NConfig.text("nexusdb.asset_nexus_cost"), int(cfg.get("nexus_cost", 0))],
		"%s: %s" % [NConfig.text("nexusdb.asset_delivery"), NConfig.text("nexusdb.asset_delivery_value", {"count": int(cfg.get("nexus_delivery_ticks", 0))})]])


func _advisor(r: Dictionary) -> void:
	var k := str(r["name"]).trim_prefix("techs_")
	var focus := {"scientist": "building_sciencelab", "pilot": "building_hangar", "trader": "building_bar"}
	var lines := [NConfig.text("advisors.%s_desc" % k), "%s: %s" % [NConfig.text("nexusdb.building_requires"), _requires(r)]]
	if focus.has(k):
		lines.append("%s: %s" % [NConfig.text("nexusdb.advisor_focus"), NConfig.text("techtree." + focus[k])])
	var hire := int(NConfig.advisor(k).get("credits", 0))
	var arows := []
	for rank in range(1, 4):
		var cost := hire if rank == 1 else int(NConfig.game("advisor.promotion_costs." + str(rank), 0))
		var bonus := [NConfig.text("nexusdb.bonus_ap", {"n": NAdvisor.ap_per_rank(rank)})]
		var capb := int(NConfig.game("advisor.cap_bonus_per_rank." + str(rank), 0))
		match k:
			"engineer":
				bonus.append(NConfig.text("nexusdb.bonus_ap_cap", {"n": int(NConfig.game("build.ap_cap_per_sol.base", 0)) + capb}))
			"scientist":
				bonus.append(NConfig.text("nexusdb.bonus_ap_cap_lab", {"n": int(NConfig.game("knowledge_ap_cap_per_sol.base", 0)) + capb}))
			"pilot":
				bonus.append(NConfig.text("nexusdb.bonus_ap_cap_training", {"n": int(NConfig.path_depth("training_ap_cap_per_sol.base", 0)) + capb}))
				bonus.append(NConfig.text("nexusdb.bonus_mission_chance", {"n": int(roundf(rank * float(NConfig.game("missions.difficulty.pilot_rank_bonus_pct", 0)) * 100))}))
			"trader":
				bonus.append(NConfig.text("nexusdb.bonus_ship_discount", {"n": int(NConfig.game("hangar.consul_ap_discount." + str(rank), 0))}))
				bonus.append(NConfig.text("nexusdb.bonus_merchant_forecast", {"n": int(NConfig.game("merchant.forecast_sols." + str(rank), 0))}))
		arows.append([str(rank), "%d (%s)" % [cost, NConfig.text("nexusdb.advisor_cost_hire" if rank == 1 else "nexusdb.advisor_cost_promotion")], str(NAdvisor.upkeep(rank)), "; ".join(bonus)])
	lines.append({"caption": NConfig.text("nexusdb.advisor_ranks"), "head": [NConfig.text("nexusdb.advisor_col_rank"), NConfig.text("nexusdb.advisor_col_cost"), NConfig.text("nexusdb.advisor_col_upkeep"), NConfig.text("nexusdb.advisor_col_bonus")], "rows": arows, "wide": true})
	_entry("a_" + k, NConfig.text("advisors." + k), lines)


func _codex() -> void:
	_body.add_child(_margin(_label(NConfig.text("colony.codex_page_intro"), 20, NTheme.TEXT_2)))
	for c in NCodex.roster():
		var slug: String = c["slug"]
		var role := NConfig.text("characters.role_" + slug)
		if role == "characters.role_" + slug:
			role = str(c["role"])
		var name: String = c["name"] if c["name"] != null else NConfig.text("colony.codex_locked_entry")
		var lines := []
		if c["unlocked"].is_empty():
			lines.append(NConfig.text("colony.codex_no_entries_yet"))
		else:
			for n in range(1, int(c["max_entries"]) + 1):
				lines.append(NConfig.text("colony.codex_entry_%s_%d" % [slug, n]) if c["unlocked"].has(n) else NConfig.text("colony.codex_locked_entry"))
		_entry("x_" + slug, "%s — %s   %d / %d" % [name, role, c["unlocked"].size(), c["max_entries"]], lines)


func _margin(c: Control) -> MarginContainer:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", 16)
	m.add_theme_constant_override("margin_right", 16)
	m.add_theme_constant_override("margin_top", 2)
	m.add_child(c)
	return m


func _label(text: String, size: int = 22, color: Color = NTheme.TEXT, wrap: bool = true) -> Label:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART if wrap else TextServer.AUTOWRAP_OFF
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l
