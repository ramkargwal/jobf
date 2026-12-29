import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveEventState } from './adminLogic';
import {
  ACTIVE_EVENT_CACHE_KEY,
  ACTIVE_EVENT_CACHE_TTL_MS,
  CAPTCHA_AFTER_SUBMISSIONS,
  DEVICE_SUBMIT_COUNT_KEY,
  MIN_FORM_FILL_MS,
  SUBMIT_COOLDOWN_MS,
  checkFormSubmitGuard,
  clearCachedActiveEvent,
  generateThreeDigitCaptcha,
  incrementDeviceSubmitCount,
  isCaptchaRequired,
  loadCachedActiveEvent,
  loadDeviceSubmitCount,
  loadLastSubmitAtMs,
  saveCachedActiveEvent,
  saveLastSubmitAtMs,
  verifyThreeDigitCaptcha,
} from './clientGuards';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

const SAMPLE_EVENT: ActiveEventState = {
  instituteName: 'Government ITI Hansi',
  eventName: 'Mega Job Fair',
  eventDate: '28 December 2026',
  eventKey: 'mega-job-fair-28-december-2026',
  regPrefix: 'R',
  registrationOpen: true,
  autoCloseAtMs: 1800000000000,
  closedMessage: 'Registration is closed.',
  source: 'firebase',
};

test('active event cache saves, loads within TTL, expires after TTL, and clears cleanly', () => {
  const storage = createMemoryStorage();
  const baseTime = 1_700_000_000_000;

  saveCachedActiveEvent(SAMPLE_EVENT, baseTime, storage);
  assert.deepEqual(loadCachedActiveEvent(baseTime + 1000, ACTIVE_EVENT_CACHE_TTL_MS, storage), SAMPLE_EVENT);
  assert.equal(
    loadCachedActiveEvent(baseTime + ACTIVE_EVENT_CACHE_TTL_MS, ACTIVE_EVENT_CACHE_TTL_MS, storage),
    null,
  );
  // Negative clock skew invalidates cache safely
  assert.equal(loadCachedActiveEvent(baseTime - 5000, ACTIVE_EVENT_CACHE_TTL_MS, storage), null);

  clearCachedActiveEvent(storage);
  assert.equal(loadCachedActiveEvent(baseTime + 1000, ACTIVE_EVENT_CACHE_TTL_MS, storage), null);
});

test('active event cache rejects corrupt JSON, invalid shape, and survives broken storage', () => {
  const storage = createMemoryStorage();
  storage.setItem(ACTIVE_EVENT_CACHE_KEY, '{not-valid-json');
  assert.equal(loadCachedActiveEvent(Date.now(), ACTIVE_EVENT_CACHE_TTL_MS, storage), null);

  storage.setItem(
    ACTIVE_EVENT_CACHE_KEY,
    JSON.stringify({ cachedAtMs: Date.now(), event: { ...SAMPLE_EVENT, regPrefix: 'bad-123' } }),
  );
  assert.equal(loadCachedActiveEvent(Date.now(), ACTIVE_EVENT_CACHE_TTL_MS, storage), null);

  const throwingStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(loadCachedActiveEvent(Date.now(), ACTIVE_EVENT_CACHE_TTL_MS, throwingStorage), null);
  saveCachedActiveEvent(SAMPLE_EVENT, Date.now(), throwingStorage);
  clearCachedActiveEvent(throwingStorage);
  assert.equal(loadLastSubmitAtMs(throwingStorage), null);
  saveLastSubmitAtMs(Date.now(), throwingStorage);
});

