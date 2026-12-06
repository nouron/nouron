# Port of the storm front: GameTick::processEncounters (storm part), rollStorm, resolveStormWarning,
# EncounterService::resolveOutcome and StormFrontService (warning, Sichern).
# Randomness: the same seed gives the same storms here (not the same as PHP's stream).
class_name NEncounter
extends RefCounted


static func _cfg(path: String, fallback: Variant = null) -> Variant:
	return NConfig.game("encounter." + path, fallback)


static func warning_sols() -> int:
	return maxi(1, int(_cfg("storm.warning_sols", 2)))


## EncounterService::resolveOutcome. tier_penalty pushes an unsecured building one tier down.
static func outcome(sp: float, max_sp: float, hub_active: bool, tier_penalty: int = 0) -> Dictionary:
	var ratio := sp / max_sp if max_sp > 0.0 else 0.0
	var damaged := float(_cfg("damaged_threshold_pct", 0.66))
	var critical := float(_cfg("critical_threshold_pct", 0.33))
	var mitigation := float(NConfig.building(NTrust.SECURITY_HUB).get("sp_loss_mitigation_pct", 0.25)) if hub_active else 0.0
	var tier := 0 if ratio >= damaged else (1 if ratio >= critical else 2)
	tier = mini(2, tier + maxi(0, tier_penalty))
	if tier == 0:
		return {"tier": "abgewehrt", "trust_event": "encounter_won", "sp_after": sp, "forces_level_down": false}
	if tier == 1:
		var loss := roundf(max_sp * float(_cfg("damaged_sp_loss_pct", 0.2)) * (1.0 - mitigation))
		var after := maxf(0.0, sp - loss)
		return {"tier": "beschaedigt", "trust_event": "encounter_lost", "sp_after": after, "forces_level_down": after <= 0.0}
	return {"tier": "kritisch", "trust_event": "colony_threatened", "sp_after": 0.0, "forces_level_down": true}


## Buildings a storm can hit: level > 0, not the Harvester.
static func targets(c: NColony) -> Array:
	var out := []
	for b in c.buildings:
		if int(b["level"]) > 0 and int(b["building_id"]) != NColony.HARVESTER:
			out.append(b)
	return out


## Trigger chance of Sol t: base (capped), minus the defense curve, times the ramp over the first Sols.
static func storm_chance(c: NColony, t: int) -> float:
	var base := float(_cfg("storm.base_chance", 0.02))
	var per_building := float(_cfg("storm.chance_per_building", 0.0))
	var cap := float(_cfg("storm.chance_cap", 0.10))
	var reduction := NConfig.cumulative(NConfig.game("defense_storm_risk_reduction_per_lv", {}), c.knowledge_level(NKnowledge.DEFENSE)) / 100.0
	var ramp := minf(1.0, float(t) / maxf(1.0, float(_cfg("phase1_ramp_sols", 15))))
	return minf(cap, base + targets(c).size() * per_building) * (1.0 - reduction) * ramp


static func roll(seed_value: int) -> float:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value
	return rng.randi_range(0, 9999) / 10000.0


static func storm_roll(c: NColony, t: int) -> bool:
	if targets(c).is_empty():
		return false
	return roll(c.rng_seed + 7919 + t * 104729) < storm_chance(c, t)


## The front now on its way as seen from Sol `cur`, or {} (StormFrontService::pending).
static func pending(c: NColony, cur: int = -999999) -> Dictionary:
	if cur == -999999:
		cur = c.tick
	var wt := c.storm_warning_tick
	if wt >= 0 and wt > cur - warning_sols() and wt <= cur:
		return {"warning_tick": wt, "resolve_tick": wt + warning_sols(), "sols_left": wt + warning_sols() - cur}
	return {}


static func secure_cost() -> int:
	return maxi(0, int(_cfg("secure.ap_per_building", 1)))


static func _secured_this_sol(c: NColony) -> int:
	var n := 0
	for s in c.secured:
		if int(s["tick"]) == c.tick:
			n += 1
	return n


static func is_secured(c: NColony, building_id: int, instance_id: int) -> bool:
	for s in c.secured:
		if s["key"] == "%d:%d" % [building_id, instance_id]:
			return true
	return false


