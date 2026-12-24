Nouron's button — one glossy light face for all; frame and lettering tell the role. Used for every actionable control in the colony UI.

```jsx
<Button variant="primary" onClick={endSol}>Build</Button>
<Button variant="secondary">Cancel</Button>
<Button variant="primary" apCost={1} apType="build">Repair</Button>
```

Variants: `primary` (red frame and lettering), `secondary` (dark frame), `danger` (bright red lettering in a grey frame, for destroying something), `ghost` (grey frame and lettering). `disabled` is one neutral grey look, never a paler accent. The only filled button in the game is End Sol (`--face-strong`). `apCost` + `apType` render the fixed-AP-cost chip mandated for any action with a known AP price (never for continuously-scaling AP spend).

**Main action of a card (2026-11-14):** full card width at the card's bottom edge, at least 44px high (48px on phones), label left and the one-off cost as a chip on the right ("CR 300"). If the player cannot afford it the button is disabled and the chip turns red; no error text. Recurring cost stands as a line above the button.

**Shape:** cut top right + bottom left (`--bevel-md`). On hover two red bars grow along the sides; no glow.
