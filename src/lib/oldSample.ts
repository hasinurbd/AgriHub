/* Which records in this browser are the untouched sample of the first site. The upgrade replaces those and
   nothing else: that site saved a warehouse somebody added or renamed as "synced", just like its samples. */

const META = new Set(['syncStatus', 'localUpdatedAt', 'serverUpdatedAt', 'clientTempId', 'isDeleted']);

/** The same for two records with the same content, whatever the order of their fields. */
export function fingerprint(value: unknown): string {
  const text = JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => !META.has(k)).sort(([a], [b]) => (a < b ? -1 : 1))) : v
  );
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Fingerprints of every sample record of the first site. */
const OLD_SAMPLE = new Set(
  (
    'or78o2fepb ou99jx0ycr rue37v6cv2 4010q7pn6f 10848321ppr xhhq2f2zkb 1hsrvq8f5us 1lm505ghszf 25o6qasy3cn 1r9bfgyq6rv n94dm4ldvb ' +
    '2glu1z6cizr g7gaegokc1 1qrzrpyztft 1lpgvvzsb4f mnd4a3cvdc 1284ia6laeu x4dcuqcu20 1ehu8020gp9 1rj5a3iv4cb o99xdr0qdn vs88dzk925 ' +
    '22phwdbmf6i 1zagaqn7itm 9qevvp24bg 1sdzld5bw41 3jt2xb6dz4 180h8bd01ty x3f2sx7wes 191lhvc043m 227xkxsoujn 12lor5w92xv 6rry4siqbh ' +
    '260b4ql4zkz wlv11zanaf 1bi2m8bjkyk 1fg15x0sqsu phol0b99cs z2ultpnhlb 263n5o30laj nw3vztxuam 29akxrfpr04 1o31uc7da0 iyh5gqfyt9 ' +
    '1ua36uer2a4 1zo6rsaaxjl 7ju0q6it47 1ct48wncwkq 17gi52qryvr 2dwkfzvt7y8 mhf6nyi9to aego85cy97 1pysj6hl8xy 1iv7fly5wl1 t0o34l7e9z ' +
    'm5s2pl7ubi 1wd5253kvgo h6w3cg62di 1ou5nwqac6u kuh5kveo3x 17zvap7xjqu lw7eo6h5y3 14pqtg20xov vau5ktfe81 2678zvi8r7l 1sjc0b2mwf5 ' +
    'b6d4x9eljq jqbsq90otd 1yso8r4yimc 1czwwua5cl8 voe5a29rpb'
  ).split(' ')
);

export const isOldSample = (row: object): boolean => OLD_SAMPLE.has(fingerprint(row));
