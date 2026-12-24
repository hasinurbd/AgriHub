import { Link, useLocation } from 'react-router-dom';
import LostSeedling from '../../components/portal/LostSeedling';
import { pathOf } from '../../components/portal/roles';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePageTitle } from '../../ui/hooks';

export default function NotFoundPage() {
  const { tr } = useLanguage();
  const { currentUser } = useAuth();
  const { pathname } = useLocation();
  usePageTitle(tr('Page not found', 'পাতা পাওয়া যায়নি'));
  const ways: [string, string, string][] = [
    ['/marketplace', tr('Market', 'বাজার'), tr('Every lot on sale', 'বিক্রির সব লট')],
    ['/track', tr('Track', 'ট্র্যাক'), tr('Find a truck by its code', 'কোড দিয়ে ট্রাক খুঁজুন')],
    currentUser
      ? [pathOf(currentUser.role), tr('My workspace', 'আমার ওয়ার্কস্পেস'), tr('Your orders and lots', 'আপনার অর্ডার ও লট')]
      : ['/contact', tr('Contact', 'যোগাযোগ'), tr('Tell us what you were looking for', 'কী খুঁজছিলেন জানান')]
  ];
  return (
    <div data-testid="not-found" className="flex min-h-[calc(100dvh-4rem)] flex-col justify-between overflow-hidden">
      <div className="mx-auto w-full max-w-7xl px-4 pt-14 sm:px-6 lg:px-8 lg:pt-20">
        <h1 className="display max-w-4xl text-balance text-[clamp(2.8rem,8vw,6rem)]">{tr('Nothing was planted', 'এখানে কিছু')} <em className="text-grain">{tr('here.', 'বোনা হয়নি।')}</em></h1>
        <p className="mt-5 max-w-xl text-[1.05rem] leading-relaxed text-ink-2">
          {tr('There is no page at', 'এই ঠিকানায় কোনো পাতা নেই:')} <code className="break-all bg-sunken px-1.5 py-0.5 text-ink">{pathname}</code>{tr('. The link may be old, or a letter is out of place.', '। লিংকটি পুরোনো হতে পারে, অথবা কোনো অক্ষর ভুল।')}
        </p>
        <ul className="mt-9 grid max-w-4xl border-t border-line sm:grid-cols-3 sm:divide-x sm:divide-line">
          {ways.map(([to, label, say], i) => (
            <li key={to} className="border-b border-line">
              <Link to={to} className={`group block min-h-11 py-4 sm:pr-5 ${i ? 'sm:pl-5' : ''}`}>
                <span className="display block text-2xl underline-offset-8 group-hover:underline">{label}</span>
                <span className="text-sm text-ink-2">{say}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <LostSeedling className="mt-10 h-56 w-full sm:h-80" />
    </div>
  );
}
