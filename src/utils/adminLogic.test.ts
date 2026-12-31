import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_TAP_WINDOW_MS,
  buildCsvFilename,
  buildDefaultActiveEvent,
  buildRegistrationsCsv,
  epochMsToISTInputValue,
  escapeCsvCell,
  formatEventStatusCaption,
  formatISTDisplay,
  formatRemainingTime,
  isActiveEventCurrentlyOpen,
  mapAdminAuthErrorMessage,
  mergeEventsForDropdown,
  registerAdminTap,
  validateAdminSettingsInput,
} from './adminLogic';

test('registerAdminTap triggers on 5 consecutive taps within window and resets after timeout', () => {
  let state = { count: 0, lastTapAtMs: 0 };
  let triggered = false;
  for (let i = 1; i <= 4; i++) {
    const res = registerAdminTap(state, 1000 + i * 300);
    state = res.nextState;
    triggered = res.triggered;
    assert.equal(triggered, false);
  }
  const fifth = registerAdminTap(state, 2400);
  assert.equal(fifth.triggered, true);
  assert.equal(fifth.nextState.count, 0);

  // Slow tap resets counter back to 1
  const start = registerAdminTap({ count: 3, lastTapAtMs: 1000 }, 1000 + ADMIN_TAP_WINDOW_MS + 50);
  assert.equal(start.triggered, false);
  assert.equal(start.nextState.count, 1);
});

test('epochMsToISTInputValue and formatISTDisplay convert UTC timestamps accurately to IST', () => {
  // 2026-12-31 18:00 IST == 2026-12-31 12:30 UTC
  const utcMs = Date.UTC(2026, 11, 31, 12, 30, 0, 0);
  assert.equal(epochMsToISTInputValue(utcMs), '2026-12-31T18:00');
  assert.equal(formatISTDisplay(utcMs), '31 Dec 2026, 6:00 PM IST');
  assert.equal(epochMsToISTInputValue(null), '');
  assert.equal(formatISTDisplay(null), 'Not set');
});

test('formatRemainingTime, formatEventStatusCaption, and isActiveEventCurrentlyOpen handle open, expired, closed, and null states', () => {
  const closeMs = Date.UTC(2026, 11, 31, 12, 30, 0, 0);
  const openBeforeMs = closeMs - (2 * 24 * 60 + 3 * 60 + 15) * 60000;
  assert.equal(formatRemainingTime(openBeforeMs, closeMs), '2d 3h 15m left');
  assert.equal(formatRemainingTime(closeMs + 1000, closeMs), 'Closed (timer expired)');
  assert.equal(formatRemainingTime(closeMs, null), 'No auto-close timer');

  assert.equal(
    formatEventStatusCaption({ registrationOpen: false, autoCloseAtMs: closeMs }, openBeforeMs),
    'Closed manually',
  );
  assert.equal(
    formatEventStatusCaption({ registrationOpen: false, autoCloseAtMs: null }, openBeforeMs),
    'Closed manually',
  );
  assert.equal(
    formatEventStatusCaption({ registrationOpen: true, autoCloseAtMs: closeMs }, openBeforeMs),
    '2d 3h 15m left',
  );
  assert.equal(
    formatEventStatusCaption({ registrationOpen: true, autoCloseAtMs: closeMs }, closeMs + 1000),
    'Closed (timer expired)',
  );

  assert.equal(isActiveEventCurrentlyOpen({ registrationOpen: true, autoCloseAtMs: closeMs }, closeMs - 1000), true);
  assert.equal(isActiveEventCurrentlyOpen({ registrationOpen: true, autoCloseAtMs: closeMs }, closeMs), false);
  assert.equal(isActiveEventCurrentlyOpen({ registrationOpen: false, autoCloseAtMs: closeMs }, closeMs - 1000), false);
});

