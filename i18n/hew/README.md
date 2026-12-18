# Hew 1.5.2 language catalogs

These catalogs are the self-contained source for the floating Simplified Chinese overlay:

- `en/messages.po` — English source messages from Hew 1.5.2.
- `zh-CN/messages.po` — Simplified Chinese translations used by this plugin.

Both are distributed under `AGPL-3.0-only`, consistent with Hew. They are inputs to
`scripts/build-hew-overlay.mjs`; the generated runtime is `lib/hew-overlay.js` and its
metadata is `lib/hew-overlay-meta.json`.

To update translations, edit `zh-CN/messages.po` while preserving ICU placeholders, then run:

```powershell
node scripts/build-hew-overlay.mjs
```

See [docs/MAINTAINING.md](../../docs/MAINTAINING.md) for the full maintenance workflow.
