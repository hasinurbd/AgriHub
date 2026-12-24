/* "Ask AgriHub": a small button on every public page, and the panel it opens. Answers come from
   src/lib/assistant.ts. When a language model is set up on the server, open questions go there first. */
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUp, ArrowUpRight, Eraser, RotateCcw, X } from 'lucide-react';
import { resolveChatApiUrl } from '../../api';
import { useLanguage, type Language } from '../../context/LanguageContext';
import { INITIAL_LOGISTICS, INITIAL_PRODUCTS, INITIAL_WAREHOUSES, type LogisticsShipment, type ProductItem } from '../../mockData';
import { answer, contextFor, openers, replyLanguage, type Answer, type LotFilter, type SiteData } from '../../lib/assistant';
import { ensureOfflineDbSeeded, offlineDb } from '../../lib/offlineDb';
import { useMedia } from '../../ui/hooks';
import { formatCurrency, formatTemp, formatUnit } from '../../utils/formatters';
import { districtName, districtOf } from '../market/places';
import { lotTitle, placeText } from '../market/names';

type Turn =
  | { id: number; from: 'visitor'; text: string }
  | { id: number; from: 'site'; answer: Answer; question: string; model: boolean; failed: boolean };

const SAMPLE: SiteData = { lots: INITIAL_PRODUCTS, shipments: INITIAL_LOGISTICS, hubs: INITIAL_WAREHOUSES };

async function readSite(): Promise<SiteData> {
  try {
    await ensureOfflineDbSeeded();
    const [lots, shipments, hubs] = await Promise.all([offlineDb.products.toArray(), offlineDb.shipments.toArray(), offlineDb.warehouses.toArray()]);
    return { lots, shipments, hubs: hubs.length ? hubs : SAMPLE.hubs };
  } catch {
    return SAMPLE; // storage is blocked, as in some private windows
  }
}

/** Asked once per visit. Hosts without the function answer with a page, which counts as no. */
let modelReady: Promise<boolean> | null = null;
const hasModel = () =>
  (modelReady ??= fetch(resolveChatApiUrl(), { headers: { Accept: 'application/json' } })
    .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null))
    .then((body) => body?.assistant === true)
    .catch(() => false));

async function askModel(message: string, language: Language, turns: Turn[], context: string, signal: AbortSignal): Promise<string | null> {
  try {
    const response = await fetch(resolveChatApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
      body: JSON.stringify({
        message,
        language,
        context,
        history: turns.slice(-8).map((t) => (t.from === 'visitor' ? { role: 'user', text: t.text } : { role: 'model', text: t.answer.text }))
      })
    });
    const body = await response.json();
    return body?.success && typeof body.reply === 'string' ? body.reply : null;
  } catch {
    return null;
  }
}

export default function AgriAssistantWidget() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  // The footer offers the assistant too, for pages where the floating button has to step aside.
  useEffect(() => {
    const ask = () => setOpen(true);
    window.addEventListener('agrihub:ask', ask);
    return () => window.removeEventListener('agrihub:ask', ask);
  }, []);
  const launcher = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus({ preventScroll: true }));
  }, []);
  // The console has its own search and no visitors.
  if (pathname.startsWith('/admin')) return null;
  return (
    <>
      <Launcher ref={launcher} open={open} onOpen={() => setOpen(true)} />
      <AnimatePresence>{open && <Panel onClose={close} />}</AnimatePresence>
    </>
  );
}

const CONTROL = 'a[href],button,input,select,textarea,label,[role="button"],[role="slider"],[role="tab"],summary';
/** Pages composed to the edges of the screen, where the button may not cover text or drawings either. */
const COMPOSED = ['/', '/how-it-works', '/farmer', '/buyer', '/logistics'];

const hasOwnText = (el: Element) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());

