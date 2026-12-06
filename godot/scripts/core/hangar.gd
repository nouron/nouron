# Port of HangarService + HangarBays + the mission part of GameTick: bays, ship orders, repair,
# dispatch, wear, rewards. Find flights and ruin expeditions come with tile scans.
class_name NHangar
extends RefCounted

const HANGAR := 44
const APRON := 0
const MAX_BAY := 3
const REQUIRED_LEVEL := {85: 1, 47: 2, 37: 3}
const ORDERABLE := [37, 47, 85]
const NOT_YET := ["mission_ruin_expedition"]  # no ruin tiles are ever generated


static func mission(key: String) -> Dictionary:
	return NConfig.missions().get("catalog", {}).get(key, {})


static func catalog_keys() -> Array:
	var out := []
	for k in NConfig.missions().get("catalog", {}):
		if not NOT_YET.has(k):
			out.append(k)
	return out


# ── bays ──────────────────────────────────────────────────────────────────────

static func required_level(ship_id: int) -> int:
	return int(REQUIRED_LEVEL.get(ship_id, 1))


static func bay_open(bay: int, level: int) -> bool:
	return level >= maxi(1, bay)


static func inactive(ship_id: int, level: int, bay: int) -> bool:
	return level < maxi(maxi(required_level(ship_id), bay), 1)


static func max_status() -> float:
	return float(NConfig.game("ship_repair.max_status_points", 20))


static func level(c: NColony) -> int:
	return c.level_of(HANGAR)


static func ship_in_bay(c: NColony, bay: int) -> Dictionary:
	for s in c.ships:
		if int(s["bay"]) == bay:
			return s
	return {}


static func free_bay(c: NColony) -> int:
	for bay in range(1, mini(level(c), MAX_BAY) + 1):
		if ship_in_bay(c, bay).is_empty():
			return bay
	return -1


static func _new_ship(c: NColony, ship_id: int, bay: int, state: String, deliver_at: int, pending_until: int) -> Dictionary:
	var s := {"id": c.next_ship_id, "ship_id": ship_id, "bay": bay, "state": state, "sp": max_status(), "ap_spend": 0,
		"deliver_at": deliver_at, "pending_until": pending_until}
	c.next_ship_id += 1
	c.ships.append(s)
	return s


static func ensure_gift_drone(c: NColony) -> bool:
	if level(c) < 1 or not ship_in_bay(c, APRON).is_empty():
		return false
	_new_ship(c, 85, APRON, "docked", c.tick, -1)
	return true


static func readiness(ship_id: int, sp: float, distance: int) -> Dictionary:
	var wear := snappedf(float(NConfig.ship(NConfig.ship_key(ship_id)).get("wear_per_sol", 1.0)) * 2 * distance, 0.01)
	var after := snappedf(sp - wear, 0.01)
	var per_click := maxi(1, int(NConfig.game("ship_repair.sp_per_click", 2)))
	var clicks := 0 if after > 0 else int(floorf(-after / per_click)) + 1
	return {"ready": after > 0, "wear": wear, "sp_after": after, "repair_clicks": clicks, "repair_ap": clicks * int(NConfig.game("ship_repair.ap_per_click", 1))}


# ── ordering ──────────────────────────────────────────────────────────────────

static func consul_rank(c: NColony) -> int:
	return NBar.trader_rank(c)


static func consul_ap_discount(c: NColony) -> int:
	var r := consul_rank(c)
	return int(NConfig.game("hangar.consul_ap_discount", {}).get(str(r), 0)) if r > 0 else 0


static func max_consul_ap(c: NColony, ship_id: int) -> int:
	var per := consul_ap_discount(c)
	var cost := int(NConfig.ship(NConfig.ship_key(ship_id)).get("nexus_cost", 0))
	return 0 if per <= 0 or not ORDERABLE.has(ship_id) else int(ceilf(float(cost) / per))


