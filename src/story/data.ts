/* One lot, followed from the farm to the buyer. Every figure in the story is read from the
   sample records the market itself uses, so the story and the product always agree. */
import { useCallback } from 'react';
import { INITIAL_LOGISTICS, INITIAL_ORDERS, INITIAL_PRODUCTS, INITIAL_WAREHOUSES } from '../mockData';
import { useLanguage } from '../context/LanguageContext';
import { formatCurrency, formatNumber, toBanglaDigits } from '../utils/formatters';

const must = <T,>(v: T | undefined, what: string): T => {
  if (!v) throw new Error(`Story record missing: ${what}`);
  return v;
};

/** The tomato lot, its order and its truck. */
export const LOT = must(INITIAL_PRODUCTS.find((p) => p.id === 1005), 'lot 1005');
export const ORDER = must(INITIAL_ORDERS.find((o) => o.orderNumber.endsWith('-081')), 'order 081');
export const SHIPMENT = must(INITIAL_LOGISTICS.find((s) => s.trackingCode.endsWith('-8812')), 'shipment 8812');
export const ORIGIN_HUB = must(INITIAL_WAREHOUSES.find((w) => w.name === SHIPMENT.originHub), 'origin hub');
export const DEST_HUB = must(INITIAL_WAREHOUSES.find((w) => w.name === SHIPMENT.destinationHub), 'destination hub');
export const [AT_FARM, AT_HUB, AT_BRIDGE] = SHIPMENT.checkpoints;

const [farmer, coop] = LOT.farmerName.replace(')', '').split(' (');
/** The same facts, ready to print. Money comes from the order, never retyped. */
export const FACTS = {
  farmer,
  coop,
  driver: SHIPMENT.driverName,
  buyer: 'FreshBasket',
  buyerFull: ORDER.buyerName,
  kg: ORDER.quantity,
  unitPrice: LOT.unitPrice,
  subtotal: ORDER.subtotal ?? 0,
  freight: ORDER.shippingFee ?? 0,
  tax: ORDER.taxAmount ?? 0,
  total: ORDER.totalAmount,
  target: SHIPMENT.targetTempCelsius,
  now: SHIPMENT.currentTempCelsius,
  batch: LOT.batchNumber,
  order: ORDER.orderNumber,
  truck: SHIPMENT.trackingCode,
  etaTime: SHIPMENT.eta.replace(/^\D+/, ''),
  lotPath: `/marketplace/${LOT.batchNumber}`,
  trackPath: `/track/${SHIPMENT.trackingCode}`
};

