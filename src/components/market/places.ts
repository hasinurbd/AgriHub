/* District centres, for plotting lots and checkpoints on the map. */
import { project } from '../../data/bangladeshMap';
import type { Language } from '../../context/LanguageContext';

const D: Record<string, [lon: number, lat: number, bn: string]> = {
  Bagerhat: [89.79, 22.66, 'বাগেরহাট'], Bandarban: [92.22, 22.2, 'বান্দরবান'], Barguna: [90.12, 22.15, 'বরগুনা'],
  Barishal: [90.37, 22.7, 'বরিশাল'], Bhola: [90.65, 22.69, 'ভোলা'], Bogura: [89.37, 24.85, 'বগুড়া'],
  Brahmanbaria: [91.11, 23.96, 'ব্রাহ্মণবাড়িয়া'], Chandpur: [90.67, 23.23, 'চাঁদপুর'], Chapainawabganj: [88.27, 24.6, 'চাঁপাইনবাবগঞ্জ'],
  Chattogram: [91.82, 22.35, 'চট্টগ্রাম'], Chuadanga: [88.84, 23.64, 'চুয়াডাঙ্গা'], "Cox's Bazar": [91.98, 21.45, 'কক্সবাজার'],
  Cumilla: [91.18, 23.46, 'কুমিল্লা'], Dhaka: [90.41, 23.81, 'ঢাকা'], Dinajpur: [88.64, 25.63, 'দিনাজপুর'],
  Faridpur: [89.84, 23.6, 'ফরিদপুর'], Feni: [91.4, 23.02, 'ফেনী'], Gaibandha: [89.54, 25.33, 'গাইবান্ধা'],
  Gazipur: [90.42, 24.0, 'গাজীপুর'], Gopalganj: [89.83, 23.0, 'গোপালগঞ্জ'], Habiganj: [91.42, 24.37, 'হবিগঞ্জ'],
  Jamalpur: [89.95, 24.93, 'জামালপুর'], Jashore: [89.21, 23.17, 'যশোর'], Jhalokathi: [90.2, 22.64, 'ঝালকাঠি'],
  Jhenaidah: [89.15, 23.54, 'ঝিনাইদহ'], Joypurhat: [89.03, 25.1, 'জয়পুরহাট'], Khagrachhari: [91.98, 23.12, 'খাগড়াছড়ি'],
  Khulna: [89.56, 22.82, 'খুলনা'], Kishoreganj: [90.78, 24.44, 'কিশোরগঞ্জ'], Kurigram: [89.65, 25.81, 'কুড়িগ্রাম'],
  Kushtia: [89.12, 23.9, 'কুষ্টিয়া'], Lakshmipur: [90.84, 22.94, 'লক্ষ্মীপুর'], Lalmonirhat: [89.45, 25.92, 'লালমনিরহাট'],
  Madaripur: [90.19, 23.17, 'মাদারীপুর'], Magura: [89.42, 23.49, 'মাগুরা'], Manikganj: [90.0, 23.86, 'মানিকগঞ্জ'],
  Meherpur: [88.64, 23.76, 'মেহেরপুর'], Moulvibazar: [91.77, 24.48, 'মৌলভীবাজার'], Munshiganj: [90.53, 23.54, 'মুন্সীগঞ্জ'],
  Mymensingh: [90.4, 24.75, 'ময়মনসিংহ'], Naogaon: [88.93, 24.79, 'নওগাঁ'], Narail: [89.51, 23.17, 'নড়াইল'],
  Narayanganj: [90.5, 23.62, 'নারায়ণগঞ্জ'], Narsingdi: [90.72, 23.92, 'নরসিংদী'], Natore: [89.0, 24.42, 'নাটোর'],
  Netrokona: [90.73, 24.88, 'নেত্রকোনা'], Nilphamari: [88.86, 25.93, 'নীলফামারী'], Noakhali: [91.1, 22.87, 'নোয়াখালী'],
  Pabna: [89.24, 24.01, 'পাবনা'], Panchagarh: [88.56, 26.34, 'পঞ্চগড়'], Patuakhali: [90.33, 22.36, 'পটুয়াখালী'],
  Pirojpur: [89.97, 22.58, 'পিরোজপুর'], Rajbari: [89.64, 23.76, 'রাজবাড়ী'], Rajshahi: [88.6, 24.37, 'রাজশাহী'],
  Rangamati: [92.18, 22.63, 'রাঙামাটি'], Rangpur: [89.25, 25.75, 'রংপুর'], Satkhira: [89.07, 22.72, 'সাতক্ষীরা'],
  Shariatpur: [90.35, 23.24, 'শরীয়তপুর'], Sherpur: [90.02, 25.02, 'শেরপুর'], Sirajganj: [89.7, 24.46, 'সিরাজগঞ্জ'],
  Sunamganj: [91.4, 25.07, 'সুনামগঞ্জ'], Sylhet: [91.87, 24.9, 'সিলেট'], Tangail: [89.92, 24.25, 'টাঙ্গাইল'],
  Thakurgaon: [88.46, 26.03, 'ঠাকুরগাঁও']
};

/** Points on the road that shipments report from. */
const WAYPOINTS: Record<string, [number, number]> = {
  'Jamuna Bridge': [89.78, 24.4],
  'Postogola Bridge': [90.43, 23.69],
  Dhanmondi: [90.375, 23.746],
  Tejgaon: [90.395, 23.765]
};

/** Older spellings that still turn up in typed addresses. */
const ALIASES: [RegExp, string][] = [
  [/bogra/i, 'Bogura'], [/comilla/i, 'Cumilla'], [/jessore/i, 'Jashore'], [/chittagong/i, 'Chattogram'], [/barisal/i, 'Barishal']
];

/** The district a free-text location mentions. The last one named wins: "Tongi, Gazipur" is Gazipur. */
export function districtOf(location: string | undefined): string | null {
  let text = (location ?? '').normalize('NFC');
  for (const [re, to] of ALIASES) text = text.replace(re, to);
  let best: string | null = null, at = -1;
  for (const name of Object.keys(D)) {
    const i = Math.max(text.toLowerCase().lastIndexOf(name.toLowerCase()), text.lastIndexOf(D[name][2].normalize('NFC')));
    if (i > at) [best, at] = [name, i];
  }
  return best;
}

export function districtName(name: string, language: Language): string {
  return language === 'bn' ? D[name]?.[2] ?? name : name;
}

/** Map units for a place named in free text, or null when we cannot place it. */
export function placeXY(text: string | undefined): [number, number] | null {
  for (const [name, [lon, lat]] of Object.entries(WAYPOINTS)) if (text?.includes(name)) return project(lon, lat);
  const d = districtOf(text);
  return d ? project(D[d][0], D[d][1]) : null;
}
