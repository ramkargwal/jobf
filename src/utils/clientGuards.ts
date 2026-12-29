import type { ActiveEventState } from './adminLogic';

// =====================================================================
// Zero-Quota Client Guards (src/utils/clientGuards.ts)
// 1. Short-TTL localStorage cache for settings/activeEvent (saves reads
//    during page refreshes and repeat visits without any extra writes).
// 2. Minimum form fill time + post-submit cooldown (slows down simple
//    bots and rapid spam submits purely in the browser).
// =====================================================================

export const ACTIVE_EVENT_CACHE_KEY = 'jobfair_active_event_cache_v1';
export const ACTIVE_EVENT_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes

export const SUBMIT_COOLDOWN_KEY = 'jobfair_last_submit_at_v1';
export const MIN_FORM_FILL_MS = 6 * 1000; // 6 seconds minimum to fill 15 fields
export const SUBMIT_COOLDOWN_MS = 30 * 1000; // 30 seconds cooldown after a successful submit

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

interface CachedActiveEventPayload {
  cachedAtMs: number;
  event: ActiveEventState;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in private/restricted browsers.
  }
  return null;
}

function isValidCachedEvent(value: unknown): value is ActiveEventState {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const autoCloseValid =
    v.autoCloseAtMs === null ||
    (typeof v.autoCloseAtMs === 'number' && Number.isFinite(v.autoCloseAtMs) && v.autoCloseAtMs > 0);
  return (
    typeof v.instituteName === 'string' &&
    v.instituteName.trim().length > 0 &&
    typeof v.eventName === 'string' &&
    v.eventName.trim().length > 0 &&
    typeof v.eventDate === 'string' &&
    v.eventDate.trim().length > 0 &&
    typeof v.eventKey === 'string' &&
    v.eventKey.trim().length > 0 &&
    typeof v.regPrefix === 'string' &&
    /^[A-Z]{1,6}$/.test(v.regPrefix) &&
    typeof v.registrationOpen === 'boolean' &&
    autoCloseValid &&
    typeof v.closedMessage === 'string' &&
    v.closedMessage.trim().length > 0 &&
    (v.source === 'firebase' || v.source === 'default')
  );
}

export function loadCachedActiveEvent(
  nowMs: number = Date.now(),
  ttlMs: number = ACTIVE_EVENT_CACHE_TTL_MS,
  storage: StorageLike | null = getDefaultStorage(),
): ActiveEventState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ACTIVE_EVENT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedActiveEventPayload>;
    if (
      typeof parsed.cachedAtMs !== 'number' ||
      !Number.isFinite(parsed.cachedAtMs) ||
      parsed.cachedAtMs <= 0
    ) {
      return null;
    }
    const ageMs = nowMs - parsed.cachedAtMs;
    if (ageMs < 0 || ageMs >= ttlMs) {
      return null;
    }
    if (!isValidCachedEvent(parsed.event)) {
      return null;
    }
    return parsed.event;
  } catch {
    return null;
  }
}

export function saveCachedActiveEvent(
  event: ActiveEventState,
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    const payload: CachedActiveEventPayload = {
      cachedAtMs: nowMs,
      event,
    };
    storage.setItem(ACTIVE_EVENT_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota/private-mode storage failures.
  }
}

export function clearCachedActiveEvent(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(ACTIVE_EVENT_CACHE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function loadLastSubmitAtMs(
  storage: StorageLike | null = getDefaultStorage(),
): number | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SUBMIT_COOLDOWN_KEY);
    if (!raw) return null;
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return null;
    return num;
  } catch {
    return null;
  }
}

export function saveLastSubmitAtMs(
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(SUBMIT_COOLDOWN_KEY, String(nowMs));
  } catch {
    // Ignore storage failures.
  }
}

export interface SubmitGuardCheckInput {
  nowMs: number;
  formOpenedAtMs: number;
  lastSubmitAtMs: number | null;
  minFillMs?: number;
  cooldownMs?: number;
}

export interface SubmitGuardCheckResult {
  allowed: boolean;
  reason?: 'cooldown' | 'too_fast';
  waitSeconds?: number;
  message?: string;
}

