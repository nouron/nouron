# Port of RunProgressService + RunTaskCatalog + NexusRepayment/DeliveryService: phases, objectives,
# Nexus checkpoints, fail states, score. 
class_name NRun
extends RefCounted

const PATH_BUILDINGS := {31: "sciencelab", 44: "hangar", 52: "bar"}
const NOT_YET := []
const UPLINK := 54


static func _cfg(path: String, fallback: Variant = null) -> Variant:
	return NConfig.game("run." + path, fallback)


static func task(key: String) -> Dictionary:
	return _cfg("tasks." + key, {})


static func tick_limit() -> int:
	return int(_cfg("tick_limit", 100))


static func fired(c: NColony, event: String) -> bool:
	for e in c.run_log:
		if e["event"] == event:
			return true
	return false


static func _log(c: NColony, event: String) -> void:
	c.run_log.append({"event": event, "tick": c.tick})


static func _fire_once(c: NColony, event: String) -> void:
	if not fired(c, event):
		_log(c, event)


# ── phase 1 ───────────────────────────────────────────────────────────────────

static func phase1_criteria(c: NColony) -> Array:
	var out := []
	out.append(_crit("cc_level", mini(c.level_of(NColony.CC), 2), 2))
	for pair in [["harvester", NColony.HARVESTER], ["housing", NColony.HOUSING], ["agrardom", NColony.BIO], ["uplink", UPLINK]]:
		out.append(_crit(pair[0], 1 if c.level_of(pair[1]) >= 1 else 0, 1))
	var path := 0
	for id in PATH_BUILDINGS:
		if c.level_of(id) >= 1:
			path = 1
	out.append(_crit("path_building", path, 1))
	out.append(_crit("advisors", mini(c.advisors.size(), 2), 2))
	return out


static func _crit(key: String, current: int, target: int) -> Dictionary:
	return {"key": key, "current": current, "target": target, "done": current >= target}


static func phase1_complete(c: NColony) -> bool:
	for k in phase1_criteria(c):
		if not k["done"]:
			return false
	return true


## First path building that stands (earliest placed, then lowest id) -> "sciencelab" / "hangar" / "bar".
static func opening(c: NColony) -> String:
	var best := {}
	for b in c.buildings:
		if PATH_BUILDINGS.has(int(b["building_id"])) and int(b["level"]) >= 1:
			if best.is_empty() or int(b["placed_at_tick"]) < int(best["placed_at_tick"]) \
					or (int(b["placed_at_tick"]) == int(best["placed_at_tick"]) and int(b["building_id"]) < int(best["building_id"])):
				best = b
	return "" if best.is_empty() else PATH_BUILDINGS[int(best["building_id"])]


static func _crc32(s: String) -> int:
	var crc := 0xFFFFFFFF
	for byte in s.to_utf8_buffer():
		crc ^= byte
		for i in 8:
			crc = (crc >> 1) ^ (0xEDB88320 if crc & 1 else 0)
	return crc ^ 0xFFFFFFFF


static func pool() -> Array:
	var out := []
	for k in _cfg("task_pool", []):
		if not NOT_YET.has(k) and not out.has(k):
			out.append(k)
	return out


static func _fits(key: String, selected: Array) -> bool:
	if selected.size() >= 3 or selected.has(key):
		return false
	if task(key).get("category", "") != "economy":
		return true
	for s in selected:
		if task(s).get("category", "") == "economy":
			return false
	return true


## selectObjectives: seed-ranked, opening goal first, one medium + one long, at most one economy goal.
static func select(seed_value: int, opening_key: String = "") -> Array:
	var ranked := pool()
	ranked.sort_custom(func(a, b): return _crc32("%d|%s" % [seed_value, a]) < _crc32("%d|%s" % [seed_value, b]))
	var selected := []
	var candidates := ranked.duplicate()
	if opening_key != "":
		for k in ranked:
			if task(k).get("opening", "") == opening_key:
				selected.append(k)
				break
		candidates = ranked.filter(func(k): return not task(k).has("opening"))
	for horizon in ["medium", "long"]:
		var has := false
		for k in selected:
			has = has or task(k).get("horizon", "") == horizon
		if has:
			continue
		for k in candidates:
			if task(k).get("horizon", "") == horizon and _fits(k, selected):
				selected.append(k)
				break
	for k in candidates:
		if _fits(k, selected):
			selected.append(k)
	return ranked.filter(func(k): return selected.has(k))


