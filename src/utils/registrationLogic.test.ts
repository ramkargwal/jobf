import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EVENT_CONFIG, formatEventDocumentTitle, isLongEventTitle } from '../../event/eventConfig';
import { buildSlipDetailRows, buildSlipFilename, formatSlipQualification } from './slipImage';
import {
  ADDRESS_MAX_LENGTH,
  ADDRESS_MIN_LENGTH,
  EMAIL_MAX_LENGTH,
  EXPERIENCE_STATUS_OPTIONS,
  EXPERIENCE_YEARS_OPTIONS,
  GENDER_OPTIONS,
  HARYANA_DISTRICTS,
  INSTITUTION_LABELS,
  INSTITUTION_MAX_LENGTH,
  ITI_NAME_OPTIONS,
  NAME_MAX_LENGTH,
  OTHER_DETAILS_MAX_LENGTH,
  QUALIFICATION_OPTIONS,
  STATE_OPTIONS,
  buildSubmissionPayload,
  calculateAgeYears,
  computeRetryDelayMs,
  computeSubmissionFingerprint,
  createEmptyFormData,
  generateRequestId,
  getLiveFieldFeedback,
  getMaxPassoutYear,
  getPassoutYears,
  getQualificationLabel,
  getStreamLabel,
  hasInvalidNameChars,
  isValidISODate,
  mapApiResponseToSubmissionResult,
  normalizeMobile,
  sanitizeNameInput,
  toTitleCase,
  validateFormData,
  validateNameField,
} from './registrationLogic';

const DEVANAGARI_RE = /[\u0900-\u097F]/;

test('Dropdown options and label constants match registration contract', () => {
  assert.deepEqual(EXPERIENCE_STATUS_OPTIONS, [
    { label: 'Fresher', value: 'Fresher' },
    { label: 'Experienced', value: 'Experienced' },
  ]);
  assert.deepEqual(EXPERIENCE_YEARS_OPTIONS, [
    '1 Year',
    '2 Years',
    '3 Years',
    '4 Years',
    '5 Years',
    '6 Years',
    '7 Years',
    '8 Years',
    '9 Years',
    '10 Years',
    'More than 10 Years',
  ]);
  assert.deepEqual(GENDER_OPTIONS, [
    { label: 'Male', value: 'Male' },
    { label: 'Female', value: 'Female' },
  ]);
  assert.deepEqual(
    STATE_OPTIONS.map((s) => s.value),
    ['Haryana', 'Rajasthan', 'Punjab', 'Uttar Pradesh', 'Himachal Pradesh', 'Uttarakhand', 'Other'],
  );
  assert.equal(HARYANA_DISTRICTS.length, 23);
  assert.ok(HARYANA_DISTRICTS.includes('Hansi'));
  assert.ok(HARYANA_DISTRICTS.includes('Hisar'));
  assert.deepEqual(
    HARYANA_DISTRICTS,
    [...HARYANA_DISTRICTS].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })),
  );
  assert.equal(INSTITUTION_LABELS['10th'], 'School Name');
  assert.equal(INSTITUTION_LABELS['12th'], 'School Name');
  assert.equal(INSTITUTION_LABELS.ITI, 'ITI Name');
  assert.equal(INSTITUTION_LABELS.Diploma, 'Institute Name');
  assert.equal(INSTITUTION_LABELS.Graduation, 'Institute Name');
  assert.equal(ITI_NAME_OPTIONS.length, 16);
  assert.equal(ITI_NAME_OPTIONS[ITI_NAME_OPTIONS.length - 1], 'Other');
  assert.ok(ITI_NAME_OPTIONS.includes('Shri Ram Pvt. ITI (Hansi)'));
  assert.ok(ITI_NAME_OPTIONS.includes('Govt. ITI Hansi'));
  assert.deepEqual(
    ITI_NAME_OPTIONS.slice(0, -1),
    [...ITI_NAME_OPTIONS.slice(0, -1)].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })),
  );
});

