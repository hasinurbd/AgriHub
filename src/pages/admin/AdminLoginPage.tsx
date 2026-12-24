import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  Mail,
  Lock,
  AlertTriangle,
  LogIn,
  ArrowLeft,
  Eye,
  EyeOff,
  LayoutDashboard
} from 'lucide-react';
import { isDemoModeEnabled } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

export default function AdminLoginPage() {
  const { currentUser, isAdmin, backendConnected, login, loginDemoRole, logout } = useAuth();
  const { language, setLanguage, tr } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const rawRedirect = searchParams.get('redirect') || '';
  const targetRedirect =
    rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : '/admin/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const canDirectOpen = isDemoModeEnabled();

  if (currentUser && isAdmin) {
    return <Navigate to={targetRedirect} replace />;
  }

  const handleInstantAdminEntry = () => {
    try {
      sessionStorage.removeItem('agrihub_admin_signed_out');
    } catch {
      // Ignore storage errors
    }
    loginDemoRole('admin');
    navigate(targetRedirect, { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const user = await login(email.trim(), password);
      if (!user) {
        setError(tr('Invalid administrator credentials.', 'অ্যাডমিন ইমেইল বা পাসওয়ার্ড সঠিক নয়।'));
        return;
      }
      if (user.role !== 'admin') {
        setError(
          tr(
            'This account does not have administrator permissions.',
            'এই অ্যাকাউন্টে অ্যাডমিন প্রবেশাধিকার নেই।'
          )
        );
        return;
      }
      navigate(targetRedirect, { replace: true });
    } catch (err: any) {
      setError(err?.message || tr('Unable to sign in.', 'সাইন ইন করা যায়নি।'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4 transition-colors">
      <div className="bg-surface border border-line rounded-2xl max-w-md w-full p-5 sm:p-8 shadow-xl space-y-6">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Link to="/" className="inline-flex items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-leaf">
            <img
              src="/agrihub-logo.png"
              alt="AgriHub"
              referrerPolicy="no-referrer"
              className="h-8 w-auto object-contain"
            />
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
              className="px-2.5 py-1 rounded-lg border border-line bg-sunken text-[11px] font-bold text-ink-2 hover:text-leaf transition"
            >
              {language === 'en' ? 'বাংলা' : 'EN'}
            </button>
            <span className="text-[11px] font-bold text-leaf bg-leaf-soft border border-leaf/30 px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{tr('Admin Portal', 'অ্যাডমিন পোর্টাল')}</span>
            </span>
          </div>
        </div>

        <div>
          <h1 className="text-xl display text-ink">
            {tr('Admin Console Access', 'অ্যাডমিন কনসোল প্রবেশ')}
          </h1>
          <p className="text-xs text-ink-2 mt-1">
            {canDirectOpen
              ? tr(
                  'No database or password is required right now. Open the Admin Panel directly or sign in below when connecting your server.',
                  'এই মুহূর্তে কোনো ডাটাবেজ বা পাসওয়ার্ড প্রয়োজন নেই। সরাসরি অ্যাডমিন প্যানেল খুলুন অথবা সার্ভার সংযুক্ত করলে নিচে সাইন ইন করুন।'
                )
              : tr(
                  'Sign in with authorized administrator credentials to manage AgriHub operations.',
                  'অ্যাগ্রিহাব পরিচালনা করতে অনুমোদিত অ্যাডমিন অ্যাকাউন্ট দিয়ে সাইন ইন করুন।'
                )}
          </p>
        </div>

        {canDirectOpen && (
          <div className="p-4 rounded-xl bg-leaf-soft border border-leaf/35 space-y-2.5">
            <button
              type="button"
              onClick={handleInstantAdminEntry}
              className="agri-btn agri-btn-primary w-full py-3"
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{tr('Open Admin Panel (No Password Needed)', 'পাসওয়ার্ড ছাড়াই অ্যাডমিন প্যানেল খুলুন')}</span>
            </button>
            <p className="text-[11px] text-leaf text-center">
              {tr(
                'Works instantly on Vercel — export your SQL file anytime from the top bar.',
                'ভার্চেলে তাৎক্ষণিকভাবে কাজ করে — যেকোনো সময় উপরের বার থেকে SQL ডাউনলোড করতে পারবেন।'
              )}
            </p>
          </div>
        )}

        {currentUser && !isAdmin && (
          <div className="p-3.5 bg-grain-soft border border-grain/35 rounded-xl text-xs text-grain space-y-2">
            <div>
              {tr('Signed in as', 'বর্তমানে লগইন করা অ্যাকাউন্ট:')}{' '}
              <strong>{currentUser.full_name}</strong> ({currentUser.role}).
            </div>
            <div className="flex flex-wrap gap-2">
              {canDirectOpen && (
                <button
                  type="button"
                  onClick={handleInstantAdminEntry}
                  className="px-3 py-1.5 rounded-lg bg-leaf text-on-leaf font-semibold hover:bg-leaf"
                >
                  {tr('Switch to Local Admin', 'লোকাল অ্যাডমিনে যান')}
                </button>
              )}
              <Link
                to="/portal"
                className="px-3 py-1.5 rounded-lg bg-surface border border-grain/35 font-semibold text-grain hover:bg-grain-soft"
              >
                {tr('Go to My Portal', 'আমার পোর্টালে যান')}
              </Link>
              <button
                type="button"
                onClick={() => logout()}
                className="px-3 py-1.5 rounded-lg bg-grain text-on-leaf font-semibold hover:bg-grain"
              >
                {tr('Sign Out First', 'সাইন আউট করুন')}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3 bg-chili-soft border border-chili/35 text-chili rounded-xl text-xs flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-chili shrink-0" strokeWidth={1.75} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label htmlFor="admin-email" className="block font-bold text-ink mb-1.5">
              {tr('Administrator Email', 'অ্যাডমিন ইমেইল')}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-leaf absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={backendConnected ? 'admin@agrihub.local' : 'admin@agrihub.com'}
                className="agri-input pl-9"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="admin-password" className="font-bold text-ink">
                {tr('Password', 'পাসওয়ার্ড')}
              </label>
              <Link to="/forgot-password" className="text-leaf font-semibold hover:underline">
                {tr('Reset password?', 'পাসওয়ার্ড ভুলে গেছেন?')}
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-leaf absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="agri-input pl-9 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? tr('Hide password', 'পাসওয়ার্ড লুকান') : tr('Show password', 'পাসওয়ার্ড দেখুন')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 hover:text-leaf focus:outline-none"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="w-4 h-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setEmail('admin@agrihub.com');
                setPassword('agraiagrihb#1');
              }}
              className="text-[11px] font-semibold text-leaf hover:underline"
            >
              {tr('Load Local Admin (admin@agrihub.com)', 'লোকাল অ্যাডমিন (admin@agrihub.com)')}
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('admin@agrihub.local');
                setPassword('Password123!');
              }}
              className="text-[11px] font-semibold text-ink-2 hover:text-leaf hover:underline"
            >
              {tr('Load MySQL Admin (admin@agrihub.local)', 'MySQL অ্যাডমিন (admin@agrihub.local)')}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="agri-btn agri-btn-primary w-full py-3"
          >
            <LogIn className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>{loading ? tr('Verifying...', 'যাচাই হচ্ছে...') : tr('Enter Admin Console', 'অ্যাডমিন কনসোলে প্রবেশ করুন')}</span>
          </button>
        </form>

        <div className="pt-4 border-t border-line flex items-center justify-between text-xs text-ink-3">
          <Link to="/" className="inline-flex items-center gap-1.5 hover:text-leaf font-semibold">
            <ArrowLeft className="w-3.5 h-3.5 text-leaf" strokeWidth={1.75} />
            <span>{tr('Back to Home', 'হোমে ফিরুন')}</span>
          </Link>
          <Link to="/login" className="hover:text-leaf font-semibold">
            {tr('Member Sign In', 'সদস্য সাইন ইন')}
          </Link>
        </div>
      </div>
    </div>
  );
}