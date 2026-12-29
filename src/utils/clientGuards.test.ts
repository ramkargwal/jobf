import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveEventState } from './adminLogic';
import {
  ACTIVE_EVENT_CACHE_KEY,
  ACTIVE_EVENT_CACHE_TTL_MS,
  MIN_FORM_FILL_MS,
  SUBMIT_COOLDOWN_MS,
  checkFormSubmitGuard,
  clearCachedActiveEvent,
  loadCachedActiveEvent,
  loadLastSubmitAtMs,
  saveCachedActiveEvent,
  saveLastSubmitAtMs,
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
