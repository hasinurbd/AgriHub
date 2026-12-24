import { describe, expect, it } from 'vitest';
import { readNumber } from './number';

const all = (pairs: Record<string, number | null>) => { for (const [text, n] of Object.entries(pairs)) expect([text, readNumber(text)]).toEqual([text, n]); };

describe('reading a typed number', () => {
  it('takes plain numbers and decimals', () => all({ '4': 4, '4.5': 4.5, ' 12.25 ': 12.25, '.5': 0.5, '4.': 4, '0': 0, '-2': -2, '−2.5': -2.5, '-0': 0, '1.234': 1.234, '007': 7 }));
  it('takes a decimal comma', () => all({ '4,5': 4.5, '4,2': 4.2, '12,75': 12.75, '-1,5': -1.5, '0,5': 0.5, '1200,50': 1200.5 }));
  it('takes thousands and lakhs', () => all({ '1,200': 1200, '1,00,000': 100000, '12,34,567': 1234567, '1,234,567.5': 1234567.5, '10,000': 10000, '1,200.50': 1200.5 }));
  it('takes Bangla digits the same way', () => all({ '৪,৫': 4.5, '১,২০০': 1200, '১,০০,০০০': 100000, '-৩.৫': -3.5 }));
  it('does not guess', () => all({ '': null, ' ': null, '1,2345': null, '1,,200': null, ',5': null, '5,': null, '0,500': null, '1,200,50': null, '1.200,50': null, '1.2.3': null, '1 200': null, '4,5°': null, '1e5': null, 'abc': null, '--2': null, '-': null, '1,00,00': null }));
});