/** What the button would sit on: nothing, a bar stuck to the bottom (its top edge), or something it must not cover. */
function under(box: DOMRect, self: Element, composed: boolean): 'free' | 'blocked' | number {
  let bar: number | null = null;
  for (const x of [box.left + 2, box.left + box.width / 2, box.right - 2]) {
    for (const y of [box.top + 2, box.top + box.height / 2, box.bottom - 2]) {
      for (const el of document.elementsFromPoint(x, y)) {
        if (self.contains(el) || el.closest('[role="dialog"]')) continue;
        for (let up: Element | null = el; up && up !== document.body; up = up.parentElement) {
          const { position } = getComputedStyle(up);
          if (position !== 'fixed' && position !== 'sticky') continue;
          const r = up.getBoundingClientRect();
          if (r.height < window.innerHeight * 0.4 && r.bottom >= window.innerHeight - 24) bar = Math.min(bar ?? Infinity, r.top);
        }
        if (bar !== null) continue;
        // A large card is fine: most of it stays free to tap.
        const control = el.closest(CONTROL);
        if (control && control.getBoundingClientRect().height < 96) return 'blocked';
        if (composed && (hasOwnText(el) || el.closest('svg,img,canvas,video'))) return 'blocked';
      }
    }
  }
  return bar ?? 'free';
}

/** On the story: during the hero, and while a chapter is pinned and uses the whole screen. */
function storyNeedsTheScreen(): boolean {
  const height = window.innerHeight;
  const hero = document.getElementById('top');
  if (!hero || hero.getBoundingClientRect().bottom > 0) return true;
  return [...document.querySelectorAll('[data-story]')].some((el) => {
    const r = el.getBoundingClientRect();
    return r.height > height * 1.4 && r.top < height - 60 && r.bottom > height - 60 && [...el.children].some((c) => getComputedStyle(c).position === 'sticky');
  });
}

function Launcher({ ref, open, onOpen }: { ref: React.RefObject<HTMLButtonElement | null>; open: boolean; onOpen: () => void }) {
  const { tr } = useLanguage();
  const { pathname } = useLocation();
  const story = pathname === '/';
  // Small where a label would sit on the page's own text.
  const small = story || ['/docs', '/farmer', '/buyer', '/logistics'].includes(pathname);
  const [place, setPlace] = useState<{ away: boolean; lift: number }>({ away: true, lift: 0 });

  // Steps aside for the page's own controls, and while someone is typing on a phone.
  useEffect(() => {
    let timer = 0, again = 0;
    const check = () => {
      const el = ref.current;
      if (!el) return;
      const gap = parseFloat(getComputedStyle(el).bottom) || 0;
      const width = el.offsetWidth, height = el.offsetHeight;
      const boxAt = (lift: number) => new DOMRect(document.documentElement.clientWidth - gap - width, window.innerHeight - gap - lift - height, width, height);
      const composed = COMPOSED.includes(pathname);
      const typing = window.innerWidth < 640 && document.activeElement?.matches('input,textarea,select');
      let away = Boolean(typing) || (story && storyNeedsTheScreen()), lift = 0;
      if (!away) {
        let found = under(boxAt(0), el, composed);
        if (typeof found === 'number') {
          lift = Math.round(window.innerHeight - found);
          found = under(boxAt(lift), el, composed);
        }
        away = found !== 'free';
      }
      setPlace((now) => (now.away === away && now.lift === lift ? now : { away, lift }));
    };
    const soon = () => {
      clearTimeout(timer);
      clearTimeout(again);
      timer = window.setTimeout(check, 80);
      again = window.setTimeout(check, 500); // a bar that slides in is only in place by then
    };
    // The story hides it at once, because a pinned chapter can start between two checks.
    const onScroll = () => {
      if (story && storyNeedsTheScreen()) setPlace((now) => (now.away ? now : { ...now, away: true }));
      soon();
    };
    soon();
    const others = ['resize', 'focusin', 'focusout', 'load'] as const;
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    for (const name of others) window.addEventListener(name, soon, { passive: true, capture: true });
    const grown = new ResizeObserver(soon);
    grown.observe(document.body);
    return () => {
      clearTimeout(timer);
      clearTimeout(again);
      window.removeEventListener('scroll', onScroll, { capture: true });
      for (const name of others) window.removeEventListener(name, soon, { capture: true });
      grown.disconnect();
    };
  }, [ref, pathname, story]);

  const hidden = place.away || open;
  return (
    <button
      ref={ref}
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={tr('Ask AgriHub', 'অ্যাগ্রিহাবকে জিজ্ঞাসা করুন')}
      style={{ transform: `translateY(${hidden ? 8 - place.lift : -place.lift}px)` }}
      className={`no-print fixed z-40 flex items-center justify-center gap-2.5 border border-canvas/30 bg-ink text-canvas shadow-[0_6px_24px_-8px_rgb(0_0_0/0.45)] transition-[transform,opacity,background-color] duration-200 hover:bg-leaf hover:text-on-leaf focus-visible:opacity-100 ${small ? 'bottom-2 right-2 size-11' : 'bottom-3 right-3 h-12 min-w-12 sm:bottom-5 sm:right-5 sm:px-4'} ${hidden ? 'pointer-events-none opacity-0' : ''}`}
      tabIndex={open || (story && place.away) ? -1 : 0}
    >
      <AskMark />
      {!small && <span className="hidden text-sm font-semibold sm:inline">{tr('Ask AgriHub', 'জিজ্ঞাসা করুন')}</span>}
    </button>
  );
}

