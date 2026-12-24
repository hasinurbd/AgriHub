import { useRef } from 'react';
import { motion, useReducedMotion, useScroll } from 'motion/react';
import { useMedia } from '../ui/hooks';
import { useRange } from './bits';
import { FACTS, useStory } from './data';

/* A photograph opens from a window to the full screen as you scroll. The four shutters
   around it are scaled away, so nothing but transform and opacity moves. */
export default function Field() {
  const { tr, kg } = useStory();
  const ref = useRef<HTMLElement>(null);
  const wide = useMedia('(min-width: 1024px)');
  const still = useReducedMotion();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const { scrollYProgress: pass } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const open = useRange(p, [0, 0.5], [1, 0]);
  const rising = useRange(pass, [0.1, 0.42], [1, 0]); // a phone does not pin, so the window opens on the way in
  const shut = wide ? open : rising;
  const y = useRange(pass, [0, 1], ['-5%', '5%']);
  const scale = useRange(pass, [0, 1], [1.24, 1.1]);
  const scrim = useRange(p, [0.1, 0.5], [0, 1]);
  const factsO = useRange(p, [0.42, 0.62], [0, 1]);
  const factsY = useRange(p, [0.42, 0.62], [36, 0]);
  const shutter = 'absolute bg-canvas will-change-transform';

  const facts = [
    {
      n: tr('1.68 crore', '১.৬৮ কোটি'),
      text: tr('farm households, 16.8 million, counted in the 2019 agriculture census.', 'কৃষক পরিবার, ২০১৯ সালের কৃষিশুমারির হিসাবে।'),
      src: tr('BBS final report, via The Daily Star, 2022', 'বিবিএসের চূড়ান্ত প্রতিবেদন, দ্য ডেইলি স্টার, ২০২২'),
      href: 'https://www.thedailystar.net/business/economy/news/bbs-unveils-results-agriculture-census-last-3206691'
    },
    {
      n: tr('44%', '৪৪%'),
      text: tr('of everyone in work was employed in agriculture in 2025.', 'কর্মজীবী মানুষ ২০২৫ সালে কৃষিতে কাজ করেছেন।'),
      src: tr('World Bank figure, via TheGlobalEconomy.com', 'বিশ্বব্যাংকের হিসাব, TheGlobalEconomy.com'),
      href: 'https://www.theglobaleconomy.com/Bangladesh/Employment_in_agriculture/'
    },
    {
      n: tr('17 to 32%', '১৭ থেকে ৩২%'),
      text: tr('of fruit and vegetables is lost after harvest. Mango loses the most, 31.7%.', 'ফল ও সবজি ফসল তোলার পর নষ্ট হয়। সবচেয়ে বেশি আম, ৩১.৭%।'),
      src: tr('FAO study, via The Daily Star, September 2025', 'এফএওর গবেষণা, দ্য ডেইলি স্টার, সেপ্টেম্বর ২০২৫'),
      href: 'https://www.thedailystar.net/business/news/post-harvest-losses-eat-21m-tonnes-food-year-cpd-3998016'
    }
  ];

  return (
    <section id="field" ref={ref} data-theme="dark" data-story aria-labelledby="field-h" className={`relative bg-canvas text-ink ${still ? '' : 'lg:h-[230vh]'}`}>
      <div className="overflow-hidden lg:sticky lg:top-0 lg:h-[100svh] lg:min-h-[640px]">
        {/* a phone keeps the photograph in the top half and the words on plain ground */}
        <div className="relative h-[52svh] overflow-hidden lg:absolute lg:inset-0 lg:h-full">
          <motion.img
            src="/photos/harvest-1200.webp"
            srcSet="/photos/harvest-640.webp 640w, /photos/harvest-1200.webp 1200w"
            sizes="100vw"
            width={1200}
            height={896}
            alt={tr('Growers sorting vegetables into baskets beside a field, with a refrigerated truck waiting', 'মাঠের পাশে ঝুড়িতে সবজি বাছাই করছেন কৃষকেরা, পাশে অপেক্ষায় শীতল ট্রাক')}
            loading="lazy"
            decoding="async"
            style={still ? undefined : { y, scale }}
            className="h-full w-full object-cover object-[58%_40%]"
          />
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[62%] bg-[linear-gradient(180deg,transparent,color-mix(in_srgb,var(--canvas)_82%,transparent)_52%,var(--canvas)_96%)] lg:hidden" />
        </div>
        <motion.div aria-hidden="true" style={still ? undefined : { opacity: scrim }} className="absolute inset-0 hidden bg-[linear-gradient(180deg,color-mix(in_srgb,var(--canvas)_90%,transparent)_0%,transparent_26%,color-mix(in_srgb,var(--canvas)_74%,transparent)_58%,var(--canvas)_96%)] lg:block" />
        {!still && (
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[52svh] lg:h-full">
            <motion.div style={{ scaleY: shut }} className={`${shutter} inset-x-0 top-0 h-[12%] origin-top`} />
            <motion.div style={{ scaleY: shut }} className={`${shutter} inset-x-0 bottom-0 hidden h-[14%] origin-bottom lg:block`} />
            <motion.div style={{ scaleX: shut }} className={`${shutter} inset-y-0 left-0 w-[6%] origin-left lg:w-[54%]`} />
            <motion.div style={{ scaleX: shut }} className={`${shutter} inset-y-0 right-0 w-[6%] origin-right lg:w-[8%]`} />
          </div>
        )}

        <div className="relative -mt-24 px-5 pb-20 sm:px-8 lg:absolute lg:inset-x-0 lg:bottom-0 lg:mt-0 lg:px-10 lg:pb-12">
          <h2 id="field-h" className="display text-[clamp(2.7rem,6.3vw,6.8rem)] lg:whitespace-nowrap">
            {tr('Behind every kilo,', 'প্রতি কেজির পেছনে')} <em className="block whitespace-nowrap text-mustard">{tr('a field like this.', 'এমন একটি মাঠ।')}</em>
          </h2>
          <motion.dl onFocusCapture={() => { if (wide && !still && p.get() < 0.62) ref.current?.scrollIntoView({ block: 'end' }); }} style={still || !wide ? undefined : { opacity: factsO, y: factsY }} className="mt-6 grid border-t border-ink/30 lg:mt-9 lg:max-w-[74rem] lg:grid-cols-[1fr_0.8fr_1.15fr] lg:gap-x-10">
            {facts.map((f) => (
              <div key={f.n} className="grid grid-cols-[8.2rem_1fr] gap-x-4 border-b border-ink/20 py-3 lg:block lg:border-0 lg:py-5">
                <dt className="display whitespace-nowrap text-[1.5rem] !leading-tight lg:text-[clamp(2.4rem,3.5vw,3.4rem)]">{f.n}</dt>
                <dd className="text-[14px] leading-snug lg:mt-2 lg:text-[15px]">
                  {f.text}{' '}
                  <a href={f.href} target="_blank" rel="noopener noreferrer" className="block py-3 text-[13px] lg:py-1.5 text-ink-2 underline decoration-ink/40 underline-offset-4 hover:text-mustard">{f.src}</a>
                </dd>
              </div>
            ))}
          </motion.dl>
          <p className="mt-4 text-[15px] text-ink-2 lg:mt-2">
            {tr(`What follows is one lot: ${kg(FACTS.kg)} of tomatoes from Bogura.`, `এরপর একটি লটের গল্প: বগুড়ার ${kg(FACTS.kg)} টমেটো।`)}{' '}
            <span className="text-ink-3">{tr('Photo is illustrative.', 'ছবিটি প্রতীকী।')}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
