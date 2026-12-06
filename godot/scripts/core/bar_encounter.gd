# Port of BarService encounters (wager / auction / contract). One at a time, kept in colony.bar_encounter.
class_name NBarEncounter
extends RefCounted

const TYPES := ["wager", "auction", "contract"]


static func _cfg(path: String, fallback: Variant = null) -> Variant:
	return NConfig.game("bar.encounter." + path, fallback)


static func _lv(path: String, level: int) -> int:
	return int(_cfg(path + "." + str(level), 0))


static func is_open(e: Dictionary, t: int) -> bool:
	if e.is_empty():
		return false
	return (not e["accepted"] and int(e["expires_tick"]) > t) or (e["accepted"] and not e["resolved"])


static func create(c: NColony, type: String, t: int) -> void:
	var lv := c.level_of(NBar.BAR)
	var e := {"id": c.next_encounter_id, "type": type, "give_resource": -1, "give_amount": 0, "win_chance": 0.0,
		"credits": 0, "duration": 0, "expires_tick": t + int(_cfg("offer_duration", 2)),
		"accepted": false, "resolved": false, "won": false, "ends_tick": -1}
	match type:
		"wager":
			e["give_resource"] = int(_cfg("wager.stake_resource_id", 3))
			e["give_amount"] = _lv("wager.stake_amount_per_level", lv)
			e["win_chance"] = float(_cfg("wager.win_chance", 0.0))
			e["credits"] = _lv("wager.payout_credits_per_level", lv)
		"auction":
			e["give_resource"] = int(_cfg("auction.give_resource_id", 5))
			e["give_amount"] = _lv("auction.give_amount_per_level", lv)
			e["credits"] = _lv("auction.payout_credits_per_level", lv)
		_:
			e["credits"] = _lv("contract.credits_per_tick_per_level", lv)
			e["duration"] = int(_cfg("contract.duration_ticks", 1))
	c.next_encounter_id += 1
	c.bar_encounter = e


## True when a new encounter was created (the concern roll then stays quiet).
static func generate(c: NColony, t: int) -> bool:
	var lv := c.level_of(NBar.BAR)
	if lv < 1:
		return false
	var e := c.bar_encounter
	if not e.is_empty() and not e["accepted"] and int(e["expires_tick"]) <= t:
		c.bar_encounter = {}
	if is_open(c.bar_encounter, t):
		return false
	var chance := float(_cfg("spawn_chance_per_level." + str(lv), 0.0))
	if NBar._pr(c.rng_seed + 613 + t * 47, 0, 999) >= int(roundf(chance * 1000)):
		return false
	create(c, TYPES[NBar._pr(c.rng_seed + 883 + t * 71, 0, TYPES.size() - 1)], t)
	return true


## "" or blocker. The outcome stays in c.bar_encounter (won / resolved / ends_tick).
static func accept(c: NColony, id: int) -> String:
	var e := c.bar_encounter
	if e.is_empty() or int(e["id"]) != id:
		return "bar_encounter_not_found"
	if e["accepted"]:
		return "bar_encounter_already_accepted"
	if int(e["expires_tick"]) <= c.tick:
		return "bar_encounter_expired"
	var ap := int(_cfg("ap_cost_accept", 0))
	if ap > 0 and c.ap_left < ap:
		return "bar_encounter_insufficient_ap"
	var res := int(e["give_resource"])
	if res >= 0 and NBar.balance(c, res) < int(e["give_amount"]):
		return "bar_encounter_insufficient_resources"
	c.ap_left -= ap
	if res >= 0:
		NBar._add(c, res, -int(e["give_amount"]))
	e["accepted"] = true
	match e["type"]:
		"wager":
			e["won"] = NBar._pr(c.rng_seed + int(e["expires_tick"]) * 7351 + c.tick * 211, 0, 999) < int(roundf(float(e["win_chance"]) * 1000))
			if e["won"]:
				c.credits += int(e["credits"])
			e["resolved"] = true
			NCodex.record_progress("gambler")
			NPathDepth.mark_met(c, "gambler")
		"auction":
			c.credits += int(e["credits"])
			e["resolved"] = true
			NCodex.record_progress("scrap_dealer")
			NPathDepth.mark_met(c, "scrap_dealer")
		_:
			e["ends_tick"] = c.tick + int(e["duration"])
	return ""


## Contract income for Sol t.
static func pay_contract(c: NColony, t: int) -> void:
	var e := c.bar_encounter
	if e.is_empty() or e["type"] != "contract" or not e["accepted"] or e["resolved"] or int(e["ends_tick"]) < t:
		return
	c.credits += int(e["credits"])
	if t >= int(e["ends_tick"]):
		e["resolved"] = true
