/* Where buyers send money. Set at build time; with nothing set, no page asks anyone to pay. */
import type { PaymentMethod } from '../utils/pricing';

const env = import.meta.env;
const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

const wallets = [
  ['bKash', 'বিকাশ', clean(env.VITE_BKASH_NUMBER)],
  ['Nagad', 'নগদ', clean(env.VITE_NAGAD_NUMBER)]
].filter(([, , number]) => number);
const bank = clean(env.VITE_BANK_ACCOUNT);

/** How to pay for an order, in one or two sentences. */
export function payText(method: PaymentMethod | string | undefined, amount: string, invoice: string, language: 'en' | 'bn'): string {
  const bn = language === 'bn';
  if (method === 'cod') return bn ? `ডেলিভারির সময় চালককে ${amount} নগদ দিন।` : `Pay the driver ${amount} in cash on delivery.`;
  const to = method === 'bkash_nagad' ? wallets.map(([en, b, number]) => `${bn ? b : en} ${number}`).join(bn ? ' অথবা ' : ' or ') : bank;
  if (!to) {
    return bn
      ? `এই সাইটে এখনও টাকা পাঠানোর নম্বর দেওয়া হয়নি। ${invoice} নম্বরটি রাখুন, আর অ্যাগ্রিহাব নম্বর না জানানো পর্যন্ত টাকা পাঠাবেন না।`
      : `This site has no payment account set up yet. Keep ${invoice}, and send no money until AgriHub gives you an account.`;
  }
  const held = method === 'bank_escrow' ? (bn ? ' ডেলিভারি পর্যন্ত টাকা জমা থাকে।' : ' The money is held until delivery.') : '';
  return bn ? `${amount} পাঠান: ${to}। সঙ্গে ${invoice} উল্লেখ করুন।${held}` : `Send ${amount} to ${to} and quote ${invoice}.${held}`;
}
