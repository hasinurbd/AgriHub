import { useLanguage } from '../../context/LanguageContext';
import { PHOTO_CREDITS } from '../../data/photos';
import { usePageTitle } from '../../ui/hooks';

export default function CreditsPage() {
  const { tr } = useLanguage();
  usePageTitle(tr('Photo credits', 'ছবির কৃতজ্ঞতা'));
  const link = 'font-semibold text-leaf underline underline-offset-4';
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <h1 className="display text-3xl sm:text-4xl">{tr('Photo credits', 'ছবির কৃতজ্ঞতা')}</h1>
      <p className="mt-3 max-w-2xl text-ink-2">{tr('These photographers share their work under Creative Commons licences. We cropped and resized the pictures; nothing else was changed.', 'এই আলোকচিত্রীরা ক্রিয়েটিভ কমন্স লাইসেন্সে ছবিগুলো দিয়েছেন। শুধু মাপ ও কাটছাঁট বদলানো হয়েছে, আর কিছু নয়।')}</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PHOTO_CREDITS.map((p) => (
          <li key={p.name} className="agri-card flex items-center gap-4 p-3">
            <img src={`/photos/${p.name}-${p.name.startsWith('crops/') ? 320 : 640}.webp`} alt="" loading="lazy" className="size-20 shrink-0 rounded-xl object-cover" />
            <div className="min-w-0 text-sm" lang="en">
              <a href={p.page} target="_blank" rel="noreferrer" className={`${link} wrap-anywhere line-clamp-2`}>{p.title}</a>
              <p className="mt-0.5 wrap-anywhere text-ink-2">{p.by}</p>
              {p.licenceUrl ? <a href={p.licenceUrl} target="_blank" rel="noreferrer" className="text-ink-2 underline underline-offset-4">{p.licence}</a> : <p className="text-ink-2">{p.licence}</p>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
