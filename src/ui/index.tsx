/* Shared controls. Reach for these before writing a new one. */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export type Tone = 'leaf' | 'grain' | 'chili' | 'river' | 'plain';

const CHIP: Record<Tone, string> = {
  leaf: 'bg-leaf-soft text-leaf',
  grain: 'bg-grain-soft text-grain',
  chili: 'bg-chili-soft text-chili',
  river: 'bg-river-soft text-river',
  plain: 'bg-sunken text-ink-2'
};

export function Chip({ tone = 'plain', children, className = '' }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${CHIP[tone]} ${className}`}>{children}</span>;
}

/** Rises into place once, when first seen. */
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-8% 0px' }}
      transition={{ duration: 0.7, delay, ease: [0.2, 0.7, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** A figure that counts up once when first seen. `format` turns the running value into text. */
export function CountUp({ value, format, duration = 1100 }: { value: number; format: (n: number) => string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!seen) return;
    if (reduce) return setN(value);
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      setN(p === 1 ? value : Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [seen, value, reduce, duration]);
  return (
    <span ref={ref}>
      <span aria-hidden="true">{format(n)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

/** Press and hold to confirm: for steps that move money or goods. Enter or Space held works too. */
export function HoldButton({ children, done, onConfirm, ms = 1000, disabled, className = '' }: { children: ReactNode; done?: ReactNode; onConfirm: () => void; ms?: number; disabled?: boolean; className?: string }) {
  const [p, setP] = useState(0);
  const [ok, setOk] = useState(false);
  const [early, setEarly] = useState(false);
  const raf = useRef(0);
  const since = useRef(0);
  const { tr } = useLanguage();
  const finish = () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    setP(1);
    setOk(true);
    onConfirm();
  };
  const stop = (e: { timeStamp: number }) => {
    if (!raf.current) return;
    // A slow phone may not have drawn the full bar yet; what counts is how long it was held.
    if (e.timeStamp - since.current >= ms) return finish();
    setEarly(true); // let go too soon: say what to do instead of doing nothing
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    setP(0);
  };
  const start = (e: { timeStamp: number }) => {
    if (disabled || ok || raf.current) return;
    setEarly(false);
    since.current = e.timeStamp;
    const step = () => {
      const v = (performance.now() - since.current) / ms;
      if (v >= 1) return finish();
      setP(Math.max(0, v));
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => {
    if (!early) return;
    const t = window.setTimeout(() => setEarly(false), 2600);
    return () => window.clearTimeout(t);
  }, [early]);
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => {
        // Keep the pointer until it is let go: a page still moving, or a shaky hand, is not a release.
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* already gone */ }
        start(e);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && (e.preventDefault(), start(e))}
      onKeyUp={(e) => { e.preventDefault(); stop(e); }}
      onBlur={stop}
      // A screen reader sends a bare click with nothing to hold; let it run the full second.
      onClick={(e) => e.detail === 0 && start(e)}
      className={`rounded-xl relative min-h-12 select-none touch-none overflow-hidden border border-bright px-5 py-3 text-left text-sm font-semibold ${className}`}
    >
      <span aria-hidden className="absolute inset-0 origin-left bg-bright" style={{ transform: `scaleX(${p})` }} />
      <span className="relative" style={{ color: p > 0.45 ? '#04140d' : undefined }}>{ok && done ? done : early ? tr('Keep it pressed until it fills up', 'ভরে না ওঠা পর্যন্ত চেপে ধরে রাখুন') : children}</span>
      <span className="sr-only" aria-live="polite">{ok ? tr('Confirmed', 'নিশ্চিত হয়েছে') : tr('Press and hold', 'চেপে ধরে রাখুন')}</span>
    </button>
  );
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Modal dialog or side sheet: traps focus, closes on Escape or backdrop, returns focus, locks scroll. */
export function Dialog({ open, onClose, title, children, footer, side = false, wide = false }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; side?: boolean; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const { tr } = useLanguage();
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current;
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
      } else if (e.key === 'Tab' && box.current) {
        const els = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent);
        if (!els.length) return e.preventDefault();
        const a = els[0], z = els[els.length - 1], now = document.activeElement;
        if (e.shiftKey && (now === a || now === box.current)) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && now === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      back?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className={`no-print fixed inset-0 z-[120] flex bg-night/65 ${side ? 'justify-end' : 'items-end justify-center sm:items-center sm:p-6'}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        initial={side ? { x: 60, opacity: 0 } : { y: 28, opacity: 0 }}
        animate={{ x: 0, y: 0, opacity: 1 }}
        transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
        className={`flex w-full flex-col bg-surface text-ink shadow-2xl outline-none ${side ? '' : 'overflow-hidden rounded-t-3xl sm:rounded-3xl'} ${side ? 'h-dvh max-w-[30rem]' : `max-h-[92dvh] ${wide ? 'sm:max-w-3xl' : 'sm:max-w-xl'}`}`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
          <h2 id={id} className="display text-xl">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-xl grid size-11 shrink-0 place-items-center text-ink-2 hover:bg-sunken hover:text-ink" aria-label={tr('Close', 'বন্ধ করুন')}>
            <X className="size-5" strokeWidth={1.75} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="border-t border-line px-5 py-4">{footer}</div>}
      </motion.div>
    </div>,
    document.body
  );
}

/** Label, control, hint and error, wired together for screen readers. */
export function Field({ label, hint, error, children, className = '' }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode; className?: string }) {
  const id = useId();
  const describe = [error && `${id}-e`, hint && `${id}-h`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">{label}</label>
      {children({ id, 'aria-describedby': describe, 'aria-invalid': error ? true : undefined })}
      {error && <p id={`${id}-e`} role="alert" className="mt-1 text-sm text-chili">{error}</p>}
      {hint && <p id={`${id}-h`} className="mt-1 text-sm text-ink-3">{hint}</p>}
    </div>
  );
}

/** `page` when this is all there is on the page, so its title is the page's heading. */
export function EmptyState({ title, children, action, page }: { page?: boolean; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-14 text-center">
      {page ? <h1 className="display text-xl">{title}</h1> : <p className="display text-xl">{title}</p>}
      {children && <p className="mx-auto mt-2 max-w-md text-ink-2">{children}</p>}
      {action && <div className="mt-5 flex justify-center gap-2">{action}</div>}
    </div>
  );
}