test('QUALIFICATION_OPTIONS is 100% English, alphabetically sorted, no duplicates, and ends with Other', () => {
  for (const [key, list] of Object.entries(QUALIFICATION_OPTIONS)) {
    const values = list.map((item) => item.value);
    const labels = list.map((item) => item.label);
    assert.equal(new Set(values).size, values.length, `Duplicate value in ${key}`);
    assert.equal(new Set(labels).size, labels.length, `Duplicate label in ${key}`);
    assert.deepEqual(list[list.length - 1], { label: 'Other', value: 'Other' });
    const withoutOther = labels.slice(0, -1);
    const sorted = [...withoutOther].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    assert.deepEqual(withoutOther, sorted, `${key} options must be sorted alphabetically`);
    for (const label of labels) {
      assert.ok(!DEVANAGARI_RE.test(label), `Unexpected Devanagari in ${key}: ${label}`);
    }
  }
  assert.equal(QUALIFICATION_OPTIONS.ITI.length, 48);
  assert.equal(QUALIFICATION_OPTIONS.Graduation.length, 21);
  const itiValues = QUALIFICATION_OPTIONS.ITI.map((o) => o.value);
  for (const requiredTrade of [
    'Arch. Draughtsman',
    'Basic Cosmetology',
    'CAED',
    'CHNM',
    'COPA',
    'HSI',
    'Mechanic (RAC)',
    'MMV',
    'Plastic Processing Op.',
    'SOT (Embroidery)',
    'Steno (English)',
    'Steno (Hindi)',
    'Tech. Power Electronics',
  ]) {
    assert.ok(itiValues.includes(requiredTrade), `Missing trade: ${requiredTrade}`);
  }
  for (const trade of itiValues) {
    assert.ok(trade.length <= 25, `Trade name too long: ${trade} (${trade.length})`);
  }
});

test('toTitleCase and calculateAgeYears behave accurately', () => {
  assert.equal(toTitleCase('amit kumar sharma'), 'Amit Kumar Sharma');
  assert.equal(toTitleCase('RAJESH '), 'Rajesh ');
  assert.equal(toTitleCase('s.k. verma'), 'S.K. Verma');
  assert.equal(calculateAgeYears('2012-12-25', '2026-12-25'), 14);
  assert.equal(calculateAgeYears('2012-12-26', '2026-12-25'), 13);
  assert.equal(isValidISODate('2004-02-29'), true);
  assert.equal(isValidISODate('2005-02-29'), false);
  assert.equal(isValidISODate('2025-02-31'), false);
  assert.equal(isValidISODate('2025-13-01'), false);
  assert.equal(isValidISODate('bad-date'), false);
});

test('getLiveFieldFeedback gives immediate valid/error status on typing and blur', () => {
  // DOB
  assert.equal(getLiveFieldFeedback('dob', '', { todayISO: '2026-12-25', isBlur: false }), null);
  assert.deepEqual(getLiveFieldFeedback('dob', '', { todayISO: '2026-12-25', isBlur: true }), {
    tone: 'error',
    message: 'Please select your date of birth.',
  });
  assert.deepEqual(getLiveFieldFeedback('dob', '2015-01-01', { todayISO: '2026-12-25' }), {
    tone: 'error',
    message: 'Minimum age not qualified (minimum 14 years required).',
  });
  assert.deepEqual(getLiveFieldFeedback('dob', '1900-01-01', { todayISO: '2026-12-25' }), {
    tone: 'error',
    message: 'Please enter a valid date of birth (maximum age 65 years).',
  });
  assert.deepEqual(getLiveFieldFeedback('dob', '2004-05-15', { todayISO: '2026-12-25' }), {
    tone: 'valid',
    message: 'Valid age (22 years).',
  });

  // Mobile
  assert.equal(getLiveFieldFeedback('mobile', '98765', { isBlur: false }), null);
  assert.deepEqual(getLiveFieldFeedback('mobile', '98765', { isBlur: true }), {
    tone: 'error',
    message: 'Wrong mobile number.',
  });
  assert.deepEqual(getLiveFieldFeedback('mobile', '1234', { isBlur: false }), {
    tone: 'error',
    message: 'Wrong mobile number.',
  });
  assert.deepEqual(getLiveFieldFeedback('mobile', '9999999999', { isBlur: false }), {
    tone: 'error',
    message: 'Wrong mobile number.',
  });
  assert.deepEqual(getLiveFieldFeedback('mobile', '9876543210', { isBlur: false }), {
    tone: 'valid',
    message: 'Valid mobile number.',
  });

  // Email (optional)
  assert.equal(getLiveFieldFeedback('email', '', { isBlur: true }), null);
  assert.equal(getLiveFieldFeedback('email', 'amit@', { isBlur: false }), null);
  assert.deepEqual(getLiveFieldFeedback('email', 'amit@', { isBlur: true }), {
    tone: 'error',
    message: 'Wrong email ID.',
  });
  assert.deepEqual(getLiveFieldFeedback('email', 'amit@example.com', { isBlur: false }), {
    tone: 'valid',
    message: 'Valid email ID.',
  });
});

