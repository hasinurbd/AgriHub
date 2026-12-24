/* Checks and clean-up shared by the forms. */
import { readNumber } from '../../utils/number';

export type Tr = (en: string, bn: string) => string;

/** Bangla digits typed on a Bangla keyboard count as digits. */
export const latinDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));

/** A typed number, or NaN when it is not clearly one: easy to compare with limits. */
export const num = (value: string): number => readNumber(value) ?? NaN;

export function emailError(value: string, tr: Tr): string | null {
  if (!value.trim()) return tr('Enter your e-mail address.', 'আপনার ইমেইল ঠিকানা লিখুন।');
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) ? null : tr('That e-mail address looks incomplete. It should look like name@example.com.', 'ইমেইল ঠিকানাটি অসম্পূর্ণ মনে হচ্ছে। এমন হওয়ার কথা: name@example.com');
}

/** "+880 1711-111111" for any way of writing a Bangladeshi mobile number, or null when it is not one. */
export function bdPhone(value: string): string | null {
  const m = /^(?:\+?880|0)?(1[3-9]\d{8})$/.exec(latinDigits(value).replace(/[\s().-]/g, ''));
  return m ? `+880 ${m[1].slice(0, 4)}-${m[1].slice(4)}` : null;
}

export function phoneError(value: string, tr: Tr): string | null {
  if (!value.trim()) return tr('Enter a mobile number.', 'মোবাইল নম্বর লিখুন।');
  return bdPhone(value) ? null : tr('Use a Bangladeshi mobile number, such as 01711-111111.', 'বাংলাদেশি মোবাইল নম্বর দিন, যেমন ০১৭১১-১১১১১১।');
}

export function licenceError(value: string, tr: Tr): string | null {
  return latinDigits(value).replace(/[^a-z0-9]/gi, '').length >= 5 ? null : tr('Enter your NID or trade licence number.', 'এনআইডি বা ট্রেড লাইসেন্স নম্বর লিখুন।');
}

export const needed = (value: string, message: string) => (value.trim() ? null : message);

/** Only paths on this site: "?next=https://elsewhere" and "?next=//elsewhere" are ignored. */
export function safeNext(raw: string | null, origin = window.location.origin): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null;
  try {
    const u = new URL(raw, origin);
    if (u.origin !== origin || /^\/(login|register|forgot-password)\b/.test(u.pathname)) return null;
    // "/.//elsewhere" only turns into "//elsewhere" once it is read as an address.
    return u.pathname.startsWith('//') ? null : u.pathname + u.search + u.hash;
  } catch {
    return null;
  }
}

/** After a failed submit: put the cursor in the first field that needs attention. */
export function focusFirstError(form: HTMLFormElement | null) {
  requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
