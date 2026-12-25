/* The operations console: rail, header, search, notices, and whichever screen the address names. */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type MouseEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Activity as ActivityIcon, Bell, BookText, Boxes, CloudOff, HardDrive, Inbox, LayoutGrid, LogOut, Menu, PanelsTopLeft, ReceiptText, RefreshCw, Search, Server, Settings as SettingsIcon, Shapes, ShoppingBasket, Sprout, Truck, Users, Warehouse, FileDown, type LucideIcon } from 'lucide-react';
import { Logo } from '../../brand/Logo';
import { NeedList } from '../../components/admin/NeedList';
import { SearchPalette } from '../../components/admin/SearchPalette';
import { TaskDialogs } from '../../components/admin/tasks';
import { LanguageSwitch, ThemeButton } from '../../components/public/Navbar';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { Dialog } from '../../ui';
import { usePageTitle } from '../../ui/hooks';
import { formatNumber, toBanglaDigits } from '../../utils/formatters';
import Activity from './Activity';
import Categories from './Categories';
import Dashboard from './Dashboard';
import Enquiries from './Enquiries';
import Logistics from './Logistics';
import { Buyers, Farmers, Everyone } from './Members';
import { needsOf } from './needs';
import Orders from './Orders';
import Products from './Products';
import Reports from './Reports';
import Settings from './Settings';
import { DeskProvider, useDesk } from './state';
import Warehouses from './Warehouses';

const Docs = lazy(async () => {
  const [{ DocsProvider }, { default: Workspace }] = await Promise.all([import('../../context/DocsContext'), import('../../components/docs/DocsAdminWorkspace')]);
  return { default: () => <DocsProvider><Workspace /></DocsProvider> };
});

interface View { id: string; en: string; bn: string; icon: LucideIcon; screen: ComponentType; group: number }
const VIEWS: View[] = [
  { id: 'dashboard', en: 'Today', bn: 'আজ', icon: LayoutGrid, screen: Dashboard, group: 0 },
  { id: 'orders', en: 'Orders', bn: 'অর্ডার', icon: ReceiptText, screen: Orders, group: 1 },
  { id: 'logistics', en: 'Shipments', bn: 'চালান', icon: Truck, screen: Logistics, group: 1 },
  { id: 'products', en: 'Lots', bn: 'লট', icon: Boxes, screen: Products, group: 1 },
  { id: 'categories', en: 'Categories', bn: 'ক্যাটাগরি', icon: Shapes, screen: Categories, group: 1 },
  { id: 'warehouses', en: 'Warehouses', bn: 'গুদাম', icon: Warehouse, screen: Warehouses, group: 1 },
  { id: 'enquiries', en: 'Enquiries', bn: 'জিজ্ঞাসা', icon: Inbox, screen: Enquiries, group: 2 },
  { id: 'farmers', en: 'Farmers', bn: 'কৃষক', icon: Sprout, screen: Farmers, group: 2 },
  { id: 'buyers', en: 'Buyers', bn: 'ক্রেতা', icon: ShoppingBasket, screen: Buyers, group: 2 },
  { id: 'users', en: 'All users', bn: 'সব ব্যবহারকারী', icon: Users, screen: Everyone, group: 2 },
  { id: 'reports', en: 'Reports', bn: 'প্রতিবেদন', icon: FileDown, screen: Reports, group: 3 },
  { id: 'activity', en: 'Activity', bn: 'কার্যক্রম', icon: ActivityIcon, screen: Activity, group: 3 },
  { id: 'docs', en: 'Docs', bn: 'ডকুমেন্টেশন', icon: BookText, screen: Docs, group: 3 },
  { id: 'settings', en: 'Settings', bn: 'সেটিংস', icon: SettingsIcon, screen: Settings, group: 3 }
];
/** Older addresses still open the right screen. */
const ALIAS: Record<string, string> = { batches: 'products', audit: 'activity', shipments: 'logistics', inquiries: 'enquiries', members: 'users' };

export default function AdminPanel() {
  return (
    <DeskProvider>
      <Console />
    </DeskProvider>
  );
}

