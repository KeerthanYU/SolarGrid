import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Logo } from '../../components/Logo';
import { ErrorBanner } from '../../components/DataState';
import { getApiErrorMessage } from '../../api/client';
import { useAuth } from '../../hooks/useAuth';
import { getRoleHomePath } from '../../utils/formatters';

export default function LoginPage() {
  const { user, isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated && user) {
    return <Navigate to={getRoleHomePath(user.userRole)} replace />;
  }

  const fromPath = location.state?.from?.pathname;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const authenticatedUser = await login(email.trim(), password);
      const target =
        fromPath && fromPath !== '/login'
          ? fromPath
          : getRoleHomePath(authenticatedUser.userRole);
      navigate(target, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to sign in. Check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Left Brand Panel */}
      <div className="hidden flex-col justify-between bg-slate-900 p-10 text-white lg:flex lg:w-[44%]">
        <div>
          <Link to="/" aria-label="Back to SolarGrid Home">
            <Logo dark />
          </Link>
        </div>

        <div className="max-w-md space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Protected Microgrid Session
          </span>
          <h1 className="font-display text-3xl font-extrabold leading-tight">
            Powering Communities Through Shared Solar Energy
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Sign in with your SolarGrid account to monitor household solar generation, track smart
            meter consumption, trade surplus kilowatt-hours, and audit monthly settlements.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-800/50 p-3.5">
              <p className="font-semibold text-emerald-400">HTTP-Only JWT</p>
              <p className="mt-1 text-slate-400">Session verified directly against MySQL user records.</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-800/50 p-3.5">
              <p className="font-semibold text-amber-400">CSRF Guarded</p>
              <p className="mt-1 text-slate-400">X-XSRF-TOKEN double-submit protection on mutations.</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          SOLARGRID · Neighborhood Solar Energy Trading Management System
        </p>
      </div>

      {/* Right Login Form */}
      <div className="flex flex-1 flex-col justify-center px-4 py-12 sm:px-6 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Home
            </Link>
            <div className="lg:hidden">
              <Logo compact />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="font-display text-2xl font-bold text-slate-900">Sign in to SolarGrid</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Enter your account credentials assigned by your microgrid administrator.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <ErrorBanner message={error} />

              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@solargrid.local"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Authenticating...
                  </>
                ) : (
                  'Sign In'
                )}
              </button>
            </form>

            <div className="mt-6 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs text-slate-500">
              <p className="font-semibold text-slate-700">Account Access Policy</p>
              <p className="mt-1">
                Public admin registration is disabled. New prosumer and consumer accounts are
                provisioned by an administrator and linked to a registered household.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