/** A question mark drawn as a sprout: the stem is the hook, the seed is the dot. */
function AskMark({ className = 'size-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <path d="M10 13.4V11c0-1.6 3.6-2.1 3.6-5.1A3.7 3.7 0 0 0 9.9 2.3C7.9 2.3 6.4 3.6 6.2 5.5" />
      <path d="M10 11C8.3 11 6.3 10.2 6 8.2c1.9-.2 3.7.8 4 2.8Z" fill="currentColor" stroke="none" />
      <circle cx="10" cy="16.8" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* ---------- Panel ---------- */

function Panel({ onClose }: { onClose: () => void }) {
  const { language, tr } = useLanguage();
  const phone = useMedia('(max-width: 639px)');
  const reduce = useReducedMotion();
  const [turns, setTurns] = useState<Turn[]>(conversation.turns);
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [spoken, setSpoken] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);

  const keep = useCallback((next: Turn[]) => {
    conversation.turns = next;
    setTurns(next);
  }, []);

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    void hasModel();
    return () => pending.current?.abort();
  }, []);

  // A phone gets a full sheet: the page behind it stays still and out of the tab order.
  useEffect(() => {
    const before = document.body.style.overflow;
    if (phone) document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]:not([data-ask-panel])')) {
        e.preventDefault();
        onClose();
      }
      if (e.key !== 'Tab' || !phone || !box.current) return;
      const stops = [...box.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),textarea')].filter((el) => el.offsetParent);
      const first = stops[0], last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener('keydown', onKey);
    };
  }, [phone, onClose]);

  // Follows the answer down, but never past the question it belongs to.
  const toEnd = useCallback(() => {
    const el = list.current;
    if (!el) return;
    const question = [...el.querySelectorAll<HTMLElement>('[data-question]')].pop();
    el.scrollTop = Math.min(el.scrollHeight, question ? question.offsetTop - el.offsetTop : 0);
  }, []);
  useEffect(toEnd, [turns, waiting, toEnd]);

  const send = async (question: string, history = turns) => {
    const text = question.trim().slice(0, 1000);
    if (!text || waiting) return;
    setDraft('');
    const asked: Turn[] = [...history, { id: conversation.next++, from: 'visitor', text }];
    keep(asked);
    setWaiting(true);
    const stop = (pending.current = new AbortController());

    const lastSite = [...history].reverse().find((t) => t.from === 'site');
    const before: LotFilter | undefined = lastSite?.from === 'site' ? lastSite.answer.filter : undefined;
    const [data] = await Promise.all([readSite(), new Promise((done) => setTimeout(done, reduce ? 0 : 260))]);
    const own = answer(text, data, language, before);
    let model = false, failed = false, result = own;
    if (!own.exact && (await hasModel()) && !stop.signal.aborted) {
      const reply = await askModel(text, replyLanguage(text, language), history, contextFor(text, data, before), stop.signal);
      if (reply) {
        result = { ...own, text: reply, understood: true };
        model = true;
      } else failed = !own.understood;
    }
    if (stop.signal.aborted) return;
    setWaiting(false);
    setSpoken(result.text);
    keep([...asked, { id: conversation.next++, from: 'site', answer: result, question: text, model, failed }]);
  };

  const retry = (turn: Extract<Turn, { from: 'site' }>) => {
    const at = turns.findIndex((t) => t.id === turn.id);
    void send(turn.question, turns.slice(0, Math.max(0, at - 1)));
  };

  const clear = () => {
    pending.current?.abort();
    setWaiting(false);
    setSpoken('');
    keep([]);
    input.current?.focus();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(draft);
  };

  const lastId = turns[turns.length - 1]?.id;
  return (
    <motion.div
      ref={box}
      role="dialog"
      data-ask-panel
      aria-modal={phone || undefined}
      aria-labelledby="ask-title"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
      transition={{ duration: 0.26, ease: [0.2, 0.7, 0.2, 1] }}
      className="no-print fixed inset-0 z-[90] flex flex-col bg-surface text-ink sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[min(41rem,calc(100dvh-6rem))] sm:w-[25.5rem] sm:border sm:border-ink/25 sm:shadow-[0_24px_70px_-24px_rgb(0_0_0/0.5)]"
    >
      <header className="flex items-center gap-3 border-b border-line py-2 pl-5 pr-2">
        <h2 id="ask-title" className="display min-w-0 flex-1 text-[1.6rem]">
          {language === 'bn' ? <>অ্যাগ্রিহাবকে <em className="text-leaf">জিজ্ঞাসা</em></> : <>Ask <em className="text-leaf">AgriHub</em></>}
        </h2>
        {turns.length > 0 && (
          <button type="button" onClick={clear} className="agri-btn agri-btn-ghost agri-btn-sm min-h-11" aria-label={tr('Clear the conversation', 'কথোপকথন মুছুন')}>
            <Eraser className="size-4" strokeWidth={1.75} aria-hidden="true" />
            {tr('Clear', 'মুছুন')}
          </button>
        )}
        <button type="button" onClick={onClose} className="grid size-11 shrink-0 place-items-center text-ink-2 hover:bg-sunken hover:text-ink" aria-label={tr('Close', 'বন্ধ করুন')}>
          <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5" tabIndex={-1}>
        {turns.length === 0 && !waiting ? (
          <Welcome onAsk={(q) => void send(q)} />
        ) : (
          <ol>
            {turns.map((turn, i) =>
              turn.from === 'visitor' ? (
                <li key={turn.id} data-question className={`pb-1 pt-4 ${i ? 'border-t border-line' : ''}`}>
                  <p className="display whitespace-pre-wrap break-words text-[1.3rem] leading-snug">{turn.text}</p>
                </li>
              ) : (
                <li key={turn.id} className="pb-5">
                  <Reply
                    turn={turn}
                    live={turn.id === lastId}
                    onGrow={toEnd}
                    onAsk={(q) => void send(q)}
                    onRetry={() => retry(turn)}
                    onVisit={() => phone && onClose()}
                  />
                </li>
              )
            )}
            {waiting && (
              <li className="flex items-center gap-2 pb-6 pt-1 text-sm text-ink-3">
                <span className="pulse-dot size-2 rounded-full bg-leaf" aria-hidden="true" />
                {tr('Looking it up', 'খুঁজে দেখছি')}
              </li>
            )}
          </ol>
        )}
      </div>
      <p className="sr-only" role="status">{spoken}</p>

      <form onSubmit={submit} className="border-t border-line px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="flex items-end gap-2">
          <label htmlFor="ask-input" className="sr-only">{tr('Your question', 'আপনার প্রশ্ন')}</label>
          <textarea
            id="ask-input"
            ref={input}
            rows={1}
            maxLength={1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(draft);
              }
            }}
            placeholder={tr('A crop, a price, a tracking code', 'ফসল, দাম বা ট্র্যাকিং কোড')}
            className="agri-input field-sizing-content max-h-32 resize-none bg-canvas"
            enterKeyHint="send"
          />
          <button type="submit" disabled={!draft.trim() || waiting} className="agri-btn agri-btn-primary size-11 shrink-0 p-0" aria-label={tr('Send', 'পাঠান')}>
            <ArrowUp className="size-5" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </form>
    </motion.div>
  );
}

