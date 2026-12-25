import { useEffect } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AgriHubApi, hasConfiguredBackend, isDemoModeEnabled } from '../../api';
import BuyerDesk from '../../components/portal/BuyerDesk';
import FarmerDesk from '../../components/portal/FarmerDesk';
import { DeskLoading } from '../../components/portal/kit';
import { useAllRecords } from '../../components/portal/records';
import { isSample, pathOf, personText, sampleOf, sampleSignIn, type Role } from '../../components/portal/roles';
import TransportDesk from '../../components/portal/TransportDesk';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import type { OfflineProduct } from '../../lib/offlineDb';
import { mergeServerProductsToDexie, pullFromServer } from '../../lib/syncService';
import CropArt from '../../ui/CropArt';
import { usePageTitle } from '../../ui/hooks';

export default function RolePortalPage({ expectedRole }: { expectedRole?: Role }) {
  const { tr } = useLanguage();
  const { currentUser, loadingUser } = useAuth();
  const names: Record<Role, string> = { farmer: tr('Farmer workspace', 'কৃষকের ওয়ার্কস্পেস'), buyer: tr('Buyer workspace', 'ক্রেতার ওয়ার্কস্পেস'), supplier: tr('Transport workspace', 'পরিবহনের ওয়ার্কস্পেস') };
  usePageTitle(expectedRole ? names[expectedRole] : tr('Workspace', 'ওয়ার্কস্পেস'));

  if (loadingUser && !currentUser) return <DeskLoading />;
  if (!expectedRole) return <Navigate to={currentUser ? pathOf(currentUser.role) : '/login'} replace />;
  if (!currentUser) return <SignedOut role={expectedRole} name={names[expectedRole]} />;
  if (currentUser.role !== expectedRole) return <OtherRole role={expectedRole} name={names[expectedRole]} />;
  return <Workspace key={`${currentUser.role}-${currentUser.id}`} user={currentUser} role={expectedRole} />;
}

function Workspace({ user, role }: { user: any; role: Role }) {
  const { tr } = useLanguage();
  const records = useAllRecords();
  const { backendConnected } = useAuth();

  // With a server, bring this member's own records here first; the desk below reads them live.
  useEffect(() => {
    if (!backendConnected || user.is_demo || !hasConfiguredBackend()) return;
    void pullFromServer().catch(() => null);
    if (role !== 'farmer') return;
    AgriHubApi.getProducts({ farmer_id: user.id })
      .then((res) => mergeServerProductsToDexie(((res.success && res.data) || []).map(lotFromServer(user))))
      .catch(() => undefined);
  }, [backendConnected, user.id, user.is_demo, role]);

  if (records instanceof Error) {
    return (
      <div role="alert" className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        <h1 className="display text-3xl">{tr('Your records did not open', 'আপনার তথ্য খোলা যায়নি')}</h1>
        <p className="mt-4 text-ink-2">{tr('This browser is not letting the site keep data. Leave private browsing or allow storage, then reload.', 'এই ব্রাউজার সাইটকে তথ্য রাখতে দিচ্ছে না। প্রাইভেট মোড বন্ধ করুন বা অনুমতি দিন, তারপর আবার লোড করুন।')}</p>
        <button type="button" onClick={() => window.location.reload()} className="agri-btn agri-btn-primary mt-6">{tr('Reload', 'আবার লোড করুন')}</button>
      </div>
    );
  }
  if (!records) return <DeskLoading />;
  const Desk = role === 'farmer' ? FarmerDesk : role === 'supplier' ? TransportDesk : BuyerDesk;
  return <Desk user={user} records={records} />;
}

const lotFromServer = (user: any) => (p: any): OfflineProduct => ({
  id: Number(p.id), farmer_id: Number(user.id), farmerName: user.business_name ? `${user.full_name} (${user.business_name})` : user.full_name, farmLocation: p.farmer?.location || p.farmer?.address || user.address || '',
  category: p.category?.name || p.category_name || '', category_id: Number(p.category_id ?? p.category?.id), title: p.title || '', batchNumber: p.batch_number || '', harvestDate: p.harvest_date || '', expiryDate: p.expiry_date || '',
  unitPrice: Number(p.unit_price || 0), unitType: p.unit_type || 'kg', quantityAvailable: Number(p.quantity_available || 0), storageTempCelsius: p.storage_temp_celsius == null ? NaN : Number(p.storage_temp_celsius), isOrganic: Boolean(Number(p.is_organic)), status: p.status || 'active',
  imageUrl: p.image_url || undefined, syncStatus: 'synced', localUpdatedAt: new Date().toISOString(), serverUpdatedAt: p.updated_at || p.created_at
});

/* ---------- Not this person's workspace ---------- */

