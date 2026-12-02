# @neriftafu/app-core

What the neriftafu event apps share, so they look and work the same, on Windows and Linux.

| Path | What's in it |
|---|---|
| `css/` | The design system: `tokens.css` (colours, type and controls), `settings.css` and `window.css` |
| `src/ui/kit.ts` | The UI kit: `h()`, the controls, menus, sheets and icons |
| `src/shared/paths.ts` | File paths for code that runs in a window, which work with Windows and Linux paths alike |
| `src/shared/update.ts` | What the updater tells the window |
| `src/main/platform.ts` | The only place that asks which system the app is on: programs, shells, icons, the app's identity |
| `src/main/updater.ts` | Updates from GitHub releases: the installer on Windows, the AppImage on Linux |
| `build/index.js` | Copying the stylesheets, esbuild options and the electron-builder config |

## Rules

- An app imports from here instead of keeping its own copy. If an app needs an icon, a control or a token that isn't here, add it here, so the others have it too.
- Nothing outside `src/main/platform.ts` checks `process.platform`. Where Windows and Linux need different code, add a function there that does the right thing on each.
- Paths saved in a show or rundown use forward slashes and are relative where they can be, so they open on either system.

## Using it in an app

```json
"devDependencies": {
  "@neriftafu/app-core": "file:../neriftafu-app-core"
}
```

Once this repository is on GitHub, apps will install a tagged version instead, such as `github:internal-events-support/neriftafu-app-core#v0.1.0`.

The source is TypeScript, and the app's esbuild bundles it. In the app:

- `scripts/build.js` calls `copyCss(root)` and spreads `esbuildOptions` into its esbuild options.
- `tsconfig.json` sets `"preserveSymlinks": true`.
- `electron-builder.js` exports `builderConfig({...})`.
- `.gitignore` lists the copied stylesheets.

## Tests

```bash
npm install
npm test
npm run typecheck
```