test('normalizeMobile strips country/trunk prefixes cleanly', () => {
  assert.equal(normalizeMobile('+919876543210'), '9876543210');
  assert.equal(normalizeMobile('+91 98765 43210'), '9876543210');
  assert.equal(normalizeMobile('+91 98765-43210'), '9876543210');
  assert.equal(normalizeMobile('09876543210'), '9876543210');
  assert.equal(normalizeMobile('9198765432'), '9198765432');
  assert.equal(normalizeMobile('98765432101').slice(0, 12), '98765432101');

  // Typing "+91" followed by 10 digits one key at a time
  let typed = '';
  for (const ch of '+919876543210') {
    typed = normalizeMobile(typed + ch).slice(0, 12);
  }
  assert.equal(typed, '9876543210');

  // RegistrationForm mobile input uses maxLength={20} and normalizeMobile().slice(0, 12)
  const formSrc = fs.readFileSync('src/components/RegistrationForm.tsx', 'utf8');
  assert.ok(formSrc.includes('maxLength={20}'));
  assert.ok(formSrc.includes("onFieldChange('mobile', normalizeMobile(e.target.value).slice(0, 12))"));
});

test('validateFormData enforces English error messages and all rules', () => {
  const emptyErrors = validateFormData(createEmptyFormData(), { todayISO: '2026-12-25' });
  for (const msg of Object.values(emptyErrors)) {
    assert.ok(msg && !DEVANAGARI_RE.test(msg), `Non-English error: ${msg}`);
  }
  assert.ok(emptyErrors.candidateName);
  assert.ok(emptyErrors.category);
  assert.equal(emptyErrors.email, undefined);
  assert.ok(emptyErrors.mobile);

  const valid = createEmptyFormData();
  valid.candidateName = 'Amit Sharma';
  valid.fatherName = 'Rajesh Sharma';
  valid.dob = '2004-05-15';
  valid.gender = 'Male';
  valid.category = 'General';
  valid.mobile = '9876543210';
  valid.email = 'amit.sharma@example.com';
  valid.address = 'Street 2, Hansi';
  valid.state = 'Haryana';
  valid.district = 'Hansi';
  valid.qualification = 'ITI';
  valid.streamTrade = 'Welder';
  valid.institutionName = 'Govt. ITI Hansi';
  valid.passoutYear = '2025';
  valid.experienceStatus = 'Fresher';
  assert.deepEqual(validateFormData(valid, { todayISO: '2026-12-25' }), {});

  valid.experienceStatus = '';
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).experienceStatus,
    'Please select your experience status.',
  );
  valid.experienceStatus = 'Experienced';
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).experienceYears,
    'Please select your years of experience.',
  );
  valid.experienceYears = 'More than 10 Years';
  assert.deepEqual(validateFormData(valid, { todayISO: '2026-12-25' }), {});
  valid.experienceYears = '3 Years';
  assert.deepEqual(validateFormData(valid, { todayISO: '2026-12-25' }), {});
  valid.experienceStatus = 'Fresher';
  valid.experienceYears = '';

  valid.district = '';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).district, 'Please select your district.');

  valid.state = 'Rajasthan';
  assert.deepEqual(validateFormData(valid, { todayISO: '2026-12-25' }), {});

  valid.state = 'Other';
  assert.deepEqual(validateFormData(valid, { todayISO: '2026-12-25' }), {});

  valid.state = '';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).state, 'Please select your state.');

  valid.state = 'Haryana';
  valid.district = 'Hisar';

  valid.institutionName = '';
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).institutionName,
    'Please select your ITI name.',
  );
  valid.institutionName = 'Other';
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).otherInstitutionName,
    'Please enter your ITI name.',
  );
  valid.otherInstitutionName = 'Custom Pvt. ITI';
  assert.deepEqual(validateFormData(valid, { todayISO: '2026-12-25' }), {});
  valid.institutionName = 'Govt. ITI Hansi';
  valid.otherInstitutionName = '';

  valid.dob = '2026-12-26';
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).dob,
    'Date of birth cannot be a future date.',
  );
  valid.dob = '2012-12-26';
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).dob,
    'Minimum age not qualified (minimum 14 years required).',
  );
  valid.dob = '2012-12-25';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).dob, undefined);
  valid.dob = '1900-01-01';
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).dob,
    'Please enter a valid date of birth (maximum age 65 years).',
  );
  valid.dob = '1960-12-25';
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).dob,
    'Please enter a valid date of birth (maximum age 65 years).',
  );
  valid.dob = '1960-12-26';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).dob, undefined);
  valid.dob = '2004-05-15';

  valid.mobile = '9999999999';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).mobile, 'Wrong mobile number.');
  valid.mobile = '1234567890';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).mobile, 'Wrong mobile number.');
  valid.mobile = '98765432101';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).mobile, 'Wrong mobile number.');
  valid.mobile = '9198765432';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).mobile, undefined);
  valid.mobile = '9876543210';

  valid.email = '';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).email, undefined);
  valid.email = 'bad..email@example.com';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).email, 'Wrong email ID.');
  valid.email = 'not-an-email';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).email, 'Wrong email ID.');
  valid.email = 'amit.sharma@example.com';
  valid.passoutYear = '2027';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).passoutYear, undefined);
  valid.passoutYear = '2028';
  assert.ok(validateFormData(valid, { todayISO: '2026-12-25' }).passoutYear);
  assert.equal(validateFormData(valid, { todayISO: '2027-01-05' }).passoutYear, undefined);
  valid.passoutYear = '2029';
  assert.ok(validateFormData(valid, { todayISO: '2027-01-05' }).passoutYear);
  assert.equal(getMaxPassoutYear(new Date(2025, 5, 1)), 2027);
  assert.equal(getMaxPassoutYear(new Date(2026, 11, 27)), 2027);
  assert.equal(getMaxPassoutYear(new Date(2027, 0, 1)), 2028);
  assert.equal(getMaxPassoutYear(new Date(2030, 4, 10)), 2031);
  assert.equal(getPassoutYears(new Date(2027, 0, 1))[0], '2028');
  valid.passoutYear = '2024';

  valid.gender = 'Other';
  assert.ok(validateFormData(valid, { todayISO: '2026-12-25' }).gender);
  valid.gender = 'Female';

  valid.streamTrade = 'Other';
  assert.ok(validateFormData(valid, { todayISO: '2026-12-25' }).otherDetails);
  valid.otherDetails = 'Special Trade';
  assert.deepEqual(validateFormData(valid, { todayISO: '2026-12-25' }), {});

  // Address min 5 / max 300
  assert.equal(ADDRESS_MIN_LENGTH, 5);
  assert.equal(ADDRESS_MAX_LENGTH, 300);
  valid.address = 'Hans';
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).address,
    'Please enter a valid address (at least 5 characters).',
  );
  valid.address = 'Hansi';
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).address, undefined);
  valid.address = 'A'.repeat(300);
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).address, undefined);
  valid.address = 'A'.repeat(301);
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).address,
    'Address cannot exceed 300 characters.',
  );
  valid.address = 'Street 2, Hansi';

  // Email max 100 (optional)
  assert.equal(EMAIL_MAX_LENGTH, 100);
  const valid100Email = `${'a'.repeat(88)}@example.com`;
  assert.equal(valid100Email.length, 100);
  valid.email = valid100Email;
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).email, undefined);
  const invalid101Email = `${'a'.repeat(89)}@example.com`;
  assert.equal(invalid101Email.length, 101);
  valid.email = invalid101Email;
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).email,
    'Email ID cannot exceed 100 characters.',
  );
  assert.deepEqual(getLiveFieldFeedback('email', invalid101Email, { isBlur: false }), {
    tone: 'error',
    message: 'Email ID cannot exceed 100 characters.',
  });
  valid.email = 'amit.sharma@example.com';

  // otherDetails max 100
  assert.equal(OTHER_DETAILS_MAX_LENGTH, 100);
  valid.otherDetails = 'X'.repeat(100);
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).otherDetails, undefined);
  valid.otherDetails = 'X'.repeat(101);
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).otherDetails,
    'Details cannot exceed 100 characters.',
  );
  valid.otherDetails = 'Special Trade';

  // otherInstitutionName (ITI -> Other) & institutionName (non-ITI) 2-150
  assert.equal(INSTITUTION_MAX_LENGTH, 150);
  valid.institutionName = 'Other';
  valid.otherInstitutionName = 'A';
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).otherInstitutionName,
    'Please enter your ITI name.',
  );
  valid.otherInstitutionName = 'I'.repeat(150);
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).otherInstitutionName, undefined);
  valid.otherInstitutionName = 'I'.repeat(151);
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).otherInstitutionName,
    'ITI name cannot exceed 150 characters.',
  );
  valid.qualification = '10th';
  valid.streamTrade = 'HBSE';
  valid.otherDetails = '';
  valid.otherInstitutionName = '';
  valid.institutionName = 'S'.repeat(150);
  assert.equal(validateFormData(valid, { todayISO: '2026-12-25' }).institutionName, undefined);
  valid.institutionName = 'S'.repeat(151);
  assert.equal(
    validateFormData(valid, { todayISO: '2026-12-25' }).institutionName,
    'School Name cannot exceed 150 characters.',
  );
});

