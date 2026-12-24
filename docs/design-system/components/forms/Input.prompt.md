Single-line text/number/email/password field, styled after the login/register and Hangar dialog inputs.

```jsx
<Input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Kolonie-Name" />
```

Sunken field (`--color-input-bg`, `--shadow-inset`), 1px `--color-border-strong`, accent-red focus ring (`box-shadow` + border color) instead of the browser default blue outline. Pair with `FormField` for label/error.
