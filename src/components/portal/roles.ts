/** The three workspaces: where they live and who the sample person is. */
import { INITIAL_USERS } from '../../mockData';

export type Role = 'farmer' | 'buyer' | 'supplier';

export const ROLES: Role[] = ['farmer', 'buyer', 'supplier'];

export const pathOf = (role?: string) => (role === 'admin' ? '/admin/dashboard' : role === 'farmer' ? '/farmer' : role === 'supplier' ? '/logistics' : '/buyer');

export const sampleOf = (role: Role) => INITIAL_USERS.find((u) => u.role === role)!;

/** The sample accounts' password is public on purpose: it is printed next to the form it fills in. */
export const SAMPLE_PASSWORD = 'Password123!';
export const SAMPLE_ADMIN = 'admin@agrihub.local';

/** The sign-in page with a sample account filled in, ready to be pressed. */
export const sampleSignIn = (role: Role, next?: string) => `/login?as=${role}${next ? `&next=${encodeURIComponent(next)}` : ''}`;

/** One of the ready-made people, not someone who registered in this browser. */
export const isSample = (user: any) => Boolean(user?.is_demo) && INITIAL_USERS.some((u) => Number(user.id) === u.id && user.role === u.role);

/** The sample people in Bangla. */
const PEOPLE_BN: Record<string, string> = {
  'Tariq Rahman': 'তারিক রহমান', 'Rafiqul Islam': 'রফিকুল ইসলাম', 'David Chowdhury': 'ডেভিড চৌধুরী', 'Sohag Mia': 'সোহাগ মিয়া', 'Abdul Karim': 'আবদুল করিম',
  'Green Valley Organic Agro Ltd.': 'গ্রিন ভ্যালি অর্গানিক অ্যাগ্রো', 'AgroCold Logistics Fleet #7': 'অ্যাগ্রোকোল্ড লজিস্টিকস ৭', 'National Freight Logistics': 'ন্যাশনাল ফ্রেইট লজিস্টিকস', 'FreshBasket Supermarkets Chain': 'ফ্রেশবাস্কেট সুপারমার্কেট',
  'Khulna Port Distributors': 'খুলনা পোর্ট ডিস্ট্রিবিউটর্স', 'Mahmudul Hasan': 'মাহমুদুল হাসান', 'Tariqul Islam': 'তারিকুল ইসলাম', 'Kamrul Chowdhury': 'কামরুল চৌধুরী', 'Nusrat Jahan': 'নুসরাত জাহান', 'Farhan Ahmed': 'ফারহান আহমেদ'
};
export const personText = (name: string, language: string) => (language === 'bn' ? PEOPLE_BN[name] ?? name : name);
