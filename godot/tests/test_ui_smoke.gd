# The main scene must build without errors and render the start state.
extends "res://tests/test_base.gd"


func test_main_scene_instantiates() -> void:
	var scene: PackedScene = load("res://scenes/main.tscn")
	ok(scene != null, "scene loads")
	var node: Control = scene.instantiate()
	ok(node != null, "instantiates")
	node._ready()  # not in the tree (the runner's root is busy during _init); builds the UI itself
	ok(node.colony != null and node.colony.tick == 1, "fresh colony (delete user://savegame.json if this fails)")
	node.free()
