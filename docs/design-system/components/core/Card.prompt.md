A white panel used only to group a distinct entity — a lobby run, an advisor, a building detail. Never used as a generic layout wrapper (design-guide §5.4: "Cards nur für abgegrenzte Entitäten").

```jsx
<Card title="Springfield" badge={<StatusBadge tone="success">Completed</StatusBadge>} footer={<Button>Continue</Button>}>
  <p>Sol 42 / 100</p>
</Card>
```

Face `--face-panel`, 1px frame `--frame-panel`, four cut corners (`--bevel-lg`), `--shadow-card`, 1.5rem internal padding. Title in Rajdhani, uppercase. Grid multiple cards with `gap: 1rem` and `grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr))`.
