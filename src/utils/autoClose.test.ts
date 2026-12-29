import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeNextAutoCloseAt,
  findLastOpenedCommitTimestampSec,
  isAutoCloseExpired,
  parseAutoCloseDateTimeIST,
  parseCloseTimeHHMM,
  resolveAutoCloseAtMs,
} from './autoClose';

test('parseCloseTimeHHMM parses valid 24-hour times and safely defaults to 18:00', () => {
  assert.deepEqual(parseCloseTimeHHMM('18:00'), { hour: 18, minute: 0 });
  assert.deepEqual(parseCloseTimeHHMM('09:30'), { hour: 9, minute: 30 });
  assert.deepEqual(parseCloseTimeHHMM('23:59'), { hour: 23, minute: 59 });
  assert.deepEqual(parseCloseTimeHHMM('invalid'), { hour: 18, minute: 0 });
  assert.deepEqual(parseCloseTimeHHMM('24:00'), { hour: 18, minute: 0 });
  assert.deepEqual(parseCloseTimeHHMM(undefined), { hour: 18, minute: 0 });
});

test('computeNextAutoCloseAt schedules same-day 6:00 PM IST when opened before 18:00 IST', () => {
  const expected = Date.parse('2026-12-28T18:00:00+05:30');
  assert.equal(computeNextAutoCloseAt(Date.parse('2026-12-28T00:01:00+05:30'), '18:00'), expected);
  assert.equal(computeNextAutoCloseAt(Date.parse('2026-12-28T09:30:00+05:30'), '18:00'), expected);
  assert.equal(computeNextAutoCloseAt(Date.parse('2026-12-28T17:59:59+05:30'), '18:00'), expected);
});

test('computeNextAutoCloseAt schedules next-day 6:00 PM IST when opened at or after 18:00 IST', () => {
  const expectedNextDay = Date.parse('2026-12-29T18:00:00+05:30');
  assert.equal(computeNextAutoCloseAt(Date.parse('2026-12-28T18:00:00+05:30'), '18:00'), expectedNextDay);
  assert.equal(computeNextAutoCloseAt(Date.parse('2026-12-28T19:45:00+05:30'), '18:00'), expectedNextDay);
  assert.equal(computeNextAutoCloseAt(Date.parse('2026-12-28T23:59:59+05:30'), '18:00'), expectedNextDay);

  // Month/year boundary rollover (31 Dec 2026 19:00 IST -> 01 Jan 2027 18:00 IST)
  assert.equal(
    computeNextAutoCloseAt(Date.parse('2026-12-31T19:00:00+05:30'), '18:00'),
    Date.parse('2027-01-01T18:00:00+05:30'),
  );
});

test('isAutoCloseExpired respects exact IST cutoff and null safety', () => {
  const closeAt = Date.parse('2026-12-28T18:00:00+05:30');
  assert.equal(isAutoCloseExpired(closeAt - 1, closeAt), false);
  assert.equal(isAutoCloseExpired(closeAt, closeAt), true);
  assert.equal(isAutoCloseExpired(closeAt + 1000, closeAt), true);
  assert.equal(isAutoCloseExpired(closeAt, null), false);
});

test('findLastOpenedCommitTimestampSec ignores typo edits, removals, and comments', () => {
  const samplePatch = [
    '__COMMIT_TS__:1799000500',
    '-const EVENT_NAME = "Mega Job Far";',
    '+const EVENT_NAME = "Mega Job Fair";',
    '+// const REGISTRATION_OPEN = true;',
    '__COMMIT_TS__:1799000200',
    '-const REGISTRATION_OPEN = false;',
    '+const REGISTRATION_OPEN = true;',
    '__COMMIT_TS__:1798900000',
    '-const REGISTRATION_OPEN = true;',
    '+const REGISTRATION_OPEN = false;',
  ].join('\n');

  assert.equal(findLastOpenedCommitTimestampSec(samplePatch), 1799000200);
  assert.equal(findLastOpenedCommitTimestampSec(''), null);
});

