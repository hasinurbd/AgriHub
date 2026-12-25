import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Menu, Moon, ShoppingCart, Sun, X } from 'lucide-react';
import { Logo } from '../../brand/Logo';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { translateRole, useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { wipeTheme } from '../../ui/wipe';

export function portalPathFor(role?: string): string {
  return role === 'admin' ? '/admin/dashboard' : role === 'farmer' ? '/farmer' : role === 'supplier' ? '/logistics' : '/buyer';
}

const icon = 'rounded-xl grid size-11 place-items-center text-ink-2 transition-colors hover:bg-sunken hover:text-ink';

export function LanguageSwitch() {
  const { language, setLanguage, tr } = useLanguage();
  return (
    <div className="flex text-sm font-semibold" role="group" aria-label={tr('Language', 'ভাষা')}>
      {(['en', 'bn'] as const).map((l) => (
        <button key={l} type="button" lang={l} onClick={() => setLanguage(l)} aria-pressed={language === l} className={`min-h-11 px-2 underline-offset-8 transition-colors ${language === l ? 'text-leaf underline decoration-bright decoration-2' : 'text-ink-3 hover:text-ink'}`}>
          {l === 'en' ? 'EN' : 'বাংলা'}
        </button>
      ))}
    </div>
  );
}

export function ThemeButton() {
  const { isDark, toggleTheme } = useTheme();
  const { tr } = useLanguage();
  return (
    <button type="button" className={icon} onClick={(e) => wipeTheme(e, toggleTheme)} aria-label={isDark ? tr('Use light theme', 'লাইট থিম') : tr('Use dark theme', 'ডার্ক থিম')}>
      {isDark ? <Sun className="size-[18px]" strokeWidth={1.6} /> : <Moon className="size-[18px]" strokeWidth={1.6} />}
    </button>
  );
}

export default function Navbar() {
  const { currentUser, logout } = useAuth();
  const { language, tr } = useLanguage();
  const { cartCount, openCartDrawer } = useCart();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  const [account, setAccount] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMenu(false);
    setAccount(false);
  }, [pathname]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => !accountRef.current?.contains(e.target as Node) && setAccount(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (setAccount(false), setMenu(false));
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  // Over the dark opening of the front page the bar goes dark with it.
  const [dark, setDark] = useState(pathname === '/');
  useEffect(() => {
    if (pathname !== '/') return setDark(false);
    const look = () => {
      const stages = [...document.querySelectorAll('[data-stage]')];
      // none yet: the page is still loading, and it opens dark
      setDark(!stages.length || stages.some((el) => { const r = el.getBoundingClientRect(); return r.top <= 65 && r.bottom > 40; }));
    };
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, [pathname]);

  const links: [string, string][] = [
    ['/marketplace', tr('Market', 'বাজার')],
    ['/', tr('Demo', 'ডেমো')],
    ['/how-it-works', tr('How it works', 'যেভাবে চলে')],
    ['/network', tr('Network', 'নেটওয়ার্ক')],
    ['/track', tr('Track', 'ট্র্যাক')],
    ['/contact', tr('Contact', 'যোগাযোগ')]
  ];
  const portal = portalPathFor(currentUser?.role);
  const signOut = async () => {
    await logout();
    navigate('/');
  };

  return (
    <header data-theme={dark ? 'dark' : undefined} className="sticky top-0 z-40 border-b border-line bg-surface/95 text-ink backdrop-blur-md transition-colors duration-300">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="shrink-0 text-ink" aria-label={tr('AgriHub, home', 'অ্যাগ্রিহাব, হোম')}>
          <Logo size={32} />
        </Link>

        <nav aria-label={tr('Main', 'প্রধান')} className="hidden items-center lg:flex">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `relative flex h-16 items-center px-2.5 text-[15px] xl:px-3.5 font-semibold transition-colors after:absolute after:inset-x-2.5 xl:after:inset-x-3.5 after:bottom-0 after:h-[3px] after:rounded-t-full after:origin-left after:bg-leaf after:transition-transform after:duration-300 ${isActive ? 'text-leaf after:scale-x-100' : 'text-ink-2 after:scale-x-0 hover:text-ink hover:after:scale-x-100'}`}>
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center">
          <div className="hidden sm:block"><LanguageSwitch /></div>
          <div className="hidden sm:block"><ThemeButton /></div>
          <button type="button" onClick={openCartDrawer} className={`relative ${icon}`} aria-label={`${tr('Open cart', 'কার্ট খুলুন')} (${cartCount})`}>
            <ShoppingCart className="size-[18px]" strokeWidth={1.6} />
            {cartCount > 0 && <span key={cartCount} className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-leaf px-1 text-[11px] font-bold text-on-leaf">{cartCount}</span>}
          </button>

          {currentUser ? (
            <div className="relative ml-1 hidden lg:block" ref={accountRef}>
              <button type="button" onClick={() => setAccount(!account)} aria-expanded={account} aria-haspopup="menu" className="rounded-lg flex min-h-11 items-center gap-2 px-2 text-left hover:bg-sunken">
                <span className="grid size-8 place-items-center rounded-full bg-leaf text-sm font-semibold text-on-leaf">{currentUser.full_name?.charAt(0) || 'A'}</span>
                <span className="max-w-[9rem] truncate text-sm font-semibold">{currentUser.full_name}</span>
                <ChevronDown className="size-4 text-ink-3" strokeWidth={1.75} />
              </button>
              {account && (
                <div role="menu" className="rounded-xl absolute right-0 mt-1 w-64 border border-line bg-surface p-1.5 shadow-xl">
                  <div className="px-3 py-2">
                    <p className="font-semibold">{currentUser.full_name}</p>
                    <p className="truncate text-sm text-ink-3">{currentUser.email}</p>
                    <p className="text-sm capitalize text-leaf">{translateRole(currentUser.role, language)}</p>
                  </div>
                  <Link role="menuitem" to={portal} className="rounded-lg flex min-h-11 items-center gap-2.5 px-3 text-sm font-semibold hover:bg-sunken"><LayoutDashboard className="size-4" strokeWidth={1.75} />{tr('My workspace', 'আমার ওয়ার্কস্পেস')}</Link>
                  <button role="menuitem" type="button" onClick={signOut} className="rounded-lg flex min-h-11 w-full items-center gap-2.5 px-3 text-sm font-semibold text-chili hover:bg-chili-soft"><LogOut className="size-4" strokeWidth={1.75} />{tr('Sign out', 'সাইন আউট')}</button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="agri-btn agri-btn-primary agri-btn-sm ml-2 hidden sm:inline-flex">{tr('Sign in', 'সাইন ইন')}</Link>
          )}

          <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="mobile-menu" aria-label={tr('Menu', 'মেনু')} className={`${icon} lg:hidden`}>
            {menu ? <X className="size-5" strokeWidth={1.75} /> : <Menu className="size-5" strokeWidth={1.75} />}
          </button>
        </div>
      </div>

      {menu && (
        <div id="mobile-menu" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-surface px-4 pb-6 lg:hidden">
          <nav aria-label={tr('Mobile', 'মোবাইল')} className="divide-y divide-line">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `display flex min-h-14 items-center text-xl ${isActive ? 'text-leaf' : ''}`}>{label}</NavLink>
            ))}
            {currentUser && <Link to={portal} className="display flex min-h-14 items-center text-xl">{tr('My workspace', 'আমার ওয়ার্কস্পেস')}</Link>}
          </nav>
          <div className="mt-4 flex items-center justify-between sm:hidden"><LanguageSwitch /><ThemeButton /></div>
          {currentUser ? (
            <button type="button" onClick={signOut} className="agri-btn agri-btn-secondary mt-4 w-full">{tr('Sign out', 'সাইন আউট')}</button>
          ) : (
            <Link to="/login" className="agri-btn agri-btn-primary mt-4 w-full sm:hidden">{tr('Sign in', 'সাইন ইন')}</Link>
          )}
        </div>
      )}
    </header>
  );
}
