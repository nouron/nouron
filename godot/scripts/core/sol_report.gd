# Port of App\Services\SolReportService: report of the Sol that was just processed, from a snapshot taken
# before "Sol beenden" and the colony afterwards. Groups: decay, events, production, colony, run.
class_name NSolReport
extends RefCounted


static func snapshot(c: NColony) -> Dictionary:
	var b := {}
	for row in c.buildings:
		b["%d:%d" % [row["building_id"], row["instance_id"]]] = {"level": int(row["level"]), "status": float(row["status"]), "building_id": int(row["building_id"])}
	return {"resources": c.resources.duplicate(), "credits": c.credits, "trust": c.trust, "buildings": b, "phase": c.run_phase, "supply": c.supply_cap()}


## Net change of the last Sol (Kommandozentrale "Netto-Sol-Bilanz").
static func deltas(c: NColony, before: Dictionary) -> Dictionary:
	var r: Dictionary = before["resources"]
	return {
		"regolith": c.resources[NColony.REGOLITH] - int(r[NColony.REGOLITH]),
		"werkstoffe": c.resources[NColony.COMPOUNDS] - int(r[NColony.COMPOUNDS]),
		"organika": c.resources[NColony.ORGANIKA] - int(r[NColony.ORGANIKA]),
		"credits": c.credits - int(before["credits"]),
		"trust": c.trust - int(before["trust"]),
	}


static func _line(label: String, tone: String, detail: String = "") -> Dictionary:
	return {"label": label, "detail": detail, "tone": tone}


static func _signed(n: int) -> String:
	return ("+" if n > 0 else "") + str(n)


static func build(c: NColony, before: Dictionary) -> Dictionary:
	var done := maxi(1, c.tick)
	var limit := NRun.tick_limit()
	var groups := []
	var decay := _decay(c, before)
	if not decay.is_empty():
		groups.append(decay)
	var events := _events(c)
	if not events.is_empty():
		groups.append(events)
	groups.append(_production(c, before))
	groups.append(_colony_group(c, before))
	var finale := _finale(c)
	if finale.is_empty():
		groups.append(_run_group(c, before, done, limit))
	return {"completed_sol": done, "next_sol": mini(limit, c.tick + 1), "groups": groups, "finale": finale if not finale.is_empty() else null,
		"phase_progress": phase_progress(c), "phase_transition": _transition(c, before)}


static func _name_of(building_id: int) -> String:
	var key := "techtree." + str(NConfig.ref_building(building_id).get("name", ""))
	var txt := NConfig.text(key)
	return "?" if txt == key else txt


static func _decay(c: NColony, before: Dictionary) -> Dictionary:
	var lines := []
	for e in c.sol_events:
		if e["type"] == "level_down":
			lines.append({"label": _name_of(int(e["building_id"])), "detail": NConfig.text("colony.sol_report_level_to", {"level": int(e["new_level"])}), "tone": "danger", "beat": true})
	if lines.is_empty():
		var worn := false
		for row in c.buildings:
			var prev: Variant = before["buildings"].get("%d:%d" % [row["building_id"], row["instance_id"]], null)
			if prev != null and float(row["status"]) < float(prev["status"]):
				worn = true
				break
		if not worn:
			return {}
		lines.append({"label": NConfig.text("colony.sol_report_wear_label"), "detail": NConfig.text("colony.sol_report_wear_detail"), "tone": "neutral", "beat": false})
	return {"key": "decay", "title": NConfig.text("colony.sol_report_group_decay"), "icon": "arrow-down-circle", "lines": lines}


