# Kolonieprotokoll: Protokoll (player actions) and Nexus-Funk (run messages), CommLogController.
class_name NCommLog
extends RefCounted

const NEXUS_KEYS := ["onboarding.nexus_briefing", "run.nexus_warning_sol30", "run.nexus_warning_sol50", "run.nexus_trust_critical", "run.nexus_sanction_sol65", "run.nexus_countdown_sol80", "run.nexus_phase1_warning", "run.run_completed", "run.run_failed_trust", "run.run_failed_nexus_debt", "run.run_failed_time", "run.run_failed_phase1_deadline", "run.phase1_complete"]
const COLLAPSE := ["colony.building_invested", "colony.tile_explored"]


const SILENT := ["colony.compounds_imported", "colony.nexus_import_requested", "colony.nexus_import_delivered"]


static func add(c: NColony, event: String, params: Dictionary = {}) -> void:
	var e := {"tick": c.tick, "event": event}
	e.merge(params)
	c.comm_log.append(e)


## Newest first; consecutive same-type entries of one Sol collapse (investments merge, explorations count).
static func entries(c: NColony) -> Array:
	var out := []
	var i := c.comm_log.size() - 1
	while i >= 0:
		var e: Dictionary = c.comm_log[i]
		if SILENT.has(e["event"]):  # the original has no line text for these: its rows would be blank
			i -= 1
			continue
		var n := 1
		var ap := int(e.get("ap", 0))
		while COLLAPSE.has(e["event"]) and i - n >= 0 and c.comm_log[i - n]["event"] == e["event"] and c.comm_log[i - n]["tick"] == e["tick"]:
			ap += int(c.comm_log[i - n].get("ap", 0))
			n += 1
		var row: Dictionary = e.duplicate()
		row["collapsed"] = n if n > 1 and e["event"] != "colony.building_invested" else 0
		row["ap"] = ap
		out.append(row)
		i -= n
	return out


## Nexus messages: the briefing plus every nexus event of the run log, newest first.
static func nexus(c: NColony) -> Array:
	var all := [{"tick": 0, "event": "onboarding.nexus_briefing"}]
	for e in c.run_log:
		if NEXUS_KEYS.has(e["event"]):
			all.append({"tick": int(e["tick"]), "event": e["event"]})
	all.reverse()
	return all


static func unread(c: NColony) -> int:
	return maxi(0, nexus(c).size() - c.nexus_read)


static func mark_read(c: NColony) -> void:
	c.nexus_read = nexus(c).size()


## The line split into text and entity-chip segments ({type: text|building|knowledge, text}).
## Chips come from the one building / knowledge an entry names (the original links them to Nexus-DB).
static func segments(e: Dictionary) -> Array:
	var line := describe(e)
	var chip := ""
	var type := ""
	var tip := {}
	match str(e["event"]):
		"colony.building_placed", "colony.building_invested", "colony.building_repaired":
			type = "building"
			chip = _building(int(e.get("building_id", 0)))
			tip = {"link": "tile", "building_id": int(e.get("building_id", 0)), "instance_id": int(e.get("instance_id", 0)), "level": int(e["new_level"]) if e.get("level_up", false) else -1}
		"techtree.level_down":
			type = "building"
			chip = _building(int(e.get("tech_id", 0)))
			tip = {"link": "tile", "building_id": int(e.get("tech_id", 0)), "instance_id": int(e.get("instance_id", 0)), "level": int(e.get("new_level", 1))}
		"techtree.level_up_finished":
			type = "knowledge"
			chip = NConfig.text("techtree.knowledge_" + NConfig.knowledge_key(int(e.get("knowledge_id", 0))))
			tip = {"link": "nexusdb", "level": int(e.get("new_level", 0))}
		"knowledge.bonus_progress", "knowledge.bonus_breakthrough", "knowledge.bonus_lapsed":
			type = "knowledge"
			chip = NConfig.text("knowledge." + str(e.get("knowledge_key", "")))
			tip = {"link": "nexusdb", "level": -1}
	var at := line.find(chip) if chip != "" else -1
	if at < 0:
		return [{"type": "text", "text": line}]
	var out := []
	if at > 0:
		out.append({"type": "text", "text": line.substr(0, at)})
	out.append({"type": type, "text": chip, "tooltip": tip})
	if at + chip.length() < line.length():
		out.append({"type": "text", "text": line.substr(at + chip.length())})
	return out


static func _bonus_source(src: String) -> String:
	var ch: Dictionary = NConfig.characters().get(src, {})
	if not ch.is_empty():
		return str(ch.get("name", ch.get("role", src)))
	var k := "missions.mission_%s_name" % src
	var t := NConfig.text(k)
	return src if t == k else t


static func _building(id: int) -> String:
	return NConfig.text("techtree.building_" + NConfig.building_key(id))


