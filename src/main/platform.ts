// The one place that asks which system the app is running on.
//
// Every app does the same things on Windows and Linux. Where the two systems need different code to do it, the
// difference lives here, behind one function, and the apps call that function. An app shouldn't test
// process.platform itself.
import { app, shell, type BrowserWindowConstructorOptions, type FileFilter } from 'electron';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const isWindows = process.platform === 'win32';
export const isLinux = process.platform === 'linux';

/** What the system calls this desktop, for messages: "Windows default" and so on. */
export const systemName = isWindows ? 'Windows' : isLinux ? 'Linux' : 'This computer';

/** A program's file name on this system: "ffmpeg" is "ffmpeg.exe" on Windows. */
export function exeName(base: string): string {
  return isWindows && !/\.(exe|com|bat|cmd)$/i.test(base) ? `${base}.exe` : base;
}

/** Turns one program's path into another's in the same folder: ffmpeg → ffprobe, keeping any .exe. */
export function siblingExe(exe: string, from: string, to: string): string {
  return exe.replace(new RegExp(`${from}(\\.exe)?$`, 'i'), `${to}$1`);
}

/** The first of `dirs` that holds the program, or null. */
export function findExeIn(base: string, ...dirs: string[]): string | null {
  for (const d of dirs) {
    if (!d) continue;
    const p = path.join(d, exeName(base));
    if (isExecutable(p)) return p;
  }
  return null;
}

/** The program on the PATH, or null. */
export function findOnPath(base: string): string | null {
  return findExeIn(base, ...(process.env.PATH ?? '').split(path.delimiter));
}

function isExecutable(p: string): boolean {
  try {
    fs.accessSync(p, isWindows ? fs.constants.F_OK : fs.constants.X_OK);
    return fs.statSync(p).isFile();
  } catch { return false; }
}

/** File dialog filter for choosing a program. Linux programs have no extension, so there's nothing to filter on. */
export function exeFilters(name: string): FileFilter[] {
  return isWindows ? [{ name, extensions: ['exe'] }] : [];
}

/**
 * Runs a command line through the system shell (cmd on Windows, sh on Linux), hidden, in a process group of its own
 * so stopTree can end it with everything it started.
 */
export function runShell(line: string, cwd: string): ChildProcess {
  return spawn(line, { shell: true, cwd, windowsHide: true, detached: !isWindows });
}

/** Ends a process and everything it started. */
export function stopTree(c: ChildProcess): void {
  if (!c.pid || c.exitCode !== null) return;
  if (isWindows) {
    spawn('taskkill', ['/PID', String(c.pid), '/T', '/F'], { windowsHide: true });
    return;
  }
  // The group runShell made: the shell and whatever it ran.
  try { process.kill(-c.pid, 'SIGTERM'); } catch { c.kill('SIGTERM'); }
  const t = setTimeout(() => { try { process.kill(-c.pid!, 'SIGKILL'); } catch { /* already gone */ } }, 3000);
  c.once('exit', () => clearTimeout(t));
}

/** The app's window and tray icon: an .ico on Windows, a .png elsewhere. Both are kept in the app's static folder. */
export function appIcon(staticDir: string): string {
  const ico = path.join(staticDir, 'icon.ico');
  return isWindows && fs.existsSync(ico) ? ico : path.join(staticDir, 'icon.png');
}

/**
 * Groups the app's windows and notifications under its own name and icon. Call before the app is ready. `id` is the
 * appId and `linuxName` the executableName in the app's electron-builder config (see build/index.js).
 */
export function setAppId(id: string, linuxName: string): void {
  if (isWindows) app.setAppUserModelId(id);
  else if (isLinux) app.setDesktopName(`${linuxName}.desktop`);
}

/** Shows a file selected in the system's file manager, or opens its folder where that can't select it. */
export function reveal(file: string): void {
  if (fs.existsSync(file)) shell.showItemInFolder(file);
  else void shell.openPath(path.dirname(file));
}

/** The system part of a Chrome user agent, for sites that turn away browsers they don't recognise. */
export function chromeUserAgent(): string {
  const os = isWindows ? 'Windows NT 10.0; Win64; x64' : isLinux ? 'X11; Linux x86_64' : 'Macintosh; Intel Mac OS X 10_15_7';
  return `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome.split('.')[0]}.0.0.0 Safari/537.36`;
}

/**
 * Has the NDI library found in the app's own folder, where Linux packages carry it (Linux has no NDI runtime to
 * install). On Windows the NDI runtime installer sets NDI_RUNTIME_DIR_V6. Call before any window loads NDI: windows
 * started afterwards inherit it.
 */
