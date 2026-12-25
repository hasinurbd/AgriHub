import { Suspense, lazy, useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Routes, Route, Navigate, Link, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OfflineSyncProvider } from './context/OfflineSyncContext';
import { LanguageProvider, translateRole, useLanguage } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { CartProvider } from './context/CartContext';
import { isDemoModeEnabled } from './api';
import { LogoMark } from './brand/Logo';
import ErrorBoundary from './components/ErrorBoundary';
import Navbar from './components/public/Navbar';
import Footer from './components/public/Footer';

const HomePage = lazy(() => import('./pages/public/HomePage'));
const CreditsPage = lazy(() => import('./pages/public/CreditsPage'));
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
    <div className="grid min-h-[calc(100svh-4rem)] place-items-center bg-canvas text-ink" role="status">
      <span className="flex items-center gap-3 text-ink-2">
        <LogoMark size={26} className="pulse-dot text-ink" />
        {tr('Loading', 'লোড হচ্ছে')}
      </span>
    </div>
  );
}

/** The console is for administrators; anyone else is sent to its sign-in page and brought back after. */
function ProtectedAdminRoute() {
  const { currentUser, isAdmin, loadingUser } = useAuth();
  const { tr } = useLanguage();
  const { pathname, search } = useLocation();

  if (!currentUser && loadingUser) return <RouteLoader />;
  if (!currentUser) {
    return <Navigate to={`/admin/login?redirect=${encodeURIComponent(pathname + search)}`} replace />;
  }

  if (!isAdmin) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas p-5 text-ink">
        <div className="max-w-lg">
          <h1 className="display text-3xl">{tr('This is the operations desk', 'এটি পরিচালনা ডেস্ক')}</h1>
          <p className="mt-4 text-ink-2">
            {tr(
              `You are signed in as ${currentUser.full_name} (${translateRole(currentUser.role, 'en')}). The console needs an administrator account.`,
              `আপনি ${currentUser.full_name} (${translateRole(currentUser.role, 'bn')}) হিসেবে সাইন ইন করেছেন। কনসোলের জন্য অ্যাডমিন অ্যাকাউন্ট দরকার।`
            )}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to={`/admin/login?redirect=${encodeURIComponent(pathname + search)}`} className="agri-btn agri-btn-primary">{tr('Sign in as administrator', 'অ্যাডমিন হিসেবে সাইন ইন')}</Link>
            <Link to="/marketplace" className="agri-btn agri-btn-secondary">{tr('Back to the market', 'বাজারে ফিরুন')}</Link>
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

/** "#cold%20chain" is the section "cold chain"; a broken code is taken as it stands. */
function idOf(hash: string): string {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return hash.slice(1);
  }
}

/** A new page starts at the top; a #hash goes to its section. */
function ScrollToTop() {
  const { pathname, hash, key } = useLocation();
  // The front page is long, so a link to it brings its top back even from further down the same page.
  const again = pathname === '/' ? key : '';
  useEffect(() => {
    if (hash) {
      const t = setTimeout(() => document.getElementById(idOf(hash))?.scrollIntoView(), 120);
      return () => clearTimeout(t);
    }
    window.scrollTo(0, 0);
  }, [pathname, hash, again]);
  return null;
}

function MainApp() {
  return (
    <MotionConfig reducedMotion="user">
      <ScrollToTop />
      <Suspense fallback={<RouteLoader />}>
        <Routes>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin/*" element={<ProtectedAdminRoute />} />

          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/demo" element={<Navigate to="/" replace />} />
            <Route path="/marketplace" element={<MarketplacePage />} />
            <Route path="/marketplace/:batch" element={<LotPage />} />
            <Route path="/track" element={<TrackPage />} />
            <Route path="/track/:code" element={<TrackPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/network" element={<NetworkPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/docs" element={<DocsPage />} />
            <Route path="/credits" element={<CreditsPage />} />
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
