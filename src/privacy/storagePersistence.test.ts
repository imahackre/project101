import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { eraseAllLocalData } from './eraseAllData';
import { diagnosticLogger } from './safeLogger';
import {
  STORAGE_REMINDER_DISMISSED_KEY, describeStorageStatus, detectRuntimeEnvironment,
  dismissStorageReminder, getAddToHomeScreenSteps, isAllowedLocalRuntimeOrigin,
  isStorageReminderDismissed, requestPersistentStorage, shouldShowStorageReminder,
} from './storagePersistence';

const IOS_SAFARI_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const CHROME_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function createMemoryStorage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, clear: () => { data.clear(); } };
}

describe('storage persistence and runtime detection (SEC-01 T-01.2)', () => {
  beforeEach(() => { diagnosticLogger.clear(); });

  it('Scenario 1: grants persistence with no reminder for standalone iOS Home Screen PWA and detects iPadOS', async () => {
    const report = await requestPersistentStorage({
      userAgent: IOS_SAFARI_UA, navigatorStandalone: true, displayModeStandalone: false, protocol: 'https:', hostname: 'raquo.pages.dev',
      storageManager: { persisted: async () => false, persist: async () => true },
    });
    expect(report).toMatchObject({ status: 'granted', needsReminder: false });
    expect(report.env).toMatchObject({ isStandalone: true, isNonStandaloneSafari: false });
    expect(shouldShowStorageReminder({ onboardingCompleted: true, firstFocusDone: true, report, dismissed: false })).toBe(false);
    const ipad = detectRuntimeEnvironment({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 });
    expect(ipad).toMatchObject({ isIos: true, isNonStandaloneSafari: true });
  });

  it('Scenario 2: shows calm dismissible reminder after first focus block in regular Safari tab when persist returns false', async () => {
    const store = createMemoryStorage();
    const report = await requestPersistentStorage({
      userAgent: IOS_SAFARI_UA, navigatorStandalone: false, displayModeStandalone: false,
      storageManager: { persisted: async () => false, persist: async () => false },
    });
    expect(report).toMatchObject({ status: 'denied', needsReminder: true });
    expect(report.env.isNonStandaloneSafari).toBe(true);
    expect(shouldShowStorageReminder({ onboardingCompleted: false, firstFocusDone: false, report, dismissed: false })).toBe(false);
    expect(shouldShowStorageReminder({ onboardingCompleted: true, firstFocusDone: false, report, dismissed: false })).toBe(false);
    expect(shouldShowStorageReminder({ onboardingCompleted: true, firstFocusDone: true, report, dismissed: false })).toBe(true);
    dismissStorageReminder(store);
    expect(isStorageReminderDismissed(store)).toBe(true);
    expect(shouldShowStorageReminder({ onboardingCompleted: true, firstFocusDone: true, report, dismissed: isStorageReminderDismissed(store) })).toBe(false);
    expect(getAddToHomeScreenSteps(report.env).join(' ')).toContain('Add to Home Screen');
  });

  it('treats Capacitor iOS native container as sandboxed without calling persist and validates local origins', async () => {
    let called = false;
    const report = await requestPersistentStorage({
      userAgent: IOS_SAFARI_UA, protocol: 'capacitor:', hostname: 'localhost', capacitorNative: true,
      storageManager: { persist: async () => { called = true; return false; } },
    });
    expect(called).toBe(false);
    expect(report).toMatchObject({ status: 'native_sandbox', needsReminder: false });
    expect(report.env).toMatchObject({ isCapacitorNative: true, isLocalSecureOrigin: true });
    expect(describeStorageStatus(report)).toContain('sandboxed iOS app container');
    expect([isAllowedLocalRuntimeOrigin('https:', 'raquo.app'), isAllowedLocalRuntimeOrigin('capacitor:', 'localhost'), isAllowedLocalRuntimeOrigin('http:', 'localhost'), isAllowedLocalRuntimeOrigin('http:', 'example.com')]).toEqual([true, true, true, false]);
  });

  it('handles non-Safari persist outcomes, scrubs persist errors without PII, and clears dismissal on Erase All Data', async () => {
    const denied = await requestPersistentStorage({ userAgent: CHROME_UA, storageManager: { persist: async () => false } });
    expect(denied).toMatchObject({ status: 'denied', needsReminder: true });
    const granted = await requestPersistentStorage({ userAgent: CHROME_UA, storageManager: { persisted: async () => true, persist: async () => false } });
    expect(granted).toMatchObject({ status: 'granted', needsReminder: false });
    const unsupported = await requestPersistentStorage({ userAgent: CHROME_UA, storageManager: null });
    expect(unsupported).toMatchObject({ status: 'unsupported', needsReminder: false });

    const errored = await requestPersistentStorage({ userAgent: CHROME_UA, storageManager: { persist: async () => { throw new Error('Counseling session note'); } } });
    expect(errored.status).toBe('denied');
    const serialized = JSON.stringify(diagnosticLogger.getEntries());
    expect(serialized).toContain('STORAGE_PERSIST_FAILED');
    expect(serialized).not.toContain('Counseling session note');

    const store = createMemoryStorage();
    dismissStorageReminder(store);
    expect(store.getItem(STORAGE_REMINDER_DISMISSED_KEY)).toBe('1');
    await eraseAllLocalData({ confirmedBothSteps: true, database: { close: () => {}, delete: () => Dexie.Promise.resolve() }, localStorage: store, sessionStorage: null, caches: null });
    expect(isStorageReminderDismissed(store)).toBe(false);
  });
});