static func _events(c: NColony) -> Dictionary:
	var lines := []
	for e in c.sol_events:
		match e["type"]:
			"merchant":
				lines.append(_line(NConfig.text("colony.sol_report_event_merchant"), "good"))
			"advisor_hired":
				lines.append({"label": NConfig.text("colony.sol_report_advisor_hired"), "detail": NConfig.text("colony.sol_report_advisor_hired_detail", {"name": NConfig.text("advisors." + str(e["key"])), "cost": e["cost"]}), "tone": "neutral"})
			"stipend":
				lines.append({"label": NConfig.text("colony.sol_report_stipend"), "detail": NConfig.text("colony.sol_report_stipend_detail", {"cost": e["cost"], "trust": e["trust"]}), "tone": "good"})
			"mission_completed":
				lines.append({"label": NConfig.text("missions.sol_report_completed"), "detail": NConfig.text("missions.%s_name" % e["key"]), "tone": "good"})
			"mission_aborted":
				lines.append({"label": NConfig.text("missions.sol_report_aborted"), "detail": NConfig.text("missions.%s_name" % e["key"]), "tone": "warning", "beat": true})
			"mission_failed":
				lines.append({"label": NConfig.text("missions.sol_report_failed"), "detail": NConfig.text("missions.sol_report_find_missing") if (e.get("rewards", {}) as Dictionary).get("find_missing", false) else NConfig.text("missions.%s_name" % e["key"]), "tone": "warning", "beat": true})
			"storm_resolved":
				var n: Dictionary = e["counts"]
				var tone := "danger" if int(n["kritisch"]) > 0 else ("warning" if int(n["beschaedigt"]) > 0 else "good")
				lines.append({"label": NConfig.text("colony.sol_report_event_storm"), "detail": NConfig.text("colony.sol_report_storm_detail", {"abgewehrt": n["abgewehrt"], "beschaedigt": n["beschaedigt"], "kritisch": n["kritisch"]}), "tone": tone, "beat": int(n["kritisch"]) > 0})
			"instability":
				lines.append({"label": NConfig.text("colony.sol_report_event_instability"), "detail": NConfig.text("colony.sol_report_instability_detail", {"sols": e["sols_since"]}), "tone": "warning", "beat": false})
			"plague":
				var detail := NConfig.text("colony.sol_report_plague_detail_trust", {"trust": NConfig.text("trust.band_" + str(e["trust_band"]))}) if e["reason"] == "trust" else NConfig.text("colony.sol_report_plague_detail_hunger", {"streak": e["streak"]})
				lines.append({"label": NConfig.text("colony.sol_report_event_plague"), "detail": detail, "tone": "danger", "beat": true})
	if lines.is_empty():
		return {}
	return {"key": "events", "title": NConfig.text("colony.sol_report_group_events"), "icon": "broadcast", "lines": lines}


static func _production(c: NColony, before: Dictionary) -> Dictionary:
	var lines := []
	for pair in [[NColony.REGOLITH, "res_regolith"], [NColony.COMPOUNDS, "res_werkstoffe"], [NColony.ORGANIKA, "res_organika"]]:
		var from := int(before["resources"].get(pair[0], 0))
		var to := int(c.resources.get(pair[0], 0))
		if to > from:
			lines.append({"label": NConfig.text("resources." + pair[1]), "detail": "+%d" % (to - from), "tone": "good", "from": from, "to": to})
	if lines.is_empty():
		lines.append(_line(NConfig.text("colony.sol_report_no_production"), "warning"))
	var cap := c.supply_cap()
	lines.append(_line(NConfig.text("resources.res_supply"), "warning" if cap < int(before["supply"]) else "neutral", NConfig.text("colony.sol_report_supply_used", {"used": c.colonists_overview()["employed"], "cap": cap})))
	var need := c.food_need()
	if need >= 1:
		var hungry := c.hunger_streak > 0
		var harvest := c.organics_harvest()
		var detail := NConfig.text("colony.sol_report_food_shortage", {"unfed": c.hunger_unfed, "need": c.hunger_need}) if hungry else (NConfig.text("colony.sol_report_food_gap", {"amount": need, "harvest": harvest}) if need > harvest else NConfig.text("colony.sol_report_food_ok", {"amount": need}))
		lines.append(_line(NConfig.text("colony.sol_report_food"), "warning" if hungry or need > harvest else "neutral", detail))
	var unfilled := int(c.colonists_overview()["unfilled"])
	if unfilled > 0:
		lines.append(_line(NConfig.text("colony.sol_report_staffing"), "warning", NConfig.text("colony.sol_report_understaffed", {"count": unfilled, "pct": int(roundf(c.staffing_share() * 100.0))})))
	return {"key": "production", "title": NConfig.text("colony.sol_report_group_production"), "icon": "box-seam", "lines": lines}


