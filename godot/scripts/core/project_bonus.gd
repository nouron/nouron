# Port of App\Services\ProjectBonusService (permanent AP discounts, absolute AP).
class_name NProjectBonus
extends RefCounted


## Base minus discount, never below the floor; a base already below the floor is never raised.
static func apply_discount(base: int, discount: int, floor_ap: int) -> int:
	return maxi(mini(base, floor_ap), base - maxi(0, discount))


## Permanent discounts only touch costs of at least game.min_discountable_cost_ap.
static func discountable(base: int) -> bool:
	return base >= int(NConfig.game("min_discountable_cost_ap", 6))


static func _floor() -> int:
	return int(NConfig.game("project_min_cost_ap", 2))


## AP off building level-ups from knowledges (construction).
static func building_discount(c: NColony) -> int:
	var total := 0
	for id in NConfig.knowledge_ids():
		var curve: Dictionary = NConfig.knowledge(id).get("ap_cost_reduction_per_lv", {})
		if not curve.is_empty():
			total += NConfig.cumulative(curve, c.knowledge_level(id))
	return total


## AP off knowledge level-ups from the science lab level.
static func knowledge_discount(c: NColony) -> int:
	var curve: Dictionary = NConfig.building(31).get("knowledge_ap_cost_reduction_per_lv", {})
	return NConfig.cumulative(curve, c.level_of(31))


static func effective_building_ap(c: NColony, base: int) -> int:
	var voucher := NBarConcern.voucher_ap(c)
	return apply_discount(base, (building_discount(c) if discountable(base) else 0) + voucher, _floor())


static func effective_knowledge_ap(c: NColony, base: int) -> int:
	return apply_discount(base, knowledge_discount(c) if discountable(base) else 0, _floor())
