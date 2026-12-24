import type { Language } from '../context/LanguageContext';

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d);
}

export function formatNumber(
  value: number,
  language: Language = 'en',
  options?: Intl.NumberFormatOptions
): string {
  const safe = Number.isFinite(value) ? value : 0;
  const locale = language === 'bn' ? 'en-IN' : 'en-US';
  const formatted = safe.toLocaleString(locale, options);
  return language === 'bn' ? toBanglaDigits(formatted) : formatted;
}

/**
 * Centralized Bangladeshi Taka (BDT / ৳) formatter.
 * English: BDT 1,250 | BDT 25,000 | BDT 150,000
 * Bangla: ৳ ১,২৫০ | ৳ ২৫,০০০ | ৳ ১,৫০,০০০
 */
export function formatCurrency(
  amount: number,
  language: Language = 'en',
  options?: { forceDecimals?: boolean }
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round((safe + Number.EPSILON) * 100) / 100;
  const hasFraction = Math.abs(rounded % 1) > 0.001;
  const fractionDigits = options?.forceDecimals || hasFraction ? 2 : 0;
  const locale = language === 'bn' ? 'en-IN' : 'en-US';

  const formattedNumber = rounded.toLocaleString(locale, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits
  });

  if (language === 'bn') {
    return `৳ ${toBanglaDigits(formattedNumber)}`;
  }
  return `BDT ${formattedNumber}`;
}

const UNIT_BN: Record<string, string> = {
  kg: 'কেজি',
  liter: 'লিটার',
  litre: 'লিটার',
  crate: 'ক্রেট',
  ton: 'টন',
  dozen: 'ডজন',
  piece: 'পিস',
  units: 'একক',
  unit: 'একক'
};

export function formatUnit(unit: string, language: Language = 'en'): string {
  return language === 'bn' ? UNIT_BN[unit.trim().toLowerCase()] ?? unit : unit;
}

/** "650 kg", "900 liters" / "৬৫০ কেজি" */
export function formatQuantity(quantity: number, unit: string, language: Language = 'en'): string {
  const many = language === 'en' && quantity !== 1 && /^(lit(er|re)|crate|ton|piece)$/i.test(unit) ? 's' : '';
  return `${formatNumber(quantity, language)} ${formatUnit(unit, language)}${many}`;
}

export function formatTemp(celsius: number, language: Language = 'en'): string {
  return `${formatNumber(celsius, language, { maximumFractionDigits: 1 })}°C`;
}

const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর']
};

/** Reads "2026-12-24", "2026-12-24 09:15" and ISO strings as local calendar dates. */
export function parseDay(value: string | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** "24 Dec 2026" / "২৪ ডিসেম্বর ২০২৬". Text that is not a date comes back unchanged. */
export function formatDate(value: string | undefined, language: Language = 'en', options?: { time?: boolean; year?: boolean }): string {
  const d = parseDay(value);
  if (!d) return value ?? '';
  const clock = options?.time ? /[ T](\d{2}:\d{2})/.exec(value!)?.[1] : undefined;
  const text = `${d.getDate()} ${MONTHS[language][d.getMonth()]}${options?.year === false ? '' : ` ${d.getFullYear()}`}${clock ? `, ${clock}` : ''}`;
  return language === 'bn' ? toBanglaDigits(text) : text;
}

/** Whole days from `value` to today; negative when the date is ahead. */
export function daysSince(value: string | undefined): number | null {
  const d = parseDay(value);
  if (!d) return null;
  const now = new Date();
  return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - d.getTime()) / 86400000);
}

/** Local wall-clock stamp in the form orders are stored in: "2026-12-24 18:05". */
export function localStamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
