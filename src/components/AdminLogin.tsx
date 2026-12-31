import { FormEvent, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { sendAdminPasswordReset, signInAdmin } from '../services/firebaseAdmin';
import { mapAdminAuthErrorMessage } from '../utils/adminLogic';

interface AdminLoginProps {
  onBack: () => void;
}

export function AdminLogin({ onBack }: AdminLoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || resetting) return;
    if (!email.trim() || !password) {
      setNotice('');
      setError('Please enter both your email address and password.');
      return;
    }
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInAdmin(email, password);
    } catch (err) {
      setError(mapAdminAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (loading || resetting) return;
    const trimmed = email.trim();
    if (!trimmed) {
      setNotice('');
      setError('Enter your Email ID above first, then click Forgot Password.');
      return;
    }
    setError('');
    setNotice('');
    setResetting(true);
    try {
      await sendAdminPasswordReset(trimmed);
      setNotice('If an account exists for this email, a password reset link has been sent.');
    } catch (err) {
      setError(mapAdminAuthErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center py-4">
      <section
        aria-labelledby="admin-login-heading"
        data-testid="admin-login-screen"
        className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#dfd6ec] bg-white shadow-[0_12px_36px_rgba(36,7,91,0.10)]"
      >
        <div
          aria-hidden="true"
          className="h-[4px] w-full bg-gradient-to-r from-[#081f4f] via-[#2b2278] to-[#651c98]"
        />
        <div className="p-6 sm:p-8">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3.5 flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2b2278] to-[#651c98] text-white shadow-[0_8px_20px_rgba(43,34,120,0.28)]">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2
          id="admin-login-heading"
          className="font-display m-0 text-[22px] font-bold tracking-[-0.015em] text-[#1a1236]"
        >
          Admin Login
        </h2>
        <p className="mt-1.5 mb-0 text-[14px] text-[#54466c]">
          Sign in with your administrator email and password.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-[#c4121a]/30 bg-[#fef2f2] px-3.5 py-2.5 text-[13.5px] font-medium text-[#991b1b]"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-[#0f8f3a]/35 bg-[#ecfdf5] px-3.5 py-2.5 text-[13.5px] font-medium text-[#0c4f24]"
        >
          {notice}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="admin-email"
            className="mb-1.5 block text-[14px] font-semibold text-[#1a1236]"
          >
            Email ID
          </label>
          <input
            id="admin-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError('');
              if (notice) setNotice('');
            }}
            placeholder="admin@example.com"
            disabled={loading || resetting}
            className="min-h-[46px] w-full rounded-lg border border-[#cfc4e2] bg-white px-3.5 text-[15px] text-[#1a1236] outline-none transition focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="admin-password"
              className="block text-[14px] font-semibold text-[#1a1236]"
            >
              Password
            </label>
            <button
              type="button"
              onClick={() => void handleForgotPassword()}
              disabled={loading || resetting}
              className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[#3b0f8c] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
            >
              {resetting ? 'Sending...' : 'Forgot Password?'}
            </button>
          </div>
          <div className="relative">
            <input
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
                if (notice) setNotice('');
              }}
              placeholder="Enter password"
              disabled={loading || resetting}
              className="min-h-[46px] w-full rounded-lg border border-[#cfc4e2] bg-white pr-11 pl-3.5 text-[15px] text-[#1a1236] outline-none transition focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-[#54466c] transition hover:text-[#3b0f8c]"
            >
              {showPassword ? (
                <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
              ) : (
                <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || resetting}
          className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-lg bg-gradient-to-r from-[#3b0f8c] to-[#5517a6] px-4 py-3 text-[15.5px] font-bold text-white shadow-[0_4px_14px_rgba(59,15,140,0.25)] transition hover:from-[#2c0a6e] hover:to-[#431088] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? 'Signing in...' : 'Login'}
        </button>
      </form>

      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent px-2 py-1 text-[14px] font-semibold text-[#54466c] transition hover:text-[#3b0f8c]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Registration Form</span>
        </button>
      </div>
        </div>
      </section>
    </div>
  );
}
