/* Ready-made accounts to try the site with. Only the three buttons sign anybody in. */
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingBasket, Sprout, Truck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ROLES, pathOf, type Role } from './roles';

const ICON = { farmer: Sprout, buyer: ShoppingBasket, supplier: Truck };

export default function SampleAccounts({ next, heading }: { next?: string | null; heading?: ReactNode }) {
  const { tr } = useLanguage();
  const { loginDemoRole } = useAuth();
  const navigate = useNavigate();

  const words: Record<Role, { title: string; say: string; go: string }> = {
    farmer: { title: tr('Farmer', 'কৃষক'), say: tr('List a crop, set the price and confirm orders.', 'ফসল তুলুন, দাম দিন, অর্ডার নিশ্চিত করুন।'), go: tr('Try it as a farmer', 'কৃষক হয়ে দেখুন') },
    buyer: { title: tr('Buyer', 'ক্রেতা'), say: tr('Order fresh produce and follow the truck.', 'তাজা পণ্য অর্ডার করুন, ট্রাক কোথায় দেখুন।'), go: tr('Try it as a buyer', 'ক্রেতা হয়ে দেখুন') },
    supplier: { title: tr('Carrier', 'পরিবহনকারী'), say: tr('Take a load and update it on the road.', 'লোড নিন, পথে পথে আপডেট দিন।'), go: tr('Try it as a carrier', 'পরিবহনকারী হয়ে দেখুন') }
  };
  const enter = (role: Role) => {
    loginDemoRole(role);
    navigate(next || pathOf(role), { replace: true });
  };

  return (
    <section aria-labelledby="sample-h" className="flex flex-col justify-center border-t border-line bg-sunken px-4 py-12 sm:px-8 lg:border-l lg:border-t-0 lg:px-12 xl:px-20">
      <div className="mx-auto w-full max-w-lg">
        <h2 id="sample-h" className="display text-2xl">{heading ?? tr('Just looking?', 'শুধু দেখতে চান?')}</h2>
        <p className="mt-2 text-ink-2">{tr('Open a sample account. No password needed, and nothing you change leaves this browser.', 'নমুনা অ্যাকাউন্ট খুলুন। পাসওয়ার্ড লাগে না, যা বদলাবেন তা শুধু এই ব্রাউজারেই থাকবে।')}</p>
        <ul className="mt-6 space-y-3">
          {ROLES.map((r) => {
            const Icon = ICON[r];
            return (
              <li key={r} className="agri-card flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-leaf-soft text-leaf"><Icon className="size-5" strokeWidth={1.75} /></span>
                <div className="min-w-40 flex-1">
                  <h3 className="font-bold">{words[r].title}</h3>
                  <p className="text-sm text-ink-2">{words[r].say}</p>
                </div>
                <button type="button" onClick={() => enter(r)} className="agri-btn agri-btn-secondary max-sm:w-full">{words[r].go}</button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
