import { Suspense, lazy, useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Routes, Route, Navigate, Link, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OfflineSyncProvider } from './context/OfflineSyncContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { CartProvider } from './context/CartContext';
import { hasConfiguredBackend, isDemoModeEnabled } from './api';
import ErrorBoundary from './components/ErrorBoundary';
import Navbar from './components/public/Navbar';
import Footer from './components/public/Footer';
import {
  ShieldAlert,
  ShieldCheck,
  LogIn,
  ShoppingBag,
  RefreshCw
} from 'lucide-react';

const StoryPage = lazy(() => import('./story/StoryPage'));
const MarketplacePage = lazy(() => import('./pages/public/MarketplacePage'));
const LotPage = lazy(() => import('./pages/public/LotPage'));
const TrackPage = lazy(() => import('./pages/public/TrackPage'));
const HowItWorksPage = lazy(() => import('./pages/public/HowItWorksPage'));
const NetworkPage = lazy(() => import('./pages/public/NetworkPage'));
const ContactPage = lazy(() => import('./pages/public/ContactPage'));
const DocsPage = lazy(() => import('./pages/public/DocsPage'));
const LoginPage = lazy(() => import('./pages/public/LoginPage'));
const RegisterPage = lazy(() => import('./pages/public/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/public/ForgotPasswordPage'));
const RolePortalPage = lazy(() => import('./pages/public/RolePortalPage'));
const NotFoundPage = lazy(() => import('./pages/public/NotFoundPage'));
const AdminPanel = lazy(() => import('./pages/admin/AdminPanel'));
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const AgriAssistantWidget = lazy(() => import('./components/public/AgriAssistantWidget'));

function RouteLoader() {
  const { tr } = useLanguage();
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="agri-card bg-surface px-5 py-3.5 flex items-center gap-3 text-xs font-semibold text-ink-2">
        <RefreshCw className="w-4 h-4 text-leaf animate-spin" strokeWidth={1.75} />
        <span>{tr('Loading AgriHub...', 'অ্যাগ্রিহাব লোড হচ্ছে...')}</span>
      </div>
    </div>
  );
}

// Protected Admin Route wrapper enforcing role === 'admin', with zero-password auto-entry when no live DB backend is connected
function ProtectedAdminRoute() {
  const { currentUser, isAdmin, loadingUser, backendConnected, loginDemoRole } = useAuth();
  const { tr } = useLanguage();

  const noLiveBackend = !hasConfiguredBackend() || backendConnected === false;

  const canAutoEnterLocalAdmin = (() => {
    if (!noLiveBackend || !isDemoModeEnabled()) return false;
    try {
      return sessionStorage.getItem('agrihub_admin_signed_out') !== '1';
    } catch {
      return true;
    }
  })();

  useEffect(() => {
    if (!loadingUser && !currentUser && canAutoEnterLocalAdmin) {
      loginDemoRole('admin');
    }
  }, [loadingUser, currentUser, canAutoEnterLocalAdmin, loginDemoRole]);

  if (!currentUser && (loadingUser || canAutoEnterLocalAdmin)) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="agri-card bg-surface p-6 flex items-center gap-3 text-xs font-semibold text-ink-2">
          <RefreshCw className="w-4 h-4 text-leaf animate-spin" strokeWidth={1.75} />
          <span>{tr('Opening Admin Console...', 'অ্যাডমিন কনসোল খোলা হচ্ছে...')}</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/admin/login" replace />;
  }

  if (!isAdmin) {
    const canInstantSwitch = isDemoModeEnabled();
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="agri-card bg-surface rounded-3xl max-w-md w-full p-8 shadow-xl text-center space-y-4">
          <div className="w-12 h-12 bg-grain-soft border border-grain/35 text-grain rounded-full flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <h2 className="text-xl display text-ink">
            {tr('Admin Access Required', 'অ্যাডমিন প্রবেশাধিকার প্রয়োজন')}
          </h2>
          <p className="text-xs text-ink-2 leading-relaxed">
            {tr('You are currently signed in as', 'আপনি বর্তমানে সাইন ইন করেছেন')}{' '}
            <strong className="text-ink">{currentUser.full_name}</strong> (
            <span className="capitalize font-semibold text-leaf">{currentUser.role}</span>).{' '}
            {tr(
              'Switch to an administrator session to manage the AgriHub Admin Console.',
              'অ্যাগ্রিহাব অ্যাডমিন কনসোল পরিচালনা করতে অ্যাডমিন সেশনে প্রবেশ করুন।'
            )}
          </p>

          <div className="space-y-2 pt-2">
            {canInstantSwitch ? (
              <button
                type="button"
                onClick={() => loginDemoRole('admin')}
                className="agri-btn agri-btn-primary w-full"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{tr('Open Admin Panel (No Password Needed)', 'পাসওয়ার্ড ছাড়াই অ্যাডমিন প্যানেল খুলুন')}</span>
              </button>
            ) : (
              <Link to="/admin/login" className="agri-btn agri-btn-primary w-full">
                <LogIn className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{tr('Sign In with Administrator Account', 'অ্যাডমিন অ্যাকাউন্ট দিয়ে সাইন ইন করুন')}</span>
              </Link>
            )}

            <Link to="/marketplace" className="agri-btn agri-btn-secondary w-full">
              <ShoppingBag className="w-4 h-4 text-leaf shrink-0" strokeWidth={1.75} />
              <span>{tr('Return to Public Marketplace', 'মার্কেটপ্লেসে ফিরে যান')}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <AdminPanel />;
}

/** Navbar, page, footer. */
function PublicLayout() {
  const { tr } = useLanguage();
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <a href="#main" className="skip-link">{tr('Skip to content', 'মূল অংশে যান')}</a>
      <Navbar />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Suspense fallback={<RouteLoader />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

/** A new page starts at the top; a #hash goes to its section. */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const t = setTimeout(() => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView(), 120);
      return () => clearTimeout(t);
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function MainApp() {
  return (
    <MotionConfig reducedMotion="user">
      <ScrollToTop />
      <Suspense fallback={<RouteLoader />}>
        <Routes>
          {/* The story has its own navigation */}
          <Route path="/" element={<StoryPage />} />

          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin/*" element={<ProtectedAdminRoute />} />

          <Route element={<PublicLayout />}>
            <Route path="/marketplace" element={<MarketplacePage />} />
            <Route path="/marketplace/:batch" element={<LotPage />} />
            <Route path="/track" element={<TrackPage />} />
            <Route path="/track/:code" element={<TrackPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/network" element={<NetworkPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/docs" element={<DocsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/farmer" element={<RolePortalPage expectedRole="farmer" />} />
            <Route path="/buyer" element={<RolePortalPage expectedRole="buyer" />} />
            <Route path="/logistics" element={<RolePortalPage expectedRole="supplier" />} />
            <Route path="/portal" element={<RolePortalPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>

      <Suspense fallback={null}>
        <AgriAssistantWidget />
      </Suspense>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ThemeProvider>
          <LanguageProvider>
            <AuthProvider>
              <OfflineSyncProvider>
                <CartProvider>
                  <MainApp />
                </CartProvider>
              </OfflineSyncProvider>
            </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
