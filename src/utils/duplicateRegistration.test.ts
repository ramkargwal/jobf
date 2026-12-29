import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVED_REGISTRATIONS_STORAGE_KEY,
  SavedRegistrationRecord,
  findLocalDuplicateRegistration,
  findMatchingRegistration,
  isMatchingRegistration,
  loadSavedRegistrations,
  normalizeMatchText,
  saveRegistrationToLocalStorage,
  upsertSavedRegistrationRecord,
} from './duplicateRegistration';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function createBrokenStorage(): Storage {
  return {
    length: 0,
    clear() {
      throw new Error('Storage disabled');
    },
    getItem() {
      throw new Error('SecurityError');
    },
    key() {
      return null;
    },
    removeItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
}

const SAMPLE_RECORD: SavedRegistrationRecord = {
  eventName: 'Mega Job Fair',
  eventDate: '28 December 2026',
  candidateName: 'Amit Sharma',
  mobile: '9876543210',
  registrationId: 'R0001',
  summary: {
    candidateName: 'Amit Sharma',
    fatherName: 'Rajesh Sharma',
    qualificationLabel: 'ITI',
    streamLabel: 'Electrician',
    otherDetails: '',
    experienceLabel: 'Fresher',
  },
};

test('normalizeMatchText ignores letter case and extra whitespace', () => {
  assert.equal(normalizeMatchText('  AMIT   SHARMA  '), 'amit sharma');
  assert.equal(normalizeMatchText('Mega   Job\tFair'), 'mega job fair');
});

test('isMatchingRegistration requires all four fields to match (case/space insensitive)', () => {
  // Scenario 1: Same event, same date, same name (different case & spaces), same mobile -> MATCH
  assert.equal(
    isMatchingRegistration(SAMPLE_RECORD, {
      eventName: '  mega   job fair ',
      eventDate: '28 december   2026',
      candidateName: 'AMIT   sharma',
      mobile: '+91 98765-43210',
    }),
    true,
  );

  // Scenario 2a: Different event name, same name & mobile -> NO MATCH
  assert.equal(
    isMatchingRegistration(SAMPLE_RECORD, {
      eventName: 'Spring Job Fair',
      eventDate: '28 December 2026',
      candidateName: 'Amit Sharma',
      mobile: '9876543210',
    }),
    false,
  );

  // Scenario 2b: Same event name, different event date, same name & mobile -> NO MATCH
  assert.equal(
    isMatchingRegistration(SAMPLE_RECORD, {
      eventName: 'Mega Job Fair',
      eventDate: '15 January 2027',
      candidateName: 'Amit Sharma',
      mobile: '9876543210',
    }),
    false,
  );

  // Scenario 3: Same event & date, same mobile, different name -> NO MATCH
  assert.equal(
    isMatchingRegistration(SAMPLE_RECORD, {
      eventName: 'Mega Job Fair',
      eventDate: '28 December 2026',
      candidateName: 'Rohit Sharma',
      mobile: '9876543210',
    }),
    false,
  );

  // Different mobile -> NO MATCH
  assert.equal(
    isMatchingRegistration(SAMPLE_RECORD, {
      eventName: 'Mega Job Fair',
      eventDate: '28 December 2026',
      candidateName: 'Amit Sharma',
      mobile: '9876543211',
    }),
    false,
  );
});

test('localStorage save, lookup, update-on-resubmit, and shared-phone coexistence work cleanly', () => {
  const storage = createMemoryStorage();

  // Save Amit
  saveRegistrationToLocalStorage(SAMPLE_RECORD, storage);
  // Save Rohit on the same mobile number (family/shared phone)
  const rohitRecord: SavedRegistrationRecord = {
    ...SAMPLE_RECORD,
    candidateName: 'Rohit Sharma',
    registrationId: 'R0002',
  };
  saveRegistrationToLocalStorage(rohitRecord, storage);

  // Amit still matches R0001
  assert.equal(
    findLocalDuplicateRegistration(
      {
        eventName: 'Mega Job Fair',
        eventDate: '28 December 2026',
        candidateName: 'amit  sharma',
        mobile: '9876543210',
      },
      storage,
    )?.registrationId,
    'R0001',
  );

  // Rohit still matches R0002
  assert.equal(
    findLocalDuplicateRegistration(
      {
        eventName: 'Mega Job Fair',
        eventDate: '28 December 2026',
        candidateName: 'Rohit Sharma',
        mobile: '9876543210',
      },
      storage,
    )?.registrationId,
    'R0002',
  );

  // New event date does not match either
  assert.equal(
    findLocalDuplicateRegistration(
      {
        eventName: 'Mega Job Fair',
        eventDate: '29 December 2026',
        candidateName: 'Amit Sharma',
        mobile: '9876543210',
      },
      storage,
    ),
    null,
  );

  // Re-submitting Amit after correction replaces R0001 with R0003 while keeping Rohit (R0002)
  saveRegistrationToLocalStorage(
    { ...SAMPLE_RECORD, candidateName: 'AMIT  SHARMA', registrationId: 'R0003' },
    storage,
  );
  const all = loadSavedRegistrations(storage);
  assert.equal(all.length, 2);
  assert.equal(
    findMatchingRegistration(all, {
      eventName: 'Mega Job Fair',
      eventDate: '28 December 2026',
      candidateName: 'Amit Sharma',
      mobile: '9876543210',
    })?.registrationId,
    'R0003',
  );
  assert.equal(
    findMatchingRegistration(all, {
      eventName: 'Mega Job Fair',
      eventDate: '28 December 2026',
      candidateName: 'Rohit Sharma',
      mobile: '9876543210',
    })?.registrationId,
    'R0002',
  );
});

test('upsertSavedRegistrationRecord respects maxEntries bound', () => {
  let list: SavedRegistrationRecord[] = [];
  for (let i = 1; i <= 25; i++) {
    list = upsertSavedRegistrationRecord(
      list,
      { ...SAMPLE_RECORD, candidateName: `Candidate ${i}`, registrationId: `R${i}` },
      20,
    );
  }
  assert.equal(list.length, 20);
  assert.equal(list[0].registrationId, 'R25');
  assert.equal(list[19].registrationId, 'R6');
});

test('broken localStorage and corrupt JSON never throw or block registration', () => {
  const broken = createBrokenStorage();
  assert.doesNotThrow(() => saveRegistrationToLocalStorage(SAMPLE_RECORD, broken));
  assert.equal(
    findLocalDuplicateRegistration(
      {
        eventName: 'Mega Job Fair',
        eventDate: '28 December 2026',
        candidateName: 'Amit Sharma',
        mobile: '9876543210',
      },
      broken,
    ),
    null,
  );

  const corrupt = createMemoryStorage();
  corrupt.setItem(SAVED_REGISTRATIONS_STORAGE_KEY, '{not-valid-json');
  assert.deepEqual(loadSavedRegistrations(corrupt), []);
  assert.equal(
    findLocalDuplicateRegistration(
      {
        eventName: 'Mega Job Fair',
        eventDate: '28 December 2026',
        candidateName: 'Amit Sharma',
        mobile: '9876543210',
      },
      corrupt,
    ),
    null,
  );
});
