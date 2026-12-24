/* Words and colours for every state a record can be in. One place, so the same state reads the
   same in a table, a sheet and a notice. */
import type { Language } from '../../context/LanguageContext';
import type { OfflineShipment } from '../../lib/offlineDb';
import type { OrderStatus, ShipmentStatus } from '../../lib/orderFlow';
import type { InquiryStatus } from '../../lib/inquiries';
import type { OrderItem, ProductItem, UserItem, WarehouseItem } from '../../mockData';
import type { Tone } from '../../ui';
import { formatOrderStatusLabel, formatPaymentStatusLabel } from '../../utils/invoiceGenerator';

type Entry = [en: string, bn: string, tone: Tone];
const say = ([en, bn]: Entry, language: Language) => (language === 'bn' ? bn : en);

const ORDER: Record<OrderStatus, Tone> = { placed: 'grain', confirmed: 'leaf', processing: 'leaf', shipped: 'river', delivered: 'plain', cancelled: 'plain' };
const SHIPMENT: Record<ShipmentStatus, Entry> = {
  assigned: ['Truck booked', 'ট্রাক ঠিক হয়েছে', 'plain'],
  dispatched: ['Left the hub', 'হাব ছেড়েছে', 'river'],
  in_transit: ['On the road', 'পথে', 'river'],
  customs_inspection: ['Held for inspection', 'পরিদর্শনে আটকে', 'grain'],
  delayed: ['Delayed', 'দেরি হচ্ছে', 'chili'],
  arrived: ['Arrived', 'পৌঁছেছে', 'leaf'],
  delivered: ['Delivered', 'বুঝে নিয়েছে', 'plain']
};
const LOT: Record<ProductItem['status'], Entry> = {
  active: ['For sale', 'বিক্রির জন্য', 'leaf'],
  low_stock: ['Low', 'কম আছে', 'grain'],
  out_of_stock: ['Sold out', 'শেষ', 'chili'],
  archived: ['Archived', 'আর্কাইভ', 'plain']
};
const PAYMENT: Record<OrderItem['paymentStatus'], Tone> = { pending: 'grain', escrow_held: 'river', paid: 'leaf', refunded: 'plain' };
const STORE: Record<WarehouseItem['status'], Entry> = {
  operational: ['Open', 'চালু', 'leaf'],
  near_capacity: ['Nearly full', 'প্রায় ভরা', 'grain'],
  maintenance: ['Under repair', 'মেরামত চলছে', 'chili']
};
const ENQUIRY: Record<InquiryStatus, Entry> = {
  new: ['New', 'নতুন', 'grain'],
  in_progress: ['Being answered', 'উত্তর দেওয়া হচ্ছে', 'river'],
  closed: ['Closed', 'বন্ধ', 'plain']
};
const ROLE: Record<UserItem['role'], Entry> = {
  admin: ['Administrator', 'অ্যাডমিন', 'plain'],
  farmer: ['Farmer', 'কৃষক', 'leaf'],
  buyer: ['Buyer', 'ক্রেতা', 'river'],
  supplier: ['Carrier', 'পরিবহনকারী', 'grain']
};

const make = <K extends string>(map: Record<K, Entry>) => ({
  text: (key: K, language: Language) => (map[key] ? say(map[key], language) : key),
  tone: (key: K): Tone => map[key]?.[2] ?? 'plain',
  keys: Object.keys(map) as K[]
});

/** Orders and payments use the invoice's words, so a screen and its PDF say the same. */
const asOnInvoice = <K extends string>(tones: Record<K, Tone>, text: (key: K, language: Language) => string) => ({ text, tone: (key: K): Tone => tones[key] ?? 'plain', keys: Object.keys(tones) as K[] });

export const orderWords = asOnInvoice(ORDER, formatOrderStatusLabel);
export const shipmentWords = make(SHIPMENT);
export const lotWords = make(LOT);
export const paymentWords = asOnInvoice(PAYMENT, formatPaymentStatusLabel);
export const storeWords = make(STORE);
export const enquiryWords = make(ENQUIRY);
export const roleWords = make(ROLE);

