import { Link } from 'react-router-dom';
import { Logo } from '../../brand/Logo';
import { useLanguage } from '../../context/LanguageContext';

export default function Footer() {
  const { tr } = useLanguage();
  const groups: [string, [string, string][]][] = [
    [tr('Market', 'বাজার'), [
      ['/marketplace', tr('All lots', 'সব লট')],
      ['/marketplace?category=Vegetables', tr('Vegetables', 'শাকসবজি')],
      ['/marketplace?category=Fruits%20%26%20Berries', tr('Fruit', 'ফলমূল')],
      ['/marketplace?category=Grains%20%26%20Cereals', tr('Rice and grains', 'চাল ও শস্য')],
      ['/marketplace?organic=true', tr('Organic lots', 'অর্গানিক লট')]
    ]],
    [tr('AgriHub', 'অ্যাগ্রিহাব'), [
      ['/demo', tr('One-minute demo', 'এক মিনিটের ডেমো')],
      ['/how-it-works', tr('How it works', 'যেভাবে চলে')],
      ['/network', tr('Hubs and routes', 'হাব ও রুট')],
      ['/track', tr('Track a shipment', 'চালান ট্র্যাক করুন')],
      ['/contact', tr('Contact', 'যোগাযোগ')]
    ]],
    [tr('Workspaces', 'ওয়ার্কস্পেস'), [
      ['/farmer', tr('Farmer', 'কৃষক')],
      ['/buyer', tr('Buyer', 'ক্রেতা')],
      ['/logistics', tr('Transport', 'পরিবহন')],
      ['/admin/login', tr('Admin console', 'অ্যাডমিন কনসোল')],
      ['/forgot-password', tr('Reset password', 'পাসওয়ার্ড রিসেট')]
    ]]
  ];
  return (
    <footer className="border-t border-line bg-surface text-ink">
      <div className="mx-auto max-w-7xl px-4 pb-8 pt-12 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
          <div>
            <Logo size={36} />
            <p className="mt-4 max-w-sm text-ink-2">
              {tr('Fresh crops from Bangladeshi farms, delivered cold.', 'বাংলাদেশের খামারের তাজা ফসল, ঠান্ডা রেখে পৌঁছে দেওয়া।')}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {groups.map(([title, links]) => (
              <nav key={title} aria-label={title}>
                <p className="font-bold">{title}</p>
                <ul className="mt-2">
                  {links.map(([to, label]) => (
                    <li key={to}><Link to={to} className="inline-flex min-h-10 items-center text-ink-2 underline-offset-4 hover:text-leaf hover:underline">{label}</Link></li>
                  ))}
                  {links.some(([to]) => to === '/contact') && (
                    <li><button type="button" onClick={() => window.dispatchEvent(new Event('agrihub:ask'))} className="inline-flex min-h-10 items-center text-ink-2 underline-offset-4 hover:text-leaf hover:underline">{tr('Ask the assistant', 'সহায়ককে জিজ্ঞাসা করুন')}</button></li>
                  )}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className="mt-10 flex flex-wrap justify-between gap-x-8 gap-y-2 border-t border-line pt-5 text-sm text-ink-3">
          <p>© {new Date().getFullYear()} AgriHub</p>
          <p>{tr('The lots, people and orders shown here are sample data. Map: Natural Earth.', 'এখানে দেখানো লট, মানুষ ও অর্ডার নমুনা তথ্য। মানচিত্র: Natural Earth।')} <Link to="/credits" className="underline underline-offset-4 hover:text-leaf">{tr('Photo credits', 'ছবির কৃতজ্ঞতা')}</Link></p>
        </div>
      </div>
    </footer>
  );
}
