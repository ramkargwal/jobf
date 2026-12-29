import { FormEvent, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { signInAdmin } from '../services/firebaseAdmin';
import { mapAdminAuthErrorMessage } from '../utils/adminLogic';

interface AdminLoginProps {
  onBack: () => void;
}

export function AdminLogin({ onBack }: AdminLoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await signInAdmin(email, password);
    } catch (err) {
      setError(mapAdminAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-labelledby="admin-login-heading"
      data-testid="admin-login-screen"
      className="mx-auto max-w-[440px] rounded-2xl border border-[#dfd6ec] bg-white p-6 shadow-[0_8px_28px_rgba(36,7,91,0.08)] sm:p-8"
    >
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full bg-[#f4effd] text-[#3b0f8c]">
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
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@example.com"
            disabled={loading}
            className="min-h-[46px] w-full rounded-lg border border-[#cfc4e2] bg-white px-3.5 text-[15px] text-[#1a1236] outline-none transition focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
          />
        </div>

        <div>
          <label
            htmlFor="admin-password"
            className="mb-1.5 block text-[14px] font-semibold text-[#1a1236]"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              disabled={loading}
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
          disabled={loading}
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
    </section>
  );
}