/** Kept while the page is open, so closing the panel does not lose the answers. */
const conversation: { turns: Turn[]; next: number } = { turns: [], next: 1 };

function Welcome({ onAsk }: { onAsk: (question: string) => void }) {
  const { language, tr } = useLanguage();
  return (
    <div className="py-6">
      <p className="text-pretty text-ink-2">
        {tr('Ask about lots on sale, prices, orders, delivery or a truck on the road. English and Bangla both work.', 'বিক্রির লট, দাম, অর্ডার, ডেলিভারি বা পথে থাকা ট্রাক নিয়ে প্রশ্ন করুন। বাংলা ও ইংরেজি দুটোই চলবে।')}
      </p>
      <ul className="mt-5 border-t border-line">
        {openers(language).map((q) => (
          <li key={q} className="border-b border-line">
            <button type="button" onClick={() => onAsk(q)} className="group flex min-h-13 w-full items-center justify-between gap-3 py-2.5 text-left hover:text-leaf">
              <span className="display text-[1.2rem] leading-snug">{q}</span>
              <ArrowUp className="size-4 shrink-0 rotate-45 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-leaf" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Reply({ turn, live, onGrow, onAsk, onRetry, onVisit }: { turn: Extract<Turn, { from: 'site' }>; live: boolean; onGrow: () => void; onAsk: (q: string) => void; onRetry: () => void; onVisit: () => void }) {
  const { tr } = useLanguage();
  const { answer: a } = turn;
  const [done, setDone] = useState(!live);
  return (
    <div lang={a.language} className="pt-1">
      <Written text={a.text} instant={!live} onStep={onGrow} onDone={() => setDone(true)} onVisit={onVisit} />
      {done && (
        <motion.div initial={live ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} onAnimationComplete={() => live && onGrow()}>
          {a.trip && <Trip trip={a.trip} language={a.language} />}
          {a.lots.length > 0 && (
            <ul className="mt-3 border-t border-line">
              {a.lots.map((lot) => <LotRow key={lot.id} lot={lot} language={a.language} onVisit={onVisit} />)}
            </ul>
          )}
          {a.links.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-x-5">
              {a.links.map((l) => (
                <Link key={l.to} to={l.to} onClick={onVisit} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-leaf underline decoration-leaf/35 underline-offset-4 hover:decoration-leaf">
                  {l.label}
                </Link>
              ))}
            </p>
          )}
          {turn.model && <p className="mt-1 text-[0.8125rem] text-ink-3">{tr('Written by an AI from the site’s records. Check the lot page before you order.', 'সাইটের তথ্য থেকে এআই লিখেছে। অর্ডারের আগে লটের পাতা দেখে নিন।')}</p>}
          {turn.failed && live && (
            <button type="button" onClick={onRetry} className="agri-btn agri-btn-secondary agri-btn-sm mt-2 min-h-11">
              <RotateCcw className="size-4" strokeWidth={1.75} aria-hidden="true" />
              {tr('Ask again', 'আবার জিজ্ঞাসা করুন')}
            </button>
          )}
          {live && a.followUps.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label={tr('Ask next', 'এরপর জিজ্ঞাসা করুন')}>
              {a.followUps.map((q) => (
                <li key={q}>
                  <button type="button" onClick={() => onAsk(q)} className="min-h-11 border border-line px-3 py-1.5 text-left text-sm text-ink-2 hover:border-ink hover:bg-ink hover:text-canvas">{q}</button>
                </li>
              ))}
            </ul>
          )}
        </motion.div>
      )}
    </div>
  );
}

/** Text that arrives a few words at a time. Screen readers get it whole from the status line instead. */
function Written({ text, instant, onStep, onDone, onVisit }: { text: string; instant: boolean; onStep: () => void; onDone: () => void; onVisit: () => void }) {
  const reduce = useReducedMotion();
  const parts = text.split(/(?<=\s)/);
  const [shown, setShown] = useState(instant || reduce ? parts.length : 0);
  const callbacks = useRef({ onStep, onDone });
  callbacks.current = { onStep, onDone };

  useEffect(() => {
    if (shown >= parts.length) {
      callbacks.current.onDone();
      return;
    }
    const size = Math.max(1, Math.round(parts.length / 45));
    const timer = setTimeout(() => {
      setShown((n) => Math.min(parts.length, n + size));
      callbacks.current.onStep();
    }, 28);
    return () => clearTimeout(timer);
  }, [shown, parts.length]);

  const writing = shown < parts.length;
  return (
    <p className="whitespace-pre-line text-pretty leading-relaxed text-ink-2">
      {withLinks(parts.slice(0, shown).join(''), onVisit)}
      {writing && <span className="caret ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] bg-leaf" aria-hidden="true" />}
    </p>
  );
}

const PATH = /(\/(?:marketplace|track|register|login|contact|network|how-it-works|forgot-password|buyer|farmer|logistics)(?:\/[A-Za-z0-9._-]*[A-Za-z0-9])?)(?![\w/])/g;

/** Site addresses inside a sentence become links. */
function withLinks(text: string, onVisit: () => void): ReactNode[] {
  return text.split(PATH).map((part, i) =>
    i % 2 ? <Link key={i} to={part} onClick={onVisit} className="font-semibold text-leaf underline underline-offset-4">{part}</Link> : part
  );
}

function LotRow({ lot, language, onVisit }: { lot: ProductItem; language: Language; onVisit: () => void }) {
  const district = districtOf(lot.farmLocation);
  return (
    <li className="border-b border-line">
      <Link to={`/marketplace/${encodeURIComponent(lot.batchNumber)}`} onClick={onVisit} className="group flex items-center gap-3 py-3 hover:text-leaf">
        <span className="min-w-0 flex-1">
          <span className="display block text-[1.15rem] leading-tight">{lotTitle(lot.title, language)}</span>
          <span className="mt-1 block text-[0.8125rem] text-ink-3">
            {district ? districtName(district, language) : lot.farmLocation}, {formatTemp(lot.storageTempCelsius, language)}
            {lot.isOrganic && <>, <span className="text-leaf">{language === 'bn' ? 'অর্গানিক' : 'organic'}</span></>}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className={`block font-semibold tabular-nums ${language === 'bn' ? '' : 'font-mono text-sm'}`}>{formatCurrency(lot.unitPrice, language)}</span>
          <span className="block text-[0.8125rem] text-ink-3">{language === 'bn' ? `প্রতি ${formatUnit(lot.unitType, 'bn')}` : `per ${lot.unitType}`}</span>
        </span>
        <ArrowUpRight className="size-4 shrink-0 text-ink-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-leaf" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </li>
  );
}

const SHARE: Record<LogisticsShipment['status'], number> = { assigned: 0, dispatched: 0.2, in_transit: 0.55, customs_inspection: 0.5, delayed: 0.45, arrived: 1, delivered: 1 };

/** The road as one line, with the truck where its status puts it. */
function Trip({ trip, language }: { trip: LogisticsShipment; language: Language }) {
  const share = SHARE[trip.status];
  const moving = trip.status === 'in_transit' || trip.status === 'dispatched';
  const warm = trip.status !== 'assigned' && trip.currentTempCelsius > trip.targetTempCelsius + 1.5;
  const x = 6 + share * 308;
  return (
    <div className="mt-4 border-y border-line py-3">
      <svg viewBox="0 0 320 20" className="block w-full" aria-hidden="true">
        <line x1="6" x2="314" y1="10" y2="10" className="stroke-line" strokeWidth="2" />
        <line x1="6" x2={x} y1="10" y2="10" className={`${warm ? 'stroke-chili' : 'stroke-leaf'} ${moving ? 'flow' : ''}`} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="6" cy="10" r="4" className="fill-surface stroke-ink" strokeWidth="1.5" />
        <circle cx="314" cy="10" r="4" className="fill-surface stroke-ink" strokeWidth="1.5" />
        <circle cx={x} cy="10" r="6" className={warm ? 'fill-chili' : 'fill-leaf'} />
      </svg>
      <div className="mt-1 flex justify-between gap-4 text-[0.8125rem] text-ink-3">
        <span>{placeText(trip.originHub, language)}</span>
        <span className="text-right">{placeText(trip.destinationHub, language)}</span>
      </div>
      {trip.status !== 'assigned' && (
        <p className={`mt-1 font-mono text-lg font-semibold ${warm ? 'text-chili' : 'text-ink'}`}>
          {formatTemp(trip.currentTempCelsius, language)}
          <span className="font-sans text-sm font-normal text-ink-3"> / {formatTemp(trip.targetTempCelsius, language)}</span>
        </p>
      )}
    </div>
  );
}
