/* Answers questions from the site's own records, in English, Bangla and Bangla typed in Latin letters.
   No network and no key: the panel works the same offline. */
import type { Language } from '../context/LanguageContext';
import type { LogisticsShipment, ProductItem, WarehouseItem } from '../mockData';
import { lotTitle, placeText } from '../components/market/names';
import { districtName, districtOf } from '../components/market/places';
import { formatCurrency, formatNumber, formatQuantity, formatTemp, formatUnit, toBanglaDigits } from '../utils/formatters';
import { AVAILABLE_COUPONS, DELIVERY_FEES, FREE_SHIPPING_THRESHOLD, STANDARD_TAX_RATE, calculateOrderBreakdown } from '../utils/pricing';

export interface SiteData {
  lots: ProductItem[];
  shipments: LogisticsShipment[];
  hubs: WarehouseItem[];
}

/** What a question about lots asked for. Kept so that "only organic" can narrow the answer before it. */
export interface LotFilter {
  crop?: string;
  category?: number;
  district?: string;
  organic?: boolean;
  maxPrice?: number;
  minStock?: number;
  maxTemp?: number;
  sort?: 'price' | 'fresh';
}

export interface Answer {
  text: string;
  language: Language;
  lots: ProductItem[];
  trip?: LogisticsShipment;
  links: { to: string; label: string }[];
  followUps: string[];
  filter?: LotFilter;
  /** True when the answer is a figure or record that must come from the site and not from a model. */
  exact: boolean;
  understood: boolean;
}

/* ---------- Words ---------- */

const words = (text: string) => text.split('|');

const CROPS: Record<string, { en: string; bn: string; title: RegExp; say: string[] }> = {
  mustardOil: { en: 'mustard oil', bn: 'সরিষার তেল', title: /mustard oil/i, say: words('mustard oil|sorisar tel|shorishar tel|sorishar tel|সরিষার তেল|সর্ষের তেল') },
  sunflowerOil: { en: 'sunflower oil', bn: 'সূর্যমুখী তেল', title: /sunflower/i, say: words('sunflower|surjomukhi|সূর্যমুখী|সূর্যমুখীর') },
  chinigura: { en: 'Chinigura rice', bn: 'চিনিগুঁড়া চাল', title: /chinigura/i, say: words('chinigura|aromatic|চিনিগুঁড়া|চিনিগুড়া|সুগন্ধি|পোলাও|polao') },
  miniket: { en: 'Miniket rice', bn: 'মিনিকেট চাল', title: /miniket/i, say: words('miniket|parboiled|মিনিকেট') },
  kataribhog: { en: 'Kataribhog rice', bn: 'কাটারিভোগ চাল', title: /kataribhog/i, say: words('kataribhog|katari|কাটারিভোগ|কাটারি') },
  rice: { en: 'rice', bn: 'চাল', title: /\brice\b/i, say: words('rice|chal|chaal|চাল') },
  mustard: { en: 'mustard', bn: 'সরিষা', title: /mustard/i, say: words('mustard|sorisha|shorisha|sorisa|সরিষা') },
  oil: { en: 'oil', bn: 'তেল', title: /\boil\b/i, say: words('oil|tel|তেল') },
  tomato: { en: 'tomatoes', bn: 'টমেটো', title: /tomato/i, say: words('tomato|tometo|tometo|টমেটো|টমাটো') },
  potato: { en: 'potatoes', bn: 'আলু', title: /potato/i, say: words('potato|alu|aloo|আলু') },
  guava: { en: 'guava', bn: 'পেয়ারা', title: /guava/i, say: words('guava|peyara|payara|পেয়ারা') },
  banana: { en: 'bananas', bn: 'কলা', title: /banana/i, say: words('banana|kola|কলা') },
  malta: { en: 'malta', bn: 'মাল্টা', title: /malta/i, say: words('malta|মাল্টা') },
  orange: { en: 'oranges', bn: 'কমলা', title: /orange/i, say: words('orange|komola|kamala|citrus|কমলা') },
  papaya: { en: 'papaya', bn: 'পেঁপে', title: /papaya/i, say: words('papaya|pepe|পেঁপে|পেপে') },
  coconut: { en: 'green coconuts', bn: 'ডাব', title: /coconut/i, say: words('coconut|daab|dab|ডাব|নারকেল') },
  milk: { en: 'milk', bn: 'দুধ', title: /\bmilk\b/i, say: words('milk|dudh|dud|দুধ') },
  yogurt: { en: 'yogurt', bn: 'দই', title: /yogurt/i, say: words('yogurt|yoghurt|curd|doi|দই') },
  paneer: { en: 'paneer', bn: 'পনির', title: /paneer/i, say: words('paneer|ponir|cheese|পনির') },
  ghee: { en: 'ghee', bn: 'ঘি', title: /ghee/i, say: words('ghee|ghi|ঘি') },
  lentil: { en: 'lentils', bn: 'মসুর ডাল', title: /lentil/i, say: words('lentil|dal|daal|moshur|masoor|ডাল|মসুর') },
  maize: { en: 'maize', bn: 'ভুট্টা', title: /maize/i, say: words('maize|corn|bhutta|vutta|ভুট্টা') },
  chilli: { en: 'chillies', bn: 'কাঁচা মরিচ', title: /chill/i, say: words('chilli|chili|chilly|morich|মরিচ') },
  spinach: { en: 'spinach', bn: 'পালং শাক', title: /spinach/i, say: words('spinach|palong|shak|পালং|শাক') },
  beans: { en: 'flat beans', bn: 'শিম', title: /beans/i, say: words('bean|shim|sheem|শিম') },
  cabbage: { en: 'cabbage', bn: 'বাঁধাকপি', title: /cabbage/i, say: words('cabbage|badhakopi|bandhakopi|kopi|বাঁধাকপি|বাধাকপি|কপি') },
  sesame: { en: 'sesame', bn: 'তিল', title: /sesame/i, say: words('sesame|til|তিল') },
  // Often asked for. No lot matches unless a farmer lists one.
  mango: { en: 'mangoes', bn: 'আম', title: /mango/i, say: words('mango|aam|আম') },
  onion: { en: 'onions', bn: 'পেঁয়াজ', title: /onion/i, say: words('onion|peyaj|piyaj|পেঁয়াজ|পেয়াজ') },
  garlic: { en: 'garlic', bn: 'রসুন', title: /garlic/i, say: words('garlic|rosun|রসুন') },
  brinjal: { en: 'brinjal', bn: 'বেগুন', title: /brinjal|eggplant/i, say: words('brinjal|eggplant|aubergine|begun|বেগুন') },
  jute: { en: 'jute', bn: 'পাট', title: /\bjute\b/i, say: words('jute|পাট') },
  fish: { en: 'fish', bn: 'মাছ', title: /\bfish\b|hilsa/i, say: words('fish|hilsa|mach|ilish|মাছ|ইলিশ') },
  egg: { en: 'eggs', bn: 'ডিম', title: /\beggs?\b/i, say: words('egg|dim|ডিম') }
};