test('validateAdminSettingsInput validates required fields, prefix, and IST date-time', () => {
  const invalid = validateAdminSettingsInput({
    instituteName: '',
    eventName: '',
    eventDate: '',
    regPrefix: '123',
    registrationOpen: true,
    autoCloseInputIST: '2026-02-31T18:00',
    closedMessage: '',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.instituteName);
  assert.ok(invalid.errors.eventName);
  assert.ok(invalid.errors.eventDate);
  assert.ok(invalid.errors.regPrefix);
  assert.ok(invalid.errors.autoCloseInputIST);
  assert.ok(invalid.errors.closedMessage);

  const valid = validateAdminSettingsInput({
    instituteName: 'Government ITI Hansi',
    eventName: 'Spring Job Fair',
    eventDate: '15 January 2027',
    regPrefix: 'hns',
    registrationOpen: true,
    autoCloseInputIST: '2027-01-15T18:00',
    closedMessage: 'Registration closed.',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized?.regPrefix, 'HNS');
  assert.equal(valid.normalized?.eventKey, 'spring-job-fair-15-january-2027');
  assert.equal(valid.normalized?.autoCloseAtMs, Date.UTC(2027, 0, 15, 12, 30, 0, 0));
});

test('escapeCsvCell and buildRegistrationsCsv prevent formula injection and prepend UTF-8 BOM', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+919876543210'), "'+919876543210");
  assert.equal(escapeCsvCell('Hisar, Haryana'), '"Hisar, Haryana"');
  assert.equal(escapeCsvCell('Say "Hello"'), '"Say ""Hello"""');

  const csv = buildRegistrationsCsv(
    [
      {
        requestId: 'req-12345678',
        eventKey: 'mega-job-fair-28-december-2026',
        eventName: 'Mega Job Fair',
        eventDate: '28 December 2026',
        serialNo: 1,
        registrationId: 'R0001',
        submittedAtText: '2026-12-28 10:00:00',
        candidateName: 'Rahul Sharma',
        fatherName: 'Suresh Sharma',
        dob: '2001-05-10',
        gender: 'Male',
        category: 'General',
        mobile: '9876543210',
        email: '',
        address: 'Model Town, Hisar',
        state: 'Haryana',
        district: 'Hisar',
        qualification: 'ITI',
        streamTrade: 'Electrician',
        otherDetails: '',
        institutionName: 'Govt ITI Hansi',
        passoutYear: '2024',
        experienceStatus: 'Fresher',
        experienceYears: '',
      },
    ],
    { includeEventMeta: true },
  );

  assert.equal(csv.startsWith('\uFEFFEvent Name,Event Date,Registration ID'), true);
  assert.equal(csv.includes('"Model Town, Hisar"'), true);
  assert.equal(csv.includes('Mega Job Fair,28 December 2026,R0001,1'), true);
});

test('buildCsvFilename, mergeEventsForDropdown, and mapAdminAuthErrorMessage behave cleanly', () => {
  assert.equal(buildCsvFilename({ isAllEvents: true }), 'All-Events-Registrations.csv');
  assert.equal(
    buildCsvFilename({ eventName: 'Mega Job Fair', eventDate: '28 December 2026' }),
    'Mega-Job-Fair-28-December-2026.csv',
  );

  const active = buildDefaultActiveEvent({
    instituteName: 'Government ITI Hansi',
    eventName: 'Mega Job Fair',
    eventDate: '28 December 2026',
    regPrefix: 'R',
    registrationOpen: true,
    autoCloseAtMs: null,
    closedMessage: 'Closed',
  });
  const merged = mergeEventsForDropdown(
    [
      {
        eventKey: 'old-fair-10-oct-2026',
        eventName: 'Old Fair',
        eventDate: '10 Oct 2026',
        regPrefix: 'R',
        registrationOpen: false,
        autoCloseAtMs: null,
        updatedAtMs: 5000,
      },
    ],
    active,
  );
  assert.equal(merged.length, 2);
  assert.equal(merged.some((e) => e.eventKey === active.eventKey), true);

  assert.match(mapAdminAuthErrorMessage({ code: 'auth/invalid-credential' }), /Invalid email or password/i);
  assert.match(mapAdminAuthErrorMessage({ code: 'auth/operation-not-allowed' }), /not enabled/i);
});

test('buildEventSummary aggregates gender, experience, qualification, and top trades accurately', async () => {
  const { buildEventSummary, buildAutoClosePresetIST } = await import('./adminLogic');
  const base = {
    requestId: 'req-12345678',
    eventKey: 'evt',
    serialNo: 1,
    registrationId: 'R0001',
    submittedAtText: '',
    candidateName: 'A',
    fatherName: 'B',
    dob: '2001-01-01',
    category: 'General',
    mobile: '9876543210',
    email: '',
    address: 'Hansi',
    state: 'Haryana',
    district: 'Hansi',
    otherDetails: '',
    institutionName: 'Govt ITI Hansi',
    passoutYear: '2024',
    experienceYears: '',
  };
  const summary = buildEventSummary([
    { ...base, gender: 'Male', experienceStatus: 'Fresher', qualification: 'ITI', streamTrade: 'Electrician' },
    { ...base, requestId: 'req-2', gender: 'Female', experienceStatus: 'Experienced', qualification: 'ITI', streamTrade: 'Electrician' },
    { ...base, requestId: 'req-3', gender: 'Male', experienceStatus: 'Fresher', qualification: '12th', streamTrade: 'Arts' },
  ]);
  assert.equal(summary.total, 3);
  assert.equal(summary.male, 2);
  assert.equal(summary.female, 1);
  assert.equal(summary.fresher, 2);
  assert.equal(summary.experienced, 1);
  assert.deepEqual(summary.qualifications[0], { label: 'ITI', count: 2 });
  assert.deepEqual(summary.topTrades[0], { label: 'ITI: Electrician', count: 2 });

  // 2026-12-29 10:00 UTC == 2026-12-29 15:30 IST
  const nowMs = Date.UTC(2026, 11, 29, 10, 0, 0, 0);
  assert.equal(buildAutoClosePresetIST(nowMs, 'today_18'), '2026-12-29T18:00');
  assert.equal(buildAutoClosePresetIST(nowMs, 'tomorrow_18'), '2026-12-30T18:00');
});

