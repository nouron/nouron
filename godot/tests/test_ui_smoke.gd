# The main scene must build without errors and render the start state.
extends "res://tests/test_base.gd"


func test_main_scene_instantiates_and_survives_interaction() -> void:
	var scene: PackedScene = load("res://scenes/main.tscn")
	ok(scene != null, "scene loads")
	var node: Control = scene.instantiate()
	node.save_path = "user://test_smoke_save.json"  # never touch the player's savegame
	node._ready()  # not in the tree (the runner's root is busy during _init); builds the UI itself
	node.colony = NColony.create(5)  # never depend on a local savegame
	node._refresh()
	eq(node.colony.tick, 0)
	# tap through the screen: every tile, build sheet, harvester move mode
	for k in node.colony.tiles:
		var t: Dictionary = node.colony.tiles[k]
		node._on_tile_tapped(t["q"], t["r"])
	node._on_tile_tapped(-1, 1)
	node._open_sheet()
	node._close_sheet()
	node._on_tile_tapped(1, 0)
	node._move_mode = true
	node._refresh()
	node._on_end_sol()
	eq(node.colony.tick, 1)
	DirAccess.remove_absolute(node.save_path)
	node.free()