static func request_ship(c: NColony, ship_id: int, nexus_credit: bool, consul_ap: int) -> String:
	if not ORDERABLE.has(ship_id):
		return "ship_not_orderable"
	if level(c) < required_level(ship_id):
		return "hangar_level_too_low"
	if consul_ap < 0:
		return "invalid_consul_ap"
	if consul_ap > 0 and consul_rank(c) < 1:
		return "consul_required"
	if consul_ap > c.ap_left:
		return "insufficient_ap"
	var cfg := NConfig.ship(NConfig.ship_key(ship_id))
	var cost := maxi(0, int(cfg.get("nexus_cost", 0)) - consul_ap * consul_ap_discount(c))
	var deliver := c.tick
	if nexus_credit:
		var need := int(NConfig.game("hangar.nexus_credit_min_cc_level", 2))
		if c.level_of(NColony.CC) < need:
			return "nexus_credit_cc_level"
		c.fire_trust_event("nexus_credit", c.tick)
		c.nexus_debt += cost
	else:
		if c.credits < cost:
			return "insufficient_credits"
		c.credits -= cost
		deliver = c.tick + int(cfg.get("nexus_delivery_ticks", 1))
	var bay := free_bay(c)
	if bay < 0:
		_new_ship(c, ship_id, -1, "pending", deliver, c.tick + int(NConfig.game("hangar.pending_decay_ticks", 5)))
	else:
		_new_ship(c, ship_id, bay, "building", deliver, -1)
	c.ap_left -= consul_ap
	return ""


## A mission reward ship (no Credits, no AP): same bay/pending rules.
static func grant_free_ship(c: NColony, ship_id: int) -> void:
	var delivery := int(NConfig.ship(NConfig.ship_key(ship_id)).get("nexus_delivery_ticks", 1))
	var bay := free_bay(c)
	if bay < 0:
		_new_ship(c, ship_id, -1, "pending", c.tick + delivery, c.tick + int(NConfig.game("hangar.pending_decay_ticks", 5)))
	else:
		_new_ship(c, ship_id, bay, "building", c.tick + delivery, -1)


static func assign(c: NColony, ship_row_id: int, bay: int) -> String:
	if bay == APRON:
		return "bay_reserved"
	var s := {}
	for x in c.ships:
		if int(x["id"]) == ship_row_id and int(x["bay"]) < 0:
			s = x
	if s.is_empty():
		return "ship_not_pending"
	if bay < 1 or not bay_open(bay, level(c)) or bay > MAX_BAY:
		return "bay_closed"
	if not ship_in_bay(c, bay).is_empty():
		return "hangar_occupied"
	s["bay"] = bay
	s["pending_until"] = -1
	s["state"] = "docked"
	return ""


static func process_deliveries(c: NColony, t: int) -> void:
	for s in c.ships:
		if s["state"] == "building" and int(s["deliver_at"]) >= 0 and int(s["deliver_at"]) <= t:
			s["state"] = "docked"
			s["deliver_at"] = -1
	c.ships = c.ships.filter(func(s): return not (s["state"] == "pending" and int(s["pending_until"]) >= 0 and int(s["pending_until"]) < t))


static func repair(c: NColony, bay: int) -> String:
	var s := ship_in_bay(c, bay)
	if s.is_empty() or s["state"] != "docked":
		return "no_docked_ship"
	if float(s["sp"]) >= max_status():
		return "ship_full_status"
	var ap := int(NConfig.game("ship_repair.ap_per_click", 1))
	if c.ap_left < ap:
		return "no_ap"
	s["sp"] = minf(max_status(), float(s["sp"]) + int(NConfig.game("ship_repair.sp_per_click", 2)))
	s["ap_spend"] = int(s["ap_spend"]) + ap
	c.ap_left -= ap
	return ""


# ── missions ──────────────────────────────────────────────────────────────────

static func mission_ap_base(distance: int) -> int:
	var table: Dictionary = NConfig.missions().get("ap_by_distance", {})
	if table.is_empty():
		return 0
	var keys := []
	for k in table:
		keys.append(int(k))
	keys.sort()
	if table.has(str(distance)):
		return int(table[str(distance)])
	return 0 if distance < keys[0] else int(table[str(keys.back())])


static func mission_ap(c: NColony, distance: int) -> int:
	var base := mission_ap_base(distance)
	var rule: Dictionary = NConfig.knowledge(NKnowledge.CARTOGRAPHY).get("mission_ap_reduction", {})
	var discount := 0
	if not rule.is_empty() and distance >= int(rule.get("min_distance", 999)) and c.knowledge_level(NKnowledge.CARTOGRAPHY) >= int(rule.get("from_level", 999)):
		discount = int(rule.get("ap", 0))
	return NProjectBonus.apply_discount(base, discount, int(NConfig.game("action_min_cost_ap", 1)))


