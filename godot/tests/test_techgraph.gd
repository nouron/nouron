# Techtree graph data: bands, grid cells, edges, status (App\Support\TechtreeGraph + TechtreeController).
extends "res://tests/test_base.gd"


func _colony() -> NColony:
	var c := NColony.create(3)
	c.run_status = "off"
	return c


func _node(nodes: Array, key: String) -> Dictionary:
	for n in nodes:
		if n["key"] == key:
			return n
	return {}


func test_command_center_sits_alone_in_band_zero() -> void:
	var nodes := NTechGraph.nodes(_colony())
	var cc := _node(nodes, "building-25")
	eq([cc["band"], cc["grid_row"], cc["grid_col"]], [0, 0, 1])
	for n in nodes:
		if n["key"] != "building-25":
			ok(n["band"] >= 1 and n["band"] <= 5, n["key"])


func test_only_active_entities_and_all_four_types() -> void:
	var types := {}
	for n in NTechGraph.nodes(_colony()):
		types[n["type"]] = true
		ok(n["key"] != "ship-29", "inactive ship")
	eq(types.size(), 4)


func test_grid_rows_follow_bands_without_overlap() -> void:
	var seen := {}
	var last_band := -1
	var last_row := -1
	for n in NTechGraph.nodes(_colony()):
		var cell := "%d,%d" % [n["grid_row"], n["grid_col"]]
		ok(not seen.has(cell), "cell taken " + cell)
		seen[cell] = true
		if n["band"] == last_band:
			ok(n["grid_row"] >= last_row)
		last_band = n["band"]
		last_row = n["grid_row"]


func test_status_built_available_locked() -> void:
	var c := _colony()
	var nodes := NTechGraph.nodes(c)
	eq(_node(nodes, "building-25")["status"], "built")
	eq(_node(nodes, "building-31")["status"], "locked", "lab needs CC 2")
	c.buildings[0]["level"] = 2
	eq(_node(NTechGraph.nodes(c), "building-31")["status"], "available")
	eq(_node(nodes, "personell-35")["status"], "available", "engineer needs CC 1 only")
	eq(_node(nodes, "personell-36")["status"], "locked", "scientist needs the lab")


func test_edges_connect_prerequisites() -> void:
	var c := _colony()
	var edges := NTechGraph.edges(c)
	var found := false
	for e in edges:
		ok(e["from"].begins_with("building-"))
		if e["from"] == "building-31" and e["to"] == "personell-36":
			found = true
			eq(e["met"], false)
	ok(found, "lab -> scientist")
	for e in edges:
		ok(e["from"] != "building-25" or _node(NTechGraph.nodes(c), e["to"])["band"] == 1, "CC edges only into band 1")


func test_required_list_and_effects() -> void:
	var c := _colony()
	var n := _node(NTechGraph.nodes(c), "personell-36")
	eq(n["required"], ["Analytik-Labor Stufe 1"])
	ok(NTechGraph.unlocks_at(c, 25, 2).size() > 0, "CC level 2 unlocks something")
	var fx := NTechGraph.knowledge_effects("construction", 2)
	ok(fx.size() == 1 and fx[0].contains("AP"), str(fx))
	eq(NTechGraph.knowledge_effects("construction", 1), [])


func test_ship_level_counts_owned_ship() -> void:
	var c := _colony()
	eq(_node(NTechGraph.nodes(c), "ship-85")["level"], 0)
	c.ships.append({"id": 1, "ship_id": 85, "bay": 0, "state": "docked", "sp": 20.0, "ap_spend": 0, "deliver_at": -1, "pending_until": -1})
	eq(_node(NTechGraph.nodes(c), "ship-85")["level"], 1)
	eq(_node(NTechGraph.nodes(c), "ship-85")["status"], "built")
