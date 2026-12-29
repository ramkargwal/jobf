import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled application error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center p-4">
          <div className="w-full max-w-[460px] rounded-2xl border border-[#dfd6ec] bg-white p-6 text-center shadow-[0_8px_28px_rgba(36,7,91,0.12)]">
            <h1 className="font-display m-0 text-xl font-bold text-[#3b0f8c]">
              Something went wrong
            </h1>
            <p className="mt-3 mb-5 text-[15px] leading-relaxed text-[#54466c]">
              कुछ तकनीकी समस्या आ गई है। कृपया पेज को दोबारा लोड करें।
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] w-full cursor-pointer rounded-xl bg-gradient-to-r from-[#3b0f8c] to-[#5517a6] px-4 py-2.5 text-base font-bold text-white transition hover:from-[#2c0a6e] hover:to-[#431088]"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
