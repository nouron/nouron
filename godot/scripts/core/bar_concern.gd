# Port of BarService concerns (Charakter-Anliegen): one open at a time, 9 characters.
class_name NBarConcern
extends RefCounted

const SLUGS := ["smuggler", "information_broker", "mechanic", "doctor", "prospector", "mercenary", "founder", "preacher", "stranger"]


static func _cfg(path: String, fallback: Variant = null) -> Variant:
	return NConfig.game("bar.concern." + path, fallback)


static func is_open(k: Dictionary, t: int) -> bool:
	return not k.is_empty() and not k["resolved"] and int(k["expires_tick"]) > t


static func create(c: NColony, slug: String, t: int) -> void:
	c.bar_concern = {"id": c.next_concern_id, "slug": slug, "created_tick": t,
		"expires_tick": t + int(_cfg("offer_duration", 2)), "resolved": false, "success": false, "outcome": {}}
	c.next_concern_id += 1
	c.concern_last[slug] = t


static func knowledge_options(c: NColony) -> Array:
	var out := []
	for id in NConfig.knowledge_ids():
		if NKnowledge.bonus_target_blocker(c, id) == "":
			out.append(id)
	return out


## Weighted slug list (one entry per weight point) of characters that may show up in Sol t.
static func eligible(c: NColony, t: int) -> Array:
	var out := []
	var weights: Dictionary = _cfg("character_weights", {})
	for slug in SLUGS:
		var w := int(weights.get(slug, 0))
		if w <= 0:
			continue
		if slug == "mechanic" and knowledge_options(c).is_empty():
			continue
		if c.concern_last.has(slug) and t - int(c.concern_last[slug]) < int(_cfg("character_cooldown_sols", 0)):
			continue
		for i in w:
			out.append(slug)
	return out


static func generate(c: NColony, t: int, encounter_fired: bool) -> void:
	var lv := c.level_of(NBar.BAR)
	if encounter_fired or lv < 1:
		return
	if not c.bar_concern.is_empty() and not c.bar_concern["resolved"] and int(c.bar_concern["expires_tick"]) <= t:
		c.bar_concern = {}
	if is_open(c.bar_concern, t):
		return
	var chance := float(_cfg("spawn_chance_per_level." + str(lv), 0.0))
	if NBar._pr(c.rng_seed + 4021 + t * 59, 0, 999) >= int(roundf(chance * 1000)):
		return
	var pool := eligible(c, t)
	if pool.is_empty():
		return
	create(c, pool[NBar._pr(c.rng_seed + 4523 + t * 83, 0, pool.size() - 1)], t)


## "" or blocker. knowledge_id only for the mechanic. Outcome lands in c.bar_concern.
static func resolve(c: NColony, id: int, knowledge_id: int) -> String:
	var k := c.bar_concern
	if k.is_empty() or int(k["id"]) != id:
		return "bar_concern_not_found"
	if k["resolved"]:
		return "bar_concern_already_resolved"
	if int(k["expires_tick"]) <= c.tick:
		return "bar_concern_expired"
	var slug: String = k["slug"]
	if slug == "mechanic":
		if knowledge_id < 0:
			return "knowledge_required"
		var b := NKnowledge.bonus_target_blocker(c, knowledge_id)
		if b != "":
			return b
	var ap := int(_cfg("ap_cost." + slug, 0))
	if ap > 0 and c.ap_left < ap:
		return "bar_concern_insufficient_ap"
	var seed_value := c.rng_seed + int(k["created_tick"])
	var stake := 0
	if slug == "stranger":
		stake = NBar._pr(seed_value * 11 + c.tick * 13, int(_cfg("stranger.stake_min", 0)), int(_cfg("stranger.stake_max", 0)))
		if int(c.resources[NColony.COMPOUNDS]) < stake:
			return "bar_concern_insufficient_resources"
	var chance := float(_cfg("success_chance." + slug, 0.0))
	var success := NBar._pr(seed_value * 6113 + c.tick * 191, 0, 999) < int(roundf(chance * 1000))
	c.ap_left -= ap
	k["outcome"] = _outcome(c, slug, success, seed_value, knowledge_id, stake)
	k["success"] = success
	k["resolved"] = true
	if ["founder", "preacher", "stranger"].has(slug):
		NCodex.record_progress(slug)
	NPathDepth.mark_met(c, slug)
	return ""


