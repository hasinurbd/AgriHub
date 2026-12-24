/* A drawn plate for every crop. There are no product photographs, so each lot is shown by an
   illustration of what it is; a lot that has its own image shows that instead. */
import { memo, useEffect, useState, type ReactElement } from 'react';
import { Banana, Coconut, Guava, Kamala, Malta, Mango, Papaya } from '../components/market/art/fruit';
import { Brinjal, Cabbage, Chilli, FlatBean, Potato, Spinach, Tomato } from '../components/market/art/veg';
import { Chinigura, Kataribhog, Lentil, Maize, Miniket, MustardSeed, Sesame, Wheat } from '../components/market/art/grain';
import { Ghee, MilkCan, MustardOil, Paneer, Sprig, SunflowerOil, Yogurt } from '../components/market/art/pantry';

type Plate = [words: RegExp, draw: () => ReactElement, ground: string];

const LEAF = 'var(--leaf-soft)', GRAIN = 'var(--grain-soft)', CHILI = 'var(--chili-soft)', RIVER = 'var(--river-soft)', PLAIN = 'var(--sunken)';

/* First match wins, so the more specific words come first. */
const PLATES: Plate[] = [
  [/sunflower|সূর্যমুখী/i, SunflowerOil, RIVER],
  [/mustard.*oil|সরিষার তেল/i, MustardOil, LEAF],
  [/mustard|rapeseed|সরিষা/i, MustardSeed, GRAIN],
  [/sesame|\btil\b|তিল/i, Sesame, PLAIN],
  [/guava|peyara|পেয়ারা/i, Guava, CHILI],
  [/banana|shabri|\bkola\b|কলা/i, Banana, RIVER],
  [/papaya|pepe|পেঁপে/i, Papaya, LEAF],
  [/coconut|daab|নারকেল|ডাব/i, Coconut, GRAIN],
  [/malta|lemon|\blime\b|lebu|grapefruit|pomelo|মাল্টা|লেবু/i, Malta, PLAIN],
  [/orange|kamala|mandarin|citrus|কমলা/i, Kamala, LEAF],
  [/mango|\baam\b|আম/i, Mango, RIVER],
  [/tomato|টমেটো/i, Tomato, PLAIN],
  [/potato|\balu\b|আলু/i, Potato, LEAF],
  [/chill?i|morich|pepper|capsicum|মরিচ/i, Chilli, GRAIN],
  [/spinach|palong|\bshak\b|lettuce|greens|পালং|শাক/i, Spinach, GRAIN],
  [/bean|shim|\bpea|শিম|মটর/i, FlatBean, PLAIN],
  [/cabbage|cauliflower|কপি/i, Cabbage, RIVER],
  [/brinjal|eggplant|aubergine|begun|বেগুন/i, Brinjal, GRAIN],
  [/lentil|\bdal\b|pulse|moshur|gram|ডাল/i, Lentil, RIVER],
  [/maize|corn|ভুট্টা/i, Maize, LEAF],
  [/wheat|barley|flour|গম|আটা/i, Wheat, RIVER],
  [/chinigura|aromatic|চিনিগুঁড়া/i, Chinigura, RIVER],
  [/kataribhog|basmati|কাটারিভোগ/i, Kataribhog, LEAF],
  [/rice|paddy|miniket|চাল|ধান/i, Miniket, CHILI],
  [/ghee|butter|ঘি|মাখন/i, Ghee, RIVER],
  [/yogh?urt|\bdoi\b|curd|দই/i, Yogurt, RIVER],
  [/paneer|cheese|chhana|পনির|ছানা/i, Paneer, CHILI],
  [/milk|cream|দুধ/i, MilkCan, GRAIN]
];

const BY_CATEGORY: Plate[] = [
  [/fruit|berr|ফল/i, Mango, RIVER],
  [/grain|cereal|rice|শস্য|চাল/i, Wheat, RIVER],
  [/dairy|cold|দুগ্ধ/i, MilkCan, GRAIN],
  [/oil|seed|তেল|বীজ/i, MustardOil, LEAF],
  [/veg|সবজি/i, Brinjal, GRAIN]
];

const drawn = new Map<() => ReactElement, ReactElement>();

function plateFor(title: string, category?: string): Plate {
  return PLATES.find(([re]) => re.test(title)) ?? BY_CATEGORY.find(([re]) => re.test(category ?? '')) ?? [/./, Sprig, LEAF];
}

/** Fills its box and crops at the edges, so give it a size. Decorative unless `label` is set. */
const CropArt = memo(function CropArt({ title, category, imageUrl, label, className = '' }: { title: string; category?: string; imageUrl?: string; label?: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [imageUrl]);
  if (imageUrl && !broken) {
    return <img src={imageUrl} alt={label ?? ''} referrerPolicy="no-referrer" loading="lazy" onError={() => setBroken(true)} className={`block size-full object-cover ${className}`} />;
  }
  const [, draw, ground] = plateFor(title, category);
  if (!drawn.has(draw)) drawn.set(draw, draw());
  return (
    <svg viewBox="0 0 480 360" preserveAspectRatio="xMidYMid slice" className={`block size-full ${className}`} style={{ background: ground }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {drawn.get(draw)}
    </svg>
  );
});

export default CropArt;
export { CropArt };
