import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEventKey,
  buildFirestoreRegistrationFields,
  extractFirestoreErrorCode,
  formatRegistrationId,
  formatSubmittedAtIST,
  isQuotaExceededError,
  isRetryableFirestoreError,
  normalizeRegPrefix,
} from './firebaseRegistrationLogic';
import { createEmptyFormData, buildSubmissionPayload } from '../utils/registrationLogic';

test('buildEventKey generates rules-safe deterministic IDs matching ^[a-zA-Z0-9_-]+$', () => {
  const key = buildEventKey('Mega Job Fair', '28 December 2026');
  assert.equal(key, 'mega-job-fair-28-december-2026');
  assert.match(key, /^[a-zA-Z0-9_-]{1,128}$/);

  const longKey = buildEventKey('A'.repeat(100), '28 December 2026 '.repeat(5));
  assert.equal(longKey.length <= 128, true);
  assert.match(longKey, /^[a-zA-Z0-9_-]{1,128}$/);

  assert.equal(buildEventKey('!!!', '   '), 'default-event');
});

test('normalizeRegPrefix and formatRegistrationId produce R0001..R10000 format', () => {
  assert.equal(normalizeRegPrefix('R'), 'R');
  assert.equal(normalizeRegPrefix('hns-1'), 'HNS');
  assert.equal(normalizeRegPrefix(''), 'R');
  assert.equal(normalizeRegPrefix('ABCDEFGH'), 'ABCDEF');

  assert.equal(formatRegistrationId(1, 'R'), 'R0001');
  assert.equal(formatRegistrationId(42, 'R'), 'R0042');
  assert.equal(formatRegistrationId(9999, 'R'), 'R9999');
  assert.equal(formatRegistrationId(10000, 'R'), 'R10000');
  assert.equal(formatRegistrationId(7, 'HNS'), 'HNS0007');
});

test('buildFirestoreRegistrationFields resolves ITI Other and enforces exact blueprint fields', () => {
  const form = {
    ...createEmptyFormData(),
    candidateName: 'amit kumar',
    fatherName: 'rajesh kumar',
    dob: '2004-05-15',
    gender: 'Male',
    category: 'General',
    mobile: '+91 9876543210',
    email: 'amit@example.com',
    address: 'Main Bazaar, Hansi',
    state: 'Haryana',
    district: 'Hansi',
    qualification: 'ITI',
    streamTrade: 'Other',
    otherDetails: 'CNC Operator',
    institutionName: 'Other',
    otherInstitutionName: 'Model Pvt. ITI Hansi',
    passoutYear: '2025',
    experienceStatus: 'Experienced',
    experienceYears: '2 Years',
  };

  const payload = buildSubmissionPayload(form);
  const fields = buildFirestoreRegistrationFields({
    payload,
    eventKey: 'mega-job-fair-28-december-2026',
    requestId: 'req-test-12345678',
    serialNo: 12,
    regPrefix: 'R',
  });

  assert.equal(fields.serialNo, 12);
  assert.equal(fields.registrationId, 'R0012');
  assert.equal(fields.candidateName, 'Amit Kumar');
  assert.equal(fields.fatherName, 'Rajesh Kumar');
  assert.equal(fields.mobile, '9876543210');
  assert.equal(fields.district, 'Hansi');
  assert.equal(fields.otherDetails, 'CNC Operator');
  assert.equal(fields.institutionName, 'Model Pvt. ITI Hansi');
  assert.equal(fields.experienceYears, '2 Years');
  assert.equal('website' in fields, false);
  assert.equal('otherInstitutionName' in fields, false);
  assert.equal(Object.keys(fields).length, 21);

  const nonHaryanaFresher = buildFirestoreRegistrationFields({
    payload: {
      ...payload,
      state: 'Rajasthan',
      district: 'Hansi',
      streamTrade: 'Electrician',
      otherDetails: 'Should be cleared',
      experienceStatus: 'Fresher',
      experienceYears: '2 Years',
      institutionName: 'Govt. ITI Hansi',
    },
    eventKey: 'mega-job-fair-28-december-2026',
    requestId: 'req-test-87654321',
    serialNo: 13,
  });
  assert.equal(nonHaryanaFresher.district, '');
  assert.equal(nonHaryanaFresher.otherDetails, '');
  assert.equal(nonHaryanaFresher.experienceYears, '');
  assert.equal(nonHaryanaFresher.institutionName, 'Govt. ITI Hansi');
});

test('formatSubmittedAtIST converts UTC to IST accurately', () => {
  // 2026-12-28 04:30:00 UTC === 2026-12-28 10:00:00 IST
  assert.equal(formatSubmittedAtIST(new Date('2026-12-28T04:30:00.000Z')), '2026-12-28 10:00:00');
  // 2026-12-28 19:00:00 UTC === 2026-12-29 00:30:00 IST
  assert.equal(formatSubmittedAtIST(new Date('2026-12-28T19:00:00.000Z')), '2026-12-29 00:30:00');
});

test('Firestore error classifiers distinguish retryable, quota, and permanent errors', () => {
  assert.equal(isRetryableFirestoreError({ code: 'aborted', message: 'Transaction aborted' }), true);
  assert.equal(isRetryableFirestoreError({ code: 'unavailable', message: 'Service unavailable' }), true);
  assert.equal(isRetryableFirestoreError(new Error('deadline-exceeded: Firestore request timed out')), true);
  assert.equal(isRetryableFirestoreError({ code: 'permission-denied', message: 'Denied' }), false);
  assert.equal(isRetryableFirestoreError({ code: 'resource-exhausted', message: 'Quota exceeded.' }), false);

  assert.equal(isQuotaExceededError({ code: 'resource-exhausted', message: 'Quota exceeded.' }), true);
  assert.equal(isQuotaExceededError(new Error('Free daily write units Quota exceeded')), true);
  assert.equal(isQuotaExceededError({ code: 'unavailable', message: 'Offline' }), false);

  assert.equal(extractFirestoreErrorCode({ code: 'permission-denied' }), 'permission-denied');
  assert.equal(extractFirestoreErrorCode(new Error('Missing or insufficient permissions.')), 'permission-denied');
});
