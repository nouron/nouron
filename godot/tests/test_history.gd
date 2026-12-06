# Finished runs of Mission Control (the lobby's "Vergangene Runs" table).
extends "res://tests/test_base.gd"


func before_each_history() -> void:
	NHistory.reset()


func test_record_a_finished_run_and_list_newest_first() -> void:
	NHistory.reset()
	var c := NColony.create(3)
	c.run_status = "completed"
	c.tick = 60
	c.run_score = 4200
	c.objectives = [{"key": "a", "target": 1, "current": 1, "streak": 0, "best": 0, "done_at": 5}, {"key": "b", "target": 1, "current": 0, "streak": 0, "best": 0, "done_at": -1}]
	NHistory.record(c)
	c.run_status = "failed"
	c.run_score = 0
	NHistory.record(c)
	var l := NHistory.list()
	eq(l.size(), 2)
	eq([l[0]["id"], l[0]["status"], l[1]["id"], l[1]["status"]], [2, "failed", 1, "completed"])
	eq([l[1]["sol"], l[1]["done"], l[1]["total"], l[1]["score"]], [60, 1, 2, 4200])
	NHistory.reset()


func test_running_runs_are_not_recorded() -> void:
	NHistory.reset()
	var c := NColony.create(3)
	NHistory.record(c)
	eq(NHistory.list().size(), 0)
