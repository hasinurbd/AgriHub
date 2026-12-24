import { describe, expect, it } from 'vitest';
import { INITIAL_LOGISTICS, INITIAL_ORDERS, INITIAL_PRODUCTS, INITIAL_USERS } from '../../mockData';
import { lotHay, matches, memberHay, orderHay, shipmentHay, wordsIn } from './find';

const has = (hay: string, q: string) => matches(wordsIn(q), hay);
const stored = <T,>(row: T) => ({ ...row, syncStatus: 'synced' as const, localUpdatedAt: '' });

describe('searching the console in either language', () => {
  const tomato = lotHay(stored(INITIAL_PRODUCTS.find((p) => /Red Tomatoes/.test(p.title))!), 200);
  it('finds a lot by both names, its district and its state', () => {
    for (const q of ['tomato', 'টমেটো', 'Bogura red', 'বগুড়া', 'vegetables', 'সবজি']) expect([q, has(tomato, q)]).toEqual([q, true]);
    expect(has(tomato, 'পেয়ারা')).toBe(false);
  });
  it('finds orders, trucks and people', () => {
    const order = orderHay(stored(INITIAL_ORDERS.find((o) => o.orderStatus === 'placed')!));
    expect([has(order, 'placed'), has(order, 'অর্ডার হয়েছে'), has(order, 'paid')]).toEqual([true, true, true]);
    expect(has(shipmentHay(stored(INITIAL_LOGISTICS[0])), '৮৮১২')).toBe(true);
    const farmer = memberHay(stored(INITIAL_USERS.find((u) => u.email === 'farmer@agrihub.local')!));
    expect([has(farmer, 'তারিক'), has(farmer, 'Tariq'), has(farmer, 'কৃষক'), has(farmer, '01711')]).toEqual([true, true, true, true]);
  });
  it('reads spellings that differ only by a vowel sign or how a letter was typed', () => {
    const potato = lotHay(stored(INITIAL_PRODUCTS.find((p) => /Munshiganj/.test(p.title))!), 200);
    expect([has(potato, 'মুন্সিগঞ্জ'), has(potato, 'মুন্সীগঞ্জ')]).toEqual([true, true]);
    expect(has(tomato, 'বগু\u09DCা')).toBe(true);
  });
});
