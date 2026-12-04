// Type definitions for the Manalens Node SDK.

/** `server`: a backend with the secret key. `app`: the Electron main process or a process on the player's machine, with the publishable key. */
export type Mode = 'server' | 'app';

/** A property or trait value the collector accepts. Strings up to 1024 characters; numbers must be finite. An object has at most 50 keys of 1 to 100 characters and at most 8 KB of JSON. */
export type PropertyValue = string | number | boolean | null;
export type Properties = Record<string, PropertyValue>;

// Keep these lists equal to the collector's (the contract test checks it).
export const APP_PLATFORMS = ['windows', 'macos', 'linux', 'web', 'android', 'ios', 'ps5', 'xbox_series', 'xbox_one', 'switch', 'switch2', 'other'] as const;
export const APP_STOREFRONTS = ['steam', 'itch', 'epic', 'gog', 'app_store', 'play', 'psn', 'xbox', 'nintendo', 'other'] as const;
export const APP_ENGINES = ['godot', 'unity', 'unreal', 'other'] as const;
/** `context.app.device`: a device the user agent cannot show (P-2882). Reports show it as Device; `platform` stays the OS. */
export const APP_DEVICES = ['steam_deck'] as const;
export const DEVICES = ['desktop', 'mobile', 'tablet', 'steam_deck'] as const;
export const OSES = ['windows', 'macos', 'ios', 'android', 'linux', 'other'] as const;
export const BROWSERS = ['chrome', 'safari', 'firefox', 'edge', 'opera', 'other'] as const;
/** `context.system.cpu_arch` values. */
export const CPU_ARCHITECTURES = ['x64', 'x86', 'arm64', 'arm', 'other'] as const;
/** `context.system.graphics_api` values. */
export const GRAPHICS_APIS = ['d3d11', 'd3d12', 'vulkan', 'metal', 'opengl', 'opengles', 'webgl', 'webgl2', 'webgpu', 'other'] as const;

/** `context.app`: the build that sent the event. */
export interface AppInfo {
  platform: (typeof APP_PLATFORMS)[number];
  storefront?: (typeof APP_STOREFRONTS)[number];
  /** Printable label, up to 32 characters, for example `1.4.0-beta.2`. */
  app_version?: string;
  /** Printable label, up to 64 characters, for example `571`. */
  build?: string;
  engine?: (typeof APP_ENGINES)[number];
  /** `steam_deck` on a Steam Deck. In app mode the SDK sets it when the environment variable `SteamDeck` is `1`. */
  device?: (typeof APP_DEVICES)[number];
  /**
   * The Steam App ID of this build (P-2905), for example `"480"`: 1 to 10
   * digits. A whole number also works (480 is sent as `"480"`). A bad value
   * is dropped with one warning; the event and the other app fields are kept.
   */
  store_app_id?: string | number;
  /** The engine version, 1 to 32 characters of letters, digits, . _ + - and space, for example `33.2.1`. */
  engine_version?: string;
}

/**
 * `context.screen` in app mode: the primary screen. Node.js cannot read it;
 * an Electron app can pass the values of `screen.getPrimaryDisplay()`.
 */
export interface ScreenInfo {
  /** Width in pixels, an integer 1 to 100000. */
  width?: number;
  /** Height in pixels, an integer 1 to 100000. */
  height?: number;
  /** The screen DPI, 1 to 10000 (rounded to an integer). */
  dpi?: number;
  /** The refresh rate in Hz, 1 to 1000 (rounded to two decimals). */
  refresh_rate?: number;
}

/** `context.system` in app mode: read once by the SDK (sdks/SPEC.md "Device details"). */
export interface SystemInfo {
  /** The numeric OS version: Windows `10.0.22631`, macOS `14.5`, Linux `6.5.0`. */
  os_version?: string;
  /** The CPU model name, 1 to 128 characters. */
  cpu?: string;
  cpu_arch?: (typeof CPU_ARCHITECTURES)[number];
  /** Logical processors, 1 to 1024. */
  cpu_cores?: number;
  /** Physical memory in MB (1 MB = 1048576 bytes), 1 to 16777216. */
  memory_mb?: number;
  gpu?: string;
  gpu_driver?: string;
  vram_mb?: number;
  graphics_api?: (typeof GRAPHICS_APIS)[number];
  device_model?: string;
}

/**
 * Per-call context for server mode. Send the player's IP and user agent from
 * the incoming request: the collector uses them for country and device and
 * never stores the IP.
 */
export interface ServerContext {
  ip?: string;
  userAgent?: string;
  /** ISO 3166-1 alpha-2 code, for example `SG`. */
  country?: string;
  locale?: string;
  device?: (typeof DEVICES)[number];
  os?: (typeof OSES)[number];
  browser?: (typeof BROWSERS)[number];
  page?: { path?: string; title?: string; url?: string };
  /** Overrides the `app` option for this event. */
  app?: AppInfo;
}

