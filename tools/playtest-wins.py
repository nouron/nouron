#!/usr/bin/env python3
"""Wins per profile from playtest batch reports, optionally compared with an older batch.

Usage: python3 tools/playtest-wins.py storage/logs/playtest/<new> [storage/logs/playtest/<old>]

A run counts as a win when at least two objectives are completed (rule of the M15-M19
measurements, spec 2026-11-30-bot-spielertypen). "Fronts" are estimated from the bot's
secure_storm_front actions (clusters more than 2 Sols apart), so they are a lower bound.
"""
import collections, glob, json, statistics as st, sys


def load(path):
    runs = (json.load(open(f)) for f in glob.glob(f"{path}/*.json"))
    return {(d["profile"].split(".")[0], d["opening"], d["seed"]): d for d in runs}


def done(d):
    return sorted(o["completed_at"] for o in d["objectives"] if o["completed_at"] is not None)


def win(d):
    return len(done(d)) >= 2


def fronts(d):
    sols = sorted({a["sol"] for a in d["log"] if a["rule"] == "secure_storm_front" and a["ok"]})
    n, last = 0, -9
    for s in sols:
        n += s - last > 2
        last = s
    return n


if __name__ == "__main__":
    new = load(sys.argv[1])
    old = load(sys.argv[2]) if len(sys.argv) > 2 else {}
    for p in sorted({k[0] for k in new}):
        runs = {k: d for k, d in new.items() if k[0] == p}
        before = [win(old[k]) for k in runs if k in old]
        wins = [done(d)[1] for d in runs.values() if win(d)]
        fr = [fronts(d) for d in runs.values()]
        print(
            f"{p:8} wins {sum(map(win, runs.values()))}/{len(runs)}"
            + (f" (before {sum(before)}/{len(before)})" if before else "")
            + f" | median win sol {st.median(wins) if wins else '-'}"
            + f" | fronts/run {st.mean(fr):.2f} {sorted(collections.Counter(fr).items())}"
            + f" | min trust {min(s['trust'] for d in runs.values() for s in d['sols'])}"
        )
