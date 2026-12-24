/* Bangla names for the sample catalogue. Lots people add themselves keep the words they typed. */
import type { Language } from '../../context/LanguageContext';

const CROPS: Record<string, string> = {
  'Rajshahi Thai Guava (Peyara)': 'রাজশাহীর থাই পেয়ারা',
  'Dinajpur Chinigura Aromatic Rice': 'দিনাজপুরের সুগন্ধি চিনিগুঁড়া চাল',
  'Sirajganj Chilled Whole Milk': 'সিরাজগঞ্জের ঠান্ডা খাঁটি দুধ',
  'Tangail Cold-Pressed Mustard Oil': 'টাঙ্গাইলের ঘানিভাঙা সরিষার তেল',
  'Bogura Red Tomatoes': 'বগুড়ার লাল টমেটো',
  'Natore Shabri Bananas': 'নাটোরের সবরি কলা',
  'Munshiganj Diamond Potatoes': 'মুন্সীগঞ্জের ডায়মন্ড আলু',
  'Sylhet Kamala Oranges': 'সিলেটের কমলা',
  'Naogaon Miniket Parboiled Rice': 'নওগাঁর মিনিকেট সিদ্ধ চাল',
  'Pabna Cow Ghee': 'পাবনার গাওয়া ঘি',
  'Bogura Green Chillies': 'বগুড়ার কাঁচা মরিচ',
  'Khulna Sun-Dried Sesame (Til)': 'খুলনার রোদে শুকানো তিল',
  'Natore Ripe Papaya': 'নাটোরের পাকা পেঁপে',
  'Thakurgaon Dried Maize Grain': 'ঠাকুরগাঁওয়ের শুকনো ভুট্টা',
  'Gazipur Hydroponic Baby Spinach': 'গাজীপুরের হাইড্রোপনিক কচি পালং',
  'Pabna Fresh Paneer': 'পাবনার তাজা পনির',
  'Tangail Black Mustard Seeds': 'টাঙ্গাইলের কালো সরিষা',
  'Barishal Green Coconuts (Daab)': 'বরিশালের ডাব',
  'Dinajpur Kataribhog Rice': 'দিনাজপুরের কাটারিভোগ চাল',
  'Jashore Flat Beans (Shim)': 'যশোরের শিম',
  'Chapainawabganj Malta Oranges': 'চাঁপাইনবাবগঞ্জের মাল্টা',
  'Kushtia Red Lentils (Moshur Dal)': 'কুষ্টিয়ার মসুর ডাল',
  'Cumilla Green Cabbage': 'কুমিল্লার বাঁধাকপি',
  'Mymensingh Sour Yogurt (Tok Doi)': 'ময়মনসিংহের টক দই',
  'Khulna Refined Sunflower Oil': 'খুলনার পরিশোধিত সূর্যমুখী তেল'
};

const FARMS: Record<string, string> = {
  'Tariq Rahman': 'তারিক রহমান', 'Green Valley Organic Agro Ltd.': 'গ্রিন ভ্যালি অর্গানিক অ্যাগ্রো লি.',
  'Abdul Karim': 'আবদুল করিম', 'Padma Orchard Growers': 'পদ্মা অর্চার্ড গ্রোয়ার্স',
  'Sadia Afrin': 'সাদিয়া আফরিন', 'Dinajpur Golden Grain Co-op': 'দিনাজপুর গোল্ডেন গ্রেইন সমবায়',
  'Mizanur Rahman': 'মিজানুর রহমান', 'Bogura Fresh Harvest Trust': 'বগুড়া ফ্রেশ হারভেস্ট ট্রাস্ট',
  'Shariful Islam': 'শরিফুল ইসলাম', 'Rangpur Root Crop Farmers': 'রংপুর মূল ফসল কৃষক দল',
  'Nasrin Akter': 'নাসরিন আক্তার', 'Jashore Fresh Produce Growers': 'যশোর তাজা সবজি চাষি',
  'Jahangir Alam': 'জাহাঙ্গীর আলম', 'Munshiganj Potato Guild': 'মুন্সীগঞ্জ আলু চাষি সমিতি',
  'Rezaul Karim': 'রেজাউল করিম', 'Tangail Mustard & Oil Farm': 'টাঙ্গাইল সরিষা ও তেল খামার',
  'Farhana Yasmin': 'ফারহানা ইয়াসমিন', 'Sylhet Citrus Collective': 'সিলেট সাইট্রাস কালেকটিভ',
  'Monirul Haque': 'মনিরুল হক', 'Mymensingh Dairy & Agro': 'ময়মনসিংহ ডেইরি অ্যান্ড অ্যাগ্রো',
  'Humayun Kabir': 'হুমায়ুন কবির', 'Natore Fruit Growers': 'নাটোর ফলচাষি',
  'Shamsul Huda': 'শামসুল হুদা', 'Cumilla Vegetable Cooperative': 'কুমিল্লা সবজি সমবায়',
  'Laila Begum': 'লায়লা বেগম', 'Sirajganj Milk & Ghee Producers': 'সিরাজগঞ্জ দুধ ও ঘি উৎপাদক',
  'Anisur Rahman': 'আনিসুর রহমান', 'Khulna Coastal Oilseed Farms': 'খুলনা উপকূলীয় তেলবীজ খামার',
  'Habibur Rahman': 'হাবিবুর রহমান', 'Naogaon Aromatic Paddy Mill': 'নওগাঁ সুগন্ধি ধান মিল',
  'Salma Khatun': 'সালমা খাতুন', 'Pabna Fresh Dairy Collective': 'পাবনা ফ্রেশ ডেইরি কালেকটিভ',
  'Ashraful Alam': 'আশরাফুল আলম', 'Kushtia Grain & Pulse Hub': 'কুষ্টিয়া শস্য ও ডাল কেন্দ্র',
  'Kamal Hossain': 'কামাল হোসেন', 'Gazipur Hydroponic Greens': 'গাজীপুর হাইড্রোপনিক গ্রিনস',
  'Taslima Begum': 'তসলিমা বেগম', 'Barishal River Delta Farms': 'বরিশাল রিভার ডেল্টা ফার্মস',
  'Mahfuzur Rahman': 'মাহফুজুর রহমান', 'Thakurgaon Orchard & Maize': 'ঠাকুরগাঁও ফলবাগান ও ভুট্টা'
};