const CATEGORIES: { id: number; en: string; bn: string; say: string[] }[] = [
  { id: 1, en: 'fruit', bn: 'ফল', say: words('fruit|fol|ফল|ফলমূল') },
  { id: 2, en: 'grain', bn: 'শস্য', say: words('grain|cereal|shosso|শস্য|খাদ্যশস্য') },
  { id: 3, en: 'dairy', bn: 'দুগ্ধজাত পণ্য', say: words('dairy|দুগ্ধ|দুগ্ধজাত') },
  { id: 4, en: 'oils and seeds', bn: 'তেল ও বীজ', say: words('oilseed|seed|বীজ|তেলবীজ') },
  { id: 5, en: 'vegetables', bn: 'সবজি', say: words('vegetable|veg|veggie|sobji|shobji|sabji|সবজি|শাকসবজি|তরকারি') }
];

/** Endings that leave a word the same word: "potatoes", "alur", "আলুর". */
const ENDING = /^(?:s|es|r|er|ta|ti|gulo|e|te|র|ের|য়ের|টা|টি|টার|গুলো|গুলোর|ে|তে|য়|কে|ও|ই)?$/;

const norm = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/[^\p{L}\p{M}\p{N}.\-/°%]+/gu, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

class Question {
  readonly text: string;
  readonly tokens: string[];
  constructor(raw: string) {
    this.text = norm(raw);
    this.tokens = this.text.split(' ').filter(Boolean);
  }
  /** True when any of the phrases is said, with or without a grammatical ending. */
  has(...phrases: string[]): boolean {
    return phrases.some((phrase) => {
      const parts = norm(phrase).split(' ');
      return this.tokens.some((_, i) =>
        parts.every((part, j) => {
          const token = this.tokens[i + j];
          return token !== undefined && (j < parts.length - 1 ? token === part : token.startsWith(part) && ENDING.test(token.slice(part.length)));
        })
      );
    });
  }
}

const BANGLISH = words(
  'ache|achhe|koto|kato|dam|kivabe|kibhabe|kemne|kothay|kothai|kobe|chai|lagbe|kinbo|kinte|bikri|bechbo|korbo|korte|pabo|amar|ami|ki|kon|sosta|shosta|taza|niche|moddhe|theke|jonno|joibo|bhai|apni|diben|den|valo|bhalo|dhonnobad|chalan|kemon|khamar|krishok|krisok|pathao|din|dite'
);

export function replyLanguage(question: string, ui: Language): Language {
  if (/[\u0980-\u09FF]/.test(question)) return 'bn';
  const tokens = norm(question).split(' ');
  return tokens.some((t) => BANGLISH.includes(t)) ? 'bn' : ui;
}

/** "আলু" to "আলুর", "চাল" to "চালের", "দই" to "দইয়ের". */
function of(bangla: string): string {
  if (/(?:ই|ঘি)$/.test(bangla)) return `${bangla}য়ের`;
  return `${bangla}${/[ািীুূেো]$/.test(bangla) ? 'র' : 'ের'}`;
}

/* ---------- Reading a question about lots ---------- */

const NUMBER = '(\\d+(?:\\.\\d+)?)';
const num = (m: RegExpExecArray | null) => (m ? Number(m.slice(1).find((g) => g !== undefined)) : undefined);

function readPriceLimit(q: Question): number | undefined {
  const money = '(?:bdt|tk|taka|৳|টাকা|টাকার)?';
  return num(
    new RegExp(`(?:under|below|less than|cheaper than|max|maximum|within|up to|upto)\\s*${money}\\s*${NUMBER}(?!\\s*(?:°|c\\b|degree|kg|ton|liter))`).exec(q.text) ??
      new RegExp(`${NUMBER}\\s*(?:bdt|tk|taka|takar|টাকা|টাকার|৳)?\\s*(?:এর|er|r)?\\s*(?:niche|nichay|moddhe|modhye|নিচে|মধ্যে|ভেতরে|কমে)(?!\\s*(?:°|ডিগ্রি))`).exec(q.text.replace(/\d+(?:\.\d+)?\s*(?:°c?|degree|degrees|digri|ডিগ্রি|ডিগ্রির)/g, ''))
  );
}

function readTempLimit(q: Question): number | undefined {
  return num(new RegExp(`${NUMBER}\\s*(?:°\\s*c?|c\\b|degree|degrees|digri|ডিগ্রি|সেলসিয়াস)`).exec(q.text));
}

function readQuantity(q: Question): number | undefined {
  const m = new RegExp(`${NUMBER}\\s*(kg|kgs|kilo|kilos|kilogram|kilograms|keji|কেজি|কেজির|কিলো|ton|tons|tonne|tonnes|টন|টনের|liter|liters|litre|litres|l|লিটার|লিটারের|crate|crates|ক্রেট)(?=\\s|$)`).exec(q.text);
  if (!m) return undefined;
  return Number(m[1]) * (/^(ton|টন)/.test(m[2]) ? 1000 : 1);
}

const DISTRICTS_BN = ['Rajshahi', 'Bogura', 'Dinajpur', 'Sylhet', 'Dhaka', 'Chattogram', 'Khulna', 'Natore', 'Pabna', 'Jashore', 'Tangail', 'Munshiganj', 'Naogaon', 'Sirajganj', 'Gazipur', 'Barishal', 'Chapainawabganj', 'Kushtia', 'Cumilla', 'Mymensingh', 'Thakurgaon', 'Rangpur'];

