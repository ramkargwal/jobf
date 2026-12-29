import { useState } from 'react';
import { Download } from 'lucide-react';
import { EVENT_CONFIG } from '../../event/eventConfig';
import { SubmissionResult } from '../utils/registrationLogic';
import { downloadRegistrationSlipPng } from '../utils/slipImage';

interface ConfirmationSlipProps {
  result: SubmissionResult;
  onNewForm: () => void;
  instituteName?: string;
  eventName?: string;
  eventDate?: string;
}

// =====================================================================
// सफल रजिस्ट्रेशन स्लिप कार्ड:
// Registration ID दिखाता है और बिना सर्वर से दोबारा डेटा लिए PNG स्लिप डाउनलोड कराता है।
// =====================================================================
export function ConfirmationSlip({
  result,
  onNewForm,
  instituteName = EVENT_CONFIG.instituteName,
  eventName = EVENT_CONFIG.eventName,
  eventDate = EVENT_CONFIG.eventDate,
}: ConfirmationSlipProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleDownloadSlip = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadRegistrationSlipPng({
        instituteName,
        eventName,
        eventDate,
        registrationId: result.registrationId || '',
        details: result.summary,
      });
      setDownloadNotice({
        tone: 'success',
        message: 'स्लिप डाउनलोड हो गई है — कृपया अपने फ़ोन के Downloads या Gallery में चेक करें।',
      });
    } catch {
      setDownloadNotice({
        tone: 'error',
        message: 'स्लिप डाउनलोड नहीं हो सकी — कृपया इस पेज का स्क्रीनशॉट ले लें।',
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section
      className="print-only-card rounded-xl border border-[#dfd6ec] bg-white p-5 shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:p-6"
      aria-live="polite"
      data-testid="confirmation-slip"
    >
      <div className="mb-5 rounded-lg border-[1.5px] border-[#0f8f3a] bg-[#ecfdf5] px-4 py-3.5 text-center text-[#0c4f24]">
        <div className="text-[17px] font-bold">Registration Successful!</div>
        <p className="mt-1.5 mb-0 text-[14.5px] font-medium leading-relaxed text-[#0c4f24]/90">
          आगे की प्रक्रिया के लिए कृपया नीचे से अपनी रजिस्ट्रेशन स्लिप डाउनलोड कर लें।
        </p>
      </div>

      <div className="mb-5 rounded-xl border-[1.5px] border-[#3b0f8c]/30 bg-[#f8f5fe] px-4 py-6 text-center">
        <div className="mb-1.5 text-sm font-semibold text-[#54466c]">Registration ID</div>
        <div
          className="break-words text-4xl font-extrabold tracking-wider text-[#3b0f8c]"
          data-testid="slip-reg-id"
        >
          {result.registrationId}
        </div>
      </div>

      <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={handleDownloadSlip}
          disabled={downloading}
          className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#3b0f8c] to-[#5517a6] px-4 py-3 text-base font-bold text-white shadow-[0_4px_14px_rgba(59,15,140,0.25)] transition hover:from-[#2c0a6e] hover:to-[#431088] disabled:cursor-not-allowed disabled:opacity-75"
        >
          <Download className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          <span>{downloading ? 'कृपया प्रतीक्षा करें...' : 'Download Slip'}</span>
        </button>
        <button
          type="button"
          onClick={onNewForm}
          className="min-h-[48px] w-full cursor-pointer rounded-lg border-[1.5px] border-[#3b0f8c] bg-white px-4 py-3 text-base font-bold text-[#3b0f8c] transition hover:bg-[#f4effd]"
        >
          Fill New Form
        </button>
      </div>

      {downloadNotice && (
        <p
          role="status"
          aria-live="polite"
          data-testid="download-notice"
          className={`no-print mt-3 mb-0 rounded-lg border px-3.5 py-2.5 text-center text-[14px] font-medium leading-relaxed ${
            downloadNotice.tone === 'success'
              ? 'border-[#0f8f3a]/35 bg-[#ecfdf5] text-[#0c4f24]'
              : 'border-[#b45309]/40 bg-[#fffbeb] text-[#78350f]'
          }`}
        >
          {downloadNotice.message}
        </p>
      )}

      <p
        data-testid="single-registration-note"
        className="no-print mt-3.5 mb-0 text-center text-[14px] font-semibold leading-relaxed text-[#54466c]"
      >
        कृपया एक ही बार रजिस्ट्रेशन करें।
      </p>
    </section>
  );
}
