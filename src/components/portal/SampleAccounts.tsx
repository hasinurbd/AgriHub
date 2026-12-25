/* Ready-made accounts to try the site with. Picking one only fills in the sign-in form; pressing "Sign in" is what signs in. */
import { Check, ShoppingBasket, Sprout, Truck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { ROLES, type Role } from './roles';

const ICON = { farmer: Sprout, buyer: ShoppingBasket, supplier: Truck };

export default function SampleAccounts({ picked, onPick }: { picked: Role | null; onPick: (role: Role) => void }) {
  const { tr } = useLanguage();
  const words: Record<Role, { title: string; say: string; go: string }> = {
    farmer: { title: tr('Farmer', 'কৃষক'), say: tr('List a crop, set the price and confirm orders.', 'ফসল তুলুন, দাম দিন, অর্ডার নিশ্চিত করুন।'), go: tr('Use the farmer login', 'কৃষকের লগইন নিন') },
    buyer: { title: tr('Buyer', 'ক্রেতা'), say: tr('Order fresh produce and follow the truck.', 'তাজা পণ্য অর্ডার করুন, ট্রাক কোথায় দেখুন।'), go: tr('Use the buyer login', 'ক্রেতার লগইন নিন') },
    supplier: { title: tr('Carrier', 'পরিবহনকারী'), say: tr('Take a load and update it on the road.', 'লোড নিন, পথে পথে আপডেট দিন।'), go: tr('Use the carrier login', 'পরিবহনকারীর লগইন নিন') }
  };
  return (
    <section aria-labelledby="sample-h" className="flex flex-col justify-center border-t border-line bg-sunken px-4 py-12 sm:px-8 lg:border-l lg:border-t-0 lg:px-12 xl:px-20">
      <div className="mx-auto w-full max-w-lg">
        <h2 id="sample-h" className="display text-2xl">{tr('Just looking?', 'শুধু দেখতে চান?')}</h2>
        <p className="mt-2 text-ink-2">{tr('Pick a sample login. It goes into the form, and you press Sign in when you are ready. Nothing you change leaves this browser.', 'একটি নমুনা লগইন বাছুন। ফর্মে বসে যাবে, তারপর আপনি সাইন ইন চাপবেন। যা বদলাবেন তা শুধু এই ব্রাউজারেই থাকবে।')}</p>
        <ul className="mt-6 space-y-3">
          {ROLES.map((r) => {
            const on = picked === r;
            const Icon = on ? Check : ICON[r];
            return (
              <li key={r} className={`agri-card flex flex-wrap items-center gap-x-4 gap-y-3 p-4 ${on ? 'border-bright!' : ''}`}>
                <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl ${on ? 'bg-leaf text-on-leaf' : 'bg-leaf-soft text-leaf'}`}><Icon className="size-5" strokeWidth={on ? 2.5 : 1.75} /></span>
                <div className="min-w-40 flex-1">
                  <h3 className="font-bold">{words[r].title}</h3>
                  <p className="text-sm text-ink-2">{words[r].say}</p>
                </div>
                <button type="button" aria-pressed={on} onClick={() => onPick(r)} className="agri-btn agri-btn-secondary max-sm:w-full">{words[r].go}</button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
