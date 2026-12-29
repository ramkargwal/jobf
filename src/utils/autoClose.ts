// =====================================================================
// ऑटो-क्लोज़ समय गणना (src/utils/autoClose.ts)
// यह फ़ाइल तय करती है कि फ़ॉर्म ठीक किस समय (IST में) बंद होगा:
// 1) अगर भविष्य की वैध AUTO_CLOSE_DATE_TIME दी है -> वही सटीक समय।
// 2) खाली, ग़लत फ़ॉर्मेट, या पुरानी/बीती तारीख़ -> अगला शाम 6:00 बजे IST (18:00)।
// =====================================================================
export const DEFAULT_AUTO_CLOSE_TIME = '18:00';
const IST_OFFSET_MS = 330 * 60 * 1000; // Asia/Kolkata is fixed UTC+05:30 (no DST)

export interface CloseTimeParts {
  hour: number;
  minute: number;
}

export function parseCloseTimeHHMM(raw: string | undefined): CloseTimeParts {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(raw || '').trim());
  if (!match) {
    return { hour: 18, minute: 0 };
  }
  return {
    hour: Number(match[1]),
    minute: Number(match[2]),
  };
}

/**
 * Returns the next auto-close epoch timestamp (ms) in IST (Asia/Kolkata).
 * - If opened strictly before closeTimeHHMM (e.g. 17:59 IST), closes same day at closeTimeHHMM IST.
 * - If opened at or after closeTimeHHMM (e.g. 18:00 or 19:30 IST), closes next day at closeTimeHHMM IST.
 */
export function computeNextAutoCloseAt(
  openedAtMs: number,
  closeTimeHHMM: string = DEFAULT_AUTO_CLOSE_TIME,
): number {
  const { hour: closeHour, minute: closeMinute } = parseCloseTimeHHMM(closeTimeHHMM);
  const istNow = new Date(openedAtMs + IST_OFFSET_MS);
  const year = istNow.getUTCFullYear();
  const month = istNow.getUTCMonth();
  let day = istNow.getUTCDate();

  const openedMinutes = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
  const closeMinutes = closeHour * 60 + closeMinute;
  if (openedMinutes >= closeMinutes) {
    day += 1;
  }

  return Date.UTC(year, month, day, closeHour, closeMinute, 0, 0) - IST_OFFSET_MS;
}

export function isAutoCloseExpired(
  nowMs: number,
  autoCloseAtMs: number | null | undefined,
): boolean {
  return (
    typeof autoCloseAtMs === 'number' &&
    Number.isFinite(autoCloseAtMs) &&
    autoCloseAtMs > 0 &&
    nowMs >= autoCloseAtMs
  );
}

/**
 * Parses `git log --format=__COMMIT_TS__:%ct -p -- event/eventConfig.ts` output
 * and returns the unix timestamp (seconds) of the newest commit that actually
 * added an uncommented `const REGISTRATION_OPEN = true;` line.
 */
export function findLastOpenedCommitTimestampSec(gitLogPatchOutput: string): number | null {
  const blocks = String(gitLogPatchOutput || '').split('__COMMIT_TS__:');
  for (const block of blocks) {
    if (!block) continue;
    const newlineIdx = block.indexOf('\n');
    const tsRaw = (newlineIdx === -1 ? block : block.slice(0, newlineIdx)).trim();
    const tsSec = Number(tsRaw);
    if (!Number.isFinite(tsSec) || tsSec <= 0) continue;
    const body = newlineIdx === -1 ? '' : block.slice(newlineIdx + 1);
    const addedTrue = body
      .split('\n')
      .some((line) => /^\+\s*const\s+REGISTRATION_OPEN\s*=\s*true\s*;/.test(line));
    if (addedTrue) return tsSec;
  }
  return null;
}

/**
 * Parses an explicit IST close date/time string ('YYYY-MM-DD HH:mm' or 'YYYY-MM-DDTHH:mm')
 * into epoch ms. Returns null for blank or invalid calendar dates/times.
 */
export function parseAutoCloseDateTimeIST(raw: string | undefined): number | null {
  const value = String(raw || '').trim();
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  // Reject nonexistent calendar dates such as 2026-02-31
  const verify = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (
    verify.getUTCFullYear() !== year ||
    verify.getUTCMonth() !== month - 1 ||
    verify.getUTCDate() !== day
  ) {
    return null;
  }

  return Date.UTC(year, month - 1, day, hour, minute, second, 0) - IST_OFFSET_MS;
}

/**
 * Resolves the exact auto-close epoch timestamp (ms):
 * - When closed: null.
 * - When explicit autoCloseDateTime ('YYYY-MM-DD HH:mm' IST) is valid AND strictly after openedAtMs:
 *   uses that exact timestamp.
 * - Otherwise (blank, invalid format/calendar date, already passed, or leftover from a previous event):
 *   falls back to next autoCloseTime IST (default 18:00).
 */
export function resolveAutoCloseAtMs(params: {
  isOpen: boolean;
  autoCloseDateTime?: string;
  autoCloseTime?: string;
  openedAtMs: number;
}): number | null {
  if (!params.isOpen) return null;
  const explicit = parseAutoCloseDateTimeIST(params.autoCloseDateTime);
  if (explicit !== null && explicit > params.openedAtMs) return explicit;
  return computeNextAutoCloseAt(params.openedAtMs, params.autoCloseTime || DEFAULT_AUTO_CLOSE_TIME);
}