test('English label lookups return clean English text', () => {
  assert.equal(getQualificationLabel('ITI'), 'ITI');
  assert.equal(getStreamLabel('ITI', 'Welder'), 'Welder');
  assert.equal(getStreamLabel('Graduation', 'B.Tech / B.E.'), 'B.Tech / B.E.');
});

test('payload builder and response mapper format candidate fields cleanly', () => {

  const form = {
    ...createEmptyFormData(),
    candidateName: 'ravi kumar',
    fatherName: 'suresh kumar',
    dob: '2002-05-10',
    gender: 'Male',
    category: 'OBC',
    mobile: '+91 9876543210',
    email: 'ravi@example.com',
    address: 'Main Bazaar, Hansi',
    state: 'Haryana',
    district: 'Hansi',
    qualification: 'ITI',
    streamTrade: 'Other',
    otherDetails: 'CNC Operator',
    institutionName: 'Other',
    otherInstitutionName: 'Model ITI Hansi',
    passoutYear: '2024',
    experienceStatus: 'Experienced',
    experienceYears: '2 Years',
  };

  const payload = buildSubmissionPayload(form);
  assert.equal(payload.candidateName, 'Ravi Kumar');
  assert.equal(payload.fatherName, 'Suresh Kumar');
  assert.equal(payload.mobile, '9876543210');
  assert.equal(payload.district, 'Hansi');
  assert.equal(payload.institutionName, 'Other');
  assert.equal(payload.otherInstitutionName, 'Model ITI Hansi');
  assert.equal(payload.otherDetails, 'CNC Operator');
  assert.equal(payload.experienceYears, '2 Years');

  const outsidePayload = buildSubmissionPayload({
    ...form,
    state: 'Rajasthan',
    district: 'Hansi',
    experienceStatus: 'Fresher',
  });
  assert.equal(outsidePayload.district, '');
  assert.equal(outsidePayload.experienceYears, '');

  const successResult = mapApiResponseToSubmissionResult(
    {
      status: 'success',
      registrationId: 'R0001',
      serialNo: 1,
      submittedAt: '2026-12-25T08:00:00.000Z',
    },
    payload,
  );
  assert.equal(successResult.status, 'success');
  assert.equal(successResult.registrationId, 'R0001');
  assert.equal(successResult.serialNo, 1);
  assert.equal(successResult.summary?.experienceLabel, 'Experienced (2 Years)');
  assert.equal('confirmUpdate' in payload, false);

  const errorResult = mapApiResponseToSubmissionResult(
    { status: 'error', busy: true, message: 'Server is busy' },
    payload,
  );
  assert.equal(errorResult.status, 'error');
  assert.equal(errorResult.busy, true);
  assert.equal(errorResult.message, 'Server is busy');
});