static func _gate(m: Dictionary) -> Array:
	var g: Dictionary = m.get("requires", {}).get("knowledge", {}) if m.get("requires") is Dictionary else {}
	if g.is_empty():
		return []
	var key: String = g.keys()[0]
	return [NBarInfo.knowledge_id(key), int(g[key])]


static func organika_cost(c: NColony, m: Dictionary, distance: int) -> int:
	var per := int(NConfig.missions().get("organika_per_sol", 3))
	var gate := _gate(m)
	if not gate.is_empty():
		var above := maxi(0, c.knowledge_level(gate[0]) - gate[1])
		per = maxi(int(NConfig.missions().get("organika_floor_per_sol", 1)), per - int(NConfig.missions().get("organika_scaling_per_level", 1)) * above)
	var extra: Variant = m.get("extra_cost", {})
	return distance * per + (int(extra.get("organics", 0)) if extra is Dictionary else 0)


static func success_chance(c: NColony, m: Dictionary, difficulty: String) -> float:
	var d: Dictionary = NConfig.game("missions.difficulty", {})
	var pilot := NAdvisor.active(c, "pilot")
	var chance := float(d["base_chance"].get(difficulty, 0.7)) + (0 if pilot.is_empty() else int(pilot["rank"])) * float(d.get("pilot_rank_bonus_pct", 0.05))
	var gate := _gate(m)
	if not gate.is_empty():
		chance += maxi(0, c.knowledge_level(gate[0]) - gate[1]) * float(d.get("knowledge_bonus_pct_per_level", 0.03))
	return minf(float(d.get("chance_cap", 0.95)), chance)


static func rolls(m: Dictionary) -> bool:
	return m.get("roll", true) != false


static func dispatch(c: NColony, bay: int, key: String, target: Dictionary, difficulty: String) -> String:
	var m := mission(key)
	if m.is_empty() or NOT_YET.has(key):
		return "unknown_mission"
	if not m.get("difficulties", []).has(difficulty):
		return "invalid_difficulty"
	var s := ship_in_bay(c, bay)
	if s.is_empty():
		return "no_ship_in_hangar"
	if s["state"] != "docked":
		return "ship_not_docked"
	if inactive(int(s["ship_id"]), level(c), bay):
		return "ship_inactive"
	if not m["ships"].has(NConfig.ship_key(int(s["ship_id"]))):
		return "wrong_ship_type"
	var gate := _gate(m)
	if not gate.is_empty() and c.knowledge_level(gate[0]) < gate[1]:
		return "knowledge_gate"
	var distance := int(m.get("sol_distance", 0))
	var ap_override := -1
	var org_override := -1
	if m.get("target_type", "") == "find_tile":
		var ft := c.tile(int(target.get("q", -9999)), int(target.get("r", -9999)))
		var fb := find_blocker(c, ft, NConfig.ship_key(int(s["ship_id"])))
		if fb != "":
			return fb
		var costs := find_costs(int(ft["ring"]))
		distance = costs["sol_distance"]
		ap_override = costs["ap_cost"]
		org_override = costs["organika"]
		target = {"q": int(ft["q"]), "r": int(ft["r"])}
	if m.get("target_type", "") == "knowledge":
		if NConfig.knowledge(int(target.get("research_id", 0))).is_empty():
			return "invalid_target"
	if not readiness(int(s["ship_id"]), float(s["sp"]), distance)["ready"]:
		return "ship_too_worn"
	var ap := mission_ap(c, distance) if ap_override < 0 else ap_override
	if c.ap_left < ap:
		return "no_nav_ap"
	var org := organika_cost(c, m, distance) if org_override < 0 else org_override
	if int(c.resources[NColony.ORGANIKA]) < org:
		return "no_organika"
	s["state"] = "dispatched"
	c.ap_left -= ap
	c.resources[NColony.ORGANIKA] = maxi(0, int(c.resources[NColony.ORGANIKA]) - org)
	c.missions.append({"id": c.next_mission_id, "bay": bay, "ship_id": s["ship_id"], "key": key, "sol_distance": distance,
		"target": target, "difficulty": difficulty, "dispatch_tick": c.tick, "state": "active", "succeeded": false})
	c.next_mission_id += 1
	return ""