function readDistrict(q: Question): string | undefined {
  const bangla = DISTRICTS_BN.find((d) => q.has(districtName(d, 'bn')));
  if (bangla) return bangla;
  // "Bogura", "bogurar", "Bogra": the map knows the spellings, this checks that it is a whole word.
  for (const token of q.tokens) {
    if (token.length < 4) continue;
    const found = districtOf(token.replace(/(?:er|r|te|y)$/, '')) ?? districtOf(token);
    if (found && token.startsWith(found.slice(0, 3).toLowerCase())) return found;
  }
  return undefined;
}

function readFilter(q: Question, lots: ProductItem[]): LotFilter {
  const filter: LotFilter = {};
  const crop = Object.keys(CROPS).find((key) => q.has(...CROPS[key].say));
  if (crop) filter.crop = crop;
  else {
    const category = CATEGORIES.find((c) => q.has(...c.say));
    if (category) filter.category = category.id;
  }
  const district = readDistrict(q);
  if (district) filter.district = district;
  if (q.has('organic', 'joibo', 'joib', 'অর্গানিক', 'জৈব')) filter.organic = true;
  const price = readPriceLimit(q);
  if (price !== undefined) filter.maxPrice = price;
  const temp = readTempLimit(q);
  if (temp !== undefined) filter.maxTemp = temp;
  const quantity = readQuantity(q);
  if (quantity !== undefined) filter.minStock = quantity;
  if (q.has('cheap', 'cheapest', 'cheaper', 'lowest price', 'low price', 'least expensive', 'sosta', 'shosta', 'kom dam', 'kom dame', 'সস্তা', 'সবচেয়ে কম', 'কম দাম', 'কম দামে', 'কম দামের')) filter.sort = 'price';
  else if (q.has('freshest', 'fresh', 'newest', 'latest', 'just harvested', 'recent', 'taza', 'tatka', 'টাটকা', 'তাজা', 'নতুন')) filter.sort = 'fresh';

  // A lot a farmer listed with a name this file does not know: match its words.
  if (!filter.crop && !filter.category) {
    const common = new Set(['lot', 'fresh', 'green', 'red', 'organic', 'black', 'sweet', 'whole']);
    const known = lots.find((lot) => norm(lot.title).split(' ').some((w) => w.length > 3 && !common.has(w) && !districtOf(w) && q.tokens.includes(w)));
    if (known) filter.crop = `=${norm(known.title.replace(/\s+—\s+Lot \d+$/, ''))}`;
  }
  return filter;
}

function matches(lot: ProductItem, f: LotFilter): boolean {
  if (lot.status === 'archived' || lot.status === 'out_of_stock' || lot.quantityAvailable <= 0) return false;
  if (f.crop && !(f.crop[0] === '=' ? norm(lot.title).startsWith(f.crop.slice(1)) : CROPS[f.crop].title.test(lot.title))) return false;
  if (f.category && lot.category_id !== f.category && lot.category !== CATEGORY_NAMES[f.category]) return false;
  if (f.district && districtOf(lot.farmLocation) !== f.district) return false;
  if (f.organic && !lot.isOrganic) return false;
  if (f.maxPrice !== undefined && lot.unitPrice > f.maxPrice) return false;
  if (f.minStock !== undefined && lot.quantityAvailable < f.minStock) return false;
  if (f.maxTemp !== undefined && lot.storageTempCelsius > f.maxTemp) return false;
  return true;
}

const CATEGORY_NAMES: Record<number, string> = { 1: 'Fruits & Berries', 2: 'Grains & Cereals', 3: 'Dairy & Cold Chain', 4: 'Oils & Seeds', 5: 'Vegetables' };

export function findLots(lots: ProductItem[], filter: LotFilter): ProductItem[] {
  return lots
    .filter((lot) => matches(lot, filter))
    .sort((a, b) =>
      filter.sort === 'price' ? a.unitPrice - b.unitPrice
        : filter.sort === 'fresh' ? b.harvestDate.localeCompare(a.harvestDate)
          : a.id - b.id
    );
}

/* ---------- Answers ---------- */

const STATUS: Record<LogisticsShipment['status'], [string, string]> = {
  assigned: ['is booked and has not left yet', 'বুক করা হয়েছে, এখনও ছাড়েনি'],
  dispatched: ['has left the hub', 'হাব ছেড়েছে'],
  in_transit: ['is on the road', 'পথে আছে'],
  customs_inspection: ['is stopped for inspection', 'পরিদর্শনের জন্য থেমে আছে'],
  arrived: ['has arrived', 'পৌঁছে গেছে'],
  delivered: ['has been delivered', 'পৌঁছে দেওয়া হয়েছে'],
  delayed: ['is running late', 'দেরিতে চলছে']
};

/** Questions offered before anything has been asked. */
export function openers(language: Language): string[] {
  return language === 'bn'
    ? ['টমেটোর দাম কত?', '৫০০ কেজি আলু কিনতে কত লাগবে?', 'TRK-COLD-2026-8812 এখন কোথায়?', 'কৃষক হিসেবে কীভাবে বিক্রি করব?']
    : ['What do tomatoes cost?', 'Price 500 kg of potatoes', 'Where is TRK-COLD-2026-8812?', 'How do I sell my harvest?'];
}