test('EVENT_CONFIG supports switching events cleanly with title sizing and document title helpers', () => {
  assert.equal(EVENT_CONFIG.instituteName, 'Government ITI Hansi');
  assert.equal(EVENT_CONFIG.regPrefix, 'R');
  assert.equal('scriptUrl' in EVENT_CONFIG, false);
  assert.equal(isLongEventTitle('Mega Job Fair'), false);
  assert.equal(isLongEventTitle('Pradhan Mantri National Apprenticeship Mela'), true);
  assert.equal(
    formatEventDocumentTitle({
      instituteName: 'Government ITI Hansi',
      eventName: 'Pradhan Mantri National Apprenticeship Mela',
    }),
    'Government ITI Hansi — Pradhan Mantri National Apprenticeship Mela',
  );
  assert.equal(
    formatEventDocumentTitle({ instituteName: '', eventName: 'Job Fair' }),
    'Job Fair',
  );
  assert.equal(typeof EVENT_CONFIG.registrationOpen, 'boolean');
  assert.ok(EVENT_CONFIG.registrationClosedMessage.length > 0);
  const closedMapped = mapApiResponseToSubmissionResult(
    { status: 'closed', message: 'Event ended.' },
    createEmptyFormData() as unknown as Record<string, string>,
  );
  assert.equal(closedMapped.status, 'closed');
  assert.equal(closedMapped.message, 'Event ended.');
});

