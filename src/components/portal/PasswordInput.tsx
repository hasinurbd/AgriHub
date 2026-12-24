import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { MIN_PASSWORD } from '../../context/AuthContext';
import { formatNumber } from '../../utils/formatters';

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  const { tr } = useLanguage();
  return (
    <div className="relative">
      <input {...props} type={show ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="agri-input pr-12" />
      <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? tr('Hide password', 'পাসওয়ার্ড লুকান') : tr('Show password', 'পাসওয়ার্ড দেখুন')} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-3 hover:text-ink">
        {show ? <EyeOff className="size-[18px]" strokeWidth={1.6} /> : <Eye className="size-[18px]" strokeWidth={1.6} />}
      </button>
    </div>
  );
}

/** 0 to 3. Length counts most; a mix of characters helps; repeats and obvious words do not. */
function strength(p: string): number {
  if (p.length < MIN_PASSWORD) return 0;
  if (/^(.)\1+$/.test(p) || /password|12345678|qwerty|agrihub/i.test(p)) return 1;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((r) => r.test(p)).length;
  return p.length >= 14 || (p.length >= 11 && kinds >= 3) ? 3 : p.length >= 10 || kinds >= 3 ? 2 : 1;
}

export function PasswordStrength({ value }: { value: string }) {
  const { language, tr } = useLanguage();
  const s = strength(value);
  const words = [
    tr(`At least ${MIN_PASSWORD} characters. A short sentence is easy to remember.`, `কমপক্ষে ${formatNumber(MIN_PASSWORD, language)} অক্ষর। ছোট একটি বাক্য মনে রাখা সহজ।`),
    tr('Easy to guess. Make it longer.', 'সহজেই অনুমান করা যায়। আরও লম্বা করুন।'),
    tr('Good.', 'ভালো।'),
    tr('Strong.', 'শক্ত পাসওয়ার্ড।')
  ];
  const tone = ['bg-line', 'bg-chili', 'bg-grain', 'bg-leaf'][s];
  return (
    <span className="block">
      <span aria-hidden className="mb-1.5 mt-2 flex gap-1">{[1, 2, 3].map((n) => <span key={n} className={`h-1 flex-1 transition-colors ${n <= s ? tone : 'bg-line'}`} />)}</span>
      <span>{words[s]}</span>
    </span>
  );
}