static func _transition(c: NColony) -> void:
	c.run_phase = 2
	c.phase2_start = c.tick
	c.objectives = []
	for k in select(c.rng_seed, opening(c)):
		c.objectives.append({"key": k, "target": int(task(k).get("target", 1)), "current": 0, "streak": 0, "best": 0, "done_at": -1})
	_log(c, "run.phase1_complete")


# ── objectives ────────────────────────────────────────────────────────────────

static func organics_harvest(c: NColony) -> int:
	var share := c.staffing_share()
	var total := 0
	if c.level_of(NColony.BIO) > 0:
		total += int(roundf(NConfig.cumulative(NConfig.game("agronomy_agrardom_bonus_per_level", {}), c.knowledge_level(NKnowledge.AGRONOMY)) * share))
	var curves: Dictionary = NConfig.game("production_curve", {})
	for b in c.instances_of(NColony.BIO):
		if int(b["level"]) > 0 and not c.in_transit(b) and curves.has(str(NColony.BIO)) and curves[str(NColony.BIO)].has(str(NColony.ORGANIKA)):
			total += int(roundf(NConfig.cumulative(curves[str(NColony.BIO)][str(NColony.ORGANIKA)], int(b["level"])) * share))
	return total


static func _knowledge_sum(c: NColony, excluded: Array) -> int:
	var sum := 0
	for id in c.knowledge:
		if not excluded.has(int(id)):
			sum += int(c.knowledge[id]["level"])
	return sum


static func _sold_items(c: NColony) -> int:
	var n := 0
	for v in c.merchant_visits:
		for it in v["items"]:
			n += 1 if it["sold"] else 0
	return n


static func _counter(c: NColony, o: Dictionary, value: int) -> void:
	o["current"] = value
	if value >= int(o["target"]) and int(o["done_at"]) < 0:
		o["done_at"] = c.tick


static func _streak(c: NColony, o: Dictionary, met: bool) -> void:
	o["streak"] = int(o["streak"]) + 1 if met else 0
	o["current"] = o["streak"]
	o["best"] = maxi(int(o["best"]), int(o["streak"]))
	if int(o["current"]) >= int(o["target"]) and int(o["done_at"]) < 0:
		o["done_at"] = c.tick


static func _update(c: NColony) -> void:
	for o in c.objectives:
		if int(o["done_at"]) >= 0:
			continue
		var t := task(o["key"])
		match o["key"]:
			"task_senior_advisors":
				var ranks := 0
				for a in c.advisors:
					ranks += int(a["rank"])
				_counter(c, o, ranks)
			"task_credit_reserve":
				_streak(c, o, c.credits >= int(t.get("threshold", 4000)))
			"task_colony_prosperity":
				var min_trust := 0
				for b in NTrust.bands():
					if b["key"] == t.get("min_band", "content"):
						min_trust = int(b["min"])
				_streak(c, o, c.trust >= min_trust)
			"task_research_lead":
				_counter(c, o, _knowledge_sum(c, []))
			"task_self_sufficiency":
				var need := c.food_need()
				_streak(c, o, organics_harvest(c) >= need and need >= int(t.get("min_fed", 55)) and c.hunger_streak <= 0)
			"task_engineering_output":
				var total := 0
				for b in c.buildings:
					total += int(b["level"])
				_counter(c, o, total)
			"task_trade_volume":
				_counter(c, o, _sold_items(c))
			"task_research_breadth":
				var ex := []
				for key in t.get("excluded", []):
					ex.append(NBarInfo.knowledge_id(key))
				_counter(c, o, _knowledge_sum(c, ex))
			"task_expedition_coverage":
				var order: Array = NConfig.game("missions.difficulty.order", ["easy", "normal", "hard"])
				var counted := order.slice(maxi(0, order.find(t.get("min_difficulty", "normal"))))
				var n := 0
				for m in c.missions:
					n += 1 if m["state"] == "completed" and m["succeeded"] and counted.has(m["difficulty"]) else 0
				_counter(c, o, n)
			"task_mission_variety":
				var kinds := {}
				for m in c.missions:
					if m["state"] == "completed" and m["succeeded"]:
						kinds[m["key"]] = true
				_counter(c, o, kinds.size())
			"task_cantina_circle":
				var levels := []
				for k in c.path_levels:
					if str(k).begins_with("character|"):
						levels.append(mini(int(c.path_levels[k]["level"]), int(t.get("level", 4))))
				levels.sort()
				levels.reverse()
				var sum := 0
				for l in levels.slice(0, int(t.get("count", 5))):
					sum += int(l)
				_counter(c, o, sum)
			"task_nexus_repayment":
				_counter(c, o, c.repayments.size())
			"task_nexus_delivery":
				_counter(c, o, c.deliveries.size())