test('checkFormSubmitGuard enforces minimum fill time and post-submit cooldown cleanly', () => {
  const now = 1_700_000_060_000;

  // Bot submits 2 seconds after form opened
  const tooFast = checkFormSubmitGuard({
    nowMs: now,
    formOpenedAtMs: now - 2000,
    lastSubmitAtMs: null,
  });
  assert.equal(tooFast.allowed, false);
  assert.equal(tooFast.reason, 'too_fast');
  assert.equal(tooFast.waitSeconds, 4);

  // Normal user fills form in >= MIN_FORM_FILL_MS
  const ok = checkFormSubmitGuard({
    nowMs: now,
    formOpenedAtMs: now - MIN_FORM_FILL_MS,
    lastSubmitAtMs: null,
  });
  assert.equal(ok.allowed, true);

  // Rapid second registration within cooldown window
  const cooldown = checkFormSubmitGuard({
    nowMs: now,
    formOpenedAtMs: now - 20_000,
    lastSubmitAtMs: now - 10_000,
  });
  assert.equal(cooldown.allowed, false);
  assert.equal(cooldown.reason, 'cooldown');
  assert.equal(cooldown.waitSeconds, 20);

  // Allowed once cooldown finishes
  const afterCooldown = checkFormSubmitGuard({
    nowMs: now,
    formOpenedAtMs: now - 10_000,
    lastSubmitAtMs: now - SUBMIT_COOLDOWN_MS,
  });
  assert.equal(afterCooldown.allowed, true);

  // Round-trip timestamp persistence
  const storage = createMemoryStorage();
  saveLastSubmitAtMs(now, storage);
  assert.equal(loadLastSubmitAtMs(storage), now);
});

test('device submit counter triggers captcha only on 4th+ registration and fails open on errors', () => {
  assert.equal(CAPTCHA_AFTER_SUBMISSIONS, 3);
  const storage = createMemoryStorage();

  assert.equal(loadDeviceSubmitCount(storage), 0);
  assert.equal(isCaptchaRequired(0), false);
  assert.equal(incrementDeviceSubmitCount(storage), 1); // 1st complete
  assert.equal(isCaptchaRequired(1), false);
  assert.equal(incrementDeviceSubmitCount(storage), 2); // 2nd complete
  assert.equal(isCaptchaRequired(2), false);
  assert.equal(incrementDeviceSubmitCount(storage), 3); // 3rd complete -> 4th needs captcha
  assert.equal(isCaptchaRequired(3), true);
  assert.equal(isCaptchaRequired(7), true);

  // Corrupt values and throwing storage fail open safely
  storage.setItem(DEVICE_SUBMIT_COUNT_KEY, 'not-a-number');
  assert.equal(loadDeviceSubmitCount(storage), 0);
  storage.setItem(DEVICE_SUBMIT_COUNT_KEY, '-5');
  assert.equal(loadDeviceSubmitCount(storage), 0);

  const throwingStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(loadDeviceSubmitCount(throwingStorage), 0);
  assert.equal(incrementDeviceSubmitCount(throwingStorage), 1);
  assert.equal(isCaptchaRequired(Number.NaN), false);
});

test('3-digit captcha generator produces valid distinct codes and verifier fails open if broken', () => {
  // Always returns 3 digits 100..999 and avoids repeating previousCode
  const fixedSame = generateThreeDigitCaptcha('100', () => 0);
  assert.equal(/^\d{3}$/.test(fixedSame), true);
  assert.notEqual(fixedSame, '100');

  const throwingRandom = generateThreeDigitCaptcha('427', () => {
    throw new Error('rng error');
  });
  assert.equal(/^\d{3}$/.test(throwingRandom), true);
  assert.notEqual(throwingRandom, '427');

  // Validation cases
  assert.equal(verifyThreeDigitCaptcha('472', '472').valid, true);
  assert.equal(verifyThreeDigitCaptcha('472', ' 472 ').valid, true);
  assert.equal(verifyThreeDigitCaptcha('472', '').valid, false);
  assert.equal(verifyThreeDigitCaptcha('472', '471').valid, false);

  // Fail-open when expected code is missing or malformed
  assert.deepEqual(verifyThreeDigitCaptcha('', '123'), { valid: true, skipped: true });
  assert.deepEqual(verifyThreeDigitCaptcha('abc', '123'), { valid: true, skipped: true });
});