/** The button that takes an order to its next step. */
export const ORDER_STEP: Partial<Record<OrderStatus, [string, string]>> = {
  confirmed: ['Confirm order', 'অর্ডার নিশ্চিত করুন'],
  processing: ['Start packing', 'প্যাকিং শুরু করুন'],
  shipped: ['Mark as left', 'রওনা হয়েছে'],
  delivered: ['Mark as delivered', 'পৌঁছে গেছে']
};

const ACTIVITY: Record<string, [string, string]> = {
  ORDER_PLACED: ['Order placed', 'অর্ডার দেওয়া হয়েছে'],
  ORDER_CREATED: ['Order placed', 'অর্ডার দেওয়া হয়েছে'],
  ORDER_CONFIRMED: ['Order confirmed', 'অর্ডার নিশ্চিত'],
  ORDER_PROCESSING: ['Packing started', 'প্যাকিং শুরু'],
  ORDER_SHIPPED: ['Order left the hub', 'অর্ডার রওনা হয়েছে'],
  ORDER_DELIVERED: ['Order delivered', 'অর্ডার পৌঁছেছে'],
  ORDER_CANCELLED: ['Order cancelled', 'অর্ডার বাতিল'],
  ORDER_STATUS_UPDATED: ['Order moved', 'অর্ডারের অবস্থা বদলেছে'],
  ORDER_PAYMENT_SECURED: ['Payment held', 'পেমেন্ট জমা রাখা হয়েছে'],
  TRUCK_BOOKED: ['Truck booked', 'ট্রাক ঠিক হয়েছে'],
  SHIPMENT_ASSIGNED: ['Truck booked', 'ট্রাক ঠিক হয়েছে'],
  REEFER_DISPATCHED: ['Cold truck left', 'কোল্ড ট্রাক রওনা হয়েছে'],
  SHIPMENT_DISPATCHED: ['Truck left the hub', 'ট্রাক হাব ছেড়েছে'],
  SHIPMENT_IN_TRANSIT: ['Truck on the road', 'ট্রাক পথে'],
  SHIPMENT_CUSTOMS_INSPECTION: ['Held for inspection', 'পরিদর্শনে আটকে'],
  SHIPMENT_DELAYED: ['Truck delayed', 'ট্রাক দেরি করছে'],
  SHIPMENT_ARRIVED: ['Truck arrived', 'ট্রাক পৌঁছেছে'],
  SHIPMENT_DELIVERED: ['Load delivered', 'মাল বুঝিয়ে দেওয়া হয়েছে'],
  SHIPMENT_UPDATED: ['Shipment updated', 'চালানের তথ্য বদলেছে'],
  STOP_CORRECTED: ['Last stop corrected', 'শেষ থামার তথ্য ঠিক করা হয়েছে'],
  SHIPMENT_STOP_CORRECTED: ['Last stop corrected', 'শেষ থামার তথ্য ঠিক করা হয়েছে'],
  STOP_TAKEN_OFF: ['Last stop removed', 'শেষ থামার তথ্য মোছা হয়েছে'],
  SHIPMENT_STOP_REMOVED: ['Last stop removed', 'শেষ থামার তথ্য মোছা হয়েছে'],
  STOP_LOGGED: ['Stop logged', 'থামার তথ্য লেখা হয়েছে'],
  TEMP_CHECK_RECORDED: ['Temperature read', 'তাপমাত্রা দেখা হয়েছে'],
  LOT_ADDED: ['Lot added', 'লট যোগ হয়েছে'],
  BATCH_REGISTERED: ['Lot added', 'লট যোগ হয়েছে'],
  LOT_CHANGED: ['Lot changed', 'লট বদলেছে'],
  LOT_REMOVED: ['Lot deleted', 'লট মুছে ফেলা হয়েছে'],
  STOCK_UPDATED: ['Stock changed', 'মজুত বদলেছে'],
  CATEGORY_ADDED: ['Category added', 'ক্যাটাগরি যোগ হয়েছে'],
  CATEGORY_CHANGED: ['Category changed', 'ক্যাটাগরি বদলেছে'],
  CATEGORY_REMOVED: ['Category deleted', 'ক্যাটাগরি মুছে ফেলা হয়েছে'],
  MEMBER_ADDED: ['Member added', 'সদস্য যোগ হয়েছে'],
  MEMBER_CHANGED: ['Member changed', 'সদস্যের তথ্য বদলেছে'],
  MEMBER_VERIFIED: ['Member verified', 'সদস্য যাচাই হয়েছে'],
  MEMBER_UNVERIFIED: ['Verification removed', 'যাচাই তুলে নেওয়া হয়েছে'],
  MEMBER_REMOVED: ['Member removed', 'সদস্য মুছে ফেলা হয়েছে'],
  WAREHOUSE_ADDED: ['Warehouse added', 'গুদাম যোগ হয়েছে'],
  WAREHOUSE_CHANGED: ['Warehouse changed', 'গুদামের তথ্য বদলেছে'],
  WAREHOUSE_REMOVED: ['Warehouse deleted', 'গুদাম মুছে ফেলা হয়েছে'],
  USER_LOGIN: ['Signed in', 'সাইন ইন করেছেন'],
  USER_LOGOUT: ['Signed out', 'সাইন আউট করেছেন'],
  USER_REGISTERED: ['Joined', 'যোগ দিয়েছেন']
};