static func completed_count(c: NColony) -> int:
	var n := 0
	for o in c.objectives:
		n += 1 if int(o["done_at"]) >= 0 else 0
	return n


static func _reaches(o: Dictionary, pct: int) -> bool:
	return int(o["done_at"]) >= 0 or maxi(int(o["current"]), int(o["best"])) * 100 >= pct * maxi(1, int(o["target"]))


static func _ladder_met(c: NColony, reqs: Array) -> bool:
	var left := c.objectives.duplicate()
	var sorted := reqs.duplicate()
	sorted.sort()
	sorted.reverse()
	for pct in sorted:
		var hit := -1
		for i in left.size():
			if _reaches(left[i], int(pct)):
				hit = i
				break
		if hit < 0:
			return false
		left.remove_at(hit)
	return true


# ── Nexus ─────────────────────────────────────────────────────────────────────

static func _interventions(c: NColony) -> void:
	var sol := c.tick - c.phase2_start
	var cps: Dictionary = _cfg("nexus_checkpoints", {})
	if cps.has(str(sol)):
		var cp: Dictionary = cps[str(sol)]
		if not fired(c, cp["event"]) and not _ladder_met(c, cp["requirements"]):
			_log(c, cp["event"])
			if int(cp.get("advisor_lock_sols", 0)) > 0:
				NAdvisor.lock_random(c, int(cp["advisor_lock_sols"]))
	if c.tick >= tick_limit() - int(_cfg("countdown_sols_before_limit", 20)):
		_fire_once(c, "run.nexus_countdown_sol80")


static func fail_reason(c: NColony) -> String:
	if c.trust < int(_cfg("trust_fail_threshold", 5)):
		return "trust_collapse"
	if c.nexus_debt > int(_cfg("nexus_debt_fail_threshold", 12000)):
		return "nexus_debt"
	if c.run_phase == 1 and c.tick >= int(_cfg("phase1_deadline_sol", 20)):
		return "phase1_deadline"
	if c.tick >= tick_limit():
		return "time_limit"
	return ""


static func score(c: NColony) -> int:
	if c.run_status == "failed":
		return 0
	var w: Dictionary = _cfg("score_weights", {})
	return maxi(0, completed_count(c) * int(w.get("task_completed", 1000)) + (tick_limit() - c.tick) * int(w.get("ticks_saved", 10))
		+ c.credits / int(w.get("credits_divisor", 10)) + c.trust * int(w.get("trust_multiplier", 5)))


static func end_run(c: NColony, status: String, reason: String = "") -> void:
	c.run_status = status
	c.fail_reason = reason
	c.run_score = score(c)
	_log(c, "run.run_completed" if status == "completed" else "run.run_failed_" + {"trust_collapse": "trust", "nexus_debt": "nexus_debt", "phase1_deadline": "phase1_deadline"}.get(reason, "time"))


## GameTick run block, called once per Sol after the tick advanced.
static func process(c: NColony) -> void:
	if c.run_status != "active":
		return
	if c.run_phase == 1:
		if phase1_complete(c):
			_transition(c)
		elif c.tick >= int(_cfg("phase1_warning_sol", 17)):
			_fire_once(c, "run.nexus_phase1_warning")
	if c.run_phase == 2:
		_update(c)
		_interventions(c)
		if c.tick - c.phase2_start >= 55 and c.nexus_debt > int(_cfg("nexus_debt_fail_threshold", 12000)):
			end_run(c, "failed", "nexus_debt")
			return
		if completed_count(c) >= 2:
			end_run(c, "completed")
			return
	if c.trust >= int(_cfg("trust_fail_threshold", 5)) and c.trust < int(_cfg("trust_warning.nexus_warning", 10)):
		_fire_once(c, "run.nexus_trust_critical")
	var reason := fail_reason(c)
	if reason != "":
		end_run(c, "failed", reason)