static func recall(c: NColony, bay: int) -> String:
	for m in c.missions:
		if int(m["bay"]) == bay and m["state"] == "active":
			m["state"] = "recalled"
			var s := ship_in_bay(c, bay)
			if not s.is_empty():
				s["state"] = "docked"
			return ""
	return "no_active_mission"


static func process_missions(c: NColony, t: int) -> void:
	for m in c.missions:
		if m["state"] != "active":
			continue
		var s := ship_in_bay(c, int(m["bay"]))
		if s.is_empty() or s["state"] != "dispatched":
			continue
		var wear := float(NConfig.ship(NConfig.ship_key(int(m["ship_id"]))).get("wear_per_sol", 1.0))
		var sp := float(s["sp"]) - wear
		if sp <= 0.0:
			s["state"] = "docked"
			s["sp"] = 0.0
			m["state"] = "aborted"
			c.sol_events.append({"type": "mission_aborted", "key": m["key"]})
			continue
		s["sp"] = sp
		if t < int(m["dispatch_tick"]) + 2 * int(m["sol_distance"]):
			continue
		_complete(c, m, s, t)


static func _complete(c: NColony, m: Dictionary, s: Dictionary, t: int) -> void:
	var cat := mission(m["key"])
	var seed_value := c.rng_seed + int(m["id"])
	var ok_run := true
	var details := {}
	if not cat.is_empty():
		var rolled := rolls(cat)
		var mult := 1.0
		if rolled:
			ok_run = NBar._pr(seed_value + 1, 0, 9999) / 10000.0 <= success_chance(c, cat, m["difficulty"])
			mult = float(NConfig.game("missions.difficulty.reward_multiplier." + str(m["difficulty"]), 1.0))
		if ok_run:
			details = pay_reward(c, cat["reward"], m, mult, t)
			if details.get("find_missing", false):
				ok_run = false
		elif m["difficulty"] == "hard":
			s["sp"] = maxf(0.0, float(s["sp"]) - float(NConfig.game("missions.difficulty.hard_fail_extra_wear", 1.0)))
	s["state"] = "docked"
	m["state"] = "completed"
	m["succeeded"] = ok_run
	c.sol_events.append({"type": "mission_completed" if ok_run else "mission_failed", "key": m["key"], "rewards": details})


static func pay_reward(c: NColony, reward: Dictionary, m: Dictionary, mult: float, t: int) -> Dictionary:
	var seed_value := c.rng_seed + int(m["id"])
	if reward.has("loot_table"):
		var table: Array = reward["loot_table"]
		reward = table[NBar._pr(seed_value, 0, table.size() - 1)]
	var res_ids := {"regolith": NColony.REGOLITH, "compounds": NColony.COMPOUNDS, "organics": NColony.ORGANIKA}
	var details := {}
	for type in reward:
		var value: Variant = reward[type]
		if value is Array and value.size() == 2:
			value = NBar._pr(seed_value + NRun._crc32(type), int(value[0]), int(value[1]))
		if ["credits", "regolith", "compounds", "organics", "research_ap", "reveal_tiles"].has(type):
			value = int(roundf(int(value) * mult * NPathDepth.yield_factor(c, str(m.get("key", "")))))
		if type == "credits":
			c.credits += int(value)
		elif res_ids.has(type):
			c.resources[res_ids[type]] = int(c.resources[res_ids[type]]) + int(value)
		elif type == "trust_event":
			c.fire_trust_event(str(value), t)
		elif type == "reveal_tiles":
			value = _reveal(c, int(value))
		elif type == "research_ap":
			NKnowledge.invest_bonus(c, int(m["target"].get("research_id", 0)), int(value), str(m.get("key", "")))
		elif type == "find_salvage":
			var fd := complete_find_flight(c, m)
			details.merge(fd)
			continue
		details[type] = value
	return details


static func _reveal(c: NColony, count: int) -> int:
	var hidden := []
	for k in c.tiles:
		var tl: Dictionary = c.tiles[k]
		if not tl["is_explored"] and not tl["is_colony_zone"]:
			hidden.append(tl)
	hidden.sort_custom(func(a, b): return [a["ring"], a["q"], a["r"]] < [b["ring"], b["q"], b["r"]])
	var n := mini(count, hidden.size())
	for i in n:
		hidden[i]["is_explored"] = true
	return n