## StormFrontService::secure.
static func secure(c: NColony, building_id: int, instance_id: int) -> String:
	if pending(c).is_empty():
		return "no_storm_front"
	var row := c.building(building_id, instance_id)
	if building_id == NColony.HARVESTER or row.is_empty() or int(row["level"]) <= 0:
		return "not_secure_target"
	if is_secured(c, building_id, instance_id):
		return "already_secured"
	if _secured_this_sol(c) >= maxi(1, int(_cfg("secure.cap_per_sol", 2))):
		return "secure_cap"
	var cost := secure_cost()
	if c.ap_left < cost:
		return "no_ap"
	c.ap_left -= cost
	c.secured.append({"key": "%d:%d" % [building_id, instance_id], "tick": c.tick})
	return ""


## StormFrontService::outlook for the UI ({} without a front).
static func outlook(c: NColony) -> Dictionary:
	var p := pending(c)
	if p.is_empty():
		return {}
	var list := []
	for b in targets(c):
		list.append({"building_id": int(b["building_id"]), "instance_id": int(b["instance_id"]), "secured": is_secured(c, int(b["building_id"]), int(b["instance_id"]))})
	return {"sols_left": p["sols_left"], "secure_cost": secure_cost(), "cap_left": maxi(0, int(_cfg("secure.cap_per_sol", 2)) - _secured_this_sol(c)), "buildings": list}


static func _on_cooldown(c: NColony, t: int) -> bool:
	var cool := int(_cfg("cooldown_sols", 3))
	return cool > 0 and c.last_encounter_tick >= 0 and c.last_encounter_tick >= t - cool


static func _hub_level(c: NColony) -> int:
	return c.level_of(NTrust.SECURITY_HUB)


# ── Instability (rollInstability): Harvester outage, counter restarts with a relocation ──

static func instability_chance(c: NColony, t: int) -> float:
	var hv := c.building(NColony.HARVESTER, 1)
	if hv.is_empty() or int(hv["level"]) <= 0 or int(hv["placed_at_tick"]) < 0:
		return 0.0
	var since := maxi(0, t - int(hv["placed_at_tick"]))
	var reduction := NConfig.cumulative(NConfig.game("geology_instability_risk_reduction_per_lv", {}), c.knowledge_level(NKnowledge.GEOLOGY)) / 100.0
	var ramp := minf(1.0, float(t) / maxf(1.0, float(_cfg("phase1_ramp_sols", 15))))
	return minf(float(_cfg("instability.chance_cap", 0.05)), since * float(_cfg("instability.chance_per_sol_since_relocation", 0.0015))) * (1.0 - reduction) * ramp


static func instability_roll(c: NColony, t: int) -> bool:
	var hv := c.building(NColony.HARVESTER, 1)
	if hv.is_empty() or int(hv["level"]) <= 0 or int(hv["placed_at_tick"]) < 0:
		return false
	if int(hv["pending_until_tick"]) >= 0 and int(hv["pending_until_tick"]) >= t:
		return false
	if int(hv["instability_outage_until"]) >= 0 and int(hv["instability_outage_until"]) >= t:
		return false
	return roll(c.rng_seed + 15485863 + t * 32452843) < instability_chance(c, t)


## Deva's drill buffer: armed by the information outcome, consumed by the next instability or plague.
static func consume_drill_buffer(c: NColony) -> bool:
	if not c.info_used.get("drill_buffer_active", false):
		return false
	c.info_used["drill_buffer_active"] = false
	return true


static func _trigger_instability(c: NColony, t: int) -> void:
	var hv := c.building(NColony.HARVESTER, 1)
	var since := maxi(0, t - int(hv["placed_at_tick"]))
	var outage := int(_cfg("instability.outage_sols", 3))
	if consume_drill_buffer(c):
		outage = maxi(1, ceili(outage * (1.0 - float(NConfig.game("bar.information_pool.veteran.drill_buffer_reduction_pct", 0.5)))))
	hv["instability_outage_until"] = t + outage
	c.last_encounter_tick = t
	c.sol_events.append({"type": "instability", "sols_since": since})
	NCommLog.add(c, "encounter.instability_triggered", {"sols": outage})


# ── Plague (rollPlague): emergent only, AP malus for a few Sols ──────────────

