# Kolonieprotokoll: Protokoll (player actions) and Nexus-Funk (run messages), CommLogController.
class_name NCommLog
extends RefCounted

const NEXUS_KEYS := ["onboarding.nexus_briefing", "run.nexus_warning_sol30", "run.nexus_warning_sol50", "run.nexus_trust_critical", "run.nexus_sanction_sol65", "run.nexus_countdown_sol80", "run.nexus_phase1_warning", "run.run_completed", "run.run_failed_trust", "run.run_failed_nexus_debt", "run.run_failed_time", "run.run_failed_phase1_deadline", "run.phase1_complete"]
const COLLAPSE := ["colony.building_invested", "colony.tile_explored"]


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
			return NConfig.text("comm_log.desc.tile_deep_scanned")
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
		"trade.merchant_purchase":
			return NConfig.text("comm_log.desc.merchant_purchase")
	var key := "comm_log.events." + str(e["event"])
	var txt := NConfig.text(key)
	return txt if txt != key else str(e["event"])
