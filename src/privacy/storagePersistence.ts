import { logSafeError } from './safeLogger';

export const STORAGE_REMINDER_DISMISSED_KEY = 'raquo:storage_reminder_dismissed:v1';
export type PersistenceStatus = 'granted' | 'denied' | 'unsupported' | 'native_sandbox';

export interface RuntimeEnvironment {
  isStandalone: boolean; isIos: boolean; isSafari: boolean;
  isNonStandaloneSafari: boolean; isCapacitorNative: boolean; isLocalSecureOrigin: boolean;
}
export interface StoragePersistenceReport { status: PersistenceStatus; env: RuntimeEnvironment; needsReminder: boolean }
export interface KeyValueReadWrite { getItem(key: string): string | null; setItem(key: string, value: string): void }
export interface StorageManagerLike { persisted?: () => Promise<boolean>; persist?: () => Promise<boolean> }
export interface RuntimeProbe {
  userAgent?: string; platform?: string; maxTouchPoints?: number;
  navigatorStandalone?: boolean; displayModeStandalone?: boolean;
  protocol?: string; hostname?: string; capacitorNative?: boolean; storageManager?: StorageManagerLike | null;
}

export function isAllowedLocalRuntimeOrigin(protocol: string, hostname: string): boolean {
  return protocol === 'https:' || protocol === 'capacitor:'
    || (protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'));
}

export function detectRuntimeEnvironment(probe: RuntimeProbe = {}): RuntimeEnvironment {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const loc = typeof location !== 'undefined' ? location : undefined;
  const ua = probe.userAgent ?? nav?.userAgent ?? '';
  const platform = probe.platform ?? nav?.platform ?? '';
  const maxTouchPoints = probe.maxTouchPoints ?? nav?.maxTouchPoints ?? 0;
  const protocol = probe.protocol ?? loc?.protocol ?? 'https:';
  const hostname = probe.hostname ?? loc?.hostname ?? 'localhost';
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  const isCapacitorNative = probe.capacitorNative ?? (Boolean(cap?.isNativePlatform?.()) || protocol === 'capacitor:');
  const navStandalone = probe.navigatorStandalone ?? Boolean((nav as { standalone?: boolean } | undefined)?.standalone);
  const mediaStandalone = probe.displayModeStandalone ?? Boolean(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches,
  );
  const isStandalone = isCapacitorNative || navStandalone || mediaStandalone;
  const isIos = /iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/Chrome|CriOS|Chromium|Edg|EdgiOS|FxiOS|Firefox|OPiOS|OPR|Android/i.test(ua);
  return {
    isStandalone, isIos, isSafari, isCapacitorNative,
    isNonStandaloneSafari: !isStandalone && !isCapacitorNative && isSafari,
    isLocalSecureOrigin: isAllowedLocalRuntimeOrigin(protocol, hostname),
  };
}

export async function requestPersistentStorage(probe: RuntimeProbe = {}): Promise<StoragePersistenceReport> {
  const env = detectRuntimeEnvironment(probe);
  if (env.isCapacitorNative) return { status: 'native_sandbox', env, needsReminder: false };
  const manager = probe.storageManager !== undefined
    ? probe.storageManager
    : (typeof navigator !== 'undefined' ? (navigator.storage as StorageManagerLike | undefined) ?? null : null);
  let status: PersistenceStatus = 'unsupported';
  if (manager && typeof manager.persist === 'function') {
    try {
      const already = typeof manager.persisted === 'function' ? await manager.persisted() : false;
      status = already || (await manager.persist()) ? 'granted' : 'denied';
    } catch (err: unknown) {
      logSafeError(err, 'pwa', 'STORAGE_PERSIST_FAILED');
      status = 'denied';
    }
  }
  return { status, env, needsReminder: env.isNonStandaloneSafari || status === 'denied' };
}

export function shouldShowStorageReminder(input: {
  onboardingCompleted: boolean; firstFocusDone: boolean; report: StoragePersistenceReport | null; dismissed: boolean;
}): boolean {
  return Boolean(input.onboardingCompleted && input.firstFocusDone && input.report?.needsReminder && !input.dismissed);
}

function resolveStorage(storage?: KeyValueReadWrite | null): KeyValueReadWrite | null {
  if (storage !== undefined) return storage;
  try { return typeof globalThis !== 'undefined' && 'localStorage' in globalThis ? globalThis.localStorage : null; } catch { return null; }
}

export function isStorageReminderDismissed(storage?: KeyValueReadWrite | null): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try { return store.getItem(STORAGE_REMINDER_DISMISSED_KEY) === '1'; } catch { return false; }
}

export function dismissStorageReminder(storage?: KeyValueReadWrite | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try { store.setItem(STORAGE_REMINDER_DISMISSED_KEY, '1'); } catch { /* ignore restricted storage */ }
}

export function getAddToHomeScreenSteps(env: Pick<RuntimeEnvironment, 'isIos' | 'isSafari'>): readonly string[] {
  if (env.isIos) {
    return ['Tap the Share button in Safari.', 'Scroll down and choose "Add to Home Screen".', 'Open Raquo from your Home Screen icon to bypass Safari 7-day tab cleanup.'];
  }
  if (env.isSafari) {
    return ['Choose File > Add to Dock in Safari (or Share > Add to Home Screen on iPhone/iPad).', 'Open Raquo from the installed icon to keep local IndexedDB storage durable.'];
  }
  return ['Open your browser menu and choose "Install app" or "Add to Home Screen".', 'Open Raquo from the installed icon for standalone offline storage.'];
}

export function describeStorageStatus(report: StoragePersistenceReport | null): string {
  if (!report) return 'Checking local storage persistence...';
  if (report.status === 'native_sandbox') return 'Running inside the sandboxed iOS app container with local offline storage.';
  if (report.env.isNonStandaloneSafari) return 'Regular Safari tab detected. Add Raquo to your Home Screen or export a JSON backup to protect against 7-day tab cleanup.';
  if (report.status === 'granted') return 'Persistent browser storage is active on this device.';
  if (report.status === 'denied') return 'Browser storage is best-effort on this tab. Adding Raquo to your Home Screen or keeping a JSON backup protects local data.';
  return 'This browser does not report persistent storage status. Periodic JSON backups keep your local data portable.';
}