export function useBundledNdi(resourcesDir: string): void {
  if (process.env.NDI_RUNTIME_DIR_V6) return;
  const dir = path.join(resourcesDir, 'ndi');
  if (fs.existsSync(dir)) process.env.NDI_RUNTIME_DIR_V6 = dir;
}

/** The folder the system keeps a user's videos in, for recordings. */
export function videosFolder(): string {
  try { return app.getPath('videos'); } catch { return path.join(app.getPath('home'), 'Videos'); }
}

/**
 * Window options for the system's own window buttons. On Windows the app's top bar is the title bar, and Windows draws
 * its caption buttons over the right end of it, in the bar's colours (with snap layouts, as every Windows app has). On
 * Linux the window has the desktop's own title bar and buttons, as every other app there has, and the top bar sits
 * under it. Pages tell which they have from navigator.windowControlsOverlay (see the kit's nativeFrame).
 */
export function ownTitleBar(height: number, color = '#383838', symbolColor = '#e8e8e8'): Pick<BrowserWindowConstructorOptions, 'titleBarStyle' | 'titleBarOverlay'> {
  return isWindows ? { titleBarStyle: 'hidden', titleBarOverlay: { color, symbolColor, height } } : {};
}

/**
 * A folder for an app's own caches and data that needn't follow the user around: %LOCALAPPDATA%\<name> on Windows,
 * and $XDG_DATA_HOME/<name> (normally ~/.local/share/<name>) on Linux.
 */
export function localDataDir(name: string): string {
  if (isWindows) return path.join(process.env.LOCALAPPDATA || path.join(app.getPath('home'), 'AppData', 'Local'), name);
  return path.join(process.env.XDG_DATA_HOME || path.join(app.getPath('home'), '.local', 'share'), name);
}

/** LibreOffice's command-line program (soffice), or null if it isn't installed. */
export function findLibreOffice(): string | null {
  const given = process.env.PRESENTATION_PLAYER_SOFFICE;
  if (given && fs.existsSync(given)) return given;
  if (isWindows) {
    const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')];
    for (const r of roots) {
      if (!r) continue;
      // soffice.com waits until it's done; soffice.exe doesn't always.
      for (const n of ['soffice.com', 'soffice.exe']) {
        const p = path.join(r, 'LibreOffice', 'program', n);
        if (fs.existsSync(p)) return p;
      }
    }
    return null;
  }
  return findOnPath('soffice') ?? findOnPath('libreoffice') ?? findExeIn('soffice', '/usr/lib/libreoffice/program', '/opt/libreoffice/program', '/snap/bin');
}

/**
 * Has PowerPoint save each slide of a presentation as a picture (1.png, 2.png…, as large as fits width × height) in
 * `folder`. Resolves to the folder, or to null when PowerPoint isn't there to do it (it's only ever on Windows).
 * PowerPoint runs without a window, macros off; one someone is using is left open.
 */
export function exportWithPowerPoint(pptx: string, folder: string, width: number, height: number): Promise<string | null> {
  if (!isWindows) return Promise.resolve(null);
  const script = `
$ErrorActionPreference = 'Stop'
try { $app = New-Object -ComObject PowerPoint.Application } catch { exit 3 }
$open = $app.Visible -ne 0 -or $app.Presentations.Count -gt 0
$app.AutomationSecurity = 3
$app.DisplayAlerts = 1
$p = $app.Presentations.Open($env:PP_FILE, -1, 0, 0)
try {
  $w = $p.PageSetup.SlideWidth; $h = $p.PageSetup.SlideHeight
  $s = [Math]::Min([double]$env:PP_W / $w, [double]$env:PP_H / $h)
  for ($i = 1; $i -le $p.Slides.Count; $i++) {
    $p.Slides.Item($i).Export((Join-Path $env:PP_OUT "$i.png"), 'PNG', [int][Math]::Round($w * $s), [int][Math]::Round($h * $s))
  }
} finally {
  $p.Close()
  if (-not $open) { $app.Quit() }
}`;
  fs.mkdirSync(folder, { recursive: true });
  return new Promise((resolve, reject) => {
    const c = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      windowsHide: true,
      env: { ...process.env, PP_FILE: pptx, PP_OUT: folder, PP_W: String(width), PP_H: String(height) },
    });
    let err = '';
    c.stderr.on('data', (d: Buffer) => { err = (err + String(d)).slice(-2000); });
    c.on('error', () => resolve(null));
    c.on('exit', (code) => {
      if (code === 3) resolve(null); // not installed
      else if (code === 0) resolve(folder);
      else reject(new Error(err.trim().split('\n')[0] || `PowerPoint stopped (${code})`));
    });
  });
}

/** Ends a process and everything it started, from its id (for programs not started with runShell). */
export function killTree(pid: number): void {
  if (isWindows) spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  else try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
}
