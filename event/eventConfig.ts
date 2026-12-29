// =====================================================================
// नए JOB FAIR के लिए सिर्फ़ नीचे दी गई 3 चीज़ें बदलें
// नोट: सभी रजिस्ट्रेशन डेटा सीधे Firebase Firestore में सेव होता है।
// =====================================================================
//
// ध्यान रखें:
//   1. हर वैल्यू को single quotes ' ... ' के अंदर ही रखें।
//   2. हर लाइन के अंत में semicolon ( ; ) रहने दें।
//

// 1) जॉब फेयर / इवेंट का नाम:
const EVENT_NAME = 'Mega Job Fair';

// 2) जॉब फेयर / इवेंट की तारीख़:
const EVENT_DATE = '28 December 2026';

// 3) ऑटो-क्लोज़ की तारीख़ और समय (IST, 24-घंटे फ़ॉर्मेट: 'YYYY-MM-DD HH:mm'):
//    इसमें पुरानी तारीख़/ग़लत/ख़ाली वैल्यू होने पर फ़ॉर्म अपने-आप अगले शाम 6:00 बजे IST बंद होगा।
const AUTO_CLOSE_DATE_TIME = '2026-12-31 18:00';

// =====================================================================
// अन्य सेटिंग्स — आमतौर पर इन्हें बदलने की ज़रूरत नहीं पड़ती
// (Rarely changed settings — leave as-is unless needed)
// =====================================================================

const INSTITUTE_NAME = 'Government ITI Hansi';
const REG_PREFIX = 'R';
const REGISTRATION_OPEN = true; // 31 दिसंबर 2026 शाम 6:00 बजे IST तक खुला रहेगा
const AUTO_CLOSE_TIME = '18:00'; // शाम 6:00 बजे IST (24-घंटे फॉर्मेट HH:mm)
const REGISTRATION_CLOSED_MESSAGE =
  'Online registration for this event is now closed. Please check back for upcoming events.';

// =====================================================================
// नीचे कुछ भी एडिट न करें (DO NOT EDIT BELOW THIS LINE)
// =====================================================================

export interface EventConfig {
  /** Name of the institute shown above the event title */
  instituteName: string;
  /** Main event headline shown large in the header */
  eventName: string;
  /** Event date displayed below the headline */
  eventDate: string;
  /** Prefix for generated Registration IDs (e.g. 'R' -> R0001) */
  regPrefix: string;
  /** Default closed; set true on GitHub when opening an event */
  registrationOpen: boolean;
  /** Optional explicit close date & time in IST ('YYYY-MM-DD HH:mm'). Blank, invalid, or past values fall back to next AUTO_CLOSE_TIME. */
  autoCloseDateTime: string;
  /** Daily auto-close time in 24-hour IST format (HH:mm), e.g. '18:00' for 6:00 PM IST */
  autoCloseTime: string;
  /** Message shown to candidates when registrations are closed */
  registrationClosedMessage: string;
}

export const EVENT_CONFIG: EventConfig = {
  instituteName: INSTITUTE_NAME,
  eventName: EVENT_NAME,
  eventDate: EVENT_DATE,
  regPrefix: REG_PREFIX,
  registrationOpen: REGISTRATION_OPEN,
  autoCloseDateTime: AUTO_CLOSE_DATE_TIME,
  autoCloseTime: AUTO_CLOSE_TIME,
  registrationClosedMessage: REGISTRATION_CLOSED_MESSAGE,
};

export function isLongEventTitle(eventName: string): boolean {
  return eventName.trim().length > 26;
}

export function formatEventDocumentTitle(
  config: Pick<EventConfig, 'instituteName' | 'eventName'>,
): string {
  const inst = config.instituteName.trim();
  const ev = config.eventName.trim();
  if (inst && ev) return `${inst} — ${ev}`;
  return ev || inst || 'Registration Form';
}
