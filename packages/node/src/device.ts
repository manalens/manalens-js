/**
 * Device details for app mode (sdks/SPEC.md "Device details", P-3027). The
 * SDK reads them once when the client is made and adds the same values to
 * every app event as `context.system`. Node.js cannot read the GPU, the
 * graphics API or the screen: the app can pass the screen as the `screen`
 * option (in Electron, from `screen.getPrimaryDisplay()`).
 */

import { readFileSync } from 'node:fs';
import * as os from 'node:os';
import type { ScreenInfo, SystemInfo } from './types/index.js';

/** `context.system.os_version`: the numeric OS version, without a name or a suffix. */
export const OS_VERSION = /^[0-9]{1,6}(\.[0-9]{1,6}){0,3}$/;
const MAC_SYSTEM_VERSION = '/System/Library/CoreServices/SystemVersion.plist';

/** The raw values that the system details come from. */
export interface DeviceSource {
  /** `process.platform`. */
  platform: string;
  /** `os.release()`. */
  release: string;
  /** macOS: ProductVersion from SystemVersion.plist. */
  macVersion?: string;
  /** `process.arch`. */
  arch: string;
  /** `os.cpus()[0].model`. */
  cpuModel?: string;
  /** `os.availableParallelism()`. */
  cores?: number;
  /** `os.totalmem()` in bytes. */
  totalMemory?: number;
}

/** Text rule: control characters become spaces, then trim and cut to `max`. An empty value is left out. */
export function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max).trim();
  return text.length ? text : undefined;
}

/** The OS version rules: Windows `major.minor.build`, Linux the kernel version without its suffix, macOS the ProductVersion. */
export function osVersion(source: Pick<DeviceSource, 'platform' | 'release' | 'macVersion'>): string | undefined {
  let version: string | undefined;
  if (source.platform === 'win32') version = /^[0-9]+(\.[0-9]+){0,2}/.exec(source.release)?.[0];
  else if (source.platform === 'linux') version = /^[0-9]+(\.[0-9]+){0,3}/.exec(source.release)?.[0];
  else if (source.platform === 'darwin') version = source.macVersion?.trim();
  return version !== undefined && OS_VERSION.test(version) ? version : undefined;
}

const CPU_ARCH: Record<string, NonNullable<SystemInfo['cpu_arch']>> = { x64: 'x64', ia32: 'x86', arm64: 'arm64', arm: 'arm' };

const integerIn = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : undefined;

/** The `context.system` object from the raw values. A value outside the collector's rules is left out. */
export function systemInfo(source: DeviceSource): SystemInfo {
  const system: SystemInfo = {
    os_version: osVersion(source),
    cpu: cleanText(source.cpuModel, 128),
    cpu_arch: CPU_ARCH[source.arch] ?? 'other',
    cpu_cores: integerIn(source.cores, 1, 1024),
    memory_mb: integerIn(typeof source.totalMemory === 'number' ? Math.floor(source.totalMemory / 1048576) : undefined, 1, 16777216),
  };
  for (const key of Object.keys(system) as (keyof SystemInfo)[]) if (system[key] === undefined) delete system[key];
  return system;
}

function macProductVersion(): string | undefined {
  try {
    const plist = readFileSync(MAC_SYSTEM_VERSION, 'utf8');
    return /<key>ProductVersion<\/key>\s*<string>([^<]*)<\/string>/.exec(plist)?.[1];
  } catch {
    return undefined;
  }
}

/** Read the raw values from this machine. Never throws. */
export function readDeviceSource(): DeviceSource {
  const safe = <T>(read: () => T): T | undefined => { try { return read(); } catch { return undefined; } };
  return {
    platform: process.platform,
    release: safe(() => os.release()) ?? '',
    macVersion: process.platform === 'darwin' ? macProductVersion() : undefined,
    arch: process.arch,
    cpuModel: safe(() => os.cpus()[0]?.model),
    cores: safe(() => os.availableParallelism()),
    totalMemory: safe(() => os.totalmem()),
  };
}

let reader: (() => SystemInfo) | undefined;

/**
 * Test hook: replace the system details of new clients, so request fixtures
 * do not depend on the test machine. Call it without an argument to read the
 * machine again. Not part of the public API.
 */
export function setSystemInfoReader(read?: () => SystemInfo): void {
  reader = read;
}

/** The system details for a new app mode client. Never throws. */
export function readSystemInfo(): SystemInfo {
  try {
    return reader ? { ...reader() } : systemInfo(readDeviceSource());
  } catch {
    return {};
  }
}

/**
 * The `screen` option as `context.screen`: width and height integers 1 to
 * 100000, dpi rounded to an integer 1 to 10000, refresh_rate rounded to two
 * decimals, 1 to 1000. Returns the clean object and the names of the fields
 * that were left out.
 */
export function cleanScreen(value: unknown): { screen?: ScreenInfo; dropped: string[] } {
  if (value === undefined || value === null) return { dropped: [] };
  if (typeof value !== 'object' || Array.isArray(value)) return { dropped: ['screen'] };
  const input = value as Record<string, unknown>;
  const screen: ScreenInfo = {};
  const dropped: string[] = [];
  const finite = (item: unknown): item is number => typeof item === 'number' && Number.isFinite(item);
  for (const key of Object.keys(input)) {
    const item = input[key];
    if (item === undefined) continue;
    let clean: number | undefined;
    if (key === 'width' || key === 'height') clean = integerIn(item, 1, 100000);
    else if (key === 'dpi') clean = finite(item) ? integerIn(Math.round(item), 1, 10000) : undefined;
    else if (key === 'refresh_rate') clean = finite(item) ? Math.round(item * 100) / 100 : undefined;
    if (key === 'refresh_rate' && clean !== undefined && (clean < 1 || clean > 1000)) clean = undefined;
    if (clean === undefined) { dropped.push(`screen.${key}`); continue; }
    screen[key as keyof ScreenInfo] = clean;
  }
  return { screen: Object.keys(screen).length ? screen : undefined, dropped };
}

/** The clock's offset from UTC in minutes (480 for UTC+8), as the web SDK sends it. Any value outside -720 to 840 is left out. */
export function utcOffset(now: Date = new Date()): { utc_offset?: number } {
  const minutes = 0 - now.getTimezoneOffset();
  return Number.isInteger(minutes) && minutes >= -720 && minutes <= 840 ? { utc_offset: minutes } : {};
}
