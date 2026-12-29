import { Loader2 } from 'lucide-react';

// =====================================================================
// शुरुआती वेलकम लोडिंग स्क्रीन (src/components/WelcomeLoader.tsx)
// जब तक Firebase से लाइव जॉब मेला सेटिंग (settings/activeEvent) आती है,
// तब तक पुराना नाम या तारीख़ दिखने की जगह यह साफ़ वेलकम स्क्रीन दिखती है।
// =====================================================================
export function WelcomeLoader() {
  return (
    <div
      className="flex min-h-[72vh] items-center justify-center px-3 py-8 sm:px-4"
      role="status"
      aria-live="polite"
      aria-label="Welcome, loading registration portal"
      data-testid="welcome-loader"
    >
      <div className="w-full max-w-[480px] overflow-hidden rounded-2xl border border-[#dfd6ec] bg-white/95 text-center shadow-[0_14px_38px_rgba(36,7,91,0.10)] backdrop-blur-sm">
        <div
          className="h-1 w-full bg-gradient-to-r from-[#f26b1d] via-[#f6c945] to-[#c4121a]"
          aria-hidden="true"
        />

        <div className="px-7 py-12 sm:px-10 sm:py-16">
          <h1 className="font-display m-0 bg-gradient-to-br from-[#24075b] via-[#3b0f8c] to-[#6a21b5] bg-clip-text text-[42px] font-extrabold leading-[1.1] tracking-[-0.03em] text-transparent sm:text-[56px]">
            Welcome
          </h1>

          <div className="mx-auto mt-4 flex items-center justify-center gap-2.5" aria-hidden="true">
            <span className="h-px w-10 bg-[#f6c945]" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#3b0f8c]/55" />
            <span className="h-px w-10 bg-[#f6c945]" />
          </div>

          <div className="mt-7 inline-flex items-center justify-center gap-2 text-[15.5px] font-semibold text-[#54466c] sm:text-[16.5px]">
            <Loader2
              className="h-[18px] w-[18px] shrink-0 animate-spin text-[#3b0f8c]"
              aria-hidden="true"
            />
            <span>
              Please wait
              <span className="ml-0.5 inline-flex items-baseline gap-[2px]" aria-hidden="true">
                <span className="inline-block h-[4px] w-[4px] animate-bounce rounded-full bg-[#3b0f8c] [animation-delay:-0.3s] [animation-duration:1s]" />
                <span className="inline-block h-[4px] w-[4px] animate-bounce rounded-full bg-[#3b0f8c] [animation-delay:-0.15s] [animation-duration:1s]" />
                <span className="inline-block h-[4px] w-[4px] animate-bounce rounded-full bg-[#3b0f8c] [animation-duration:1s]" />
              </span>
            </span>
          </div>
        </div>

        <div
          className="h-[3px] w-full bg-gradient-to-r from-[#0f8f3a] via-[#1ea84d] to-[#0f8f3a]"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
