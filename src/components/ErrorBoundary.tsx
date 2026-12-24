import React from 'react';
import LostSeedling from './portal/LostSeedling';

interface State {
  error: Error | null;
}

/** A new version replaced the files this page was built from: only a reload can fetch them. */
const isStaleBuild = (e: Error) => /dynamically imported module|Importing a module script failed|Loading chunk/i.test(e.message);
const RELOADED = 'agrihub_reloaded_at';

/* Works outside every provider, so it reads the language from the document. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('AgriHub stopped on this page:', error, info.componentStack);
    if (!isStaleBuild(error)) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(RELOADED) || 0) < 60000) return;
      sessionStorage.setItem(RELOADED, String(Date.now()));
      window.location.reload();
    } catch {
      // The message below offers the reload instead.
    }
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const bn = document.documentElement.lang === 'bn';
    const tr = (en: string, b: string) => (bn ? b : en);
    return (
      <main role="alert" className="flex min-h-dvh flex-col justify-between overflow-hidden bg-canvas text-ink">
        <div className="mx-auto w-full max-w-4xl px-4 pt-16 sm:px-6 lg:pt-28">
          <h1 className="display text-balance text-[clamp(2.6rem,7vw,5rem)]">{tr('This page', 'এই পাতাটি')} <em className="text-grain">{tr('stopped working.', 'থেমে গেছে।')}</em></h1>
          <p className="mt-5 max-w-xl text-[1.05rem] leading-relaxed text-ink-2">
            {tr('Your account, cart and orders are still saved. Reloading usually fixes it. If it stops again, go to the home page and take another way in.', 'আপনার অ্যাকাউন্ট, কার্ট ও অর্ডার ঠিকই আছে। আবার লোড করলে সাধারণত ঠিক হয়ে যায়। আবার থেমে গেলে হোম থেকে অন্য পথে ঢুকুন।')}
          </p>
          <div className="mt-7 flex flex-wrap gap-2">
            <button type="button" onClick={() => window.location.reload()} className="agri-btn agri-btn-primary agri-btn-lg">{tr('Reload the page', 'পাতা আবার লোড করুন')}</button>
            <a href="/" className="agri-btn agri-btn-secondary agri-btn-lg">{tr('Go to the home page', 'হোম পাতায় যান')}</a>
          </div>
          <details className="mt-8 max-w-xl border-t border-line">
            <summary className="flex min-h-11 cursor-pointer items-center text-ink-2">{tr('What to tell us if it keeps happening', 'বারবার হলে আমাদের যা জানাবেন')}</summary>
            <p className="select-all break-words bg-sunken p-3 font-mono text-sm">{window.location.pathname}: {error.message || error.name}</p>
          </details>
        </div>
        <LostSeedling className="mt-10 h-56 w-full sm:h-80" />
      </main>
    );
  }
}

export default ErrorBoundary;
