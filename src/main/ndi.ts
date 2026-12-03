// NDI for the apps that send or receive it: the native addon (native/ndi, built into each app with buildNdi from
// build/index.js), and the network settings NDI reads when it starts.
//
// Loading works the same in the main process and in a window with Node, on Windows and Linux. The NDI library
// itself comes from the NDI runtime on Windows, and from the app's own resources/ndi on Linux (see useBundledNdi).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface SenderStats {
  connections: number;
  program: boolean;
  preview: boolean;
  slate: boolean;
  dropped: number;
  sent: number;
  received?: number;
  repeated?: number;
  late?: number;
  clocked?: boolean;
  width: number;
  height: number;
}

/** Frame layouts the sender takes. BGRX and RGBX are opaque: some receivers show nothing for a source with alpha. */
export type VideoFormat = 'BGRA' | 'BGRX' | 'RGBA' | 'RGBX' | 'UYVY' | 'UYVA' | 'I420' | 'NV12';

export interface NdiSender {
  /** Copies the frame and sends it on the sender's own thread. */
  sendVideo(data: ArrayBuffer | Uint8Array, w: number, h: number, fmt: VideoFormat, stride?: number, fpsN?: number, fpsD?: number): boolean;
  /** Zero-copy: keeps `data` until a later call hands it back. */
  sendVideoOwned?(data: ArrayBuffer, w: number, h: number, fmt: VideoFormat, stride?: number, fpsN?: number, fpsD?: number): ArrayBuffer[];
  reclaim?(): ArrayBuffer[];
  /** fpsN > 0: sends the latest frame (repeating it when nothing new came) at exactly fpsN/fpsD. 0: sends on each frame. */
  setCadence(fpsN: number, fpsD: number): boolean;
  sendAudio(planar: Float32Array, sampleRate: number, channels: number, samplesPerChannel: number): boolean;
  stats(): SenderStats;
  destroy(): void;
}

export interface ReceiverStats {
  name: string;
  connected: boolean;
  frames: number;
  width: number;
  height: number;
  /** As the source says it sends, e.g. 59.94. */
  frameRate?: number;
  /** As measured here; 0 once frames have stopped for a second. */
  fps?: number;
  /** Since the last video frame; -1 before the first. */
  videoAgeMs?: number;
  format?: 'BGRA' | 'BGRX' | 'UYVY' | '';
  sampleRate?: number;
  channels?: number;
  /** Since the last audio; -1 before any. */
  audioAgeMs?: number;
  uptimeMs?: number;
  dropped?: number;
  /** How the newest frame is laid out: interlaced sources come as 'interleaved' (or as single fields). */
  frameFormat?: 'progressive' | 'interleaved' | 'field0' | 'field1';
  /** The tally the source echoes (set by whichever receivers light it), once it has sent one. */
  tally?: { program: boolean; preview: boolean };
}

export interface ReceivedAudio {
  sampleRate: number;
  channels: number;
  samples: number;
  /** Planar: all of channel 0, then channel 1, ... */
  data: Float32Array;
}

/** An NDI routing source: its own name on the network, sending receivers on to whichever source it's set to. */
export interface NdiRouter {
  /** Sends receivers to this source (its full name; its address makes it quicker). */
  change(source: string, url?: string): boolean;
  /** Routed nowhere. */
  clear(): boolean;
  connections(): number;
  destroy(): void;
}

export interface NdiReceiver {
  read(): { width: number; height: number; format: 'BGRA' | 'BGRX' | 'UYVY'; data: ArrayBuffer } | null;
  readInto?(buf: ArrayBuffer): { width: number; height: number; format: 'BGRA' | 'BGRX' | 'UYVY'; bytes: number; needed?: number } | null;
  /** With { audio: true }: the audio since the last call, up to a second of it. */
  readAudio?(): ReceivedAudio | null;
  /** With { audio: true }: each channel's peak (0..1) since the last call. */
  levels?(): number[];
  stats(): ReceiverStats;
  setTally(program: boolean, preview: boolean): void;
  /** The source's own settings page, if it has one. */
  webControl?(): string | null;
  destroy(): void;
}

export interface ReceiverOptions {
  /** NDI's low-bandwidth stream: a small proxy picture, for multiviewers and thumbnails. */
  lowBandwidth?: boolean;
  /** 'UYVY': frames without alpha arrive as UYVY, half the bytes of BGRA. */
  format?: 'BGRA' | 'UYVY';
  /** Keep the audio for readAudio() and levels(). */
  audio?: boolean;
  /** false: audio only. */
  video?: boolean;
  /** How this receiver shows on the source's side. */
  name?: string;
}