/** Bangla for the names and places that appear in the sample records. */
const BN: Record<string, string> = {
  'Mizanur Rahman': 'মিজানুর রহমান', 'Bogura Fresh Harvest Trust': 'বগুড়া ফ্রেশ হারভেস্ট ট্রাস্ট', 'Rafiqul Islam': 'রফিকুল ইসলাম',
  'Kamrul Chowdhury': 'কামরুল চৌধুরী', 'Mahmudul Hasan': 'মাহমুদুল হাসান', 'David Chowdhury': 'ডেভিড চৌধুরী', 'Abdul Karim': 'আব্দুল করিম', 'Sohag Mia': 'সোহাগ মিয়া',
  FreshBasket: 'ফ্রেশবাস্কেট', 'FreshBasket Supermarkets Chain': 'ফ্রেশবাস্কেট সুপারমার্কেট', 'Delta Hotel & Catering Supply': 'ডেল্টা হোটেল ও ক্যাটারিং', 'Metro Kitchen Supply Co.': 'মেট্রো কিচেন সাপ্লাই',
  'Uttara Organic Grocers': 'উত্তরা অর্গানিক গ্রোসার্স', 'Narayanganj Wholesale Bazaar': 'নারায়ণগঞ্জ পাইকারি বাজার', 'Sylhet Pantry Retailers': 'সিলেট প্যান্ট্রি', 'Rajshahi City Provisioners': 'রাজশাহী সিটি প্রভিশনার্স',
  'Chattogram Fresh Grocers': 'চট্টগ্রাম ফ্রেশ গ্রোসার্স', 'Khulna Port Distributors': 'খুলনা পোর্ট ডিস্ট্রিবিউটর্স', 'Bogura Food Traders': 'বগুড়া ফুড ট্রেডার্স',
  Dhaka: 'ঢাকা', Rajshahi: 'রাজশাহী', Bogura: 'বগুড়া', Chattogram: 'চট্টগ্রাম', Sylhet: 'সিলেট', Dinajpur: 'দিনাজপুর', Sirajganj: 'সিরাজগঞ্জ', Tangail: 'টাঙ্গাইল', Natore: 'নাটোর', Munshiganj: 'মুন্সিগঞ্জ', Naogaon: 'নওগাঁ', Pabna: 'পাবনা', Khulna: 'খুলনা', Thakurgaon: 'ঠাকুরগাঁও', Gazipur: 'গাজীপুর',
  'Dhaka Central Cold Hub': 'ঢাকা সেন্ট্রাল কোল্ড হাব', 'Rajshahi Orchard Depot': 'রাজশাহী অর্চার্ড ডিপো', 'Bogura Northern Vegetable Vault': 'বগুড়া উত্তরাঞ্চল সবজি হাব', 'Chattogram Port Reefer Terminal': 'চট্টগ্রাম বন্দর রিফার টার্মিনাল', 'Sylhet Citrus & Dairy Hub': 'সিলেট সাইট্রাস ও ডেইরি হাব',
  'Rajshahi Thai Guava (Peyara)': 'রাজশাহীর থাই পেয়ারা', 'Dinajpur Chinigura Aromatic Rice': 'দিনাজপুরের চিনিগুঁড়া চাল', 'Sirajganj Chilled Whole Milk': 'সিরাজগঞ্জের ঠান্ডা দুধ', 'Tangail Cold-Pressed Mustard Oil': 'টাঙ্গাইলের ঘানিভাঙা সরিষার তেল', 'Bogura Red Tomatoes': 'বগুড়ার লাল টমেটো',
  'Natore Shabri Bananas': 'নাটোরের সবরি কলা', 'Munshiganj Diamond Potatoes': 'মুন্সিগঞ্জের ডায়মন্ড আলু', 'Sylhet Kamala Oranges': 'সিলেটের কমলা', 'Naogaon Miniket Parboiled Rice': 'নওগাঁর মিনিকেট চাল', 'Pabna Cow Ghee': 'পাবনার গাওয়া ঘি', 'Bogura Green Chillies': 'বগুড়ার কাঁচা মরিচ',
  'Gazipur Hydroponic Baby Spinach': 'গাজীপুরের হাইড্রোপনিক পালং', 'Cumilla Green Cabbage': 'কুমিল্লার বাঁধাকপি', 'Tangail Black Mustard Seeds': 'টাঙ্গাইলের কালো সরিষা',
  kg: 'কেজি', liter: 'লিটার', crate: 'ক্রেট'
};

/** Formatting that follows the visitor's language: names, digits, money, weights, temperatures. */
export function useStory() {
  const { language, tr } = useLanguage();
  const bn = language === 'bn';
  /** A name or place from the records. */
  const name = useCallback((s: string) => (bn ? BN[s] ?? toBanglaDigits(s) : s), [bn]);
  /** Swap digits in any ready-made string (codes, times). */
  const dig = useCallback((s: string | number) => (bn ? toBanglaDigits(s) : String(s)), [bn]);
  const num = useCallback((n: number, d = 0) => formatNumber(n, language, { minimumFractionDigits: d, maximumFractionDigits: d }), [language]);
  const money = useCallback((n: number) => formatCurrency(n, language), [language]);
  const kg = useCallback((n: number) => `${formatNumber(n, language)} ${bn ? 'কেজি' : 'kg'}`, [language, bn]);
  const temp = useCallback((n: number, d = 1) => `${formatNumber(n, language, { minimumFractionDigits: d, maximumFractionDigits: d })}°C`, [language]);
  return { tr, language, bn, name, dig, num, money, kg, temp };
}
