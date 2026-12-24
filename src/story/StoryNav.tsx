import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { motion, useReducedMotion, useScroll } from 'motion/react';
import { Logo } from '../brand/Logo';
import { LanguageSwitch, ThemeButton, portalPathFor } from '../components/public/Navbar';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Dialog } from '../ui';
import { useWipeTo } from '../ui/wipe';

export default function StoryNav() {
  const { tr } = useLanguage();
  const { currentUser } = useAuth();
  const go = useWipeTo();
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const [dark, setDark] = useState(true);
  const [active, setActive] = useState('top');
  const [past, setPast] = useState(false);
  const [moved, setMoved] = useState(false);
  const [menu, setMenu] = useState(false);
  const raf = useRef(0);

  const chapters: [string, string][] = [
    ['top', tr('AgriHub', 'অ্যাগ্রিহাব')],
    ['field', tr('The field', 'মাঠ')],
    ['scattered', tr('Seven places', 'সাত জায়গায়')],
    ['record', tr('One record', 'এক খাতা')],
    ['market', tr('The market', 'বাজার')],
    ['cold', tr('The truck', 'ট্রাক')],
    ['price', tr('The price', 'দাম')],
    ['people', tr('The people', 'মানুষ')],
    ['loop', tr('The next order', 'পরের অর্ডার')],
    ['season', tr('The season', 'মৌসুম')],
    ['start', tr('Start', 'শুরু')]
  ];

  // The header takes the theme of whatever section is under it.
  useEffect(() => {
    const check = () => {
      raf.current = 0;
      const mid = innerHeight / 2;
      let here = '';
      for (const el of document.querySelectorAll<HTMLElement>('[data-story], footer[data-theme]')) {
        const r = el.getBoundingClientRect();
        if (r.top <= 34 && r.bottom > 34) setDark(el.dataset.theme === 'dark');
        if (el.id && r.top <= mid && r.bottom > mid) here = el.id;
      }
      setActive(here);
      setPast(scrollY > innerHeight * 0.75);
      setMoved(scrollY > 90);
    };
    const queue = () => { if (!raf.current) raf.current = requestAnimationFrame(check); };
    check();
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    // some chapters change theme while pinned
    const mo = new MutationObserver(queue);
    const main = document.getElementById('main');
    if (main) mo.observe(main, { subtree: true, attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      mo.disconnect();
      cancelAnimationFrame(raf.current);
      raf.current = 0;
      removeEventListener('scroll', queue);
      removeEventListener('resize', queue);
    };
  }, []);

  const jump = (e: React.MouseEvent, id: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    history.replaceState(history.state, '', id === 'top' ? '/' : `/#${id}`);
    document.getElementById(id)?.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
  };

  const theme = dark ? 'dark' : 'light';
  const pages: [string, string][] = [
    ['/marketplace', tr('Market', 'বাজার')],
    ['/how-it-works', tr('How it works', 'যেভাবে চলে')],
    ['/network', tr('Hubs and routes', 'হাব ও রুট')],
    ['/track', tr('Track a shipment', 'চালান ট্র্যাক করুন')],
    ['/contact', tr('Contact', 'যোগাযোগ')]
  ];
  const account: [string, string] = currentUser
    ? [portalPathFor(currentUser.role), tr('My workspace', 'আমার ওয়ার্কস্পেস')]
    : ['/login', tr('Sign in', 'সাইন ইন')];

  return (
    <>
      <div aria-hidden="true" data-theme={theme} className={`pointer-events-none fixed inset-x-0 top-0 z-30 h-20 bg-canvas/70 backdrop-blur-[12px] transition-[opacity,background-color] duration-500 [mask-image:linear-gradient(black_50%,transparent)] ${moved ? 'opacity-100' : 'opacity-0'}`} />
      <header data-theme={theme} className="fixed inset-x-0 top-0 z-40 text-ink transition-colors duration-500">
        <motion.div aria-hidden="true" style={{ scaleX: scrollYProgress }} className="absolute inset-x-0 top-0 h-[2px] origin-left bg-grain" />
        <div className="flex h-[4.25rem] items-center justify-between gap-2 px-5 sm:px-8 lg:px-10">
          <a href="/" onClick={(e) => jump(e, 'top')} aria-label={tr('AgriHub, back to the top', 'অ্যাগ্রিহাব, শুরুতে ফিরুন')} className="flex min-h-11 shrink-0 items-center">
            <Logo size={30} />
          </a>
          <div className="flex items-center gap-1 sm:gap-2">
            <Link
              to="/marketplace"
              onClick={(e) => go(e, '/marketplace')}
              tabIndex={past ? undefined : -1}
              aria-hidden={!past}
              className={`agri-btn agri-btn-accent !min-h-11 !px-4 !transition-all duration-300 ${past ? 'opacity-100' : 'pointer-events-none -translate-y-2 opacity-0'}`}
            >
              {tr('Open the market', 'বাজার খুলুন')}
            </Link>
            <div className="hidden sm:block"><LanguageSwitch /></div>
            <Link to={account[0]} className="hidden min-h-11 items-center px-2 text-[15px] font-semibold underline-offset-8 hover:underline md:inline-flex">{account[1]}</Link>
            <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" aria-expanded={menu} aria-label={tr('Menu', 'মেনু')} className="-mr-2.5 grid size-11 place-items-center hover:text-grain">
              <Menu className="size-[22px]" strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </header>

      <nav data-theme={theme} aria-label={tr('Chapters', 'অধ্যায়')} className={`fixed right-0 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end text-ink transition-opacity duration-500 lg:flex ${past ? 'opacity-100' : 'pointer-events-none invisible opacity-0'}`}>
        {chapters.map(([id, label]) => (
          <a key={id} href={`#${id}`} onClick={(e) => jump(e, id)} aria-current={active === id ? 'true' : undefined} aria-label={label} className="group flex h-7 items-center justify-end gap-3 pl-3 pr-4">
            <span aria-hidden="true" className="pointer-events-none translate-x-2 whitespace-nowrap bg-surface px-2 py-0.5 text-[13px] font-semibold opacity-0 shadow-sm transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">{label}</span>
            <span aria-hidden="true" className={`h-[2px] w-7 origin-right transition-transform duration-300 ${active === id ? 'bg-grain' : 'scale-x-[0.4] bg-ink/45 group-hover:scale-x-75 group-focus-visible:scale-x-75'}`} />
          </a>
        ))}
      </nav>

      <Dialog open={menu} onClose={() => setMenu(false)} title={tr('Menu', 'মেনু')} side>
        <nav aria-label={tr('Site', 'সাইট')} className="-mt-3 divide-y divide-line">
          {pages.map(([to, label]) => (
            <Link key={to} to={to} onClick={(e) => { if (to === '/marketplace') void go(e, to); setMenu(false); }} className="display flex min-h-[3.75rem] items-center text-[1.75rem] hover:text-grain">{label}</Link>
          ))}
          <Link to={account[0]} onClick={() => setMenu(false)} className="display flex min-h-[3.75rem] items-center text-[1.75rem] hover:text-grain">{account[1]}</Link>
          {!currentUser && <Link to="/register" onClick={() => setMenu(false)} className="display flex min-h-[3.75rem] items-center text-[1.75rem] hover:text-grain">{tr('Create an account', 'অ্যাকাউন্ট খুলুন')}</Link>}
        </nav>
        <div className="mt-5 flex items-center gap-2"><span className="sm:hidden"><LanguageSwitch /></span><ThemeButton /><span className="text-sm text-ink-3">{tr('Theme for the rest of the site', 'সাইটের বাকি অংশের থিম')}</span></div>
      </Dialog>
    </>
  );
}
