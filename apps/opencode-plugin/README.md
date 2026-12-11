# Plugin TUI de OpenCode (opcional)

No forma parte del MVP de eightbull. Se deja la ruta reservada para una integración futura que
muestre torneos, pagos y estado del indexer dentro de OpenCode.

Si se implementa, debe cumplir el loader V2 de plugins TUI:

```ts
export default {
  id: 'eightbull',
  tui: () => {
    // ...
  },
}
```

Se declara en `~/.config/opencode/tui.json` bajo la clave `plugin`, no en `opencode.jsonc`.
