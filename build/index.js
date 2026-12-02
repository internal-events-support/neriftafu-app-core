// Build helpers every app's scripts use, so they build and package the same way on Windows and Linux.
const fs = require('fs');
const path = require('path');

const CORE = path.join(__dirname, '..');

/** The design system's stylesheets, which every app's pages link as css/<name>. */
const SHARED_CSS = ['tokens.css', 'settings.css', 'window.css'];

/**
 * Copies the shared stylesheets into the app's static/css folder, where its pages and its web server find them.
 * They're made by the build, so the app's .gitignore lists them.
 */
function copyCss(appRoot) {
  const to = path.join(appRoot, 'static', 'css');
  fs.mkdirSync(to, { recursive: true });
  for (const f of SHARED_CSS) fs.copyFileSync(path.join(CORE, 'css', f), path.join(to, f));
}

/**
 * esbuild options for code that imports the core. preserveSymlinks keeps a linked copy of the core (npm link, or
 * file:../neriftafu-app-core) finding electron and electron-updater in the app's node_modules.
 */
const esbuildOptions = { preserveSymlinks: true };

/**
 * The electron-builder config for an app: an NSIS installer on Windows, and an AppImage (which updates itself) and a
 * .deb on Linux, published to the app's own GitHub releases. Put it in the app's electron-builder.cjs (not .js:
 * Windows would run a .js of that name instead of electron-builder).
 *
 * @param {object} o
 * @param {string} o.appId        e.g. com.neriftafu.sfx-player. Never change it: Windows knows the app by it
 * @param {string} o.productName   e.g. SFX Player
 * @param {string} o.repo          the GitHub repository under internal-events-support
 * @param {string} o.artifact      the installer's name without extension, e.g. SFX-Player-Setup
 * @param {string} o.linuxName     the program's name on Linux, e.g. sfx-player. Pass the same to setAppId
 * @param {string} o.category      the Linux menu category, e.g. AudioVideo
 * @param {string} [o.winIcon]     defaults to static/icon.ico
 * @param {object} [o.extra]       merged over the result, for an app's own files and settings
 */
function builderConfig(o) {
  const year = new Date().getFullYear();
  const base = {
    appId: o.appId,
    productName: o.productName,
    copyright: `Copyright © ${year} neriftafu`,
    npmRebuild: false,
    directories: { output: 'release' },
    files: ['dist/**/*', '!dist/**/*.map', 'static/**/*', 'package.json'],
    win: { target: 'nsis', icon: o.winIcon ?? 'static/icon.ico' },
    nsis: { oneClick: true, perMachine: false, artifactName: `${o.artifact}.\${ext}` },
    linux: {
      target: ['AppImage', 'deb'],
      icon: 'static/icon.png',
      category: o.category,
      executableName: o.linuxName,
      artifactName: `${o.artifact.replace(/-Setup$/, '')}-\${arch}.\${ext}`,
      maintainer: 'neriftafu',
      synopsis: o.productName,
    },
    deb: { packageName: o.linuxName },
    // Linux desktops match running windows to the app's menu entry by this name.
    extraMetadata: { desktopName: `${o.linuxName}.desktop` },
    publish: { provider: 'github', owner: 'internal-events-support', repo: o.repo },
  };
  return merge(base, o.extra ?? {});
}

function merge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], v) : v;
  }
  return out;
}

module.exports = { copyCss, esbuildOptions, builderConfig, SHARED_CSS };
