import { describe, expect, test } from 'vitest';
import { INITIAL_LOGISTICS, INITIAL_PRODUCTS, INITIAL_WAREHOUSES } from '../mockData';
import { calculateOrderBreakdown } from '../utils/pricing';
import { answer, contextFor, findLots, openers, replyLanguage, type SiteData } from './assistant';

const data: SiteData = { lots: INITIAL_PRODUCTS, shipments: INITIAL_LOGISTICS, hubs: INITIAL_WAREHOUSES };
const en = (q: string, before?: any) => answer(q, data, 'en', before);
const titles = (a: { lots: { title: string }[] }) => a.lots.map((l) => l.title);

describe('finding lots', () => {
  test.each([
    ['What do tomatoes cost?', /Tomato/], ['tomato', /Tomato/], ['টমেটোর দাম কত?', /Tomato/], ['tomato dam koto', /Tomato/],
    ['আলুর দাম', /Potato/], ['alur dam koto', /Potato/], ['got any potatoes', /Potato/], ['chal lagbe', /Rice/], ['চাল আছে?', /Rice/],
    ['সরিষার তেল', /Mustard Oil/], ['is there mustard oil', /Mustard Oil/], ['dudh ache?', /Milk/], ['green chilli', /Chill/], ['কাঁচা মরিচের দাম', /Chill/],
    ['peyara', /Guava/], ['moshur dal er dam', /Lentil/], ['corn price', /Maize/], ['malta', /Malta/], ['kataribhog', /Kataribhog/], ['ডাবের দাম কত', /Coconut/]
  ])('%s', (q, title) => {
    const a = en(q);
    expect(a.lots.length).toBeGreaterThan(0);
    for (const t of titles(a)) expect(t).toMatch(title);
    expect(a.exact).toBe(true);
  });

  test('narrows by district, organic, price and temperature', () => {
    expect(en('vegetables from Bogura').lots.every((l) => l.farmLocation.includes('Bogura') && l.category === 'Vegetables')).toBe(true);
    expect(en('বগুড়ার সবজি').lots.every((l) => l.farmLocation.includes('Bogura'))).toBe(true);
    expect(en('organic rice').lots.every((l) => l.isOrganic && /Rice/.test(l.title))).toBe(true);
    const cheap = en('fruit under 80 taka');
    expect(cheap.lots.length).toBeGreaterThan(0);
    expect(cheap.lots.every((l) => l.unitPrice <= 80 && l.category === 'Fruits & Berries')).toBe(true);
    expect(en('৬০ টাকার নিচে সবজি').lots.every((l) => l.unitPrice <= 60)).toBe(true);
    expect(en('what can be stored below 5 degrees').lots.every((l) => l.storageTempCelsius <= 5)).toBe(true);
  });

  test('sorts by price and harvest date', () => {
    const p = en('cheapest vegetables').lots.map((l) => l.unitPrice);
    expect(p).toEqual([...p].sort((a, b) => a - b));
    const d = en('what is freshest today?').lots.map((l) => l.harvestDate);
    expect(d).toEqual([...d].sort().reverse());
  });

  test('a follow-up narrows the answer before it', () => {
    const first = en('rice');
    const next = en('only organic', first.filter);
    expect(next.lots.length).toBeGreaterThan(0);
    expect(next.lots.every((l) => l.isOrganic && /Rice/.test(l.title))).toBe(true);
    expect(titles(en('potatoes', first.filter))[0]).toMatch(/Potato/);
  });

  test('says so when nothing is on sale, and never offers a sold-out lot', () => {
    const a = en('mango price');
    expect(a.lots).toHaveLength(0);
    expect(a.text).toMatch(/No lots of mangoes/);
    expect(en('আমের দাম কত').text).toContain('আম');
    expect(findLots(INITIAL_PRODUCTS, {}).every((l) => l.quantityAvailable > 0)).toBe(true);
  });

  test('finds a lot whose name is new to it', () => {
    const lots = [{ ...INITIAL_PRODUCTS[0], id: 9, title: 'Satkhira Dragonfruit', category_id: 1 }];
    expect(titles(answer('dragonfruit?', { ...data, lots }, 'en'))).toEqual(['Satkhira Dragonfruit']);
  });

  test('ordinary words are not crops', () => {
    expect(en('আমার অর্ডার কোথায়?').links[0].to).toBe('/track');
    expect(en('আমি কৃষক').links[0].to).toBe('/register');
  });
});

