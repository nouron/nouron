**Note (2026-11):** AP are one shared pool per Sol; the remaining AP show as a segmented ring in the header, not as chips. The chip survives as the AP-cost chip on buttons and as a "+1 AP" gain marker; since 2027-01 it is neutral: light face, grey hairline, dark text, the same as a resource cost.

Originally used on the canvas header/legend to show remaining AP pools by category — distinct from `Button`'s inline AP-cost chip, which shows a fixed price rather than a pool total.

```jsx
<APChip>3 AP</APChip>
<APChip>0 AP</APChip>
```

Colors: ap=neutral (default), neutral=gray for values that are not AP.
