// Detailed device data (P-3031, manalens sdks/SPEC.md "Device details", web
// column): `context.system`. The values are device facts only. They are never
// joined into an ID and never used to recognise a browser: the anonymous ID
// does that. There is no switch to turn them off.
import type { SystemInfo } from './types';

/** sdks/SPEC.md: the numeric OS version. */
const OS_VERSION = /^[0-9]{1,6}(\.[0-9]{1,6}){0,3}$/;

/**
 * Text values (sdks/SPEC.md): control characters become spaces, then the
 * value is trimmed and cut to `max` characters. An empty value is left out.
 */
export function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  // eslint-disable-next-line no-control-regex
  const text = value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, max).trim();
  return text || undefined;
}

/** An integer from min to max, else undefined. */
function integer(value: unknown, min: number, max: number): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : undefined;
}

interface HighEntropyValues { platform?: string; platformVersion?: string; architecture?: string; bitness?: string; model?: string }
interface UserAgentData { platform?: string; getHighEntropyValues?: (hints: string[]) => Promise<HighEntropyValues> }

/**
 * The OS version from the UA client hints: on Windows `11` for a major
 * platform version of 13 or more and `10` for 1 to 12 (0 is Windows 7, 8 or
 * 8.1, which have no client hint version: left out); on macOS and Android
 * the platform version. Other platforms: none.
 */
export function osVersion(platform: string | undefined, platformVersion: string | undefined): string | undefined {
  if (typeof platformVersion !== 'string' || !OS_VERSION.test(platformVersion)) return undefined;
  if (platform === 'Windows') {
    const major = Number(platformVersion.split('.')[0]);
    return major >= 13 ? '11' : major >= 1 ? '10' : undefined;
  }
  return platform === 'macOS' || platform === 'Android' ? platformVersion : undefined;
}

/** `x86` + `64` is `x64`, `x86` + `32` is `x86`, `arm` + `64` is `arm64`, `arm` + `32` is `arm`; any other is left out. */
export function cpuArch(architecture: string | undefined, bitness: string | undefined): SystemInfo['cpu_arch'] {
  if (architecture === 'x86') return bitness === '64' ? 'x64' : bitness === '32' ? 'x86' : undefined;
  if (architecture === 'arm') return bitness === '64' ? 'arm64' : bitness === '32' ? 'arm' : undefined;
  return undefined;
}

/** The client hint fields of `context.system` (Chromium only). */
export function clientHintSystem(platform: string | undefined, values: HighEntropyValues): SystemInfo {
  return definedOnly({
    os_version: osVersion(platform, values.platformVersion),
    cpu_arch: cpuArch(values.architecture, values.bitness),
    device_model: platform === 'Android' ? cleanText(values.model, 64) : undefined,
  });
}

interface WebGL { getExtension(name: string): unknown; getParameter(name: number): unknown }

/**
 * Game mode: the CPU cores, the memory and the GPU (sdks/SPEC.md, web in
 * game mode). The GPU is the WebGL unmasked renderer of a throwaway context,
 * released at once. Browsers can mask the renderer, round the memory and cap
 * it at 8 GB or less.
 */
export function gameSystem(): SystemInfo {
  const out: SystemInfo = {};
  if (typeof navigator !== 'undefined') {
    const cores = integer(navigator.hardwareConcurrency, 1, 1024);
    if (cores) out.cpu_cores = cores;
    const memory = (navigator as Navigator & { deviceMemory?: unknown }).deviceMemory;
    if (typeof memory === 'number' && Number.isFinite(memory) && memory > 0) {
      const mb = integer(Math.round(memory * 1024), 1, 16777216);
      if (mb) out.memory_mb = mb;
    }
  }
  try {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return out;
    const canvas = document.createElement('canvas') as HTMLCanvasElement;
    let api: 'webgl2' | 'webgl' = 'webgl2';
    let gl = canvas.getContext?.('webgl2') as unknown as WebGL | null;
    if (!gl) { api = 'webgl'; gl = canvas.getContext?.('webgl') as unknown as WebGL | null; }
    if (!gl) return out;
    out.graphics_api = api;
    try {
      const info = gl.getExtension('WEBGL_debug_renderer_info') as { UNMASKED_RENDERER_WEBGL?: number } | null;
      if (info && typeof info.UNMASKED_RENDERER_WEBGL === 'number') {
        const gpu = cleanText(gl.getParameter(info.UNMASKED_RENDERER_WEBGL), 128);
        if (gpu) out.gpu = gpu;
      }
    } finally {
      try { (gl.getExtension('WEBGL_lose_context') as { loseContext?: () => void } | null)?.loseContext?.(); } catch { /* Released with the canvas. */ }
    }
  } catch { /* No WebGL: the GPU and the graphics API are left out. */ }
  return out;
}

/**
 * `context.system` of one SDK instance. The client hints are asked once at
 * init and arrive later (the first events can lack them); the game mode
 * values are read once, at the first event. Nothing here throws.
 */
export class DeviceSystem {
  private hints: SystemInfo = {};
  private game?: SystemInfo;

  constructor(private readonly gameMode: boolean) {
    try {
      const data = (typeof navigator !== 'undefined' ? (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData : undefined);
      if (!data || typeof data.getHighEntropyValues !== 'function') return;
      const platform = typeof data.platform === 'string' ? data.platform : undefined;
      Promise.resolve(data.getHighEntropyValues(['platformVersion', 'architecture', 'bitness', 'model']))
        .then(values => { this.hints = clientHintSystem(platform ?? values?.platform, values ?? {}); }, () => { /* No client hints. */ })
        .catch(() => { /* Never throw. */ });
    } catch { /* No client hints. */ }
  }

  /** The values known now, or undefined when there are none. */
  system(): SystemInfo | undefined {
    if (this.gameMode && !this.game) {
      try { this.game = gameSystem(); } catch { this.game = {}; }
    }
    const out = { ...this.hints, ...(this.game ?? {}) };
    return Object.keys(out).length ? out : undefined;
  }
}

function definedOnly<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
}
