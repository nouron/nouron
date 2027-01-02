# Nouron Design System

Source of truth for **Nouron**, a turn-based sci-fi browser strategy game (pure TypeScript, offline in the browser: rules in `game/`, SvelteKit frontend with Svelte 5 and its own CSS on these tokens). You manage a small colony in "Zone Ypsilon-7" — the ruins of a supernova-erased civilisation — under a distant, ambivalent overseer called Nexus. Progress advances one "Sol" (game day) at a time.

**Status (updated 2026-12-24):** the rules in this readme describe the live SvelteKit UI. The React files under `components/` and `ui_kits/` come from a Claude Design export of August 2026. Colours, type and shapes of the components follow the current tokens; their layout (top navigation, chips per AP category) is the old one and serves as a visual reference only. Where they disagree with this readme or with `docs/frontend-conventions.md`, the readme wins.

**Sources used to build this system** (repo not guaranteed accessible to every reader — explore it yourself for more depth):
- GitHub: [`nouron/nouron`](https://github.com/nouron/nouron) (branch `master`) — game core in `game/`, SvelteKit app in `frontend/`, game docs.
- Original export read: `docs/design-guide.md` (removed 2026-08-01, split into this folder and `docs/frontend-conventions.md`), `docs/narrative/lore_foundation.md`, `docs/adr/0001-graphics-asset-format.md`, the former Blade views and `public/css/*.css`, `lang/en/*.php`.
- Live code today: `frontend/src/lib/components/*.svelte`, `frontend/src/lib/styles/*.css`, `frontend/src/app.css`; engineering rules (breakpoints, layout heights, sync contracts) in `docs/frontend-conventions.md`.

This is the only product surface in the repo — a single browser game (no separate marketing site or mobile app was found).

## SC2-light

The look since 2026-12-24: "StarCraft II, but bright", designed by the owner with Google Gemini. Goal: the UI should look like a game. White panels with thin metal frames and cut corners on a cool grey canvas, glossy buttons, dark red as the only accent. Faces, frames and gloss are tokens in `tokens/effects.css`; `frontend/src/lib/styles/controls.css` applies them to every control.

Owner decisions of 2026-12-24, not to be reopened by accident:

- **Frames are thin and neutral grey everywhere** (1px), also on the header, the materials row and the navigation. Thick lines and anthracite lines were tried and rejected.
- **Navigation and tabs are not buttons:** no button face, no cut corners. Tabs are underlined text; trapezoids were rejected.
- **Libre Baskerville stays** for the wordmark, titles and large headings.
- **The cantina picture fills the screen**; notes float small above it.
- **Cards turn over as a whole:** each face carries its own frame, never the turning element behind it.

Not part of the look: hotkey labels (the game has none), dark panels, fonts or icons from the network (the game runs offline).

## Index

- `styles.css` — root stylesheet, `@import`s everything in `tokens/`.
- `tokens/` — `colors.css`, `typography.css`, `spacing.css`, `effects.css` (corners, shadow, motion, faces and frames).
- `guidelines/` — foundation specimen cards (Colors, Surfaces, Type, Spacing, Motion, Brand) shown in the Design System tab.
- `assets/` — copied illustration samples (buildings, advisors, characters, backgrounds) and the favicon. See ICONOGRAPHY below — no logo file exists.
- `components/` — 18 React primitives grouped by concern:
  - `components/core/` — **Button**, **Card**
  - `components/navigation/` — **Navbar**, **SubnavTabs**
  - `components/data/` — **ResourceChip**, **ResourceBar**, **APChip**, **StatusBadge**, **EntityChip** (im Spiel abgelöst durch `.kind-name`, siehe `docs/frontend-conventions.md`), **Table**, **ProgressBar**
  - `components/feedback/` — **Dialog** (confirm/info modal with cut corners and a red frame)
  - `components/forms/` — **Input**, **Select**, **Checkbox**, **Switch**, **RangeSlider**, **FormField** (label/hint/error wrapper)
- `ui_kits/colony/` — click-through recreation of the Lobby and in-run Colony screens.
- `_ds_bundle.js`, `_ds_manifest.json`, `_adherence.oxlintrc.json` — generated from `components/` and `tokens/`; after a change there run `node tools/design-system-build.mjs`.
- `SKILL.md` — Claude Code / Agent Skill wrapper for this system.

## Company & product context

Nouron is a solo-developed (Mario Gehnke, GPLv3 code / CC BY-NC-SA assets) browser strategy game. The player runs one colony per "Run" through a limited number of Sols, spending Action Points (AP) from one shared pool per Sol to explore, build, research and trade, while a Nexus subsidy becomes a debt that must stay under a fail threshold. The frontend moved from Blade + Alpine.js + PicoCSS to SvelteKit on 2026-11-02; none of the three remain. Binding for new screens: this folder (look and patterns) and `docs/frontend-conventions.md` (engineering).

## Component inventory note

No component library or Figma file was attached — the design-guide.md's §5 ("Komponenten") enumerates the UI's real component families (Navbar, Resource Bar, Subnav/Tabs, Cards, Buttons, Resource Pills, Tables, Status Badges/AP chips), plus two more found directly in the Blade templates (Entity Chip, Sol Button) and the segmented/linear progress patterns used for repair and Sol-run progress.

A second pass added the **Dialog** (`dialogs.css`'s `.sol-modal`, used across Advisors fire, Hangar Nexus-request/mission-dispatch, and the Sol-confirm and hex-discovery dialogs) and the **form primitives** found in the auth forms, Hangar dialogs and Settings screen: `Input` (text/number/password), `Select`, `Checkbox` (plain, login "remember me"), `Switch` (`role="switch"` toggle, Nexus-credit/onboarding-hints), and `RangeSlider` (Consul-AP spend slider). `FormField` (label/hint/error stack) is the one intentional addition — see below.

## Content fundamentals

**Voice:** Nouron writes like a bureaucratic field report, not a game manual. `docs/narrative/lore_foundation.md` states the intent directly: entries should read like an almanac note or case file — "Kein Pathos. Kein Held, keine Bedrohung, keine Prophezeiung" (no pathos, no hero, no threat, no prophecy) — and should leave the reader with the sense of "eine sachliche Quelle zu lesen — und trotzdem das Gefühl nicht loswerden, dass etwas nicht stimmt" (a factual source, yet unable to shake the feeling that something is off).

- **Second person, direct address.** UI copy speaks to "you": onboarding hints read like a terse advisor's note — e.g. "No Engineer on board — Construction AP is running at minimum. Fix this in the Advisor screen before another Sol slips by."
- **Nexus is deliberately bureaucratic and opaque**, never friendly. It designates the setting "Zone Ypsilon-7" and classifies it as a "medium-priority development area" — corporate, procedural language standing in for an unexplained motive.
- **No exclamation points, no hype.** Even mission failure is understated: "This colony did not survive. What remains will be noted and handed over."
- **Errors separate machine code from player text.** `error` is always a stable snake_case code (e.g. `resource_limit`); `message` is the only player-facing string. Never invert this.
- **Fixed abbreviations, never translated or spelled out:** `Cr`, `Rg`, `Co`, `Or`, `Sup`, `Tr`, `Sol`, `AP`. "Sol" bare is reserved for the day counter; any other duration needs a prefix ("Duration: X Sols").
- **"Sol", never "Tick", in player text.** `tick` is the code name only ("Sols im Dienst", "CR 10 je Sol").
- **Say it once.** A status word is dropped when the button or the lock line already says the same (no "Vacant" above a "Hire" button, no "Locked" above "Needs Command Center level 2 and Cantina."). A locked item states what it needs in one sentence.
- **No emoji.** The only decorative glyphs are Bootstrap Icons and a single warning triangle (⚠) on bypass badges.
- Primary locale is German (`lang/de`) with an English translation (`lang/en`) kept in lockstep — this design system's copy examples use the English strings.

## Visual foundations

- **Palette:** cool grey canvas with a fine grid (`--color-canvas`, `--grid-canvas`), white panels on it, anthracite text (`--color-text-primary`, `--color-text-secondary`), light grey hairlines (`--color-border`, `--color-border-strong`). One accent, dark red (`--color-accent`), used **sparingly**: active states, primary actions, selection. Values stand in `tokens/colors.css`; always use the token, never a hex value.
  - **Two reds, two jobs.** Dark red (`--color-accent`) is the brand: primary actions, active states, selection on the map, decorative lines. Bright red (`--color-danger`) is the signal: error text, failed states, and buttons that destroy something (fire an advisor, abandon a run). A destructive button must not look like a primary one: it has bright red lettering in a grey frame, the primary one a red frame.
- **Type:** four families, separated by role, always through the token. **Libre Baskerville** (`--font-title`, weight 400 only, never bold): wordmark, H1/H2, dialog titles, Sol report, win and loss; uppercase, 0.12em tracking (wordmark 0.3em). **Rajdhani** (`--font-display`): buttons, navigation, card and sheet names, H3/H4. **Inter** (`--font-body`): text. **JetBrains Mono** (`--font-mono`): numbers.
- **Spacing:** 8px base scale (4/8/16/32/64/96px = xs/sm/md/lg/xl/2xl). Card/panel internal padding is a fixed 1.5rem.
- **Surfaces:** a panel is a face plus a frame: `border: 1px solid transparent; background: var(--face-panel) padding-box, var(--frame-panel) border-box`, so the frame follows the cut corners. Gradients are allowed only through the face, frame and gloss tokens: panels nearly flat, buttons with a hard horizon at half height. No dark mode, no dark panels, no glow.
- **Buttons:** light glossy face in a metal frame. Primary = red frame and lettering, secondary = dark frame, destructive = bright red lettering in a grey frame, disabled = one neutral grey look. The End-Sol button is the only filled one (`--face-strong`).
- **Sol start and run intro** are the one dark, quiet moment: white Libre Baskerville on the darkened colony (the opening quote on plain dark), and a button that is only a thin white outline, never the glossy face (owner 2026-12-24).
- **Bars and fields:** sunken (`--color-recessed`, `--shadow-inset`); a bar fill is striped and lit (`--gloss-bar`) and keeps its meaning colour. Checkbox and slider are square with a red handle.
- **Cantina:** the illustrated picture fills the space between materials row and navigation and is paged when it is wider than the column. Figures are portrait cards in the picture; notes (trade bonus, market report) float small above it on a translucent white strip.
- **Animation:** short and purposeful, never ornamental; it is what makes the UI feel like a game instead of a website. Every interactive element answers the pointer (see hover/press). Screens arrive with a short rise-and-fade (`ds-page-in`, ~0.28s), cards on a screen follow one after another (45ms apart), dialogs scale in while the red piece of their header rule draws from the left. Alert/hint bars slide in (`translateY`, ~0.35s ease-out) and fade out; resource/AP chips flash briefly when a value changes; the Sol report animates counters. No bounce, no elastic easing — `--ease-out` (a fast start that settles), all sub-second. Tokens and keyframes in `tokens/effects.css`. One attention cue is allowed per screen: the End-Sol button pulses softly once all AP are spent. Reduced-motion variants are not a development focus for now (owner, 2026-11-15) — keep existing ones, do not block work on missing ones.
- **Hover/press states (micro-interactions, owner 2026-11-16: on every interactive element):** buttons grow two red bars along their sides on hover and sink on press, without any glow or ring (owner 2026-11-23); nav tiles raise their icon; the active nav tile (top edge) and the active tab (bottom edge) draw the same accent line from the middle (0.22s); selectable rows and cards slide 2px right behind an accent marker on their left edge; close crosses turn a quarter. Results answer too: a changed number in the header pops once (0.36s, not on load), an invested AP lights up its field and bars glide to the new width (0.4s), a toast rises in (0.2s). Apart from the header number (`ResourceBar.svelte`) and the toast, all of it lives in `frontend/src/lib/styles/controls.css` — a new control gets the behaviour without own code, and must not define a competing one. Cards that are not clickable have no hover state.
- **Shadows:** panels carry the frame and a soft shadow (`--shadow-card`); rows of a list only the frame. Popovers and dropdowns use `--shadow-dropdown`, dialogs `--shadow-dialog`.
- **Corners are cut, not rounded.** `corner-shape: bevel` is set globally, so every `border-radius` is a straight 45° cut and borders, shadows and focus rings follow it. Four sizes: `--bevel-sm` (chips, small square buttons), `--bevel-header` (trust and End-Sol in the header, one cut for both), `--bevel-md` (buttons, cut top right + bottom left), `--bevel-lg` (panels and dialogs, all four corners). Chips are cut-corner tags (`--radius-pill`), not pills. True circles (dots, AP ring) write `corner-shape: round` next to their `50%`. Browsers without `corner-shape` show small rounded corners.
- **Dialogs:** one frame for all (list in `controls.css`): panel face, 1px red frame (`--frame-red`), four cut corners, blurred scrim. The title stands in Libre Baskerville above a grey rule that starts with a red piece and draws in on open. No coloured title bar. Win and loss are light dialogs too: loss with the red frame, win with a gold one. **Actions end a dialog:** buttons stand at the bottom edge of a dialog, popup or dialog column; anything that explains a button (outcome, expiry, notes) stands above it.
- **Toasts and hint bar:** toasts are light with a red or green left edge. The hint bar is amber, because a hint is no alarm.
- **Typed text (`Typed.svelte`):** spoken lines and short system notes (cantina dialogue, first-visit notes, discoveries) reveal character by character behind an accent block cursor, done within about 1.3 s. Never for numbers, labels or controls. The full text is in the DOM from the start, so nothing jumps.
- **Small details, used sparingly:** page titles settle in from a wider tracking; level and progress tracks fill from zero; a single scan line passes down a portrait (cantina cards and advisor cards on hover, the portrait of an opened cantina dialog once; on the advisor card in view it repeats slowly, owner 2026-12-11). Shape and motion only, no new colours.
- **Cantina figures:** every figure in the scene is the same plain portrait card (the portrait its dialog shows; unknown guests use the stranger), no name label, no pulse ring.
- **Transparency & blur:** reserved for dialog scrims (`--color-scrim` + `backdrop-filter: blur(2–3px)`), captions on pictures and the notes over the cantina picture — never for everyday surfaces.
- **Imagery:** illustrated/hand-drawn WebP artwork (buildings, advisor portraits, NPC characters, starfields, cantina scenes) — no photography, no pixel art. Warm-neutral, painterly, 2× HiDPI-delivered. See `docs/adr/0001-graphics-asset-format.md` in the source repo for the full spec.
- **Layout:** slim top bar (wordmark left; right: trust, AP ring, square End-Sol button with the Sol number inside), below it a full-width materials row (icon + amount, always visible), below that a one-line hint bar (ticker when the text does not fit, expandable). Bottom navigation in a run: colony, lab, cantina, hangar, data archive, menu. Outside a run (lobby, codex, settings) the bottom navigation carries those destinations instead.
- **One centred column** (`--page-max` in `app.css`) holds everything at every width; desktop looks and behaves like mobile.
- **Responsive breakpoints (fixed set, do not add more):** mobile ≤599px, tablet ≤767px, desktop ≥768px, wide ≥900px. The bottom navigation is identical on desktop and mobile (no nav-specific breakpoints).

## Interaction patterns

Rules that came out of the owner's play-tests in November 2026. They apply to every new or reworked screen.

**Header (always visible in a run)**
- Sol, trust and AP live in the header, top right — the three values a player checks before every decision. Materials sit in the row directly below.
- **AP ring:** a ring with one segment per AP of the current Sol; spent segments turn grey, remaining ones stay accent red, the number in the middle is what is left. Never a bare "3 / 4" text.
- **Trust** shows its band as a word plus its AP effect ("Stabil ±0 AP"), not a number; the number appears only once the lab is built.
- **End-Sol button** sits under the Sol counter. It pulses once no AP are left; on phones it shrinks to its icon. Ending a Sol with unspent AP still asks first, because the AP are lost.
- Each header value opens a popup below it on click; Escape or a click elsewhere closes it.

**Action cards** (advisor, building, ship, cantina offer)
- **Title = what it is** (role or name, `--font-display`); the effect line sits directly under the title; lore follows in italics, clamped to a few lines.
- **The main action is one large button at the card's bottom edge**, full card width, at least 44px high (48px on phones).
- **A one-off cost is a chip inside that button** (label left, "300 CR" right), as with building. Recurring cost and gain stand as one line above it ("CR 10 je Sol · +1 AP"). Credits, resources and AP share one chip: light face, grey hairline, dark text; red only when it cannot be paid.
- **No confirmation popup when the card already shows everything.** The click acts. Popups stay for actions that lose something (firing an advisor, ending a Sol with AP left, tearing down a building) — that boundary is the working rule so far, not yet an explicit owner decision.
- **Cannot afford = disabled button plus red cost chip**, no error text. A disabled button is neutral grey (never a paler accent), the red chip stays readable.
- **Buttons end the card or dialog.** Nothing stands below them; errors, successes and notices are toasts.
- **Refusals** from the server appear as a toast, never as text on the card.
- **Locked cards** dim their content only, not the panel; the lock line stays fully readable.

**Materials row and hints**
- Nothing floats over page content: materials are a row in the header.
- No visible page titles: the bottom navigation says where the player is (keep an `sr-only` h1).
- Tabs are plain text with an underline on the active one, never button chrome.
- On phones, the actions of a sheet or card sit at the bottom.
- A hint that leads somewhere is a link and ends in an arrow ("→").

**Numbers**
- A shown number is the number that applies. Sources are listed one by one and add up to the total (popups of trust, AP, supply).

## Iconography

- **Bootstrap Icons** (`bootstrap-icons`, bundled as an npm package through `frontend/src/app.css`; only the preview pages here load it from a CDN) is the system's only icon set, used as `<i class="bi bi-hexagon">` inline glyphs throughout the navbar, entity chips, and status indicators. No custom icon font, no SVG icon sprite.
- **SVG** is reserved for structural UI (the hex-grid canvas, clip-paths) — never for illustrated artwork.
- **No emoji, no unicode-symbol icons** except a single ⚠ on warning badges and a decorative "⬡" (hollow hex) glyph used as an empty-state placeholder.
- Illustrated game-object icons (resources, buildings, ships, advisor portraits) are hand-drawn WebP images, not part of the icon font — see `assets/` for samples copied from the source repo (`frontend/static/img/buildings`, `frontend/static/img/advisors`, `frontend/static/img/characters`).

## Logo

**No logo/brand mark exists in the source.** The wordmark is plain text — "NOURON" in Libre Baskerville, uppercase, 0.3em letter-spacing — used everywhere a mark would normally go (navbar, loading screens). Do not draw or invent a symbol; if a mark is ever supplied, add it under `assets/brand/`.

## Fonts

All fonts are self-hosted in `fonts/` (the game runs offline) and declared in `tokens/typography.css`. Latin subset; Libre Baskerville only in weight 400. Licence: `fonts/LICENSE`.

## Intentional additions

- `FormField` (`components/forms/`) — not a named family, but the label+control+hint/error stack every form input in the source repeats inline (`.hangar-form label`, auth-form errors). Factored out to avoid re-implementing it per screen.

Everything else in `components/` maps to a family explicitly named in `docs/design-guide.md` §5, or found directly in the Blade templates/CSS (Entity Chip, Sol Button, progress bars, `.sol-modal` dialog shape, form field styling in `hangar.css`/auth views).

## Caveats

- The production hex-grid canvas (`colony-hexgrid.js`) is a hand-rolled SVG rendering engine with live tile state, animations and click handling; the UI kit's Colony screen approximates it with a small static hex layout for demonstration, not a port of that engine.
- In the React kit the "End Sol" trigger is a normal `Button` with a `Dialog` confirm step. The live game has its own `SolButton.svelte` (pulse at 0 AP, confirm for unspent AP, animated Sol report).
- The React kit still shows a top navigation with tabs, AP chips per category and a hire dialog. All three are superseded: see "Layout" and "Interaction patterns" above.
- Stylesheets in `frontend/src/lib/styles/` were swept for unused classes on 2026-11-15. Two families look unused to a text search but are built at runtime and must stay: `comm-nexus-badge--*` (server sends the class) and `sol-report__line--*` (tone appended in code).
- Advisors, Techtree, Hangar, and Cantina screens were read for tone/asset reference but not built out as full UI-kit screens (time-boxed to Lobby + Colony); their controls are still covered by the shared `components/`.

