import { doc, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  RegistrationApiResponse,
  MAX_SUBMIT_RETRIES,
  REQUEST_TIMEOUT_MS,
  computeRetryDelayMs,
} from '../utils/registrationLogic';
import {
  buildEventKey,
  buildFirestoreRegistrationFields,
  extractFirestoreErrorCode,
  formatSubmittedAtIST,
  isQuotaExceededError,
  isRetryableFirestoreError,
} from './firebaseRegistrationLogic';

// =====================================================================
// Firebase Firestore Registration Service
// Atomic 3-document transaction:
//   1. /events/{eventKey}/receipts/{requestId}      (non-PII idempotency receipt)
//   2. /events/{eventKey}/counters/main             (atomic sequential counter)
//   3. /events/{eventKey}/registrations/{requestId} (PII-protected candidate row)
// =====================================================================

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('deadline-exceeded: Firestore request timed out'));
    }, timeoutMs);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function timestampToDate(value: unknown): Date {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  return new Date();
}

export interface SubmitToFirebaseParams {
  payload: Record<string, string>;
  requestId: string;
  eventName: string;
  eventDate: string;
  regPrefix: string;
  closedFallbackMessage: string;
  onStatusLabel: (label: string) => void;
}

export async function submitRegistrationToFirebase(
  params: SubmitToFirebaseParams,
): Promise<RegistrationApiResponse> {
  const { payload, requestId, eventName, eventDate, regPrefix, closedFallbackMessage, onStatusLabel } = params;

  if (String(payload.website || '').trim() !== '') {
    return { status: 'error', message: 'Invalid request.' };
  }

  const eventKey = buildEventKey(eventName, eventDate);
  const eventPath = `events/${eventKey}`;
  const counterPath = `${eventPath}/counters/main`;
  const receiptPath = `${eventPath}/receipts/${requestId}`;
  const regPath = `${eventPath}/registrations/${requestId}`;

  const activeEventRef = doc(db, 'settings', 'activeEvent');
  const counterRef = doc(db, 'events', eventKey, 'counters', 'main');
  const receiptRef = doc(db, 'events', eventKey, 'receipts', requestId);
  const regRef = doc(db, 'events', eventKey, 'registrations', requestId);

  for (let attempt = 0; attempt <= MAX_SUBMIT_RETRIES; attempt++) {
    if (attempt === 0) {
      onStatusLabel('कृपया प्रतीक्षा करें...');
    } else {
      onStatusLabel(`कृपया प्रतीक्षा करें, पुनः प्रयास हो रहा है... (${attempt}/${MAX_SUBMIT_RETRIES})`);
      await wait(computeRetryDelayMs(attempt));
    }

    try {
      const response = await withTimeout(
        runTransaction(db, async (tx) => {
          // Read phase (all reads MUST happen before any writes in Firestore transactions)
          const [receiptSnap, activeEventSnap, counterSnap] = await Promise.all([
            tx.get(receiptRef),
            tx.get(activeEventRef),
            tx.get(counterRef),
          ]);

          // 1. Idempotency fast-path: if this requestId already committed before a network drop,
          // return the original Registration ID without incrementing the counter or duplicating data.
          if (receiptSnap.exists()) {
            const existingReceipt = receiptSnap.data();
            return {
              status: 'success' as const,
              registrationId: String(existingReceipt.registrationId || ''),
              serialNo: Number(existingReceipt.serialNo),
              submittedAt: formatSubmittedAtIST(timestampToDate(existingReceipt.submittedAt)),
              deduplicated: true,
              message: 'Registration Successful!',
            };
          }

          // 2. Mandatory server-side active event check (mirrors firestore.rules single source of truth)
          if (!activeEventSnap.exists()) {
            return {
              status: 'closed' as const,
              message: closedFallbackMessage,
            };
          }
          const activeData = activeEventSnap.data();
          const isWrongEvent = String(activeData.eventKey || '') !== eventKey;
          const isClosedFlag = activeData.registrationOpen !== true;
          const autoCloseDate =
            activeData.autoCloseAt != null ? timestampToDate(activeData.autoCloseAt) : null;
          const isExpired = autoCloseDate !== null && Date.now() >= autoCloseDate.getTime();
          if (isWrongEvent || isClosedFlag || isExpired) {
            const serverClosedMsg =
              typeof activeData.closedMessage === 'string' && activeData.closedMessage.trim()
                ? activeData.closedMessage.trim()
                : closedFallbackMessage;
            return {
              status: 'closed' as const,
              message: serverClosedMsg,
            };
          }

          const effectiveRegPrefix =
            typeof activeData.regPrefix === 'string' && /^[A-Z]{1,6}$/.test(activeData.regPrefix)
              ? activeData.regPrefix
              : regPrefix;

          // 3. Atomic sequential numbering (starts at 1 for each event)
          const currentLastNo =
            counterSnap.exists() && typeof counterSnap.data().lastRegNo === 'number'
              ? counterSnap.data().lastRegNo
              : 0;
          const nextNum = currentLastNo + 1;

          const docFields = buildFirestoreRegistrationFields({
            payload,
            eventKey,
            requestId,
            serialNo: nextNum,
            regPrefix: effectiveRegPrefix,
          });

          const nowTs = serverTimestamp();

          // Write phase (atomic 3-document commit verified by firestore.rules getAfter/existsAfter)
          tx.set(counterRef, {
            lastRegNo: nextNum,
            lastRequestId: requestId,
            updatedAt: nowTs,
          });

          tx.set(regRef, {
            ...docFields,
            submittedAt: nowTs,
          });

          tx.set(receiptRef, {
            requestId: docFields.requestId,
            eventKey: docFields.eventKey,
            serialNo: docFields.serialNo,
            registrationId: docFields.registrationId,
            submittedAt: nowTs,
          });

          return {
            status: 'success' as const,
            registrationId: docFields.registrationId,
            serialNo: docFields.serialNo,
            submittedAt: formatSubmittedAtIST(new Date()),
            message: 'Registration Successful!',
          };
        }),
        REQUEST_TIMEOUT_MS,
      );

      return response;
    } catch (error) {
      if (isRetryableFirestoreError(error) && attempt < MAX_SUBMIT_RETRIES) {
        continue;
      }

      if (isQuotaExceededError(error)) {
        return {
          status: 'error',
          busy: false,
          message:
            'Daily database limit has been reached for today. Quota resets at midnight Pacific time — please try again later or contact the help desk.',
        };
      }

      const code = extractFirestoreErrorCode(error);
      if (code === 'permission-denied') {
        try {
          handleFirestoreError(error, OperationType.WRITE, `${eventPath} (${counterPath} | ${receiptPath} | ${regPath})`);
        } catch {
          // Structured error logged for diagnostics; return safe message to candidate UI.
        }
        return {
          status: 'error',
          busy: false,
          message:
            'Unable to save your registration. Registration may be closed or some details did not pass verification. Please check your entries and try again.',
        };
      }

      if (isRetryableFirestoreError(error)) {
        return {
          status: 'error',
          busy: true,
          message: 'Server is busy, please try again in a few seconds.',
        };
      }

      try {
        handleFirestoreError(error, OperationType.WRITE, regPath);
      } catch {
        // Structured error logged for diagnostics; return safe message to candidate UI.
      }
      return {
        status: 'error',
        busy: false,
        message: 'Unable to save your registration right now. Please try again later or contact the help desk.',
      };
    }
  }

  return {
    status: 'error',
    busy: true,
    message: 'Server is busy, please try again in a few seconds.',
  };
}
