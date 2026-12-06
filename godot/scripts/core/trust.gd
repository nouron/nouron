# Port of App\Services\TrustService (calculation + bands). Trust is recomputed every Sol, never a balance.
class_name NTrust
extends RefCounted

const SECURITY_HUB := 53


static func bands() -> Array:
	var b: Array = NConfig.game("trust.bands", []).duplicate()
	b.sort_custom(func(x, y): return int(x["min"]) < int(y["min"]))
	return b


## Band a trust value falls into (lowest band below every lower bound).
static func band(trust: int) -> Dictionary:
	var all := bands()
	var found: Dictionary = all[0]
	for b in all:
		if trust >= int(b["min"]):
			found = b
	return found


## Absolute AP the band adds to / takes from the pool.
static func ap_bonus(trust: int) -> int:
	return int(band(trust)["ap"])


const SCIENCE_LAB := 31


## The raw number is shown only with a science lab (TrustService::numbersVisible).
static func numbers_visible(c: NColony) -> bool:
	return c.level_of(SCIENCE_LAB) >= 1


## Header chip text: band name, plus the number with a lab.
static func chip_text(c: NColony) -> String:
	var label := NConfig.text("trust.band_" + String(band(c.trust)["key"]))
	return "%s · %d" % [label, c.trust] if numbers_visible(c) else label


static func hunger_penalty(c: NColony) -> int:
	if c.hunger_streak < 1:
		return 0
	var share := float(c.hunger_unfed) / c.hunger_need if c.hunger_need > 0 else 0.0
	return -maxi(int(NConfig.game("food.hunger_base_malus", 1)),
		int(roundf(share * int(NConfig.game("food.hunger_share_malus", 60)))))


static func _buildings(c: NColony) -> int:
	var sum := 0
	for b in c.buildings:
		if float(b["status"]) > 0.0:
			sum += int(NConfig.building(b["building_id"]).get("trust_per_lv", 0)) * int(b["level"])
	return sum


## Σ trust_per_lv × level over all knowledges (a missing building does not remove the level).
static func _research(c: NColony) -> int:
	var sum := 0
	for id in NConfig.knowledge_ids():
		sum += int(NConfig.knowledge(id).get("trust_per_lv", 0)) * c.knowledge_level(id)
	return sum


## TrustService::eventLines: one line per (type, fired Sol), strongest delta wins, aftereffect profile by age.
## {type, tick, age, value, following[]}; every line rounded on its own so lines and sum agree.
static func event_lines(c: NColony, tick: int) -> Array:
	var cfg: Dictionary = NConfig.game("trust.events", {})
	var profiles: Dictionary = NConfig.game("trust.event_profiles", {"instant": [100]})
	var assigned: Dictionary = NConfig.game("trust.event_profile", {})
	var best := {}
	for e in c.trust_events:
		var delta := int(cfg.get(e["type"], 0))
		var key := "%s|%d" % [e["type"], int(e["tick"])]
		if not best.has(key) or absi(delta) > absi(int(best[key]["delta"])):
			best[key] = {"type": e["type"], "tick": int(e["tick"]), "delta": delta}
	var mitigation := int(NConfig.building(SECURITY_HUB).get("trust_event_mitigation", 0))
	var mitigate := mitigation > 0 and c.level_of(SECURITY_HUB) > 0
	var lines := []
	for k in best:
		var delta: int = best[k]["delta"]
		if mitigate and delta < 0:
			delta = mini(0, delta + mitigation)
		var profile: Array = profiles.get(assigned.get(best[k]["type"], "instant"), [100])
		var age := tick - int(best[k]["tick"])
		if age < 0 or age >= profile.size():
			continue
		var value := int(roundf(delta * float(profile[age]) / 100.0))
		var following := []
		var fsum := 0
		for i in range(age + 1, profile.size()):
			var v := int(roundf(delta * float(profile[i]) / 100.0))
			following.append(v)
			fsum += v
		if value == 0 and fsum == 0:
			continue
		lines.append({"type": best[k]["type"], "tick": best[k]["tick"], "age": age, "value": value, "following": following})
	return lines


static func event_value(c: NColony, tick: int) -> int:
	var sum := 0
	for l in event_lines(c, tick):
		sum += int(l["value"])
	var cap: Variant = NConfig.game("trust.event_cap", null)
	if cap != null:
		sum = clampi(sum, -int(cap), int(cap))
	return sum


## Ships (trust_per_unit, level 1 each, any state), capped like Laravel.
static func _ships(c: NColony) -> int:
	var sum := 0
	for s in c.ships:
		sum += int(NConfig.ship(NConfig.ship_key(int(s["ship_id"]))).get("trust_per_unit", 0))
	var cap := int(NConfig.game("trust.ships_cap", 15))
	return clampi(sum, -cap, cap)


## Parts by source plus the clamped total.
static func breakdown(c: NColony, tick: int) -> Dictionary:
	var parts := {
		"base": int(NConfig.game("trust.base", 50)), "buildings": _buildings(c), "research": _research(c), "ships": _ships(c),
		"events": event_value(c, tick), "hunger": hunger_penalty(c),
	}
	var sum := 0
	for k in parts:
		sum += int(parts[k])
	parts["total"] = clampi(sum, int(NConfig.game("trust.min", 0)), int(NConfig.game("trust.max", 100)))
	return parts
