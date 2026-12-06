# Port of App\Support\TechtreeGraph + the node data of TechtreeController (+ BuildingUnlockService,
# KnowledgeEffectDescriptionService): all four entity types placed on a banded 4-column grid.
class_name NTechGraph
extends RefCounted

const CC := 25
const TYPES := ["building", "research", "ship", "personell"]

const EFFECTS := {
	"construction": [["knowledge.ap_cost_reduction_per_lv", "Ausbau großer Gebäude", "AP", "-"]],
	"cartography": [["knowledge.mission_ap_reduction", "lange Missionen", "AP", "-"], ["knowledge.free_explore_from_level", "kostenlose Erkundung je Sol", "", "+"]],
	"geology": [["game.geology_harvester_bonus_per_level", "Harvester-Ertrag", "Rg/Sol", "+"], ["game.geology_instability_risk_reduction_per_lv", "Instabilitäts-Risiko", "%", "-"]],
	"agronomy": [["game.agronomy_agrardom_bonus_per_level", "Agrardom-Ertrag", "Or/Sol", "+"]],
	"health": [["game.health_plague_risk_reduction_per_lv", "Seuchenausbruch-Risiko", "%", "-"]],
	"trade": [["knowledge.bar_offer_boost_per_lv", "Bar-Angebotsslot", "", "+"], ["knowledge.trade_price_bonus_per_lv", "Handelspreis-Bonus", "%", "+"], ["knowledge.negotiate_chance_bonus_per_lv", "Verhandlungs-Chance", "%", "+"]],
	"defense": [["game.defense_storm_risk_reduction_per_lv", "Sturm-Risiko", "%", "-"]],
}


static func key(type: String, id: int) -> String:
	return "%s-%d" % [type, id]


static func level_of(c: NColony, type: String, id: int) -> int:
	match type:
		"building":
			return c.level_of(id)
		"research":
			return NKnowledge.level(c, id)
		"ship":
			for s in c.ships:
				if int(s["ship_id"]) == id:
					return 1
	return 0


static func _req(row: Dictionary, n: int) -> Vector2i:
	var sfx := "" if n == 1 else "2"
	var id: Variant = row.get("required_building%s_id" % sfx, null)
	var lv: Variant = row.get("required_building%s_level" % sfx, null)
	return Vector2i(0 if id == null else int(id), 1 if lv == null else int(lv))


static func _prereqs_met(c: NColony, row: Dictionary) -> bool:
	for n in [1, 2]:
		var r := _req(row, n)
		if r.x != 0 and c.level_of(r.x) < r.y:
			return false
	return true


static func _name_key(type: String, row: Dictionary) -> String:
	return "techtree." + str(row["name"])


## Placed nodes with band, grid cell, status and texts, ordered by band then row/column.
static func nodes(c: NColony) -> Array:
	var placed := []
	for type in TYPES:
		for row in NConfig.ref_rows(type):
			var is_cc: bool = type == "building" and int(row["id"]) == CC
			var band := int(row.get("phase", 0))
			if band < 1 and not is_cc:
				continue
			placed.append({"type": type, "id": int(row["id"]), "row_data": row, "band": 0 if is_cc else band, "row": int(row.get("row", 0)), "col": int(row.get("column", 1))})
	var min_row := {}
	var max_row := {}
	for n in placed:
		min_row[n["band"]] = mini(int(min_row.get(n["band"], 999999)), n["row"])
		max_row[n["band"]] = maxi(int(max_row.get(n["band"], -999999)), n["row"])
	var bands: Array = min_row.keys()
	bands.sort()
	var offset := {}
	var acc := 0
	for b in bands:
		offset[b] = acc
		acc += int(max_row[b]) - int(min_row[b]) + 1
	var out := []
	for n in placed:
		if n["band"] > 5:
			continue
		var row: Dictionary = n["row_data"]
		var lv := level_of(c, n["type"], n["id"])
		var status := "built" if lv > 0 else ("available" if _prereqs_met(c, row) else "locked")
		out.append({
			"key": key(n["type"], n["id"]), "type": n["type"], "id": n["id"], "band": n["band"],
			"grid_row": int(offset[n["band"]]) + n["row"] - int(min_row[n["band"]]), "grid_col": n["col"] - 1,
			"level": lv, "status": status, "name": NConfig.text(_name_key(n["type"], row)),
			"required": required_list(row), "row": n["row"], "col": n["col"],
		})
	out.sort_custom(func(a, b): return [a["band"], a["row"], a["col"]] < [b["band"], b["row"], b["col"]])
	return out


