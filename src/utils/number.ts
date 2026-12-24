const BANGLA = '০১২৩৪৫৬৭৮৯';

/**
 * A number as people here type it: Bangla or Latin digits, "1,200", "1,00,000", "4.5" or "4,5".
 * One comma with one or two digits after it is a decimal comma. Anything that could mean two things is null.
 */
export function readNumber(text: string): number | null {
  const plain = text.trim().replace(/[০-৯]/g, (d) => String(BANGLA.indexOf(d))).replace(/^[−–]/, '-');
  const [, sign, body] = /^([+-]?)(.*)$/s.exec(plain)!;
  const thousands = /^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/;
  const lakhs = /^[1-9]\d?(,\d{2})+,\d{3}(\.\d+)?$/;
  let value: string;
  if (/^(\d+\.?\d*|\.\d+)$/.test(body)) value = body;
  else if (/^\d+,\d{1,2}$/.test(body)) value = body.replace(',', '.');
  else if (thousands.test(body) || lakhs.test(body)) value = body.replace(/,/g, '');
  else return null;
  const n = Number(value);
  return Number.isFinite(n) ? (sign === '-' && n !== 0 ? -n : n) : null;
}
