import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { ActiveEventState } from '../utils/adminLogic';

function toMillis(value: unknown): number | null {
  if (value instanceof Timestamp) return value.toMillis();
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

/**
 * Single 1-read fetch of the live event configuration at /settings/activeEvent.
 * Kept separate from firebaseAdmin.ts so candidates never pull firebase/auth on load.
 */
export async function fetchActiveEventSettings(): Promise<ActiveEventState | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'activeEvent'));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (
      !data ||
      typeof data.eventName !== 'string' ||
      !data.eventName.trim() ||
      typeof data.eventDate !== 'string' ||
      !data.eventDate.trim() ||
      typeof data.eventKey !== 'string' ||
      !data.eventKey.trim()
    ) {
      return null;
    }
    const rawPrefix = typeof data.regPrefix === 'string' ? data.regPrefix.trim().toUpperCase() : 'R';
    return {
      instituteName: String(data.instituteName || 'Government ITI Hansi'),
      eventName: String(data.eventName),
      eventDate: String(data.eventDate),
      eventKey: data.eventKey.trim(),
      regPrefix: /^[A-Z]{1,6}$/.test(rawPrefix) ? rawPrefix : 'R',
      registrationOpen: Boolean(data.registrationOpen),
      autoCloseAtMs: toMillis(data.autoCloseAt),
      closedMessage: String(
        data.closedMessage ||
          'Online registration for this event is now closed. Please check back for upcoming events.',
      ),
      source: 'firebase',
    };
  } catch {
    // Gracefully fall back to safe retry screen if offline or rules not yet deployed.
    return null;
  }
}