export function answer(question: string, data: SiteData, ui: Language, before?: LotFilter): Answer {
  const language = replyLanguage(question, ui);
  const bn = language === 'bn';
  const t = (en: string, b: string) => (bn ? b : en);
  const money = (n: number) => formatCurrency(n, language);
  const digits = (s: string | number) => (bn ? toBanglaDigits(s) : String(s));
  const q = new Question(question);

  const say = (text: string, more: Partial<Answer> = {}): Answer => ({ text, language, lots: [], links: [], followUps: [], exact: false, understood: true, ...more });
  const link = {
    market: { to: '/marketplace', label: t('Open the marketplace', 'বাজার দেখুন') },
    register: { to: '/register', label: t('Create an account', 'অ্যাকাউন্ট খুলুন') },
    login: { to: '/login', label: t('Sign in', 'সাইন ইন করুন') },
    track: { to: '/track', label: t('Track a truck', 'ট্রাক খুঁজুন') },
    network: { to: '/network', label: t('See the hubs on the map', 'মানচিত্রে হাব দেখুন') },
    contact: { to: '/contact', label: t('Write to the team', 'আমাদের লিখুন') },
    how: { to: '/how-it-works', label: t('How it works', 'কীভাবে কাজ করে') }
  };
  const ask = {
    tomato: t('What do tomatoes cost?', 'টমেটোর দাম কত?'),
    organic: t('Only organic', 'শুধু অর্গানিক'),
    cheapest: t('Cheapest first', 'কম দাম আগে'),
    delivery: t('What does delivery cost?', 'ডেলিভারি চার্জ কত?'),
    coupons: t('Are there any coupons?', 'কোনো কুপন আছে?'),
    order: t('How do I place an order?', 'কীভাবে অর্ডার করব?'),
    sell: t('How do I sell my harvest?', 'কীভাবে ফসল বিক্রি করব?'),
    hubs: t('Where are the hubs?', 'হাবগুলো কোথায়?'),
    track: t('How do I track a delivery?', 'ডেলিভারি কীভাবে ট্র্যাক করব?')
  };

  /* A tracking code or batch number: look it up. */
  const compact = q.text.replace(/\s*-\s*/g, '-');
  const code = /\btrk[-\s]?(?:cold|dry)[-\s]?\d{4}[-\s]?\d{3,6}\b/.exec(compact)?.[0].replace(/\s/g, '-').toUpperCase();
  if (code) {
    const trip = data.shipments.find((s) => s.trackingCode.replace(/-/g, '') === code.replace(/-/g, ''));
    if (!trip) {
      return say(t(`I can't find a truck with the code ${code}. Check the code in your workspace, or use the order number from the invoice.`, `${code} কোডের কোনো ট্রাক পাওয়া যায়নি। ওয়ার্কস্পেসের কোডটি মিলিয়ে দেখুন, অথবা ইনভয়েসের অর্ডার নম্বর দিন।`), { links: [link.track, link.contact], exact: true });
    }
    const [en, b] = STATUS[trip.status];
    const from = placeText(trip.originHub, language), to = placeText(trip.destinationHub, language);
    const now = trip.status === 'assigned' ? '' : t(` Its last reading was ${formatTemp(trip.currentTempCelsius, language)}, against a target of ${formatTemp(trip.targetTempCelsius, language)}.`, ` শেষ পাওয়া তাপমাত্রা ${formatTemp(trip.currentTempCelsius, language)}, লক্ষ্য ${formatTemp(trip.targetTempCelsius, language)}।`);
    return say(t(`${trip.trackingCode} ${en}, from ${from} to ${to}.${now}`, `${trip.trackingCode} ${b}। যাত্রাপথ ${from} থেকে ${to}।${now}`), {
      trip, exact: true, links: [{ to: `/track/${trip.trackingCode}`, label: t('Follow it on the map', 'মানচিত্রে দেখুন') }]
    });
  }
  const batch = /\bbatch-[a-z0-9._-]+/.exec(compact)?.[0].toUpperCase();
  if (batch) {
    const lot = data.lots.find((l) => l.batchNumber.toUpperCase() === batch && l.status !== 'archived');
    return lot
      ? say(t(`${lotTitle(lot.title, language)}: ${money(lot.unitPrice)} per ${lot.unitType}, ${formatQuantity(lot.quantityAvailable, lot.unitType, language)} left, kept at ${formatTemp(lot.storageTempCelsius, language)}.`, `${lotTitle(lot.title, language)}: প্রতি ${formatUnit(lot.unitType, language)} ${money(lot.unitPrice)}, আছে ${formatQuantity(lot.quantityAvailable, lot.unitType, language)}, রাখা হয় ${formatTemp(lot.storageTempCelsius, language)} তাপমাত্রায়।`), { lots: [lot], exact: true, followUps: [ask.delivery, ask.order] })
      : say(t(`No lot has the batch number ${batch}.`, `${batch} ব্যাচ নম্বরের কোনো লট নেই।`), { links: [link.market], exact: true });
  }
  if (/\bagri-ord-/.test(compact)) {
    return say(t('Sign in to see your order with its invoice and prices. Anyone who has the order number can follow its truck on the tracking page.', 'ইনভয়েস ও দামসহ আপনার অর্ডার দেখতে সাইন ইন করুন। অর্ডার নম্বর জানা থাকলে যে কেউ ট্র্যাকিং পাতায় ট্রাকটি দেখতে পারেন।'), { links: [{ to: '/buyer', label: t('My orders', 'আমার অর্ডার') }, link.track], exact: true });
  }

  const filter = readFilter(q, data.lots);
  const asksPrice = q.has('price', 'cost', 'how much', 'rate', 'total', 'quote', 'dam', 'koto', 'kato', 'দাম', 'কত', 'মূল্য', 'খরচ', 'দর');
  const asksTemp = q.has('temperature', 'temp', 'tapmatra', 'তাপমাত্রা', 'তাপমাত্রায়') || (!asksPrice && q.has('storage', 'store', 'keep', 'kept', 'rakhbo', 'সংরক্ষণ', 'রাখব', 'রাখতে', 'রাখা'));
  const names = filter.crop || filter.category;

  /* Site questions. Skipped when a crop is named, unless the crop is only an example ("sell my potatoes"). */
  const selling = q.has('sell', 'selling', 'list my', 'bikri', 'bechbo', 'bechte', 'বিক্রি', 'বেচতে', 'বেচব') && !q.has('who sells', 'buy');
  if (selling || q.has('farmer account', 'farmer register', 'i am a farmer', "i'm a farmer", 'ami krishok', 'ami krisok', 'আমি কৃষক', 'কৃষক হিসেবে', 'কৃষক নিবন্ধন')) {
    return say(t('Create a farmer account with your name, phone and trade licence or NID number. Once the team has checked it, add a lot from your workspace: crop, quantity, price, harvest date and storage temperature. Orders for it then come to you to confirm.', 'আপনার নাম, ফোন আর ট্রেড লাইসেন্স বা এনআইডি নম্বর দিয়ে কৃষক অ্যাকাউন্ট খুলুন। আমাদের দল যাচাই করার পর আপনার কর্মক্ষেত্র থেকে লট যোগ করুন: ফসল, পরিমাণ, দাম, তোলার তারিখ ও সংরক্ষণের তাপমাত্রা। এরপর অর্ডার এলে আপনি নিশ্চিত করবেন।'), { links: [link.register, link.how], followUps: [ask.hubs, ask.delivery] });
  }
  if (!names) {
    if (q.has('coupon', 'discount', 'promo', 'offer', 'voucher', 'কুপন', 'ছাড়', 'অফার', 'kupon', 'char')) {
      const list = AVAILABLE_COUPONS.map((c) => `${c.code}: ${bn ? c.labelBn : c.labelEn}`).join('\n');
      return say(t(`Type one of these in the cart. One code per order.\n${list}`, `কার্টে যেকোনো একটি কোড লিখুন। প্রতি অর্ডারে একটি কোড চলে।\n${list}`), { exact: true, links: [link.market], followUps: [ask.delivery, ask.order] });
    }
    if (q.has('delivery', 'shipping', 'deliver', 'vat', 'tax', 'ডেলিভারি', 'ভ্যাট', 'পৌঁছে', 'শিপিং') && !q.has('track', 'where', 'ট্র্যাক', 'কোথায়', 'kothay', 'join', 'partner')) {
      const rate = digits(Math.round(STANDARD_TAX_RATE * 100));
      return say(t(`Delivery costs ${money(DELIVERY_FEES.dhaka)} in Dhaka and ${money(DELIVERY_FEES.regional)} elsewhere. It is free when the produce comes to ${money(FREE_SHIPPING_THRESHOLD)} or more. VAT is ${rate}% of the produce after any discount.`, `ঢাকায় ডেলিভারি ${money(DELIVERY_FEES.dhaka)}, ঢাকার বাইরে ${money(DELIVERY_FEES.regional)}। পণ্যের মূল্য ${money(FREE_SHIPPING_THRESHOLD)} বা তার বেশি হলে ডেলিভারি ফ্রি। ছাড়ের পর পণ্যের মূল্যের ওপর ভ্যাট ${rate}%।`), { exact: true, followUps: [ask.coupons, ask.order, ask.track] });
    }
    if (q.has('cancel', 'refund', 'return', 'বাতিল', 'ফেরত', 'batil', 'ferot')) {
      return say(t('You can cancel an order from your workspace until the farmer confirms it. After that, write to the team with the order number. Money that was being held is returned when an order is cancelled.', 'কৃষক নিশ্চিত করার আগ পর্যন্ত আপনার কর্মক্ষেত্র থেকেই অর্ডার বাতিল করা যায়। এর পরে অর্ডার নম্বরসহ আমাদের লিখুন। অর্ডার বাতিল হলে জমা রাখা টাকা ফেরত দেওয়া হয়।'), { links: [{ to: '/buyer', label: t('My orders', 'আমার অর্ডার') }, link.contact] });
    }
    if (q.has('pay', 'payment', 'bkash', 'nagad', 'escrow', 'cash on delivery', 'cod', 'পেমেন্ট', 'বিকাশ', 'নগদ', 'টাকা দেব', 'পরিশোধ')) {
      return say(t('Choose bKash or Nagad, bank escrow, or cash on delivery at checkout. With escrow the money is held until the goods arrive, then goes to the farmer.', 'চেকআউটে বিকাশ বা নগদ, ব্যাংক এসক্রো, অথবা পণ্য হাতে পেয়ে নগদ টাকা, যেকোনোটি বেছে নিন। এসক্রোতে পণ্য না পৌঁছানো পর্যন্ত টাকা জমা থাকে, তারপর কৃষক পান।'), { followUps: [ask.delivery, ask.coupons, ask.order] });
    }
    if (q.has('hub', 'warehouse', 'cold storage', 'hubs', 'network', 'হাব', 'গুদাম', 'হিমাগার', 'নেটওয়ার্ক')) {
      const near = filter.district && data.hubs.filter((h) => h.region === filter.district);
      const hubs = near && near.length ? near : data.hubs;
      const lines = hubs.map((h) => `${placeText(h.name, language)}: ${digits(h.tempRangeCelsius.replace(/°C\s*-\s*/, '–'))}, ${t(`room for ${formatNumber(h.capacityTons - h.occupiedTons, language)} more tonnes`, `আরও ${formatNumber(h.capacityTons - h.occupiedTons, language)} টন রাখার জায়গা আছে`)}`);
      const intro = filter.district && !(near && near.length)
        ? t(`There is no hub in ${filter.district}. These are the hubs:`, `${districtName(filter.district, language)} জেলায় কোনো হাব নেই। হাবগুলো হলো:`)
        : hubs.length === 1 ? t('One hub there:', 'সেখানে একটি হাব আছে:') : t(`There are ${hubs.length} hubs:`, `মোট ${digits(hubs.length)}টি হাব আছে:`);
      return say(`${intro}\n${lines.join('\n')}`, { exact: true, links: [link.network], followUps: [ask.track, ask.delivery] });
    }
    if (q.has('track', 'tracking', 'where is my', 'truck', 'shipment', 'trace', 'ট্র্যাক', 'ট্রাক', 'চালান কোথায়', 'কোথায় আমার', 'amar order', 'আমার অর্ডার', 'আমার পণ্য')) {
      return say(t('Type a tracking code such as TRK-COLD-2026-8812 here or on the tracking page. The order number on your invoice works on that page too. You will see where the truck is and the temperature on board.', 'ট্র্যাকিং কোড, যেমন TRK-COLD-2026-8812, এখানে অথবা ট্র্যাকিং পাতায় লিখুন। ওই পাতায় ইনভয়েসের অর্ডার নম্বরও চলে। ট্রাক কোথায় আছে আর ভেতরের তাপমাত্রা কত, দেখতে পাবেন।'), { links: [link.track], followUps: ['TRK-COLD-2026-8812', ask.hubs] });
    }
    if (q.has('transport', 'driver', 'carrier', 'fleet', 'logistics', 'পরিবহন', 'চালক', 'গাড়ি', 'poribohon')) {
      return say(t('Fleets with refrigerated or dry trucks can join as transport partners. After the team has checked your account, you take confirmed orders from your workspace, log the temperature at each stop and mark the delivery.', 'হিমায়িত বা সাধারণ ট্রাকের বহর পরিবহন অংশীদার হিসেবে যোগ দিতে পারে। অ্যাকাউন্ট যাচাইয়ের পর কর্মক্ষেত্র থেকে নিশ্চিত অর্ডার নেবেন, প্রতি বিরতিতে তাপমাত্রা লিখবেন এবং ডেলিভারি সম্পন্ন করবেন।'), { links: [link.register, link.how], followUps: [ask.hubs] });
    }
    if (q.has('password', 'forgot', 'reset', 'পাসওয়ার্ড', 'ভুলে')) {
      return say(t('You can set a new password with your email address and the trade licence or NID number on your account.', 'ইমেইল ঠিকানা আর অ্যাকাউন্টে দেওয়া ট্রেড লাইসেন্স বা এনআইডি নম্বর দিয়ে নতুন পাসওয়ার্ড দিতে পারবেন।'), { links: [{ to: '/forgot-password', label: t('Reset the password', 'পাসওয়ার্ড বদলান') }, link.contact] });
    }
    if (q.has('register', 'sign up', 'signup', 'create account', 'account', 'join', 'log in', 'login', 'sign in', 'নিবন্ধন', 'অ্যাকাউন্ট', 'একাউন্ট', 'সাইন', 'লগইন', 'nibondhon')) {
      return say(t('There are three kinds of account: farmer, buyer and transport. Buyers can order as soon as they sign up. Farmers and transport partners are checked by the team first.', 'তিন ধরনের অ্যাকাউন্ট আছে: কৃষক, ক্রেতা ও পরিবহন। ক্রেতারা অ্যাকাউন্ট খুলেই অর্ডার করতে পারেন। কৃষক ও পরিবহন অংশীদারদের আগে যাচাই করা হয়।'), { links: [link.register, link.login], followUps: [ask.sell, ask.order] });
    }
    if (q.has('contact', 'phone', 'email', 'call', 'support', 'human', 'help me', 'complaint', 'যোগাযোগ', 'ফোন', 'ইমেইল', 'অভিযোগ', 'jogajog')) {
      return say(t('Write to the team from the contact page. You get a reference number, and they reply by email or phone.', 'যোগাযোগ পাতা থেকে আমাদের লিখুন। একটি রেফারেন্স নম্বর পাবেন, আর আমরা ইমেইল বা ফোনে উত্তর দেব।'), { links: [link.contact] });
    }
    if (q.has('order', 'buy', 'purchase', 'checkout', 'অর্ডার', 'কিনতে', 'কিনব', 'কেনা', 'kinbo', 'kinte') && !filter.maxPrice && !filter.organic && !filter.sort) {
      return say(t('Open a lot in the marketplace, set the quantity and add it to the cart. At checkout, sign in as a buyer, enter the delivery address and choose how to pay. The farmer confirms, and you get a tracking code when the truck is booked.', 'বাজার থেকে একটি লট খুলুন, পরিমাণ ঠিক করে কার্টে যোগ করুন। চেকআউটে ক্রেতা হিসেবে সাইন ইন করে ঠিকানা দিন এবং পেমেন্টের উপায় বেছে নিন। কৃষক নিশ্চিত করবেন, আর ট্রাক ঠিক হলে ট্র্যাকিং কোড পাবেন।'), { links: [link.market, link.how], followUps: [ask.delivery, ask.coupons, ask.track] });
    }
  }

  /* Lots. A question that only narrows ("only organic", "under 100") applies to the answer before it. */
  const narrows = Object.keys(filter).length > 0;
  const wanted: LotFilter = names || !before || !narrows ? filter : { ...before, ...filter };
  if (narrows) {
    const crop = wanted.crop && wanted.crop[0] !== '=' ? CROPS[wanted.crop] : undefined;
    const category = CATEGORIES.find((c) => c.id === wanted.category);
    const example = wanted.crop?.[0] === '=' ? data.lots.find((l) => norm(l.title).startsWith(wanted.crop!.slice(1))) : undefined;
    const thing = crop ? t(crop.en, crop.bn) : category ? t(category.en, category.bn) : example ? lotTitle(example.title, language) : '';

    /* "What temperature do tomatoes need?" */
    if (asksTemp && names && wanted.maxTemp === undefined) {
      const all = findLots(data.lots, { crop: wanted.crop, category: wanted.category });
      if (all.length) {
        const temps = all.map((l) => l.storageTempCelsius), low = Math.min(...temps), high = Math.max(...temps);
        const range = low === high ? formatTemp(low, language) : `${formatNumber(low, language)}–${formatTemp(high, language)}`;
        return say(t(`Farmers here keep ${thing} at ${range}, in the store and on the truck.`, `এখানে ${thing} গুদামে ও ট্রাকে ${range} তাপমাত্রায় রাখা হয়।`), { lots: all.slice(0, 3), filter: wanted, exact: true, followUps: [t(`Price of ${thing}`, `${of(thing)} দাম কত?`), ask.hubs] });
      }
    }

    /* "Price 500 kg of potatoes": the same sums as the checkout. */
    if (names && wanted.minStock && filter.minStock) {
      const { minStock, ...rest } = wanted;
      // "3 tons of rice in Dhaka": where no such lot grows there, the place is where it should go.
      const to = rest.district && !findLots(data.lots, rest).length ? rest.district : undefined;
      if (to) delete rest.district;
      const enough = findLots(data.lots, { ...rest, minStock, sort: 'price' });
      const lot = enough[0];
      if (lot) {
        const items = [{ productId: lot.id, title: lot.title, batchNumber: lot.batchNumber, unitPrice: lot.unitPrice, unitType: lot.unitType, quantity: minStock }];
        const inDhaka = calculateOrderBreakdown({ items, deliveryZone: 'dhaka' });
        const outside = calculateOrderBreakdown({ items, deliveryZone: 'regional' });
        const priced = to === 'Dhaka' ? inDhaka : outside;
        const amount = formatQuantity(minStock, lot.unitType, language);
        const one = to !== undefined || priced.shipping === 0;
        const delivery = priced.shipping === 0
          ? t('delivery free', 'ডেলিভারি ফ্রি')
          : one
            ? t(`delivery to ${to} ${money(priced.shipping)}`, `${districtName(to!, language)} ডেলিভারি ${money(priced.shipping)}`)
            : t(`delivery ${money(inDhaka.shipping)} in Dhaka or ${money(outside.shipping)} elsewhere`, `ডেলিভারি ঢাকায় ${money(inDhaka.shipping)}, বাইরে ${money(outside.shipping)}`);
        const total = one ? money(priced.grandTotal) : t(`${money(inDhaka.grandTotal)} in Dhaka, ${money(outside.grandTotal)} elsewhere`, `ঢাকায় ${money(inDhaka.grandTotal)}, বাইরে ${money(outside.grandTotal)}`);
        return say(t(`${amount} from the cheapest lot, ${lotTitle(lot.title, language)}, at ${money(lot.unitPrice)} per ${lot.unitType}:\nProduce ${money(priced.subtotal)}, VAT ${money(priced.tax)}, ${delivery}.\nTotal: ${total}.`, `সবচেয়ে কম দামের লট ${lotTitle(lot.title, language)} থেকে ${amount}, প্রতি ${formatUnit(lot.unitType, language)} ${money(lot.unitPrice)}:\nপণ্য ${money(priced.subtotal)}, ভ্যাট ${money(priced.tax)}, ${delivery}।\nমোট: ${total}।`), { lots: enough.slice(0, 3), filter: rest, exact: true, followUps: [ask.coupons, ask.order] });
      }
      const largest = findLots(data.lots, rest).sort((a, b) => b.quantityAvailable - a.quantityAvailable);
      if (largest.length) {
        return say(t(`No single lot holds that much. The largest has ${formatQuantity(largest[0].quantityAvailable, largest[0].unitType, language)}; you can put several lots in one order.`, `একটি লটে এত নেই। সবচেয়ে বড় লটে আছে ${formatQuantity(largest[0].quantityAvailable, largest[0].unitType, language)}। এক অর্ডারে কয়েকটি লট নিতে পারেন।`), { lots: largest.slice(0, 3), filter: rest, exact: true, followUps: [ask.cheapest, ask.order] });
      }
    }

    const found = findLots(data.lots, wanted);
    const followUps = [
      !wanted.organic && found.some((l) => l.isOrganic) && found.some((l) => !l.isOrganic) && ask.organic,
      !wanted.sort && found.length > 3 && ask.cheapest,
      (crop || example) && found.some((l) => l.quantityAvailable >= 500) && t(`Price 500 ${found[0].unitType} of ${thing}`, `৫০০ ${formatUnit(found[0].unitType, language)} ${of(thing)} দাম কত?`),
      ask.delivery
    ].filter((f): f is string => Boolean(f)).slice(0, 3);

    if (!found.length) {
      const near = names ? findLots(data.lots, { crop: wanted.crop, category: wanted.category }) : [];
      if (near.length) return say(t(`Nothing matches all of that. These lots of ${thing} are on sale now.`, `সবকিছু মেলে এমন লট নেই। এখন ${of(thing)} এই লটগুলো আছে।`), { lots: near.slice(0, 3), filter: { crop: wanted.crop, category: wanted.category }, exact: true, followUps: [ask.cheapest, ask.delivery] });
      return say(thing ? t(`No lots of ${thing} are on sale right now. New ones appear in the marketplace as farmers list them.`, `এখন ${of(thing)} কোনো লট নেই। কৃষকেরা নতুন লট দিলে বাজারে দেখা যাবে।`) : t('No lot on sale matches that.', 'এমন কোনো লট এখন নেই।'), { links: [link.market], exact: true, followUps: [ask.tomato, t('What is freshest today?', 'আজ সবচেয়ে টাটকা কী?')] });
    }
    const prices = found.map((l) => l.unitPrice), low = Math.min(...prices), high = Math.max(...prices);
    const oneUnit = found.every((l) => l.unitType === found[0].unitType);
    const span = !oneUnit || (!crop && !example) ? '' : low === high ? t(`, at ${money(low)} per ${found[0].unitType}`, `, প্রতি ${formatUnit(found[0].unitType, language)} ${money(low)}`) : t(`, from ${money(low)} to ${money(high)} per ${found[0].unitType}`, `, প্রতি ${formatUnit(found[0].unitType, language)} ${money(low)} থেকে ${money(high)}`);
    const kind = [wanted.organic && 'organic', thing].filter(Boolean).join(' ');
    const what = `${wanted.organic && !thing ? 'organic lot#' : `lot#${kind ? ` of ${kind}` : ''}`}${wanted.district ? ` from ${wanted.district}` : ''}`;
    const whatBn = [wanted.district && of(districtName(wanted.district, 'bn')), wanted.organic && 'অর্গানিক', thing && of(thing)].filter(Boolean).join(' ');
    const count = found.length === 1
      ? t(`One ${what.replace('#', '')} is on sale${span}.`, `এখন ${whatBn} একটি লট আছে${span}।`)
      : t(`${found.length} ${what.replace('#', 's')} are on sale${span}.`, `এখন ${whatBn} ${digits(found.length)}টি লট আছে${span}।`);
    const order = found.length > 1 && wanted.sort ? t(wanted.sort === 'price' ? ' Lowest price first.' : ' Latest harvest first.', wanted.sort === 'price' ? ' কম দাম আগে।' : ' সবচেয়ে নতুন ফসল আগে।') : '';
    return say(count.replace('  ', ' ') + order, { lots: found.slice(0, 4), filter: wanted, followUps, exact: true, links: found.length > 4 ? [link.market] : [] });
  }

  if (q.has('verified', 'verify', 'trust', 'safe', 'genuine', 'quality', 'যাচাই', 'বিশ্বাস', 'নিরাপদ', 'মান', 'আসল')) {
    return say(t('The team checks each farmer and transport partner before their account is marked verified. Every lot also shows its farm, harvest date and storage temperature, and the truck logs readings on the way.', 'প্রত্যেক কৃষক ও পরিবহন অংশীদারকে যাচাই করার পরই অ্যাকাউন্টে যাচাইকৃত চিহ্ন দেওয়া হয়। প্রতিটি লটে খামার, তোলার তারিখ ও সংরক্ষণের তাপমাত্রা লেখা থাকে, আর পথে ট্রাক থেকে তাপমাত্রা লেখা হয়।'), { links: [link.how, link.market], followUps: [ask.track, ask.order] });
  }
  if (asksTemp || q.has('cold chain', 'cold', 'refrigerated', 'কোল্ড চেইন', 'ঠান্ডা', 'হিমায়িত')) {
    return say(t('Each lot carries the temperature its crop needs. The hub stores it at that temperature, the truck is set to it, and the driver logs a reading at each stop. If a load runs warm, everyone on the order can see it.', 'প্রতিটি লটে ফসলের উপযুক্ত তাপমাত্রা লেখা থাকে। হাবে সেই তাপমাত্রায় রাখা হয়, ট্রাকও তাতেই সেট করা হয়, আর চালক প্রতি বিরতিতে তাপমাত্রা লেখেন। বেশি গরম হলে অর্ডারের সবাই দেখতে পান।'), { links: [link.track, link.network], followUps: [ask.hubs, ask.track] });
  }
  if (q.has('what do you have', 'what do you sell', 'available', 'stock', 'lots', 'price list', 'all prices', 'products', 'marketplace', 'crops', 'কী আছে', 'কী কী আছে', 'কি আছে', 'কি কি আছে', 'লট', 'বাজার', 'পণ্য', 'ki ache', 'ki ki ache') || asksPrice) {
    const on = findLots(data.lots, {});
    const lines = CATEGORIES.map((c) => [t(c.en.charAt(0).toUpperCase() + c.en.slice(1), c.bn), on.filter((l) => matches(l, { category: c.id }))] as const).filter(([, list]) => list.length);
    return say(`${t(`${on.length} lots are on sale:`, `এখন ${digits(on.length)}টি লট আছে:`)}\n${lines.map(([name, list]) => `${name}: ${formatNumber(list.length, language)}, ${t(`from ${money(Math.min(...list.map((l) => l.unitPrice)))}`, `শুরু ${money(Math.min(...list.map((l) => l.unitPrice)))} থেকে`)}`).join('\n')}`, { exact: true, links: [link.market], followUps: [t('What is freshest today?', 'আজ সবচেয়ে টাটকা কী?'), t('Cheapest vegetables', 'কম দামের সবজি')] });
  }
  if (q.has('hi', 'hello', 'hey', 'salam', 'assalamu', 'good morning', 'হ্যালো', 'হাই', 'সালাম', 'আসসালামু', 'নমস্কার', 'help', 'সাহায্য') && q.tokens.length < 6) {
    return say(t('Hello. Ask me about a crop, a price, a delivery or a tracking code.', 'স্বাগতম। ফসল, দাম, ডেলিভারি বা ট্র্যাকিং কোড নিয়ে প্রশ্ন করুন।'), { followUps: openers(language).slice(0, 3), exact: true });
  }
  if (q.has('thanks', 'thank you', 'thank', 'dhonnobad', 'ধন্যবাদ') && q.tokens.length < 6) return say(t('You are welcome.', 'আপনাকেও ধন্যবাদ।'), { exact: true });
  if (q.has('how it works', 'how does it work', 'how does this work', 'what is agrihub', 'about agrihub', 'কীভাবে কাজ করে', 'অ্যাগ্রিহাব কী', 'agrihub ki', 'agrihub')) {
    return say(t('Farmers list each harvest as a lot with its farm, harvest date, storage temperature and price. Buyers order from those lots. A truck carries the order at the right temperature, and everyone follows the same record until it is delivered.', 'কৃষকেরা প্রতিটি ফসল একটি লট হিসেবে দেন: খামার, তোলার তারিখ, সংরক্ষণের তাপমাত্রা ও দামসহ। ক্রেতারা সেই লট থেকে অর্ডার করেন। ট্রাক সঠিক তাপমাত্রায় পণ্য নিয়ে যায়, আর পৌঁছানো পর্যন্ত সবাই একই হিসাব দেখেন।'), { links: [link.how, link.market], followUps: [ask.order, ask.sell] });
  }

  return say(t('I can answer questions about lots, prices, orders, delivery, hubs and tracking codes. For anything else, the team will help.', 'লট, দাম, অর্ডার, ডেলিভারি, হাব ও ট্র্যাকিং কোড নিয়ে প্রশ্নের উত্তর দিতে পারি। অন্য কিছু হলে আমাদের দল সাহায্য করবে।'), { understood: false, links: [link.contact], followUps: openers(language).slice(0, 3) });
}

/** The site data a language model is given for a question: matching lots first, then the rest, then hubs. */
export function contextFor(question: string, data: SiteData, before?: LotFilter): string {
  const filter = { ...before, ...readFilter(new Question(question), data.lots) };
  const first = findLots(data.lots, filter);
  const rest = findLots(data.lots, {}).filter((l) => !first.includes(l));
  const line = (l: ProductItem) => `${l.title} | ${l.batchNumber} | ${l.farmLocation} | BDT ${l.unitPrice}/${l.unitType} | ${l.quantityAvailable} ${l.unitType} left | ${l.storageTempCelsius}°C | harvested ${l.harvestDate}${l.isOrganic ? ' | organic' : ''}`;
  const hubs = data.hubs.map((h) => `${h.name}, ${h.address}, ${h.tempRangeCelsius}`).join('; ');
  return `Lots on sale:\n${[...first, ...rest].slice(0, 30).map(line).join('\n')}\n\nHubs: ${hubs}`;
}
