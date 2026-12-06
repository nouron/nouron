# Kolonieprotokoll: Protokoll (player actions) and Nexus-Funk (run messages), CommLogController.
class_name NCommLog
extends RefCounted

const NEXUS_KEYS := ["onboarding.nexus_briefing", "run.nexus_warning_sol30", "run.nexus_warning_sol50", "run.nexus_trust_critical", "run.nexus_sanction_sol65", "run.nexus_countdown_sol80", "run.nexus_phase1_warning", "run.run_completed", "run.run_failed_trust", "run.run_failed_nexus_debt", "run.run_failed_time", "run.run_failed_phase1_deadline", "run.phase1_complete"]
const COLLAPSE := ["colony.building_invested", "colony.tile_explored"]


static func add(c: NColony, event: String) -> void:
	c.comm_log.append({"tick": c.tick, "event": event})


## Newest first; consecutive same-type entries of one Sol collapse (investments merge, explorations count).
static func entries(c: NColony) -> Array:
	var out := []
	var i := c.comm_log.size() - 1
	while i >= 0:
		var e: Dictionary = c.comm_log[i]
		var n := 1
		while COLLAPSE.has(e["event"]) and i - n >= 0 and c.comm_log[i - n]["event"] == e["event"] and c.comm_log[i - n]["tick"] == e["tick"]:
			n += 1
		out.append({"tick": e["tick"], "event": e["event"], "collapsed": n if n > 1 and e["event"] != "colony.building_invested" else 0})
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
