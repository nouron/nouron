**Superseded layout (2026-11-14):** in the live game Sol, trust and AP sit in the header (AP as a segmented ring) and the materials stand in a fixed row below it, icon + amount — see "Interaction patterns" in the readme. This React component keeps the old chips and is a reference for them only.

Not shown on the Lobby or on screens without an active run.

```jsx
<ResourceBar sol={42} credits={3000} supply={12} trust={68} resources={[{abbr:"Rg",amount:200},{abbr:"Co",amount:0}]} />
```

Order is fixed: Credits/Supply → tradable resources. Secondary resources hide entirely at zero.
