# MVP screen: resource bar, building list (place / invest AP), "Sol beenden", local save.
# UI is built in code to keep the spike small. User-facing strings are inline German for now —
# the real port moves them to Godot translations generated from lang/de/*.php.
extends Control

const SAVE_PATH := "user://savegame.json"
const NAMES := {25: "Kommandozentrale", 27: "Harvester", 28: "Wohnhabitat", 41: "Bioanlage"}
const RES_NAMES := {3: "Regolith", 4: "Werkstoffe", 5: "Organika"}
const MVP_BUILDINGS := [27, 28, 41]

var colony: NColony
var _header: Label
var _list: VBoxContainer
var _log: Label


func _ready() -> void:
	colony = _load_or_new()
	var margin := MarginContainer.new()
	margin.set_anchors_preset(Control.PRESET_FULL_RECT)
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 16)
	add_child(margin)
	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 12)
	margin.add_child(root)

	_header = Label.new()
	_header.add_theme_font_size_override("font_size", 26)
	root.add_child(_header)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	root.add_child(scroll)
	_list = VBoxContainer.new()
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_list.add_theme_constant_override("separation", 10)
	scroll.add_child(_list)

	_log = Label.new()
	_log.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	root.add_child(_log)

	var end_btn := Button.new()
	end_btn.text = "Sol beenden"
	end_btn.custom_minimum_size = Vector2(0, 90)
	end_btn.add_theme_font_size_override("font_size", 30)
	end_btn.pressed.connect(_on_end_sol)
	root.add_child(end_btn)

	_refresh()


func _on_end_sol() -> void:
	var before := colony.resources.duplicate()
	colony.end_sol()
	_log.text = "Sol %d: Regolith %+d, Organika %+d" % [colony.tick, colony.resources[3] - before[3], colony.resources[5] - before[5]]
	if colony.hunger_streak > 0:
		_log.text += "  — Hunger seit %d Sol(en)!" % colony.hunger_streak
	_save()
	_refresh()


func _act(blocker: String, ok_text: String) -> void:
	_log.text = ok_text if blocker == "" else "Nicht möglich: " + blocker
	_save()
	_refresh()


func _refresh() -> void:
	var ov := colony.colonists_overview()
	_header.text = "Sol %d   AP %d/%d\nRegolith %d   Organika %d   Kolonisten %d (%d beschäftigt)" % [
		colony.tick, colony.ap_left, colony.ap_base(), colony.resources[3], colony.resources[5], ov["colonists"], ov["employed"]]
	for child in _list.get_children():
		child.queue_free()
	for row in colony.buildings:
		_list.add_child(_building_row(row))
	for id in MVP_BUILDINGS:
		if colony.instances_of(id).is_empty() or _can_add_instance(id):
			_list.add_child(_place_row(id))


func _can_add_instance(id: int) -> bool:
	var max_inst: Variant = NConfig.building(id).get("max_instances", null)
	return max_inst != null and colony.instances_of(id).size() < int(max_inst)


func _building_row(row: Dictionary) -> Control:
	var id: int = row["building_id"]
	var box := HBoxContainer.new()
	var lbl := Label.new()
	lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var max_level: Variant = NConfig.building(id).get("max_level", "?")
	lbl.text = "%s #%d  Lv %d/%s\nZustand %.1f/20   AP %d/%d" % [
		NAMES.get(id, str(id)), row["instance_id"], row["level"], str(max_level), row["status"], row["ap_spend"], colony.levelup_threshold(row)]
	box.add_child(lbl)
	var btn := Button.new()
	btn.text = "+1 AP"
	btn.custom_minimum_size = Vector2(150, 80)
	btn.pressed.connect(func(): _act(colony.invest(id, row["instance_id"]), "AP investiert."))
	box.add_child(btn)
	return box


func _place_row(id: int) -> Control:
	var cost := NBuildingCost.placement_cost(id)
	var parts: Array[String] = []
	for rid in cost:
		parts.append("%d %s" % [cost[rid], RES_NAMES[rid]])
	var btn := Button.new()
	btn.text = "%s bauen (%s)" % [NAMES.get(id, str(id)), ", ".join(parts) if not parts.is_empty() else "kostenlos"]
	btn.custom_minimum_size = Vector2(0, 80)
	btn.pressed.connect(func(): _act(colony.place(id), "Platziert."))
	return btn


func _save() -> void:
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	f.store_string(JSON.stringify(colony.to_dict()))


func _load_or_new() -> NColony:
	if FileAccess.file_exists(SAVE_PATH):
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(SAVE_PATH))
		if parsed is Dictionary:
			return NColony.from_dict(parsed)
	return NColony.create()