## Hard gate: only a starving or restless colony can fall ill.
static func plague_possible(c: NColony) -> bool:
	return c.hunger_streak >= 3 or c.trust < int(_cfg("plague.trust_below", 15))


static func plague_chance(c: NColony, t: int) -> float:
	var inf: Dictionary = NConfig.building(46)
	var per_level := float(inf.get("plague_risk_reduction_pct_per_level", 0.08))
	var cap := float(inf.get("plague_risk_reduction_cap", 0.5))
	var health := NConfig.cumulative(NConfig.game("health_plague_risk_reduction_per_lv", {}), c.knowledge_level(NKnowledge.HEALTH)) / 100.0
	var reduction := minf(cap, c.level_of(46) * per_level + health)
	var ramp := minf(1.0, float(t) / maxf(1.0, float(_cfg("phase1_ramp_sols", 15))))
	return float(_cfg("plague.chance_per_sol_when_emergent", 0.05)) * (1.0 - reduction) * ramp


static func plague_roll(c: NColony, t: int) -> bool:
	if not plague_possible(c) or c.plague_until >= t:
		return false
	return roll(c.rng_seed + 179424673 + t * 32416187) < plague_chance(c, t)


static func _trigger_plague(c: NColony, t: int) -> void:
	var debuff := int(_cfg("plague.debuff_sols", 5))
	c.plague_ap = int(_cfg("plague.ap_reduction", 1))
	if consume_drill_buffer(c):
		c.plague_ap = 0
		debuff = maxi(1, debuff - 1)
	c.plague_until = t + debuff
	c.fire_trust_event("colony_threatened", t)
	c.last_encounter_tick = t
	NCommLog.add(c, "encounter.plague_triggered")
	c.sol_events.append({"type": "plague", "reason": "hunger" if c.hunger_streak >= 3 else "trust", "streak": c.hunger_streak, "trust_band": NTrust.band(c.trust)["key"]})


## One Sol of the encounter pipeline (the Sol being processed is tick + 1).
## The storm front due is resolved first; then the first danger that triggers takes the Sol.
static func process(c: NColony) -> void:
	var t := c.tick + 1
	if c.storm_warning_tick >= 0 and t == c.storm_warning_tick + warning_sols():
		_resolve_storm(c, t)
	if _on_cooldown(c, t):
		return
	if pending(c, t).is_empty() and storm_roll(c, t):
		c.storm_warning_tick = t
		c.secured = []
		c.sol_events.append({"type": "storm_warning"})
		NCommLog.add(c, "encounter.storm_warning")
	elif instability_roll(c, t):
		_trigger_instability(c, t)
	elif plague_roll(c, t):
		_trigger_plague(c, t)


## GameTick::resolveStormWarning: every target gets its own tier, trust reacts once to the worst.
static func _resolve_storm(c: NColony, t: int) -> void:
	var list := targets(c)
	var secured := c.secured
	var warning := c.storm_warning_tick
	c.storm_warning_tick = -1
	c.secured = []
	if list.is_empty():
		return
	var hub := _hub_level(c) > 0
	var penalty := maxi(0, int(_cfg("storm.unsecured_tier_penalty", 1)))
	var rank := {"abgewehrt": 0, "beschaedigt": 1, "kritisch": 2}
	var counts := {"abgewehrt": 0, "beschaedigt": 0, "kritisch": 0}
	var worst := "abgewehrt"
	var worst_event := "encounter_won"
	for b in list:
		var key := "%d:%d" % [int(b["building_id"]), int(b["instance_id"])]
		var is_sec := false
		for s in secured:
			is_sec = is_sec or s["key"] == key
		var max_sp := float(NConfig.building(int(b["building_id"])).get("max_status_points", 20))
		var o := outcome(float(b["status"]), max_sp, hub, 0 if is_sec else penalty)
		b["status"] = o["sp_after"]
		counts[o["tier"]] += 1
		if rank[o["tier"]] > rank[worst]:
			worst = o["tier"]
			worst_event = o["trust_event"]
		if o["forces_level_down"]:
			c.forced_level_down(b)
	c.fire_trust_event(worst_event, t)
	c.last_encounter_tick = t
	NCommLog.add(c, "encounter.storm_resolved", {"counts": counts})
	c.sol_events.append({"type": "storm_resolved", "counts": counts, "trust_event": worst_event, "warning_tick": warning})