function Console() {
  const { pathname, search } = useLocation();
  const { language, tr } = useLanguage();
  const desk = useDesk();
  const { pendingCount, conflictCount, saveMode } = useOfflineSync();
  const [searching, setSearching] = useState(false);
  const [menu, setMenu] = useState(false);

  const asked = pathname.split('/')[2] || 'dashboard';
  const view = VIEWS.find((v) => v.id === asked);
  const name = (v: View) => (language === 'bn' ? v.bn : v.en);
  usePageTitle(view ? name(view) : '');

  const needs = useMemo(() => needsOf(desk, language), [desk.orders, desk.shipments, desk.products, desk.users, desk.inquiries, desk.settings, language]);
  const counts: Record<string, number> = {
    dashboard: needs.length,
    orders: desk.orders.filter((o) => o.orderStatus === 'placed').length,
    enquiries: desk.inquiries.filter((q) => q.status === 'new').length,
    settings: saveMode === 'device' ? conflictCount : pendingCount + conflictCount
  };
  const pages = useMemo(() => VIEWS.map((v) => ({ path: `/admin/${v.id}`, label: name(v), names: `${v.en} ${v.bn}` })), [language]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearching((v) => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => setMenu(false), [pathname]);

  if (!view) return <Navigate to={`/admin/${ALIAS[asked] ?? 'dashboard'}${search}`} replace />;
  const Screen = view.screen;
  const badge = (id: string, on = false) => counts[id] > 0 && <span className={`ml-auto font-mono text-xs ${on ? 'text-ink' : 'text-leaf'}`}>{formatNumber(counts[id], language)}</span>;
  const tabs = ['dashboard', 'orders', 'logistics', 'products'].map((id) => VIEWS.find((v) => v.id === id)!);

  return (
    <div className="flex min-h-dvh bg-canvas text-ink">
      <a href="#main" className="skip-link">{tr('Skip to content', 'মূল অংশে যান')}</a>

      <aside className="sticky top-0 hidden h-dvh w-[216px] shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <Link to="/" className="flex h-16 shrink-0 items-center px-5" aria-label={tr('AgriHub, public site', 'অ্যাগ্রিহাব, মূল সাইট')}><Logo size={28} /></Link>
        <nav aria-label={tr('Console', 'কনসোল')} className="min-h-0 flex-1 overflow-y-auto pb-3">
          {VIEWS.map((v, i) => {
            const on = v.id === view.id;
            return (
              <Link key={v.id} to={`/admin/${v.id}`} aria-current={on ? 'page' : undefined} className={`relative flex min-h-10 items-center gap-3 px-5 text-[15px] transition-colors ${v.group !== VIEWS[i - 1]?.group && i ? 'mt-3' : ''} ${on ? 'bg-sunken font-semibold text-ink' : 'text-ink-2 hover:text-ink'}`}>
                {on && <motion.span layoutId="rail-mark" className="absolute inset-y-0 left-0 w-[3px] bg-leaf" />}
                <v.icon className="size-[17px] shrink-0" strokeWidth={1.6} />
                <span className="truncate">{name(v)}</span>
                {badge(v.id, on)}
              </Link>
            );
          })}
        </nav>
        <Foot />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 backdrop-blur-md">
          <div className="flex h-16 items-center gap-1 px-4 lg:px-6">
            <Link to="/" className="mr-auto lg:hidden" aria-label={tr('AgriHub, public site', 'অ্যাগ্রিহাব, মূল সাইট')}><Logo size={26} /></Link>
            <Clock />
            <button type="button" onClick={() => setSearching(true)} aria-label={tr('Search', 'খুঁজুন')} aria-keyshortcuts="Control+K Meta+K" className="rounded-lg flex size-11 items-center justify-center gap-3 text-ink-2 hover:bg-sunken hover:text-ink md:mr-2 md:h-10 md:w-72 md:justify-start md:border md:border-line md:bg-surface md:px-3">
              <Search className="size-[18px] shrink-0" strokeWidth={1.6} />
              <span className="hidden truncate text-sm text-ink-3 md:block">{tr('Search everything', 'সবকিছুতে খুঁজুন')}</span>
              <kbd className="ml-auto hidden font-mono text-xs text-ink-3 md:block">{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd>
            </button>
            <div className="hidden md:block"><LanguageSwitch /></div>
            <div className="hidden md:block"><ThemeButton /></div>
            <Notices needs={needs} />
            <button type="button" onClick={() => setMenu(true)} aria-label={tr('Menu', 'মেনু')} className="rounded-xl hidden size-11 place-items-center text-ink-2 hover:bg-sunken md:grid lg:hidden"><Menu className="size-5" strokeWidth={1.6} /></button>
          </div>
          <span key={view.id} aria-hidden className="absolute -bottom-px left-0 h-[2px] w-full overflow-hidden"><motion.span className="block h-full w-1/3 bg-leaf" initial={{ x: '-100%' }} animate={{ x: '320%' }} transition={{ duration: 0.7, ease: [0.5, 0, 0.2, 1] }} /></span>
        </header>

        <Strip />

        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 pb-28 pt-6 outline-none lg:px-6 lg:pb-12">
          <div className="mx-auto max-w-[1400px]">
            {desk.failed ? (
              <div className="rounded-xl border border-line bg-surface p-8 text-center">
                <p className="display text-xl">{tr('This browser is not letting the console keep records', 'এই ব্রাউজার কনসোলকে তথ্য রাখতে দিচ্ছে না')}</p>
                <p className="mx-auto mt-2 max-w-md text-ink-2">{tr('Private windows sometimes block storage. Open the console in a normal window and try again.', 'প্রাইভেট উইন্ডোতে তথ্য রাখা বন্ধ থাকতে পারে। সাধারণ উইন্ডোতে খুলে আবার চেষ্টা করুন।')}</p>
                <button type="button" className="agri-btn agri-btn-primary mt-5" onClick={() => location.reload()}>{tr('Try again', 'আবার চেষ্টা করুন')}</button>
              </div>
            ) : !desk.ready ? <Waiting /> : (
              <Suspense fallback={<Waiting />}><Screen /></Suspense>
            )}
          </div>
        </main>
      </div>

      <nav aria-label={tr('Console', 'কনসোল')} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tabs.map((v) => {
          const on = v.id === view.id;
          return (
            <Link key={v.id} to={`/admin/${v.id}`} aria-current={on ? 'page' : undefined} className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${on ? 'font-semibold text-ink' : 'text-ink-3'}`}>
              {on && <motion.span layoutId="tab-mark" className="absolute inset-x-4 top-0 h-[2px] bg-leaf" />}
              <v.icon className="size-5" strokeWidth={1.6} />
              {name(v)}
              {counts[v.id] > 0 && <span className="absolute right-[calc(50%-1.35rem)] top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-bright px-1 text-[11px] font-bold leading-none text-night">{formatNumber(counts[v.id], language)}</span>}
            </Link>
          );
        })}
        <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${tabs.includes(view) ? 'text-ink-3' : 'font-semibold text-ink'}`}>
          <PanelsTopLeft className="size-5" strokeWidth={1.6} />
          {tr('More', 'আরও')}
          {counts.enquiries > 0 && <span className="absolute right-[calc(50%-1rem)] top-2 size-2 rounded-full bg-bright" />}
        </button>
      </nav>

      <Dialog open={menu} onClose={() => setMenu(false)} side title={tr('Menu', 'মেনু')}>
        <nav aria-label={tr('All screens', 'সব পাতা')} className="-mx-5 -mt-5">
          {VIEWS.map((v, i) => (
            <Link key={v.id} to={`/admin/${v.id}`} aria-current={v.id === view.id ? 'page' : undefined} className={`flex min-h-12 items-center gap-3 px-5 ${v.group !== VIEWS[i - 1]?.group && i ? 'border-t border-line' : ''} ${v.id === view.id ? 'bg-sunken font-semibold' : 'text-ink-2'}`}>
              <v.icon className="size-[18px] shrink-0" strokeWidth={1.6} />
              {name(v)}
              {badge(v.id)}
            </Link>
          ))}
        </nav>
        <div className="-mx-5 mt-2 flex items-center justify-between border-t border-line px-3 pt-2"><LanguageSwitch /><ThemeButton /></div>
        <div className="-mx-5"><Foot /></div>
      </Dialog>

      <SearchPalette open={searching} onClose={() => setSearching(false)} pages={pages} />
      <TaskDialogs />
      <IssuedPasswords />
      <Toast />
    </div>
  );
}

function Waiting() {
  const { tr } = useLanguage();
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{tr('Loading', 'লোড হচ্ছে')}</span>
      <div className="h-12 w-52 animate-pulse bg-sunken" />
      {[0, 1, 2].map((i) => <div key={i} className="rounded-xl h-28 animate-pulse border border-line bg-surface" />)}
    </div>
  );
}

function Clock() {
  const { language } = useLanguage();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  const day = now.toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return <p className="label mr-auto hidden text-ink-3 lg:block">{language === 'bn' ? toBanglaDigits(time) : time} · {day}</p>;
}

/** Where changes are kept, who is signed in, and the way out. */
function Foot() {
  const { tr, language } = useLanguage();
  const { currentUser, logout } = useAuth();
  const { saveMode, pendingCount, syncStatus } = useOfflineSync();
  const { needsSignIn } = useDesk();
  const navigate = useNavigate();
  const [text, Icon] =
    saveMode === 'device' ? [tr('Saved on this device', 'এই ডিভাইসে সংরক্ষিত'), HardDrive] as const
      : saveMode === 'server' && needsSignIn ? [tr('Not signed in to the server', 'সার্ভারে সাইন ইন করা হয়নি'), Server] as const
      : syncStatus === 'syncing' ? [tr('Sending changes', 'পরিবর্তন পাঠানো হচ্ছে'), RefreshCw] as const
      : pendingCount ? [tr(`${pendingCount} waiting to be sent`, `${formatNumber(pendingCount, 'bn')}টি পাঠানো বাকি`), saveMode === 'server' ? Server : CloudOff] as const
      : saveMode === 'server' ? [tr('Up to date with the server', 'সার্ভারের সঙ্গে মিল আছে'), Server] as const
      : [tr('Server not answering', 'সার্ভার সাড়া দিচ্ছে না'), CloudOff] as const;
  const signOut = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };
  return (
    <div className="shrink-0 border-t border-line text-sm">
      <Link to="/admin/settings#sync" className="flex min-h-11 items-center gap-3 px-5 text-ink-3 hover:text-ink"><Icon className="size-4 shrink-0" strokeWidth={1.6} /><span className="min-w-0 leading-tight">{text}</span></Link>
      <div className="flex items-center border-t border-line pl-5">
        <Link to="/admin/settings#profile" className="min-w-0 flex-1 py-3 leading-tight hover:underline hover:underline-offset-4"><span className="block truncate font-semibold">{currentUser?.full_name}</span><span className="block truncate text-xs text-ink-3">{currentUser?.is_demo ? tr('Sample console', 'নমুনা কনসোল') : tr('Administrator', 'অ্যাডমিন')}</span></Link>
        <button type="button" onClick={signOut} title={tr('Sign out', 'সাইন আউট')} aria-label={tr('Sign out', 'সাইন আউট')} className="rounded-lg grid size-14 shrink-0 place-items-center text-ink-3 hover:bg-sunken hover:text-ink"><LogOut className="size-[18px]" strokeWidth={1.6} /></button>
      </div>
    </div>
  );
}

/** One line under the header, only when the server wants something. */
function Strip() {
  const { tr } = useLanguage();
  const { saveMode, recheckConnectivity } = useOfflineSync();
  const { needsSignIn, start } = useDesk();
  const [checking, setChecking] = useState(false);
  if (saveMode === 'server' ? !needsSignIn : saveMode === 'device') return null;
  const signIn = saveMode === 'server';
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-line bg-surface px-4 py-1.5 text-sm text-ink-2 lg:px-6">
      <p>{signIn ? tr('The server is ready. Sign in to it to see its records and send yours.', 'সার্ভার প্রস্তুত। এর তথ্য দেখতে ও আপনার পরিবর্তন পাঠাতে সাইন ইন করুন।') : tr('The server is not answering. Your changes are saved here and will be sent when it is back.', 'সার্ভার সাড়া দিচ্ছে না। আপনার পরিবর্তন এখানে সংরক্ষিত আছে, সার্ভার ফিরলে পাঠানো হবে।')}</p>
      <button
        type="button"
        disabled={checking}
        className="min-h-9 font-semibold text-ink underline decoration-leaf decoration-2 underline-offset-4"
        onClick={async () => {
          if (signIn) return start({ kind: 'server' });
          setChecking(true);
          await recheckConnectivity();
          setChecking(false);
        }}
      >
        {signIn ? tr('Sign in', 'সাইন ইন') : checking ? tr('Checking', 'দেখা হচ্ছে') : tr('Check again', 'আবার দেখুন')}
      </button>
    </div>
  );
}

const READ_KEY = 'agrihub_read_alerts';

function Notices({ needs }: { needs: ReturnType<typeof needsOf> }) {
  const { language, tr } = useLanguage();
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(READ_KEY) || '[]');
      return Array.isArray(saved) ? saved.map(String) : [];
    } catch {
      return [];
    }
  });
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { pathname, search } = useLocation();
  const { task } = useDesk();
  useEffect(() => setOpen(false), [pathname, search, task]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: globalThis.MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const unread = needs.filter((n) => !read.includes(n.key));
  const markAll = useCallback(() => {
    const keys = needs.map((n) => n.key); // what is solved drops out of the list by itself
    setRead(keys);
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(keys));
    } catch {
      // Private browsing: read for this visit.
    }
  }, [needs]);
  const toggle = (e: MouseEvent) => {
    e.stopPropagation();
    setOpen(!open);
  };
  return (
    <div ref={box}>
      <button ref={button} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" aria-label={unread.length ? tr(`Notices, ${unread.length} new`, `নোটিশ, নতুন ${formatNumber(unread.length, 'bn')}টি`) : tr('Notices', 'নোটিশ')} className="rounded-xl relative grid size-11 place-items-center text-ink-2 hover:bg-sunken hover:text-ink">
        <Bell className="size-[18px]" strokeWidth={1.6} />
        {unread.length > 0 && <span className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-bright px-1 text-[11px] font-bold text-night">{formatNumber(unread.length, language)}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label={tr('Notices', 'নোটিশ')} className="rounded-xl absolute inset-x-2 top-[calc(100%+0.25rem)] z-40 border border-line bg-surface shadow-xl sm:left-auto sm:right-4 sm:w-[30rem]">
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4">
            <p className="label text-ink">{unread.length ? tr(`${unread.length} new`, `নতুন ${formatNumber(unread.length, 'bn')}টি`) : tr('Nothing new', 'নতুন কিছু নেই')}</p>
            {unread.length > 0 && <button type="button" onClick={markAll} className="min-h-10 text-sm font-semibold text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">{tr('Mark all as read', 'সব পড়া হয়েছে')}</button>}
          </div>
          <div className="max-h-[min(28rem,65dvh)] overflow-y-auto">
            {needs.length ? <NeedList needs={[...unread, ...needs.filter((n) => read.includes(n.key))]} /> : <p className="px-4 py-10 text-center text-ink-2">{tr('Everything is in order.', 'সব ঠিক আছে।')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** First passwords come from the server once. They are shown until someone says they have them. */
function IssuedPasswords() {
  const { tr } = useLanguage();
  const { issuedPasswords, dismissIssuedPasswords } = useOfflineSync();
  return (
    <Dialog open={issuedPasswords.length > 0} onClose={() => undefined} title={tr('First password', 'প্রথম পাসওয়ার্ড')} footer={<button type="button" className="agri-btn agri-btn-primary w-full sm:w-auto" onClick={dismissIssuedPasswords}>{tr('I have written it down', 'লিখে রেখেছি')}</button>}>
      <p className="text-ink-2">{tr('Give this to the member. It is shown only now and is not kept anywhere.', 'সদস্যকে এটি দিন। শুধু এখনই দেখানো হচ্ছে, কোথাও রাখা হয় না।')}</p>
      <dl className="mt-4 divide-y divide-line border-y border-line">
        {issuedPasswords.map((p) => <div key={p.name + p.password} className="flex flex-wrap items-center justify-between gap-3 py-3"><dt className="font-semibold">{p.name}</dt><dd className="select-all font-mono text-lg">{p.password}</dd></div>)}
      </dl>
    </Dialog>
  );
}

function Toast() {
  const { message } = useDesk();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 top-[4.75rem] z-[130] flex justify-center lg:bottom-6 lg:left-[232px] lg:top-auto lg:justify-start">
      <AnimatePresence>
        {message && (
          <motion.p key={message.id} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className={`max-w-md border-l-4 bg-ink px-4 py-3 text-sm font-medium text-canvas shadow-xl ${message.ok ? 'border-leaf' : 'border-chili'}`}>{message.text}</motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
