import { CalendarOff } from 'lucide-react';
import { EVENT_CONFIG } from '../../event/eventConfig';

interface RegistrationClosedProps {
  message: string;
  instituteName?: string;
  eventDate?: string;
}

// रजिस्ट्रेशन बंद होने पर दिखने वाला सूचना कार्ड (eventConfig.ts, Admin सेटिंग्स या ऑटो-क्लोज़ टाइम पूरा होने पर)
export function RegistrationClosed({
  message,
  instituteName = EVENT_CONFIG.instituteName,
  eventDate = EVENT_CONFIG.eventDate,
}: RegistrationClosedProps) {
  return (
    <section
      className="rounded-xl border border-[#dfd6ec] bg-white px-6 py-10 text-center shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:px-10 sm:py-12"
      aria-live="polite"
      data-testid="registration-closed"
    >
      <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#f4effd] text-[#3b0f8c]">
        <CalendarOff className="h-7 w-7" aria-hidden="true" />
      </div>

      <h2 className="font-display m-0 text-[22px] font-bold tracking-[-0.015em] text-[#1a1236] sm:text-[26px]">
        Registration Closed
      </h2>

      <p className="mx-auto mt-3 mb-0 max-w-[460px] text-[15.5px] leading-relaxed text-[#54466c]">
        {message}
      </p>

      <div className="mx-auto mt-7 max-w-[320px] border-t border-[#dfd6ec] pt-4 text-[13.5px] font-medium text-[#6b5d82]">
        {instituteName} &middot; {eventDate}
      </div>
    </section>
  );
}