export interface FoundSource {
  name: string;
  /** Where it is, e.g. 192.168.1.20:5961. */
  address: string;
}

export interface NdiFinder {
  sources(): string[];
  list?(): FoundSource[];
  destroy(): void;
}

export interface Ndi {
  load(): { ok: boolean; version?: string; error?: string; path?: string };
  Sender: new (name: string, opts?: { idleMs?: number; groups?: string; slateWidth?: number; slateHeight?: number }) => NdiSender;
  Receiver: new (name: string, opts?: ReceiverOptions) => NdiReceiver;
  Finder: new (opts?: { groups?: string; extraIps?: string; local?: boolean }) => NdiFinder;
  Router: new (name: string, opts?: { groups?: string }) => NdiRouter;
}

/** The addon's file name in an app: build/Release/<this>. */
export const NDI_ADDON = 'neriftafu_ndi.node';

/**
 * Loads the addon and the NDI library. `appRoot` is the folder holding the app's package.json (in a packaged app,
 * resources/app.asar, whose build/Release is unpacked next to it). Returns the addon, or why it couldn't load.
 */
export function loadNdi(appRoot: string): { ndi: Ndi | null; error: string } {
  const candidates = [
    path.join(appRoot, 'build', 'Release', NDI_ADDON),
    path.join(appRoot.replace(/app\.asar$/, 'app.asar.unpacked'), 'build', 'Release', NDI_ADDON),
  ];
  let error = `The NDI addon isn't there (${candidates[0]})`;
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    try {
      // A path known only at run time: bundlers leave this require alone.
      const ndi = (module.require ?? require)(file) as Ndi;
      const st = ndi.load();
      if (st.ok) return { ndi, error: '' };
      return { ndi: null, error: st.error ?? 'NDI could not start' };
    } catch (e) {
      error = (e as Error).message;
    }
  }
  return { ndi: null, error };
}

/** "a, b ,c" as "a,b,c", or null if any of them isn't a host or host:port. */
export function normaliseDiscovery(servers: string | null | undefined): string | null {
  const parts = (servers ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const p of parts) {
    if (!/^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:\d{1,5})?$/.test(p)) return null;
    const port = p.includes(':') ? Number(p.split(':')[1]) : 1;
    if (port < 1 || port > 65535) return null;
  }
  return parts.join(',');
}

/**
 * Points this app's NDI at a discovery server and network adapters, without touching other NDI apps. NDI reads its
 * settings from ndi-config.v1.json, and NDI_CONFIG_DIR has it read the app's copy, which starts from the machine's
 * own (as NDI Access Manager sets it) so groups, multicast and the rest are kept. Call before NDI loads anywhere:
 * windows started afterwards inherit it. With nothing to change, the machine's settings are used as they are.
 * Returns the folder, or null.
 */
export function applyNdiConfig(dir: string, discovery: string, nicIps = ''): string | null {
  const servers = normaliseDiscovery(discovery) ?? '';
  const ips = nicIps.split(',').map((s) => s.trim()).filter(Boolean);
  if (!servers && !ips.length) {
    if (process.env.NDI_CONFIG_DIR === dir) delete process.env.NDI_CONFIG_DIR;
    return null;
  }
  const config = machineConfig() ?? {};
  const ndi = (config.ndi && typeof config.ndi === 'object' ? config.ndi : (config.ndi = {})) as Record<string, unknown>;
  if (servers) {
    const networks = (ndi.networks && typeof ndi.networks === 'object' ? ndi.networks : (ndi.networks = {})) as Record<string, unknown>;
    networks.discovery = servers;
  }
  if (ips.length) {
    const adapters = (ndi.adapters && typeof ndi.adapters === 'object' ? ndi.adapters : (ndi.adapters = {})) as Record<string, unknown>;
    adapters.allowed = ips;
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'ndi-config.v1.json'), JSON.stringify(config, null, 2));
  process.env.NDI_CONFIG_DIR = dir;
  return dir;
}

/** The NDI settings this computer already has: the user's own win over the machine's, as they do for NDI. */
function machineConfig(): Record<string, unknown> | null {
  const name = 'ndi-config.v1.json';
  const home = os.homedir();
  const candidates = [
    process.env.NDI_CONFIG_DIR ? path.join(process.env.NDI_CONFIG_DIR, name) : '',
    process.env.APPDATA ? path.join(process.env.APPDATA, 'NDI', name) : '',
    process.env.ProgramData ? path.join(process.env.ProgramData, 'NDI', name) : '',
    path.join(home, '.ndi', name),
  ];
  for (const file of candidates) {
    try {
      if (file && fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
      }
    } catch { /* unreadable: the next one, or none */ }
  }
  return null;
}
