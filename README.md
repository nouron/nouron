# Nouron — A Free Space Opera Browsergame

Nouron is a single-player sci-fi strategy game (roguelike mini-4X): keep a small, poor colony alive. It runs offline in the browser — a SvelteKit app (`frontend/`) on top of the game rules in TypeScript (`game/`). There is no server and no database; the save lives in the browser (IndexedDB).

## Quickstart

**Requirements:** Node.js 22 and npm.

```bash
# Install dependencies (once)
(cd game && npm ci) && (cd frontend && npm ci)

# Start the game locally (http://localhost:5173)
cd frontend && npm run dev

# Checks before a commit
(cd game && npm run check)        # types, lint, tests of the rules
(cd frontend && npm run check)    # svelte-check
```

More: `frontend/README.md` (app), `game/README.md` (rules, bot, recordings), `docs/` (design, ADRs, game reference).

### Balance values

All tunable values live in `game/src/data/config/*.ts` (with their history as comments); the lookup tables are in `docs/game-reference.md`. Texts are in `game/src/data/lang/{de,en}.json`.

### Playtest bot

`cd game && npm run bot -- --seeds=1,2 --openings=labor,hangar,cantina --engine=utility --out=../storage/logs/playtest/<batch>`, then `npm run budget -- --dir=…` and `npm run idle -- --dir=…`. Details: `game/README.md`.

### The PHP version

Until 2026-12-20 the game was a Laravel application. The last PHP state is the git tag `letzter-php-stand`.

## Bug Tracker

https://github.com/nouron/nouron/issues

## Community

* [Facebook](https://facebook.com/nouronbg)
* [X / Twitter](https://x.com/_nouron)

## Authors and Supporters

* Mario Gehnke — https://github.com/tector
* Thanks to Peter Wippermann (www.todoz.de) and Jacqueline Wiesenberg for some of the graphics.

## Copyright and License

Copyright 2012–2026 Mario Gehnke

The source code is licensed under the GNU General Public License V3. See:
* `LICENSE.txt`
* http://www.gnu.org/licenses/

All graphics and texts are licensed (unless otherwise noted) under Creative Commons Attribution-NonCommercial-ShareAlike 3.0 Germany (CC BY-NC-SA 3.0). See:
* (de) http://creativecommons.org/licenses/by-nc-sa/3.0/de
* (en) http://creativecommons.org/licenses/by-nc-sa/3.0/de/deed.en

This project uses third-party frameworks and libraries with their own licenses:
* [Svelte](https://svelte.dev/) / [SvelteKit](https://svelte.dev/docs/kit)
* [Zod](https://zod.dev/)
* [Bootstrap Icons](https://icons.getbootstrap.com/) (fonts only)