static func required_list(row: Dictionary) -> Array:
	var parts := []
	var first := _req(row, 1)
	if first.x == 0:
		return parts
	var b := _building_ref(first.x)
	if b.is_empty():
		return parts
	parts.append("%s Stufe %d" % [NConfig.text(_name_key("building", b)), first.y])
	var second := _req(row, 2)
	if second.x != 0 and not _building_ref(second.x).is_empty():
		parts.append("%s Stufe %d" % [NConfig.text(_name_key("building", _building_ref(second.x))), second.y])
	return parts


static func _building_ref(id: int) -> Dictionary:
	for r in NConfig.ref_rows("building"):
		if int(r["id"]) == id:
			return r
	return {}


static func edges(c: NColony) -> Array:
	var ns := nodes(c)
	var by_key := {}
	for n in ns:
		by_key[n["key"]] = n
	var out := []
	for n in ns:
		if n["key"] == key("building", CC):
			continue
		for row in NConfig.ref_rows(n["type"]):
			if int(row["id"]) != n["id"]:
				continue
			for slot in [1, 2]:
				var r := _req(row, slot)
				if r.x < 1:
					continue
				var from := key("building", r.x)
				if not by_key.has(from):
					continue
				if r.x == CC and n["band"] != 1:
					continue
				out.append({"from": from, "to": n["key"], "dashed": slot == 2, "level": r.y, "met": c.level_of(r.x) >= r.y})
	return out


# ── texts ─────────────────────────────────────────────────────────────────────

static func description(type: String, row: Dictionary) -> String:
	var nm := str(row["name"])
	if type == "personell":
		return NConfig.text("advisors." + nm.trim_prefix("techs_") + "_desc")
	for p in ["building_", "knowledge_", "ship_"]:
		if nm.begins_with(p):
			nm = nm.trim_prefix(p)
	return NConfig.text("techtree.desc_techs_" + nm)


## BuildingUnlockService::unlocksAtLevel — names of everything that opens at this building level.
static func unlocks_at(_c: NColony, building_id: int, level: int) -> Array:
	var out := []
	for type in ["building", "ship", "personell"]:
		for row in NConfig.ref_rows(type):
			var r := _req(row, 1)
			if r.x == building_id and r.y == level and row.get("required_building_id", null) != null:
				out.append(NConfig.text(_name_key(type, row)))
	for row in NConfig.ref_rows("research"):
		var r1 := _req(row, 1)
		var r2 := _req(row, 2)
		if (r1.x == building_id and r1.y == level and row.get("required_building_id", null) != null) or (r2.x == building_id and r2.y == level and row.get("required_building2_id", null) != null):
			out.append(NConfig.text(_name_key("research", row)))
	return out


static func _curve(v: Variant) -> Dictionary:
	if v is float or v is int:
		return {int(v): 1}
	if v is Dictionary and v.has("from_level"):
		return {int(v["from_level"]): int(v.get("ap", 0))}
	var out := {}
	if v is Dictionary:
		for k in v:
			out[int(k)] = int(v[k])
	return out


## KnowledgeEffectDescriptionService::effectsAtLevel.
static func knowledge_effects(knowledge_key: String, level: int) -> Array:
	var out := []
	if level < 1 or not EFFECTS.has(knowledge_key):
		return out
	for e in EFFECTS[knowledge_key]:
		var parts: PackedStringArray = (e[0] as String).split(".", true, 2)
		var raw: Variant
		if parts[0] == "game":
			raw = NConfig.game(parts[1], {})
		else:
			raw = NConfig.knowledge_all().get(knowledge_key, {}).get(parts[1], {})
		var delta := int(_curve(raw).get(level, 0))
		if delta == 0:
			continue
		var unit: String = e[2]
		out.append("%s%d%s %s" % [e[3], delta, ("" if unit == "" else (unit if unit == "%" else " " + unit)), e[1]] if unit != "" else "%s%d %s" % [e[3], delta, e[1]])
	return out
