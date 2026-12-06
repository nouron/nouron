# NexusImportService + ColonyController::nexusImportCompounds/nexusImportResource + GameTick::processNexusImportDeliveries.
extends "res://tests/test_base.gd"


func _colony(uplink: int) -> NColony:
	var c := NColony.create(4)
	c.run_status = "off"
	c.credits = 5000
	if uplink > 0:
		c.buildings.append(NColony._new_row(54, 1, uplink, 0, 2))
	return c


func test_prices_and_trading_post_discount() -> void:
	var c := _colony(1)
	eq(NNexusImport.unit_price(c, NColony.COMPOUNDS), 165)
	eq(NNexusImport.unit_price(c, NColony.REGOLITH), 35)
	eq(NNexusImport.unit_price(c, NColony.ORGANIKA), 65)
	c.buildings.append(NColony._new_row(55, 1, 3, 0, 2))
	var p := NNexusImport.unit_price(c, NColony.COMPOUNDS)
	ok(p < 165 and p >= 1, "tier-3 trading post discounts the nexus channel")


func test_import_compounds_needs_uplink_and_credits() -> void:
	var c := _colony(0)
	eq(NNexusImport.import_compounds(c, 2), "uplink_required")
	c = _colony(1)
	c.credits = 100
	eq(NNexusImport.import_compounds(c, 1), "credit_limit")
	c.credits = 1000
	eq(NNexusImport.import_compounds(c, 2), "")
	eq(c.credits, 1000 - 330)
	eq(c.resources[NColony.COMPOUNDS], 2)
	eq(c.comm_log.back()["event"], "colony.compounds_imported")


func test_delayed_import_is_paid_now_and_delivered_later() -> void:
	var c := _colony(2)
	var before := int(c.resources[NColony.REGOLITH])
	eq(NNexusImport.import_resource(c, NColony.COMPOUNDS, 1), "unknown_resource")
	eq(NNexusImport.import_resource(c, NColony.REGOLITH, 10), "")
	eq(c.credits, 5000 - 350)
	eq(c.nexus_imports.size(), 1)
	eq(c.nexus_imports[0]["deliver_at_tick"], c.tick + 4, "Uplink level 2: 4 Sols")
	eq(c.comm_log.back()["event"], "colony.nexus_import_requested")
	NNexusImport.process_deliveries(c, c.tick + 3)
	eq(c.nexus_imports.size(), 1, "not due yet")
	NNexusImport.process_deliveries(c, c.tick + 4)
	eq(c.nexus_imports.size(), 0)
	eq(c.resources[NColony.REGOLITH], before + 10)
	eq(c.comm_log.back()["event"], "colony.nexus_import_delivered")


func test_import_survives_save_and_runs_in_the_sol_tick() -> void:
	var c := _colony(3)
	NNexusImport.import_resource(c, NColony.ORGANIKA, 3)
	var d := NColony.from_dict(c.to_dict())
	eq(d.nexus_imports.size(), 1)
	for i in 3:
		d.end_sol()
	eq(d.nexus_imports.size(), 0, "level 3 delivers after 3 Sols")
