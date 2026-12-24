Native range input, accent-colored — matches the Hangar Nexus-request "Consul AP" spend slider (continuously-scaling AP cost with no chip, per the design guide's Button rules).

```jsx
<RangeSlider value={consulAp} min={0} max={20} onChange={e => setConsulAp(+e.target.value)} />
```

In the game the slider is a sunken track with a square red handle (`input[type="range"]` in `controls.css`); this component keeps the native handle in the accent colour, since inline styles cannot reach it.