static func _outcome(c: NColony, slug: String, success: bool, seed_value: int, knowledge_id: int, stake: int) -> Dictionary:
	var raw: Variant = _cfg(slug, {})
	var cfg: Dictionary = raw if raw is Dictionary else {}  # PHP exports an empty array for "no settings"
	match slug:
		"smuggler":
			var ship_id := int(cfg.get("ship_id", 85))
			NHangar.grant_free_ship(c, ship_id)
			return {"ship_id": ship_id}
		"information_broker":
			_grant_voucher(c, int(cfg["discount_ap"]), -1)
			return {"discount_ap": int(cfg["discount_ap"])}
		"mechanic":
			NKnowledge.invest_bonus(c, knowledge_id, int(cfg.get("ap_bonus", 0)), slug)
			return {"ap_bonus": int(cfg.get("ap_bonus", 0)), "knowledge_id": knowledge_id}
		"doctor":
			var amount := int(cfg.get("compounds_amount_per_level", {}).get(str(maxi(1, c.level_of(NBar.BAR))), 0))
			c.resources[NColony.COMPOUNDS] = int(c.resources[NColony.COMPOUNDS]) + amount
			return {"amount": amount}
		"prospector":
			if not success:
				return {"amount": 0}
			var rg := NBar._pr(seed_value * 2 + c.tick * 3, int(cfg.get("regolith_min", 0)), int(cfg.get("regolith_max", 0)))
			c.resources[NColony.REGOLITH] = int(c.resources[NColony.REGOLITH]) + rg
			return {"amount": rg}
		"mercenary":
			var cr := NBar._pr(seed_value * 5 + c.tick * 7, int(cfg.get("credits_min", 0)), int(cfg.get("credits_max", 0)))
			c.credits += cr
			return {"amount": cr}
		"founder":
			if success:
				var exp: Variant = cfg.get("voucher_expires_sols", null)
				_grant_voucher(c, int(cfg["discount_ap"]), -1 if exp == null else c.tick + int(exp))
			return {"discount_ap": int(cfg["discount_ap"]) if success else 0}
		"preacher":
			c.fire_trust_event("story_concern_resolved" if success else "story_concern_failed", c.tick)
			return {}
		"stranger":
			c.resources[NColony.COMPOUNDS] = int(c.resources[NColony.COMPOUNDS]) - stake
			var pay := 0
			if success:
				pay = NBar._pr(seed_value * 17 + c.tick * 19, int(cfg.get("payout_min", 0)), int(cfg.get("payout_max", 0)))
				c.credits += pay
			return {"amount": pay, "stake": stake}
	return {}


# ── vouchers (colony_building_discount_vouchers) ──────────────────────────────

static func _grant_voucher(c: NColony, ap: int, expires: int) -> void:
	c.vouchers.append({"discount": ap, "expires_tick": expires, "consumed": false})


static func _active_voucher(c: NColony) -> Dictionary:
	var best := {}
	for v in c.vouchers:
		if v["consumed"] or (int(v["expires_tick"]) >= 0 and int(v["expires_tick"]) <= c.tick):
			continue
		if best.is_empty() or int(v["discount"]) > int(best["discount"]):
			best = v
	return best


static func voucher_ap(c: NColony) -> int:
	var v := _active_voucher(c)
	return 0 if v.is_empty() else int(v["discount"])


static func consume_voucher(c: NColony) -> void:
	var v := _active_voucher(c)
	if not v.is_empty():
		v["consumed"] = true