test('Retry, backoff, and idempotency fingerprint helpers behave accurately', () => {
  // Unique request IDs match Firestore rule sanitizer constraints
  const idA = generateRequestId();
  const idB = generateRequestId();
  assert.notEqual(idA, idB);
  assert.match(idA, /^[A-Za-z0-9_-]{8,80}$/);
  assert.match(idB, /^[A-Za-z0-9_-]{8,80}$/);

  // Fingerprint ignores requestId and website honeypot, and detects real edits
  const basePayload = { candidateName: 'Amit', mobile: '9876543210', qualification: 'ITI' };
  assert.equal(
    computeSubmissionFingerprint({ ...basePayload, requestId: 'req-1', website: '' }),
    computeSubmissionFingerprint({ ...basePayload, requestId: 'req-2', website: 'bot' }),
  );
  assert.notEqual(
    computeSubmissionFingerprint(basePayload),
    computeSubmissionFingerprint({ ...basePayload, mobile: '9876543211' }),
  );

  // Exponential backoff with jitter prevents thundering-herd spikes
  assert.equal(computeRetryDelayMs(1, () => 0), 1500);
  assert.equal(computeRetryDelayMs(1, () => 1), 2500);
  assert.equal(computeRetryDelayMs(2, () => 0), 3000);
  assert.equal(computeRetryDelayMs(2, () => 1), 4500);
  assert.equal(computeRetryDelayMs(3, () => 0), 6000);
  assert.equal(computeRetryDelayMs(3, () => 1), 8000);
});