## MissionReward::label — reward text with the amounts scaled by `factor`.
static func reward_label(reward: Dictionary, factor: float = 1.0) -> String:
	if reward.has("loot_table"):
		var opts: Array[String] = []
		for o in reward["loot_table"]:
			opts.append(reward_label(o, factor))
		return NConfig.text("missions.reward_loot_table", {"options": " / ".join(opts)})
	var parts: Array[String] = []
	for k in ["credits", "regolith", "compounds", "organics", "research_ap", "reveal_tiles"]:
		if reward.has(k):
			var v: Variant = reward[k]
			var amount := "%d–%d" % [roundi(int(v[0]) * factor), roundi(int(v[1]) * factor)] if v is Array else str(roundi(int(v) * factor))
			parts.append(NConfig.text("missions.reward_" + k, {"amount": amount}))
	if reward.get("find_salvage", false):
		parts.append(NConfig.text("missions.reward_find_salvage"))
	if reward.has("trust_event"):
		parts.append(NConfig.text("missions.reward_trust"))
	return " + ".join(parts)


# ── find flights ──────────────────────────────────────────────────────────────

static func find_distance(ring: int) -> int:
	var by_ring: Dictionary = mission("mission_find_salvage").get("sol_distance_by_ring", {})
	return int(by_ring.get(str(ring), maxi(1, ring - 1)))


static func find_costs(ring: int) -> Dictionary:
	var d := find_distance(ring)
	return {"sol_distance": d, "ap_cost": int(NConfig.game("finds.flight.ap_cost", 1)), "organika": d * int(NConfig.game("finds.flight.organika_per_sol", 1)), "duration": 2 * d}


static func can_carry(ship_key: String, find_type: String) -> bool:
	return NConfig.ship(ship_key).get("find_carry", []).has(find_type)


## Return Sol of the active salvage flight to this tile, -1 if none.
static func find_flight_return(c: NColony, q: int, r: int) -> int:
	for m in c.missions:
		if m["key"] == "mission_find_salvage" and m["state"] == "active" and int(m["target"].get("q", -999)) == q and int(m["target"].get("r", -999)) == r:
			return int(m["dispatch_tick"]) + 2 * int(m["sol_distance"])
	return -1


static func find_blocker(c: NColony, t: Dictionary, ship_key: String) -> String:
	var ev: String = t.get("event_type", "") if not t.is_empty() else ""
	if t.is_empty() or ev == "":
		return "invalid_target"
	if not t.get("is_deep_scanned", false):
		return "find_not_scanned"
	if not ev.begins_with("find_") or ev == "find_false":
		return "invalid_target"
	if find_flight_return(c, int(t["q"]), int(t["r"])) >= 0:
		return "find_in_flight"
	if not can_carry(ship_key, ev):
		return "find_too_large"
	return ""


static func complete_find_flight(c: NColony, m: Dictionary) -> Dictionary:
	var t := c.tile(int(m["target"].get("q", -999)), int(m["target"].get("r", -999)))
	var ev: String = t.get("event_type", "") if not t.is_empty() else ""
	if t.is_empty() or not t.get("is_deep_scanned", false) or not ev.begins_with("find_") or not can_carry(NConfig.ship_key(int(m["ship_id"])), ev):
		return {"find_missing": true}
	var rg := int(NConfig.game("finds.types." + ev + ".rg", 0))
	c.complete_find(t, rg)
	return {"find_type": ev, "find_regolith": rg}


## Pickable scanned finds for the dispatch dialog, nearest first.
static func find_targets(c: NColony) -> Array:
	var out := []
	for k in c.tiles:
		var t: Dictionary = c.tiles[k]
		var ev: String = t.get("event_type", "")
		if t.get("is_deep_scanned", false) and ["find_small", "find_medium", "find_large"].has(ev) and find_flight_return(c, int(t["q"]), int(t["r"])) < 0:
			out.append(t)
	out.sort_custom(func(a, b): return [a["ring"], a["q"], a["r"]] < [b["ring"], b["q"], b["r"]])
	return out