function SignedOut({ role, name }: { role: Role; name: string }) {
  const { language, tr } = useLanguage();
  const { backendConnected } = useAuth();
  const samples = isDemoModeEnabled() && backendConnected !== true;
  const { pathname, search } = useLocation();
  const next = `?next=${encodeURIComponent(pathname + search)}`;
  const person = sampleOf(role);
  const about: Record<Role, { crop: string; title: [string, string]; points: string[] }> = {
    farmer: { crop: 'Thai Guava', title: [tr('Your lots,', 'আপনার লট,'), tr('your price', 'আপনার দাম')], points: [tr('Put a lot on sale and change its price or amount at any time.', 'লট বিক্রিতে দিন, যখন খুশি দাম বা পরিমাণ বদলান।'), tr('Confirm orders, pack them and book a truck.', 'অর্ডার নিশ্চিত করুন, প্যাক করুন, ট্রাক বুক করুন।'), tr('See what is held for you and what has been paid.', 'কত টাকা আটকে আছে আর কত পেয়েছেন দেখুন।')] },
    buyer: { crop: 'Red Tomatoes', title: [tr('Every order,', 'প্রতিটি অর্ডার,'), tr('to the door', 'দরজা পর্যন্ত')], points: [tr('Follow the truck and the temperature inside it.', 'ট্রাক ও ভেতরের তাপমাত্রা দেখুন।'), tr('Download invoices and order the same again.', 'ইনভয়েস নামান, একই অর্ডার আবার দিন।'), tr('Cancel until the grower confirms.', 'চাষি নিশ্চিত করার আগ পর্যন্ত বাতিল করুন।')] },
    supplier: { crop: 'Flat Beans', title: [tr('One run', 'একবারে'), tr('at a time', 'একটি ট্রিপ')], points: [tr('See the road, the target temperature and what is on board.', 'পথ, লক্ষ্য তাপমাত্রা ও কী বোঝাই আছে দেখুন।'), tr('Write each stop and its reading in a few seconds.', 'প্রতিটি বিরতি ও তাপমাত্রা কয়েক সেকেন্ডে লিখুন।'), tr('Report a delay and the buyer sees the new time.', 'দেরি হলে জানান, ক্রেতা নতুন সময় দেখবেন।')] }
  };
  const a = about[role];
  return (
    <div className="grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-2">
      <div className="h-44 overflow-hidden sm:h-64 lg:order-2 lg:h-auto"><CropArt title={a.crop} /></div>
      <div className="px-4 py-10 sm:px-8 lg:flex lg:flex-col lg:justify-center lg:px-14 xl:pl-24">
        <p className="text-ink-2">{name}</p>
        <h1 className="display mt-1.5 text-3xl sm:text-5xl">{a.title[0]} {a.title[1]}</h1>
        <ul className="mt-7 max-w-lg border-t border-line">{a.points.map((p) => <li key={p} className="border-b border-line py-3 text-[1.05rem]">{p}</li>)}</ul>
        <div className="mt-8 flex flex-wrap gap-2">
          <Link to={`/login${next}`} className="agri-btn agri-btn-primary agri-btn-lg">{tr('Sign in', 'সাইন ইন')}</Link>
          {samples && <Link to={sampleSignIn(role, pathname + search)} className="agri-btn agri-btn-secondary agri-btn-lg whitespace-normal!">{tr('Try the sample account', 'নমুনা অ্যাকাউন্টে দেখুন')}</Link>}
        </div>
        <p className="mt-3 max-w-lg text-sm text-ink-3">{samples && tr(`The sample account belongs to ${person.full_name}, a made-up member. Its login is filled in for you.`, `নমুনা অ্যাকাউন্টটি ${personText(person.full_name, language)} নামের এক কাল্পনিক সদস্যের। লগইন ফর্মে বসানোই থাকবে।`)} <Link to={`/register?role=${role}`} className="font-semibold text-leaf underline underline-offset-4">{tr('Open your own account', 'নিজের অ্যাকাউন্ট খুলুন')}</Link></p>
      </div>
    </div>
  );
}

function OtherRole({ role, name }: { role: Role; name: string }) {
  const { language, tr } = useLanguage();
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const change = async () => {
    await logout();
    navigate(sampleSignIn(role, pathname + search));
  };
  const admin = currentUser.role === 'admin';
  const adminPage = { farmer: '/admin/products', buyer: '/admin/orders', supplier: '/admin/logistics' }[role];
  const mine = { farmer: tr('grower', 'চাষি'), buyer: tr('buyer', 'ক্রেতা'), supplier: tr('carrier', 'পরিবহনকারী'), admin: tr('administrator', 'অ্যাডমিন') }[currentUser.role as Role | 'admin'];
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
      <p className="text-ink-2">{name}</p>
      <h1 className="display mt-1.5 max-w-3xl text-balance text-3xl sm:text-5xl">{tr('This desk belongs to', 'এই ডেস্ক')} {tr('someone else', 'অন্য কারও')}</h1>
      <p className="mt-5 max-w-xl text-[1.05rem] leading-relaxed text-ink-2">
        {tr(`You are signed in as ${currentUser.full_name}, ${mine}.`, `আপনি ${personText(currentUser.full_name, language)}, ${mine} হিসেবে সাইন ইন করেছেন।`)} {admin ? tr('The admin console shows the same records for everyone.', 'অ্যাডমিন কনসোলে সবার একই তথ্য দেখা যায়।') : tr('Each member sees only their own lots, orders and runs.', 'প্রত্যেক সদস্য শুধু নিজের লট, অর্ডার ও ট্রিপ দেখেন।')}
      </p>
      <div className="mt-8 flex flex-wrap gap-2">
        <Link to={admin ? adminPage : pathOf(currentUser.role)} className="agri-btn agri-btn-primary agri-btn-lg">{admin ? tr('Open in the console', 'কনসোলে খুলুন') : tr('Go to my workspace', 'আমার ওয়ার্কস্পেসে যান')}</Link>
        {isSample(currentUser) && <button type="button" onClick={change} className="agri-btn agri-btn-secondary agri-btn-lg whitespace-normal!">{tr('Sign out and use this sample account', 'সাইন আউট করে এই নমুনা অ্যাকাউন্ট নিন')}</button>}
      </div>
    </div>
  );
}