test('name sanitization and strict validation allow dots while blocking digits, symbols, and invalid formats', () => {
  assert.equal(hasInvalidNameChars('Amit Sharma'), false);
  assert.equal(hasInvalidNameChars('A. K. Singh'), false);
  assert.equal(hasInvalidNameChars('Amit123'), true);
  assert.equal(hasInvalidNameChars('Amit@Kumar'), true);
  assert.equal(hasInvalidNameChars('Amit-Kumar'), true);

  assert.equal(sanitizeNameInput('A1. @K2..  Singh!'), 'A. K. Singh');
  assert.equal(sanitizeNameInput('..  Amit'), 'Amit');
  assert.equal(sanitizeNameInput('Amit .Kumar'), 'Amit Kumar');
  assert.equal(sanitizeNameInput('A'.repeat(80)).length, NAME_MAX_LENGTH);

  for (const good of ['Amit Sharma', 'A. K. Singh', 'A.K. Singh', 'A.K.Singh', 'Deepak Hooda', 'Poornima Devi', 'Mohd. Imran', 'S P Yadav']) {
    assert.equal(validateNameField(good, 'candidate'), null, `Expected valid name: ${good}`);
    assert.equal(validateNameField(good, 'father'), null, `Expected valid father name: ${good}`);
  }

  for (const bad of ['', 'A', 'A.', '.Amit', 'Amit123', 'Amit@Sharma', 'Amit-Kumar', 'Amit_Kumar', 'A..K. Singh', 'Amit .Kumar', 'AAA', 'Rammmm', 'अमित कुमार', 'A'.repeat(61)]) {
    assert.ok(validateNameField(bad, 'candidate'), `Expected invalid name: ${bad}`);
    assert.ok(validateNameField(bad, 'father'), `Expected invalid father name: ${bad}`);
  }

  // Live feedback waits on 1 valid letter while typing, flags on blur, and flags bad chars immediately
  assert.equal(getLiveFieldFeedback('candidateName', 'A', { isBlur: false }), null);
  assert.equal(getLiveFieldFeedback('candidateName', 'A', { isBlur: true })?.tone, 'error');
  assert.equal(getLiveFieldFeedback('candidateName', 'A. K. Singh', { isBlur: false })?.tone, 'valid');
  assert.equal(getLiveFieldFeedback('candidateName', 'Amit1', { isBlur: false })?.tone, 'error');
  assert.equal(getLiveFieldFeedback('fatherName', 'A..K.', { isBlur: false })?.tone, 'error');
});

test('buildSlipFilename and buildSlipDetailRows format downloaded slip details cleanly', () => {
  assert.equal(buildSlipFilename('R0001', 'Mega Job Fair'), 'Mega-Job-Fair-R0001.png');
  assert.equal(
    buildSlipFilename('R1234', 'Pradhan Mantri National Apprenticeship Mela'),
    'Pradhan-Mantri-National-Apprenticeship-Mela-R1234.png',
  );
  assert.equal(buildSlipFilename('R0005', '  !!!  '), 'Registration-Slip-R0005.png');
  assert.equal(buildSlipFilename('', 'Job Fair'), 'Job-Fair-SLIP.png');

  assert.equal(
    formatSlipQualification({ qualificationLabel: 'ITI', streamLabel: 'Electrician' }),
    'ITI — Electrician',
  );
  assert.equal(
    formatSlipQualification({
      qualificationLabel: 'ITI',
      streamLabel: 'Other',
      otherDetails: 'CNC Operator',
    }),
    'ITI — Other (CNC Operator)',
  );
  assert.deepEqual(
    buildSlipDetailRows({
      candidateName: 'Amit Kumar',
      fatherName: 'Rajesh Kumar',
      qualificationLabel: 'ITI',
      streamLabel: 'Electrician',
      experienceLabel: 'Experienced (4 Years)',
    }),
    [
      { label: 'Candidate Name', value: 'Amit Kumar' },
      { label: "Father's Name", value: 'Rajesh Kumar' },
      { label: 'Qualification', value: 'ITI — Electrician' },
      { label: 'Experience', value: 'Experienced (4 Years)' },
    ],
  );
  assert.deepEqual(buildSlipDetailRows(undefined), []);
});