test('parseAutoCloseDateTimeIST parses valid IST date-time formats and rejects invalid calendar dates', () => {
  assert.equal(
    parseAutoCloseDateTimeIST('2026-12-30 18:00'),
    Date.parse('2026-12-30T18:00:00+05:30'),
  );
  assert.equal(
    parseAutoCloseDateTimeIST('2026-12-30T09:15'),
    Date.parse('2026-12-30T09:15:00+05:30'),
  );
  assert.equal(
    parseAutoCloseDateTimeIST('  2026-12-30 18:00:30  '),
    Date.parse('2026-12-30T18:00:30+05:30'),
  );
  assert.equal(parseAutoCloseDateTimeIST('2028-02-29 18:00'), Date.parse('2028-02-29T18:00:00+05:30'));

  assert.equal(parseAutoCloseDateTimeIST(''), null);
  assert.equal(parseAutoCloseDateTimeIST('   '), null);
  assert.equal(parseAutoCloseDateTimeIST(undefined), null);
  assert.equal(parseAutoCloseDateTimeIST('30-12-2026 18:00'), null);
  assert.equal(parseAutoCloseDateTimeIST('2026-12-30 25:00'), null);
  assert.equal(parseAutoCloseDateTimeIST('2026-02-29 18:00'), null);
  assert.equal(parseAutoCloseDateTimeIST('2026-02-31 18:00'), null);
  assert.equal(parseAutoCloseDateTimeIST('2026-04-31 18:00'), null);
});

test('resolveAutoCloseAtMs prefers explicit IST date-time and falls back to next 6:00 PM IST when blank or invalid', () => {
  const openedMorning = Date.parse('2026-12-28T09:00:00+05:30');
  const twoDaysLaterClose = Date.parse('2026-12-30T18:00:00+05:30');

  assert.equal(
    resolveAutoCloseAtMs({
      isOpen: false,
      autoCloseDateTime: '2026-12-30 18:00',
      openedAtMs: openedMorning,
    }),
    null,
  );

  // Explicit multi-day cutoff overrides same-day 6:00 PM IST
  const resolvedMultiDay = resolveAutoCloseAtMs({
    isOpen: true,
    autoCloseDateTime: '2026-12-30 18:00',
    autoCloseTime: '18:00',
    openedAtMs: openedMorning,
  });
  assert.equal(resolvedMultiDay, twoDaysLaterClose);
  assert.equal(isAutoCloseExpired(Date.parse('2026-12-28T18:00:00+05:30'), resolvedMultiDay), false);
  assert.equal(isAutoCloseExpired(twoDaysLaterClose, resolvedMultiDay), true);

  // Explicit custom time overrides default 18:00
  assert.equal(
    resolveAutoCloseAtMs({
      isOpen: true,
      autoCloseDateTime: '2026-12-28 15:30',
      autoCloseTime: '18:00',
      openedAtMs: openedMorning,
    }),
    Date.parse('2026-12-28T15:30:00+05:30'),
  );

  // Blank or invalid falls back to next 6:00 PM IST
  assert.equal(
    resolveAutoCloseAtMs({
      isOpen: true,
      autoCloseDateTime: '',
      autoCloseTime: '18:00',
      openedAtMs: openedMorning,
    }),
    Date.parse('2026-12-28T18:00:00+05:30'),
  );
  assert.equal(
    resolveAutoCloseAtMs({
      isOpen: true,
      autoCloseDateTime: '2026-02-31 18:00',
      autoCloseTime: '18:00',
      openedAtMs: Date.parse('2026-12-28T19:00:00+05:30'),
    }),
    Date.parse('2026-12-29T18:00:00+05:30'),
  );

  // Past or leftover date-time (from a previous event) falls back to next 6:00 PM IST
  assert.equal(
    resolveAutoCloseAtMs({
      isOpen: true,
      autoCloseDateTime: '2026-12-20 18:00',
      autoCloseTime: '18:00',
      openedAtMs: openedMorning,
    }),
    Date.parse('2026-12-28T18:00:00+05:30'),
  );
  assert.equal(
    resolveAutoCloseAtMs({
      isOpen: true,
      autoCloseDateTime: '2026-12-28 09:00',
      autoCloseTime: '18:00',
      openedAtMs: openedMorning,
    }),
    Date.parse('2026-12-28T18:00:00+05:30'),
  );
  assert.equal(
    resolveAutoCloseAtMs({
      isOpen: true,
      autoCloseDateTime: '2026-12-20 18:00',
      autoCloseTime: '18:00',
      openedAtMs: Date.parse('2026-12-28T19:00:00+05:30'),
    }),
    Date.parse('2026-12-29T18:00:00+05:30'),
  );
});
