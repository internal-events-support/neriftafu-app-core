# @neriftafu/app-core

What the neriftafu event apps share, so they look and work the same, on Windows and Linux.

| Path | What's in it |
|---|---|
| `css/` | The design system: `tokens.css` (colours, type and controls), `settings.css` and `window.css` |
| `src/ui/kit.ts` | The UI kit: `h()`, the controls, menus, sheets and icons. An app can add icons of its own from image files with `addImageIcons` |
| `src/shared/paths.ts` | File paths for code that runs in a window, which work with Windows and Linux paths alike |
| `src/shared/update.ts` | What the updater tells the window |
| `src/main/platform.ts` | The only place that asks which system the app is on: programs, shells, icons, the app's identity |
| `src/main/updater.ts` | Updates from GitHub releases: the installer on Windows, the AppImage on Linux |
| `src/main/ndi.ts`, `native/ndi/` | NDI: the addon (sender, receiver, finder), loading it, and NDI's network settings |
| `build/index.js` | Copying the stylesheets, esbuild options and the electron-builder config |

## Rules

- An app imports from here instead of keeping its own copy. If an app needs an icon, a control or a token that isn't here, add it here, so the others have it too.
- Nothing outside `src/main/platform.ts` checks `process.platform`. Where Windows and Linux need different code, add a function there that does the right thing on each.
- Paths saved in a show or rundown use forward slashes and are relative where they can be, so they open on either system.

## Using it in an app

An app installs a tagged version:

```json
"devDependencies": {
  "@neriftafu/app-core": "github:internal-events-support/neriftafu-app-core#v0.1.0"
}
```

npm writes it in the lockfile as an SSH address, but falls back to HTTPS, so CI needs no keys. To work on the core and an app together, clone them side by side and point the app at `file:../neriftafu-app-core` for a while, then put the tag back.

## Releasing a version

```bash
npm version <patch|minor|major>
git push --follow-tags
```

Then bump the tag in each app's `package.json` and run `npm install` there.

The source is TypeScript, and the app's esbuild bundles it. In the app:

- `scripts/build.js` calls `copyCss(root)` and spreads `esbuildOptions` into its esbuild options.
- `tsconfig.json` sets `"preserveSymlinks": true`.
- `electron-builder.cjs` exports `builderConfig({...})`. Not `.js`: on Windows, running `electron-builder` next to an `electron-builder.js` runs that file with Windows Script Host instead, which builds nothing.
- `.gitignore` lists the copied stylesheets.

## NDI

Apps that use NDI build the addon with `buildNdi(appRoot)` from `build/index.js` (it needs `node-gyp` and `node-addon-api` in the app) and load it with `loadNdi`. The headers come from the NDI 6 SDK: on Windows set `NDI_SDK_DIR`, and on Linux run `native/ndi/fetch-sdk-linux.sh <app folder> <sdk folder>`, which also puts `libndi.so` in the app's `ndi-runtime/` for its Linux packages to carry. Call `useBundledNdi` from the platform layer at startup, so a Linux package finds it.

## Tests

```bash
npm install
npm test
npm run typecheck
```