/** Per-call context for app mode. */
export interface AppContext {
  locale?: string;
  /** Overrides the `app` option for this event. */
  app?: AppInfo;
}

interface BaseCall {
  userId?: string;
  /** UUID. App mode uses the `anonymousId` option when this is not set. */
  anonymousId?: string;
  sessionId?: string;
  /** When the event happened. Default: now. */
  timestamp?: Date | string;
  /** UUID. The SDK makes one when this is not set. */
  messageId?: string;
  context?: ServerContext | AppContext;
}

export interface TrackCall extends BaseCall {
  /** Event name, 1 to 128 characters. */
  event: string;
  properties?: Properties;
}

export interface IdentifyCall extends BaseCall {
  /** Required: your user ID, 1 to 255 characters. */
  userId: string;
  traits?: Properties;
}

/**
 * A `traits` event (P-2814): traits of a player with or without a user ID.
 * Without `userId`, they belong to the anonymous ID (one game install or
 * browser). Server mode needs `userId` or `anonymousId`.
 */
export interface TraitsCall extends BaseCall {
  /** Required: 1 to 50 keys. A `null` value clears a trait. */
  traits: Properties;
}

/** link(): a Steam ticket from `GetAuthTicketForWebApi("manalens")` (P-2815). */
export interface LinkCall {
  provider: 'steam';
  /** The ticket bytes as hex (Buffer or Uint8Array also work): 32 to 4096 hex characters, an even number. */
  ticket: string | Uint8Array;
  /** The anonymous ID of the game install that made the ticket. Required in server mode; app mode uses its own by default. */
  anonymousId?: string;
  /** Server mode only: your user ID, 1 to 255 characters. App mode never sends it (the API ignores it with the publishable key). */
  userId?: string;
}

/**
 * The result of link(). `linked` is true when Steam accepted the ticket.
 * `status` is the HTTP status (0 when the request failed). `code` is the API
 * error code, such as `STEAM_TICKET_INVALID`, or `NETWORK_ERROR` or `SHUT_DOWN`.
 */
export interface LinkResult {
  linked: boolean;
  status: number;
  code?: string;
}

export type Logger = (message: string) => void;

export interface AnalyticsOptions {
  /** Collector URL without `/v0/events`, for example `https://collect.example.com`. */
  endpoint: string;
  /**
   * API URL for link(). Default: the endpoint with an `events.` host changed
   * to `api.` (`https://events.manalens.dev` gives `https://api.manalens.dev`).
   * Any other endpoint is used as it is.
   */
  apiEndpoint?: string;
  /** Default `server`. */
  mode?: Mode;
  /** App info for every event. Required in app mode, optional in server mode. */
  app?: AppInfo;
  /** App mode: the player's persistent anonymous ID (UUID). Default: a new UUID for this process. */
  anonymousId?: string;
  /** App mode: the session ID. Default: a new UUID, renewed after 30 minutes without events. */
  sessionId?: string;
  /** App mode: `context.locale` on every event. */
  locale?: string;
  /**
   * App mode: the primary screen, sent as `context.screen` on every event.
   * Node.js cannot read it. In Electron, pass the values of
   * `screen.getPrimaryDisplay()`. A value outside the rules is dropped with
   * one warning; the other values are kept.
   */
  screen?: ScreenInfo;
  /** Send when the queue has this many events. Default 20, at most 100 (server) or 50 (app). */
  flushAt?: number;
  /** Send at least this often, in ms. Default 10000, from 1000 to 300000. */
  flushInterval?: number;
  /** Send when the queued JSON is larger than this many bytes. Default 500000. */
  maxQueueSize?: number;
  /** Drop new events when this many are waiting. Default 10000. */
  maxQueueLength?: number;
  /** Retries after the first attempt (network errors, 408, 429, 5xx). Default 3. A 413 is not counted: the batch is halved and sent again. */
  retryCount?: number;
  /** First retry delay in ms, doubled on each retry, with jitter. Default 1000. */
  retryDelay?: number;
  /** Request timeout in ms. Default 10000. */
  timeout?: number;
  /** Log dropped events and failed requests. Default false. */
  debug?: boolean;
  /** Where debug messages go. Default console.warn. */
  logger?: Logger;
  /** For tests or a custom HTTP client. Default globalThis.fetch. */
  fetch?: typeof fetch;
}

/** The event envelope sent to `POST /v0/events`. */
export interface WireEvent {
  type: 'track' | 'identify' | 'traits';
  channel: 'server' | 'app';
  message_id: string;
  original_timestamp: string;
  event?: string;
  version?: string;
  properties?: Properties;
  traits?: Properties;
  user_id?: string;
  anonymous_id?: string;
  session_id?: string;
  context?: Record<string, unknown>;
}