## Plain-text version of CommLogController::buildDescription (no entity chips / links).
static func describe(e: Dictionary) -> String:
	match str(e["event"]):
		"colony.building_placed":
			return NConfig.text("comm_log.desc.building_placed", {"name": _building(int(e.get("building_id", 0)))})
		"colony.building_invested":
			var s := "%d AP in %s investiert." % [maxi(1, int(e.get("ap", 1))), _building(int(e.get("building_id", 0)))]
			return s.trim_suffix(".") + (". Bau abgeschlossen — Stufe %d erreicht." % int(e["new_level"]) if e.get("level_up", false) else ".")
		"colony.building_repaired":
			return NConfig.text("comm_log.desc.building_repaired", {"name": _building(int(e.get("building_id", 0))), "current": int(e.get("status", 0)), "max": int(e.get("max", 20))})
		"colony.tile_explored":
			return NConfig.text("comm_log.desc.tile_explored")
		"colony.tile_deep_scanned":
			if e.has("q"):
				return NConfig.text("comm_log.desc.tile_deep_scanned_coords", {"q": int(e["q"]), "r": int(e["r"])})
			return NConfig.text("comm_log.desc.tile_deep_scanned")
		"colony.renamed":
			return NConfig.text("comm_log.desc.colony_renamed")
		"colony.tile_salvaged":
			return NConfig.text("comm_log.desc.tile_salvaged_done")
		"techtree.level_up_finished":
			var name := NConfig.text("techtree.knowledge_" + NConfig.knowledge_key(int(e.get("knowledge_id", 0))))
			return "Kenntnis %s auf Stufe %d gestiegen." % [name, int(e.get("new_level", 0))]
		"techtree.advisor_hired":
			var n := NConfig.text("advisors." + str(e.get("advisor", "")))
			return "%s eingestellt. Kosten: -%d CR." % [n, int(e.get("cost", 0))] if int(e.get("cost", 0)) > 0 else "%s eingestellt." % n
		"encounter.instability_triggered":
			return NConfig.text("comm_log.desc.instability_triggered", {"sols": int(e.get("sols", 3))})
		"encounter.plague_triggered":
			return NConfig.text("comm_log.desc.plague_triggered")
		"encounter.storm_warning":
			return NConfig.text("comm_log.desc.storm_warning_colony")
		"encounter.storm_resolved":
			var k: Dictionary = e.get("counts", {})
			return NConfig.text("comm_log.desc.storm_resolved", {"abgewehrt": int(k.get("abgewehrt", 0)), "beschaedigt": int(k.get("beschaedigt", 0)), "kritisch": int(k.get("kritisch", 0))})
		"trade.bar_accepted":
			return NConfig.text("comm_log.desc.bar_accepted")
		"colony.pathdepth_invested":
			var chr: bool = e.get("kind", "") == "character"
			var nm: String = str(NConfig.characters().get(str(e.get("key", "")), {}).get("name", e.get("key", ""))) if chr else NConfig.text("pathdepth.family_" + str(e.get("key", "")))
			var sfx := "_levelup" if e.get("leveled_up", false) else ""
			return "%d AP %s" % [int(e.get("ap_spend", 1)), NConfig.text("comm_log.desc.pathdepth_" + ("character" if chr else "family") + sfx, {"name": nm, "level": int(e.get("level", 0))})]
		"knowledge.bonus_progress", "knowledge.bonus_breakthrough":
			var txt := NConfig.text("comm_log.desc.knowledge_bonus" + ("_breakthrough" if e.get("leveled_up", false) else ""), {"name": _bonus_source(str(e.get("source", ""))), "knowledge": NConfig.text("knowledge." + str(e.get("knowledge_key", ""))), "level": int(e.get("level", 0))})
			if int(e.get("ap_forfeited", 0)) > 0 and str(e.get("block_reason", "")) != "":
				txt += " " + NConfig.text("comm_log.desc.knowledge_bonus_forfeited", {"ap": int(e["ap_forfeited"]), "reason": NConfig.text("knowledge.bonus_wait_" + str(e["block_reason"]))})
			return "%d AP %s" % [int(e.get("ap_invested", 0)), txt]
		"knowledge.bonus_lapsed":
			return NConfig.text("comm_log.desc.knowledge_bonus_lapsed", {"ap": int(e.get("ap_forfeited", 0)), "name": _bonus_source(str(e.get("source", ""))), "knowledge": NConfig.text("knowledge." + str(e.get("knowledge_key", ""))), "reason": NConfig.text("knowledge.bonus_wait_" + str(e.get("block_reason", "order_failed")))})
		"techtree.level_down":
			return "Stufe für %s mangels Wartung auf %d gesunken." % [_building(int(e.get("tech_id", 0))), int(e.get("new_level", 1))]
		"merchant.visit":
			return NConfig.text("comm_log.desc.merchant_visit")
		"colony.passive_credits":
			return "%s: %d CR erhalten." % [NConfig.text("colony.sol_report_passive_credits"), int(e.get("total", 0))]
		"colony.stipend_purchased":
			return "%s (%s): -%d CR ausgeschüttet." % [NConfig.text("colony.stipend_button"), NConfig.text("colony.stipend_tier_" + str(e.get("tier", ""))), int(e.get("cost", 0))]
		"colony.compounds_imported", "colony.nexus_import_requested", "colony.nexus_import_delivered":
			return ""
		"trade.merchant_purchase":
			return NConfig.text("comm_log.desc.merchant_purchase")
	var key := "comm_log.events." + str(e["event"])
	var txt := NConfig.text(key)
	return txt if txt != key else str(e["event"])