static func _colony_group(c: NColony, before: Dictionary) -> Dictionary:
	var lines := []
	var from_t := int(before["trust"])
	var band_from := NTrust.band(from_t)
	var band_to := NTrust.band(c.trust)
	var numbers := NTrust.numbers_visible(c)
	var shift := (c.trust - from_t) if numbers else int(band_to["min"]) - int(band_from["min"])
	var t := {"key": "trust", "label": NConfig.text("resources.res_trust"), "detail": _signed(c.trust - from_t) if numbers else NConfig.text("trust.band_" + str(band_to["key"])),
		"reason": _trust_reason(c, numbers), "tone": "good" if shift > 0 else ("danger" if shift < 0 else "neutral"), "band_from": band_from["key"], "band_to": band_to["key"]}
	if numbers:
		t["from"] = from_t
		t["to"] = c.trust
	lines.append(t)
	var d := c.credits - int(before["credits"])
	lines.append({"label": NConfig.text("resources.res_credits"), "detail": _signed(d) + " Cr", "tone": "good" if d > 0 else ("danger" if d < 0 else "neutral"), "from": before["credits"], "to": c.credits})
	if c.level_of(NColony.CC) > 0:
		var sub := int(NConfig.game("credits.nexus_subsidy", 30))
		var relay := c.level_of(54) * int(NConfig.game("credits.relay_bonus_per_uplink_level", 20))
		for p in [[sub, "sol_report_subsidy"], [relay, "sol_report_relay"]]:
			if int(p[0]) > 0:
				lines.append({"label": NConfig.text("colony." + p[1]), "detail": "+%d Cr" % int(p[0]), "tone": "good"})
	var upkeep := NAdvisor.upkeep_total(c)
	if upkeep > 0:
		lines.append({"label": NConfig.text("colony.sol_report_upkeep"), "detail": "−%d Cr" % upkeep, "tone": "danger"})
	return {"key": "colony", "title": NConfig.text("colony.sol_report_group_colony"), "icon": "people", "lines": lines}


static func _trust_reason(c: NColony, numbers: bool) -> String:
	var b := NTrust.breakdown(c, c.tick)
	var parts := []
	for p in [["events", "popup_trust_events"], ["hunger", "popup_trust_hunger"]]:
		if int(b.get(p[0], 0)) != 0:
			parts.append(NConfig.text("resources." + p[1]) + ((" " + _signed(int(b[p[0]]))) if numbers else ""))
	return ", ".join(parts)


static func _run_group(c: NColony, before: Dictionary, done: int, limit: int) -> Dictionary:
	var lines := []
	if c.run_phase > int(before["phase"]):
		lines.append({"label": NConfig.text("colony.sol_report_phase_reached", {"phase": c.run_phase}), "detail": "", "tone": "good", "beat": true})
	if c.run_phase >= 2 and not c.objectives.is_empty():
		var n := 0
		for o in c.objectives:
			n += 1 if int(o["done_at"]) >= 0 else 0
		lines.append(_line(NConfig.text("colony.sol_report_objectives", {"done": n, "total": c.objectives.size()}), "good" if n > 0 else "neutral"))
	lines.append(_line(NConfig.text("colony.sol_report_sol_counter", {"sol": done, "limit": limit}), "neutral"))
	return {"key": "run", "title": NConfig.text("colony.sol_report_group_run"), "icon": "flag", "lines": lines}


static func _finale(c: NColony) -> Dictionary:
	if c.run_status == "completed":
		return {"outcome": "win", "title": NConfig.text("colony.sol_report_finale_win_title"), "body": NConfig.text("colony.sol_report_finale_win_body")}
	if c.run_status == "failed":
		var k: String = {"trust_collapse": "run.run_failed_trust", "time_limit": "run.run_failed_time", "nexus_debt": "run.run_failed_nexus_debt", "phase1_deadline": "run.run_failed_phase1_deadline"}.get(c.fail_reason, "colony.sol_report_finale_lose_body")
		return {"outcome": "lose", "title": NConfig.text("colony.sol_report_finale_lose_title"), "body": NConfig.text(k)}
	return {}


static func _crit_label(k: Dictionary) -> String:
	var key := "colony.sol_report_phase1_" + str(k["key"])
	var txt := NConfig.text(key)
	return str(k["key"]) if txt == key else txt


## The two pages before Sol 1: the Nexus briefing and the goals of phase 1.
static func intro(c: NColony) -> Dictionary:
	return {"finale": null, "phase_transition": null, "intro": true, "colony": c.colony_name, "phase_progress": phase_progress(c)}


static func phase_progress(c: NColony) -> Dictionary:
	if c.run_phase == 1:
		var crit := []
		for k in NRun.phase1_criteria(c):
			crit.append(k.merged({"label": _crit_label(k)}))
		return {"phase": 1, "criteria": crit}
	var reveal: Array = NConfig.game("run.objective_reveal_by_sol", [0])
	var objs := []
	for i in c.objectives.size():
		var o: Dictionary = c.objectives[i]
		var done: bool = int(o["done_at"]) >= 0
		var revealed: bool = done or c.tick - c.phase2_start >= int(reveal[mini(i, reveal.size() - 1)])
		objs.append({"label": NRun.task_text(o["key"], int(o["target"])), "done": done, "revealed": revealed, "current": o["current"], "target": o["target"]})
	return {"phase": 2, "objectives": objs}


static func _transition(c: NColony, before: Dictionary) -> Variant:
	if int(before["phase"]) != 1 or c.run_phase < 2:
		return null
	var labels := []
	for k in NRun.phase1_criteria(c):
		labels.append(_crit_label(k))
	return {"criteria": labels}