export function activityText(action: string, language: Language): string {
  const known = ACTIVITY[action];
  if (known) return language === 'bn' ? known[1] : known[0];
  const plain = action.replace(/_/g, ' ').toLowerCase();
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

export function activityTone(action: string): Tone {
  if (/CANCEL|REMOVED|DELAYED|DELETED|FAILED/.test(action)) return 'chili';
  if (/TRUCK|SHIPMENT|REEFER|STOP|TEMP/.test(action)) return 'river';
  if (/ORDER|PAYMENT/.test(action)) return 'grain';
  return 'leaf';
}

const DETAIL: Record<string, [string, string]> = {
  produce: ['Produce', 'পণ্য'], title: ['Produce', 'পণ্য'], quantity: ['Quantity', 'পরিমাণ'], total_bdt: ['Total (BDT)', 'মোট (টাকা)'], buyer: ['Buyer', 'ক্রেতা'],
  order: ['Order', 'অর্ডার'], order_number: ['Order', 'অর্ডার'], truck: ['Truck', 'ট্রাক'], reading: ['Reading', 'তাপমাত্রা'], temp: ['Temperature', 'তাপমাত্রা'], place: ['Place', 'স্থান'],
  batch: ['Batch', 'ব্যাচ'], in_stock: ['In stock', 'মজুত'], price_bdt: ['Price (BDT)', 'দাম (টাকা)'], status: ['Status', 'অবস্থা'], address: ['Web address', 'ওয়েব ঠিকানা'],
  member_role: ['Role', 'ভূমিকা'], business: ['Business', 'প্রতিষ্ঠান'], code: ['Code', 'কোড'], stored: ['Stored', 'মজুত আছে'], amount: ['Amount', 'টাকা'],
  deducted: ['Taken out', 'বের হয়েছে'], remaining: ['Left', 'বাকি আছে'], recorded_temp: ['Reading', 'তাপমাত্রা'], target: ['Target', 'লক্ষ্য']
};

export function detailText(key: string, language: Language): string {
  const known = DETAIL[key];
  if (known) return language === 'bn' ? known[1] : known[0];
  const plain = key.replace(/_/g, ' ');
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

/** Longest load names carry the weight in brackets; the weight has its own column. */
export const loadName = (s: Pick<OfflineShipment, 'product'>) => s.product.replace(/\s*\([^()]*\d[^()]*\)\s*$/, '');
