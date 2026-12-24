Standard square checkbox with inline label (login "remember me", Sol-confirm "skip next time").

```jsx
<Checkbox checked={remember} onChange={e => setRemember(e.target.checked)} label="Angemeldet bleiben" />
```

A native checkbox drawn as a sunken square; checked it turns red with a white core. For the toggle variant seen in Settings and Hangar dialogs, use `Switch` instead.
