import type { Language } from '../../context/LanguageContext';
import { formatCurrency, formatDate, formatNumber, toBanglaDigits } from '../../utils/formatters';

/** Reads "2026-12-24 09:15" as local time and ISO strings as they are. */
export function moment(at: string): Date {
  return new Date(/^\d{4}-\d\d-\d\d \d/.test(at) ? at.replace(' ', 'T') : at);
}

const p = (n: number) => String(n).padStart(2, '0');
export const localIso = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;

/** "just now", "12 min ago", "3 h ago", then the date. */
export function ago(at: string, language: Language): string {
  const d = moment(at);
  if (Number.isNaN(d.getTime())) return at;
  const min = Math.round((Date.now() - d.getTime()) / 60_000);
  const bn = language === 'bn';
  if (min >= 0 && min < 1) return bn ? 'এইমাত্র' : 'just now';
  if (min >= 0 && min < 60) return bn ? `${formatNumber(min, 'bn')} মিনিট আগে` : `${min} min ago`;
  if (min >= 0 && min < 720) return bn ? `${formatNumber(Math.round(min / 60), 'bn')} ঘণ্টা আগে` : `${Math.round(min / 60)} h ago`;
  return formatDate(localIso(d), language, { time: true, year: false });
}

export const full = (at: string, language: Language) => {
  const d = moment(at);
  return Number.isNaN(d.getTime()) ? at : formatDate(localIso(d), language, { time: true });
};

/** A large sum in few characters: "BDT 3.4M", "৳ ৩৪.২ লাখ". */
export const compact = (n: number, language: 'en' | 'bn') =>
  language === 'bn'
    ? n >= 1e5 ? `৳ ${formatNumber(n / 1e5, 'bn', { maximumFractionDigits: 1 })} লাখ` : formatCurrency(Math.round(n), 'bn')
    : n >= 1e6 ? `BDT ${formatNumber(n / 1e6, 'en', { maximumFractionDigits: 2 })}M` : n >= 1e4 ? `BDT ${formatNumber(n / 1e3, 'en', { maximumFractionDigits: 0 })}k` : formatCurrency(Math.round(n));

/** The figures in "2°C - 6°C", "2.0°C – 6.0°C" or "-18°C to -12°C". */
export const degrees = (text: string) => [...text.replace(/C\s*[-–]\s*/g, 'C ').matchAll(/-?\d+(?:\.\d+)?(?=\s*°)/g)].map((m) => Number(m[0]));

export function degreesText(text: string, language: Language): string {
  const [low, high] = degrees(text);
  if (high === undefined) return language === 'bn' ? toBanglaDigits(text) : text;
  return language === 'bn' ? `${formatNumber(low, 'bn')} থেকে ${formatNumber(high, 'bn')}°C` : `${low} to ${high}°C`;
}
