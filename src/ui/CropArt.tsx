/* A photograph for every crop. A lot that has its own image shows that; the rest are matched by name to
   the pictures in public/photos/crops (who took them is on /credits). */
import { memo, useEffect, useState } from 'react';

/* First match wins, so the more specific words come first. */
const CROPS: [words: RegExp, photo: string][] = [
  [/sunflower|সূর্যমুখী/i, 'sunflower-oil'],
  [/mustard.*oil|সরিষার তেল/i, 'mustard-oil'],
  [/mustard|rapeseed|সরিষা/i, 'mustard-seed'],
  [/guava|peyara|পেয়ারা/i, 'guava'],
  [/banana|shabri|\bkola\b|কলা/i, 'banana'],
  [/papaya|pepe|পেঁপে/i, 'papaya'],
  [/coconut|daab|নারকেল|ডাব/i, 'coconut'],
  [/malta|grapefruit|pomelo|মাল্টা/i, 'malta'],
  [/lemon|\blime\b|lebu|লেবু/i, 'lemon'],
  [/orange|kamala|mandarin|citrus|কমলা/i, 'orange'],
  [/mango|\baam\b|আম/i, 'mango'],
  [/tomato|টমেটো/i, 'tomato'],
  [/potato|\balu\b|আলু/i, 'potato'],
  [/chill?i|morich|pepper|capsicum|মরিচ/i, 'chilli'],
  [/spinach|palong|\bshak\b|lettuce|greens|পালং|শাক/i, 'spinach'],
  [/bean|shim|\bpea|শিম|মটর/i, 'bean'],
  [/cabbage|cauliflower|কপি/i, 'cabbage'],
  [/brinjal|eggplant|aubergine|begun|বেগুন/i, 'brinjal'],
  [/lentil|\bdal\b|pulse|moshur|gram|ডাল/i, 'lentil'],
  [/maize|corn|ভুট্টা/i, 'maize'],
  [/wheat|barley|flour|গম|আটা/i, 'wheat'],
  [/miniket|paddy|ধান/i, 'paddy'],
  [/rice|chinigura|kataribhog|basmati|চাল|চিনিগুঁড়া|কাটারিভোগ/i, 'rice'],
  [/ghee|butter|ঘি|মাখন/i, 'ghee'],
  [/yogh?urt|\bdoi\b|curd|দই/i, 'yogurt'],
  [/paneer|cheese|chhana|পনির|ছানা/i, 'paneer'],
  [/milk|cream|দুধ/i, 'milk']
];

const BY_CATEGORY: [words: RegExp, photo: string][] = [
  [/fruit|berr|ফল/i, 'mango'],
  [/grain|cereal|rice|শস্য|চাল/i, 'paddy'],
  [/dairy|cold|দুগ্ধ/i, 'milk'],
  [/oil|seed|তেল|বীজ/i, 'mustard-seed'],
  [/veg|সবজি/i, 'brinjal']
];

/** The photo that goes with a lot's name, or with its category when the name is not a crop we know. */
export function cropPhoto(title: string, category?: string): string {
  return (CROPS.find(([re]) => re.test(title)) ?? BY_CATEGORY.find(([re]) => re.test(category ?? '')) ?? [/./, 'tomato'])[1];
}

/** Fills its box and crops at the edges, so give it a size. Decorative unless `label` is set. */
const CropArt = memo(function CropArt({ title, category, imageUrl, label, eager = false, className = '' }: { title: string; category?: string; imageUrl?: string; label?: string; eager?: boolean; className?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [imageUrl]);
  const css = `block size-full bg-sunken object-cover ${className}`;
  if (imageUrl && !broken) {
    return <img src={imageUrl} alt={label ?? ''} referrerPolicy="no-referrer" loading="lazy" onError={() => setBroken(true)} className={css} />;
  }
  const photo = `/photos/crops/${cropPhoto(title, category)}`;
  return (
    <img
      src={`${photo}-800.webp`}
      srcSet={`${photo}-320.webp 320w, ${photo}-800.webp 800w`}
      sizes={eager ? '(min-width: 1024px) 60vw, 100vw' : 'auto, (min-width: 640px) 360px, 75vw'}
      alt={label ?? ''}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className={css}
    />
  );
});

export default CropArt;
export { CropArt };