export function checkFormSubmitGuard(input: SubmitGuardCheckInput): SubmitGuardCheckResult {
  const minFillMs = input.minFillMs ?? MIN_FORM_FILL_MS;
  const cooldownMs = input.cooldownMs ?? SUBMIT_COOLDOWN_MS;

  if (
    typeof input.lastSubmitAtMs === 'number' &&
    Number.isFinite(input.lastSubmitAtMs) &&
    input.lastSubmitAtMs > 0
  ) {
    const elapsedSinceLast = input.nowMs - input.lastSubmitAtMs;
    if (elapsedSinceLast >= 0 && elapsedSinceLast < cooldownMs) {
      const waitSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedSinceLast) / 1000));
      return {
        allowed: false,
        reason: 'cooldown',
        waitSeconds,
        message: `Please wait ${waitSeconds} second${waitSeconds === 1 ? '' : 's'} before submitting another registration.`,
      };
    }
  }

  const fillElapsed = input.nowMs - input.formOpenedAtMs;
  if (fillElapsed >= 0 && fillElapsed < minFillMs) {
    const waitSeconds = Math.max(1, Math.ceil((minFillMs - fillElapsed) / 1000));
    return {
      allowed: false,
      reason: 'too_fast',
      waitSeconds,
      message: `Please review your details and wait ${waitSeconds} second${waitSeconds === 1 ? '' : 's'} before submitting.`,
    };
  }

  return { allowed: true };
}

// =====================================================================
// 3. Fail-Open 4th+ Device Captcha (Simple 3-Digit Number)
//    - 1st, 2nd, and 3rd registrations from a device: NO captcha.
//    - 4th registration and onwards (count >= 3): simple 3-digit code.
//    - Fail-open: storage errors or malformed state never block submit.
// =====================================================================

export const DEVICE_SUBMIT_COUNT_KEY = 'jobfair_device_submit_count_v1';
export const CAPTCHA_AFTER_SUBMISSIONS = 3;

export function loadDeviceSubmitCount(
  storage: StorageLike | null = getDefaultStorage(),
): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(DEVICE_SUBMIT_COUNT_KEY);
    if (!raw) return 0;
    const count = Number.parseInt(raw, 10);
    if (!Number.isFinite(count) || count < 0) return 0;
    return count;
  } catch {
    return 0;
  }
}

export function incrementDeviceSubmitCount(
  storage: StorageLike | null = getDefaultStorage(),
): number {
  const nextCount = loadDeviceSubmitCount(storage) + 1;
  if (storage) {
    try {
      storage.setItem(DEVICE_SUBMIT_COUNT_KEY, String(nextCount));
    } catch {
      // Ignore storage errors so registration never stops.
    }
  }
  return nextCount;
}

export function isCaptchaRequired(
  deviceSubmitCount: number,
  threshold: number = CAPTCHA_AFTER_SUBMISSIONS,
): boolean {
  if (typeof deviceSubmitCount !== 'number' || !Number.isFinite(deviceSubmitCount)) {
    return false;
  }
  return deviceSubmitCount >= threshold;
}

export function generateThreeDigitCaptcha(
  previousCode: string = '',
  randomFn: () => number = Math.random,
): string {
  try {
    let candidate = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      const raw = randomFn();
      const safeRaw = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999) : 0.427;
      const num = 100 + Math.floor(safeRaw * 900);
      candidate = String(num);
      if (candidate !== previousCode) {
        return candidate;
      }
    }
    const prevNum = Number.parseInt(previousCode, 10);
    if (Number.isFinite(prevNum) && prevNum >= 100 && prevNum <= 999) {
      return String(prevNum === 999 ? 100 : prevNum + 1);
    }
    return candidate || '427';
  } catch {
    // Fail-safe: return a valid 3-digit code differing from previousCode.
    return previousCode === '427' ? '583' : '427';
  }
}

export interface CaptchaCheckResult {
  valid: boolean;
  skipped?: boolean;
  message?: string;
}

export function verifyThreeDigitCaptcha(
  expectedCode: string,
  userInput: string,
): CaptchaCheckResult {
  try {
    const cleanExpected = String(expectedCode || '').trim();
    if (!/^\d{3}$/.test(cleanExpected)) {
      // Fail-open if captcha state is unexpectedly missing or corrupted.
      return { valid: true, skipped: true };
    }
    const cleanInput = String(userInput || '').trim();
    if (!cleanInput) {
      return {
        valid: false,
        message: 'Please enter the 3-digit code shown above.',
      };
    }
    if (cleanInput !== cleanExpected) {
      return {
        valid: false,
        message: 'Wrong code. A new 3-digit code is shown — please enter it.',
      };
    }
    return { valid: true };
  } catch {
    // Fail-open so unexpected errors never block a candidate.
    return { valid: true, skipped: true };
  }
}