describe('figures', () => {
  test('a quote uses the checkout sums and the cheapest lot with enough stock', () => {
    const a = en('Price 500 kg of potatoes');
    const lot = a.lots[0];
    const total = calculateOrderBreakdown({ items: [{ productId: 1, title: '', batchNumber: '', unitType: 'kg', unitPrice: lot.unitPrice, quantity: 500 }], deliveryZone: 'dhaka' }).grandTotal;
    expect(a.text).toContain(total.toLocaleString('en-US'));
    expect(en('২ টন আলু কত লাগবে').lots.every((l) => l.quantityAvailable >= 2000)).toBe(true);
    expect(en('3 tons of rice to Dhaka').text).toContain('lot');
    expect(en('20 kg rice to Khulna').text).toMatch(/delivery to Khulna BDT 850/);
    expect(en('90 tons of potatoes').text).toMatch(/No single lot/);
  });

  test('delivery charges and coupons come from the price rules', () => {
    expect(en('delivery charge?').text).toMatch(/BDT 450.*BDT 850.*BDT 100,000.*5%/);
    expect(en('ডেলিভারি চার্জ কত').text).toContain('৳ ৪৫০');
    for (const code of ['AGRI10', 'FRESH500', 'FREESHIP']) expect(en('any coupon codes').text).toContain(code);
  });

  test('storage temperature', () => expect(en('what temperature should tomatoes be kept at').text).toContain('11°C'));
});

describe('records', () => {
  test.each(['Where is TRK-COLD-2026-8812?', 'trk cold 2026 8812', 'TRK-COLD-২০২৬-৮৮১২ কোথায়'])('%s', (q) => {
    const a = en(q);
    expect(a.trip?.trackingCode).toBe('TRK-COLD-2026-8812');
    expect(a.links[0].to).toBe('/track/TRK-COLD-2026-8812');
  });
  test('unknown code', () => expect(en('TRK-COLD-2026-9999').text).toMatch(/can't find/));
  test('batch number', () => expect(titles(en('BATCH-2026-VEG-105'))).toEqual(['Bogura Red Tomatoes']));
  test('orders stay private', () => expect(en('AGRI-ORD-2026-081').text).not.toMatch(/58,462|FreshBasket/));
});

describe('site questions', () => {
  test.each([
    ['How do I place an order?', '/marketplace'], ['kivabe order korbo', '/marketplace'], ['কীভাবে অর্ডার করব?', '/marketplace'],
    ['How do I sell my harvest?', '/register'], ['alu bikri korte chai', '/register'], ['কৃষক হিসেবে কীভাবে বিক্রি করব?', '/register'],
    ['Where are the hubs?', '/network'], ['হাবগুলো কোথায়?', '/network'], ['How do I track a delivery?', '/track'], ['forgot my password', '/forgot-password'],
    ['how can I join as a transport partner', '/register'], ['phone number?', '/contact'], ['cancel my order', '/buyer'], ['what is agrihub', '/how-it-works'],
    ['are the farmers verified?', '/how-it-works'], ['what do you have', '/marketplace'], ['price list', '/marketplace']
  ])('%s', (q, to) => {
    const a = en(q);
    expect(a.understood).toBe(true);
    expect(a.links[0]?.to).toBe(to);
  });
  test('hub in a district', () => expect(en('is there a hub in Sylhet').text).toMatch(/One hub.*\nSylhet Citrus/));
  test('anything else is passed on, politely', () => {
    const a = en('who won the cricket match');
    expect(a.understood).toBe(false);
    expect(a.links[0].to).toBe('/contact');
  });
});

describe('language', () => {
  test('follows the question, then the page', () => {
    expect(replyLanguage('দাম কত', 'en')).toBe('bn');
    expect(replyLanguage('dam koto', 'en')).toBe('bn');
    expect(replyLanguage('price?', 'en')).toBe('en');
    expect(replyLanguage('tomato', 'bn')).toBe('bn');
  });
  test('Bangla answers use Bangla digits', () => {
    const a = en('টমেটোর দাম কত?');
    expect(a.text).toMatch(/৳ [০-৯]+/);
    expect(a.text).not.toMatch(/[0-9]/);
  });
  test('every suggestion is understood', () => {
    for (const lang of ['en', 'bn'] as const) {
      const queue = [...openers(lang)], seen = new Set<string>();
      while (queue.length) {
        const q = queue.pop()!;
        if (seen.has(q)) continue;
        seen.add(q);
        const a = answer(q, data, lang, { crop: 'rice' });
        expect(a.understood, q).toBe(true);
        expect(a.text, q).not.toMatch(/undefined|NaN/);
        queue.push(...a.followUps);
      }
      expect(seen.size).toBeGreaterThan(8);
    }
  });
});

test('the context for a model stays small and puts matching lots first', () => {
  const text = contextFor('tomatoes', data);
  expect(text.split('\n')[1]).toContain('Tomato');
  expect(text.length).toBeLessThan(6000);
});
