import { Component, ErrorInfo, ReactNode } from 'react';
import { ArrowLeft, RefreshCw, WifiOff } from 'lucide-react';

interface AdminErrorBoundaryProps {
  children: ReactNode;
  onBack: () => void;
  onRetry: () => void;
}

interface AdminErrorBoundaryState {
  hasError: boolean;
}

export class AdminErrorBoundary extends Component<AdminErrorBoundaryProps, AdminErrorBoundaryState> {
  state: AdminErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AdminErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Handled gracefully by rendering the Retry UI below.
  }

  render() {
    if (this.state.hasError) {
      return (
        <section
          role="alert"
          className="mx-auto max-w-[440px] rounded-2xl border border-[#dfd6ec] bg-white p-7 text-center shadow-[0_10px_28px_rgba(36,7,91,0.08)]"
        >
          <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fef2f2] text-[#b91c1c]">
            <WifiOff className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display m-0 text-[19px] font-bold text-[#1a1236]">
            Admin Panel Load Nahi Ho Saka
          </h2>
          <p className="mt-2 mb-5 text-[14px] leading-relaxed text-[#54466c]">
            Please check your internet connection and try again.
          </p>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onRetry();
              }}
              className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3b0f8c] to-[#5517a6] px-4 text-[14px] font-bold text-white shadow-[0_4px_14px_rgba(59,15,140,0.22)] transition hover:from-[#2c0a6e] hover:to-[#431088]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={this.props.onBack}
              className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#cfc4e2] bg-white px-4 text-[14px] font-semibold text-[#54466c] transition hover:bg-[#f4effd]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Form</span>
            </button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