const PLACES: Record<string, string> = {
  'Dhaka Central Cold Hub': 'ঢাকা সেন্ট্রাল কোল্ড হাব',
  'Rajshahi Orchard Depot': 'রাজশাহী অর্চার্ড ডিপো',
  'Bogura Northern Vegetable Vault': 'বগুড়া উত্তরাঞ্চল সবজি হিমাগার',
  'Chattogram Port Reefer Terminal': 'চট্টগ্রাম বন্দর রিফার টার্মিনাল',
  'Sylhet Citrus & Dairy Hub': 'সিলেট সাইট্রাস ও ডেইরি হাব',
  'Munshiganj Collection Point': 'মুন্সীগঞ্জ সংগ্রহ কেন্দ্র',
  'Farm gate, Bogura': 'খামার, বগুড়া',
  'Jamuna Bridge checkpoint': 'যমুনা সেতু চেকপোস্ট',
  'Dinajpur mill': 'দিনাজপুর মিল',
  'Postogola Bridge': 'পোস্তগোলা সেতু',
  'Sirajganj chilling centre': 'সিরাজগঞ্জ চিলিং সেন্টার',
  'Dhanmondi, Dhaka': 'ধানমন্ডি, ঢাকা',
  'Graded and loaded into the pre-cooled truck': 'বাছাই করে আগে থেকে ঠান্ডা করা ট্রাকে তোলা হয়েছে',
  'Seal SL-9941 checked, 10.6°C recorded': 'সিল SL-9941 পরীক্ষা করা হয়েছে, তাপমাত্রা ১০.৬°C',
  'On schedule, steady at 10.8°C': 'সময়মতো চলছে, তাপমাত্রা ১০.৮°C-তে স্থির',
  'Sacks palletised and wrapped': 'বস্তা প্যালেটে সাজিয়ে মোড়ানো হয়েছে',
  'Loaded at 4.2°C': '৪.২°C তাপমাত্রায় তোলা হয়েছে',
  'Held in traffic, reading up to 7.9°C': 'যানজটে আটকে, তাপমাত্রা উঠেছে ৭.৯°C-তে',
  'Loaded at 3.0°C': '৩.০°C তাপমাত্রায় তোলা হয়েছে',
  'Signed for by the kitchen, 3.1°C': 'রান্নাঘর বুঝে নিয়েছে, ৩.১°C'
};

const LOT_SUFFIX = /\s+—\s+Lot (\d+)$/;

/** Lot title as shown: "Bogura Red Tomatoes, lot 2" / "বগুড়ার লাল টমেটো, লট ২". */
export function lotTitle(title: string, language: Language): string {
  const lot = LOT_SUFFIX.exec(title)?.[1];
  const base = title.replace(LOT_SUFFIX, '');
  if (language === 'bn') return `${CROPS[base] ?? base}${lot ? `, লট ${'০১২৩৪৫৬৭৮৯'[Number(lot)] ?? lot}` : ''}`;
  return `${base}${lot ? `, lot ${lot}` : ''}`;
}

/** Splits "Name (Farm)" and translates both parts. */
export function farmOf(farmerName: string, language: Language): { person: string; farm: string } {
  const m = /^(.*?)\s*\((.+)\)\s*$/.exec(farmerName);
  const person = m?.[1] ?? farmerName, farm = m?.[2] ?? '';
  const t = (s: string) => (language === 'bn' ? FARMS[s] ?? s : s);
  return { person: t(person), farm: t(farm) };
}

export const placeText = (text: string, language: Language) => (language === 'bn' ? PLACES[text] ?? text : text);