# ── repayment & delivery (task panels) ────────────────────────────────────────

static func _active_objective(c: NColony, key: String) -> Dictionary:
	for o in c.objectives:
		if o["key"] == key and int(o["done_at"]) < 0:
			return o
	return {}


static func repayment_status(c: NColony) -> Dictionary:
	var o := _active_objective(c, "task_nexus_repayment")
	var done := c.repayments.size()
	if o.is_empty() or done >= int(o["target"]):
		return {}
	var t := task("task_nexus_repayment")
	var rate := int(t.get("rate", 1000))
	var loan := int(_cfg("start_loan", 3000))
	var planned := func(paid: int) -> int: return maxi(0, loan - paid * rate)
	var next := c.tick if c.repayments.is_empty() else maxi(c.tick, int(c.repayments.back()) + int(t.get("interval", 8)))
	var arrears := maxi(0, c.nexus_debt - int(planned.call(done)))
	return {"done": done, "target": int(o["target"]), "next_tick": next, "ready": next <= c.tick, "rate": rate, "due": rate + arrears,
		"arrears": arrears, "debt": c.nexus_debt, "debt_after": mini(c.nexus_debt, int(planned.call(done + 1))),
		"interval": int(t.get("interval", 8)), "loan_part": int(planned.call(done)) - int(planned.call(done + 1)),
		# after paying now, the rest plus the next income would not cover the advisors
		"upkeep_risk": c.credits - rate - arrears + _next_credit_net(c) < 0}


static func _next_credit_net(c: NColony) -> int:
	var income := 0
	if c.level_of(NColony.CC) > 0:
		income = int(NConfig.game("credits.nexus_subsidy", 30)) + c.level_of(UPLINK) * int(NConfig.game("credits.relay_bonus_per_uplink_level", 20))
	return income - NAdvisor.upkeep_total(c)


static func repay(c: NColony) -> String:
	var st := repayment_status(c)
	if st.is_empty():
		return "repayment_not_active"
	if c.level_of(UPLINK) < 1:
		return "uplink_required"
	if not st["ready"]:
		return "repayment_too_early"
	if c.credits < int(st["due"]):
		return "repayment_no_credits"
	c.credits -= int(st["due"])
	c.nexus_debt = int(st["debt_after"])
	c.repayments.append(c.tick)
	return ""


const GOODS := {3: "packet_regolith", 5: "packet_organics", 4: "packet_compounds"}


static func delivery_status(c: NColony) -> Dictionary:
	var o := _active_objective(c, "task_nexus_delivery")
	var done := c.deliveries.size()
	if o.is_empty() or done >= int(o["target"]):
		return {}
	var t := task("task_nexus_delivery")
	var next := c.tick if c.deliveries.is_empty() else maxi(c.tick, int(c.deliveries.back()) + int(t.get("interval", 12)))
	var goods := []
	for res in GOODS:
		goods.append({"resource": res, "need": int(t.get(GOODS[res], 0)), "have": int(c.resources.get(res, 0))})
	# the tick harvests before the colonists eat
	var left := c.organics_harvest() + int(c.resources.get(NColony.ORGANIKA, 0)) - int(t.get(GOODS[NColony.ORGANIKA], 0))
	return {"done": done, "target": int(o["target"]), "next_tick": next, "ready": next <= c.tick, "goods": goods,
		"interval": int(t.get("interval", 12)), "hunger_risk": left < c.food_need()}


static func deliver(c: NColony) -> String:
	var st := delivery_status(c)
	if st.is_empty():
		return "delivery_not_active"
	if c.level_of(UPLINK) < 1:
		return "uplink_required"
	if not st["ready"]:
		return "delivery_too_early"
	for g in st["goods"]:
		if int(g["have"]) < int(g["need"]):
			return "delivery_missing_goods"
	for g in st["goods"]:
		c.resources[g["resource"]] = int(c.resources[g["resource"]]) - int(g["need"])
	c.deliveries.append(c.tick)
	return ""


## Objective label with its numbers filled in (shown on the report and the run screen).
static func task_text(key: String, target: int) -> String:
	var t := task(key)
	var params := {"target": target}
	for k in t:
		if t[k] is float or t[k] is int:
			params[k] = int(t[k])
	if t.has("min_band"):
		params["min_band"] = NConfig.text("trust.band_" + str(t["min_band"]))
	return NConfig.text("run." + key, params)
