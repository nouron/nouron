#!/usr/bin/env python3
"""PreToolUse(Bash) guard for bot batches.

  bot_guard  `npm run bot` (game/bot/run.ts) needs the owner's approval: a file
             `.claude/.bot-approved` no older than 3 hours (`touch` it after agreeing on a
             duration estimate).

The guard runs in "warn" (message only) or "block" (exit 2) mode, set in guards.json.
"""

import json
import os
import re
import sys
import time

PLAYTEST = re.compile(r"npm run (-s |--silent )?bot\b|bot/run\.ts")
APPROVAL_MAX_AGE = 3 * 3600


def bot_problem(command, approval_file, now=None):
    if not PLAYTEST.search(command):
        return None
    now = now or time.time()
    try:
        if now - os.path.getmtime(approval_file) <= APPROVAL_MAX_AGE:
            return None
    except OSError:
        pass
    return ("Bot-Lauf (`npm run bot`) braucht die Freigabe des Owners mit Dauerschätzung. "
            "Nach der Freigabe: `touch .claude/.bot-approved` (gilt 3 Stunden).")


def mode_of(guard, base):
    try:
        return json.load(open(os.path.join(base, ".claude/hooks/guards.json")))[guard]
    except (OSError, ValueError, KeyError):
        return "warn"


def main():
    try:
        data = json.load(sys.stdin)
    except (ValueError, OSError):
        return 0
    if data.get("tool_name") != "Bash":
        return 0
    command = data.get("tool_input", {}).get("command", "")
    base = os.environ.get("CLAUDE_PROJECT_DIR", os.getcwd())
    checks = [("bot_guard", bot_problem(command, os.path.join(base, ".claude/.bot-approved")))]
    blocked, warned = [], []
    for guard, problem in checks:
        if problem:
            (blocked if mode_of(guard, base) == "block" else warned).append(problem)
    if blocked:
        sys.stderr.write("BLOCKIERT: " + " ".join(blocked) + "\n")
        return 2
    if warned:
        msg = "Schutz-Hinweis: " + " ".join(warned)
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "additionalContext": msg},
                          "systemMessage": msg}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
