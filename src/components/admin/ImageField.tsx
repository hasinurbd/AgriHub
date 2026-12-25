/* A picture for a lot: drop it, pick it, or paste its web address. Made small before it is kept. */
import { useId, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import CropArt from '../../ui/CropArt';

const MAX_W = 960, MAX_H = 720, MAX_BYTES = 20 * 1024 * 1024;

async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_W / img.naturalWidth, MAX_H / img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white'; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ImageField({ value, onChange, title, category }: { value: string; onChange: (url: string) => void; title: string; category?: string }) {
  const { tr } = useLanguage();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  const take = async (file?: File | null) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif|avif)$/.test(file.type)) return setError(tr('Choose a picture: JPG, PNG or WebP.', 'একটি ছবি বাছুন: JPG, PNG বা WebP।'));
    if (file.size > MAX_BYTES) return setError(tr('That picture is over 20 MB. Choose a smaller one.', 'ছবিটি ২০ মেগাবাইটের বেশি। ছোট একটি বাছুন।'));
    setError(null);
    setBusy(true);
    try {
      onChange(await shrink(file));
    } catch {
      setError(tr('This picture could not be opened. Try another one.', 'ছবিটি খোলা যায়নি। অন্য একটি দিয়ে দেখুন।'));
    } finally {
      setBusy(false);
    }
  };
  const applyLink = () => {
    const url = (link ?? '').trim();
    if (!/^https:\/\/\S+\.\S+/.test(url)) return setError(tr('Paste the full address, starting with https://', 'https:// দিয়ে শুরু পুরো ঠিকানা দিন'));
    setError(null);
    onChange(url);
    setLink(null);
  };

  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-1.5 text-sm font-semibold">{tr('Picture', 'ছবি')}</p>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files?.[0]); }}
        className={`rounded-xl flex items-center gap-4 border p-3 transition-colors ${over ? 'border-leaf bg-leaf-soft' : 'border-dashed border-ink-3'}`}
      >
        <div className="size-24 shrink-0 overflow-hidden rounded-lg bg-sunken"><CropArt title={title} category={category} imageUrl={value || undefined} label={value ? tr('Picture of this lot', 'এই লটের ছবি') : undefined} /></div>
        <div className="min-w-0 text-sm">
          <p className="text-ink-2">{value ? tr('This picture is shown to buyers.', 'ক্রেতারা এই ছবিটি দেখেন।') : tr('Drop a picture here. Without one, buyers see our photo of the crop.', 'এখানে ছবি ছেড়ে দিন। না দিলে ক্রেতারা ফসলের সাধারণ ছবিটি দেখবেন।')}</p>
          <div className="mt-1 flex flex-wrap gap-x-4">
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex min-h-11 items-center gap-2 font-semibold underline decoration-line underline-offset-4 hover:decoration-ink"><ImagePlus className="size-4" strokeWidth={1.6} />{busy ? tr('Opening', 'খোলা হচ্ছে') : value ? tr('Change', 'বদলান') : tr('Choose a file', 'ফাইল বাছুন')}</button>
            <button type="button" onClick={() => setLink(link === null ? '' : null)} aria-expanded={link !== null} className="min-h-11 text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">{tr('Use a web address', 'ওয়েব ঠিকানা দিন')}</button>
            {value && <button type="button" onClick={() => onChange('')} className="min-h-11 text-chili underline decoration-line underline-offset-4">{tr('Remove', 'সরান')}</button>}
          </div>
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {link !== null && (
        <div className="mt-2 flex gap-2">
          <input type="url" autoFocus value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyLink(); } }} placeholder="https://" aria-label={tr('Web address of the picture', 'ছবির ওয়েব ঠিকানা')} className="agri-input" />
          <button type="button" onClick={applyLink} className="agri-btn agri-btn-secondary">{tr('Use it', 'দিন')}</button>
        </div>
      )}
      {error && <p role="alert" className="mt-1.5 text-sm text-chili">{error}</p>}
    </div>
  );
}
