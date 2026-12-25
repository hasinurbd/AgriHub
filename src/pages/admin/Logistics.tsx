import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Choices, DataTable, Facts, Panel, SearchBox, SheetTitle, Two, type Column } from '../../components/admin/kit';
import { shipmentHay, matches, wordsIn } from '../../components/admin/find';
import { RunsMap } from '../../components/admin/RunsMap';
import { lotTitle, placeText } from '../../components/market/names';
import { etaText, type Checkpoint, type Run } from '../../components/network/run';
import { latinDigits } from '../../components/portal/validate';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import type { OfflineShipment } from '../../lib/offlineDb';
import { stopNow } from '../../lib/orderFlow';
import { Chip, Dialog, EmptyState, HoldButton } from '../../ui';
import { formatNumber, formatTemp, toBanglaDigits } from '../../utils/formatters';
import { Head } from './Head';
import { loadName, shipmentWords } from './labels';
import { recordPath, shipmentTrouble } from './needs';
import { useDesk, useOpen, useParam } from './state';

type Group = 'all' | 'attention' | 'booked' | 'road' | 'done';

export default function Logistics() {
  const { language, tr } = useLanguage();
  const { shipments, warehouses, settings, start, task } = useDesk();
  const [group, setGroup] = useParam('status', 'all');
  const [q, setQ] = useParam('q');
  const [openId, setOpen] = useOpen();
  const words = wordsIn(q);
  const inGroup = (s: OfflineShipment, g: string) =>
    g === 'attention' ? !!shipmentTrouble(s, settings.warmMargin) : g === 'booked' ? s.status === 'assigned' : g === 'road' ? !['assigned', 'delivered'].includes(s.status) : g === 'done' ? s.status === 'delivered' : true;
  const rank = (s: OfflineShipment) => (shipmentTrouble(s, settings.warmMargin) ? 0 : s.status === 'delivered' ? 3 : s.status === 'assigned' ? 2 : 1);
  const matching = shipments
    .filter((s) => matches(words, shipmentHay(s)))
    .sort((a, b) => rank(a) - rank(b) || a.id - b.id);
  const rows = matching.filter((s) => inGroup(s, group));
  const opened = shipments.find((s) => s.trackingCode === openId);
  const choice = (key: Group, label: string) => ({ key: key as string, label, count: matching.filter((s) => inGroup(s, key)).length });

  const columns: Column<OfflineShipment>[] = [
    { key: 'code', head: tr('Shipment', 'চালান'), cell: (s) => <Two a={lotTitle(loadName(s), language)} b={<span className="font-mono">{s.trackingCode}</span>} />, sort: (s) => s.trackingCode },
    { key: 'road', head: tr('From and to', 'কোথা থেকে কোথায়'), cell: (s) => <Two a={<span className="font-normal">{placeText(s.originHub, language)}</span>} b={placeText(s.destinationHub, language)} />, from: 'lg' },
    { key: 'driver', head: tr('Driver', 'চালক'), cell: (s) => <Two a={<span className="font-normal">{s.driverName}</span>} b={s.vehicleNumber} />, sort: (s) => s.driverName, from: 'xl' },
    { key: 'temp', head: tr('Reading', 'তাপমাত্রা'), right: true, cell: (s) => <Reading s={s} margin={settings.warmMargin} />, sort: (s) => s.currentTempCelsius - s.targetTempCelsius },
    { key: 'due', head: tr('Due', 'পৌঁছাবে'), cell: (s) => <span className="whitespace-nowrap">{etaText(s as Run, language)}</span> },
    { key: 'status', head: tr('Status', 'অবস্থা'), cell: (s) => <Chip tone={shipmentWords.tone(s.status)}>{shipmentWords.text(s.status, language)}</Chip>, sort: (s) => s.status },
    { key: 'do', head: tr('Next', 'পরের ধাপ'), right: true, cell: (s) => <Next s={s} small /> }
  ];
  return (
    <>
      <Head title={tr('Shipments', 'চালান')} lead={tr(`A load counts as warm when it is more than ${formatNumber(settings.warmMargin)}° above its target. You can change that in Settings.`, `লক্ষ্যের চেয়ে ${formatNumber(settings.warmMargin, 'bn')}°-এর বেশি হলে চালান গরম ধরা হয়। সেটিংসে বদলানো যায়।`)}>
        <button type="button" className="agri-btn agri-btn-primary" onClick={() => start({ kind: 'truck' })}><Plus className="size-4" strokeWidth={1.75} />{tr('Book a truck', 'ট্রাক ঠিক করুন')}</button>
      </Head>
      <div className="space-y-3">
        <Panel flush title={tr('Now', 'এখন')} note={tr('Placed by their last stop', 'শেষ থামার জায়গা অনুযায়ী')}>
          <RunsMap shipments={shipments} warehouses={warehouses} margin={settings.warmMargin} onOpen={(s) => setOpen(s.trackingCode)} />
        </Panel>
        <div className="flex flex-wrap items-center gap-3 pt-3">
          <SearchBox value={q} onChange={setQ} label={tr('Code, driver, truck or place', 'কোড, চালক, ট্রাক বা স্থান')} />
          <Choices label={tr('Filter shipments', 'চালান বাছুন')} value={group} onChange={setGroup} items={[choice('all', tr('All', 'সব')), choice('attention', tr('Late or warm', 'দেরি বা গরম')), choice('booked', tr('Booked', 'ঠিক করা')), choice('road', tr('On the road', 'পথে')), choice('done', tr('Delivered', 'পৌঁছেছে'))]} />
        </div>
        <DataTable
          caption={tr('Shipments', 'চালান')}
          rows={rows}
          columns={columns}
          idOf={(s) => s.id}
          nameOf={(s) => s.trackingCode}
          onOpen={(s) => setOpen(s.trackingCode)}
          resetKey={group + q}
          card={(s) => (
            <>
              <div className="flex items-start justify-between gap-3"><Two a={lotTitle(loadName(s), language)} b={<span className="font-mono">{s.trackingCode}</span>} /><Chip tone={shipmentWords.tone(s.status)}>{shipmentWords.text(s.status, language)}</Chip></div>
              <p className="mt-2 text-sm text-ink-2">{placeText(s.originHub, language)} {tr('to', 'থেকে')} {placeText(s.destinationHub, language)}</p>
              <p className="text-sm text-ink-3">{s.driverName} · {etaText(s as Run, language)}</p>
              <div className="mt-3 flex min-h-11 items-center justify-between gap-3"><Reading s={s} margin={settings.warmMargin} /><Next s={s} small /></div>
            </>
          )}
          empty={<EmptyState title={tr('No shipments here', 'এখানে কোনো চালান নেই')}>{tr('Book a truck for a confirmed order and it shows up on the map.', 'নিশ্চিত অর্ডারের জন্য ট্রাক ঠিক করলে তা মানচিত্রে দেখা যাবে।')}</EmptyState>}
        />
      </div>
      {opened && !task && <ShipmentSheet s={opened} onClose={() => setOpen(null)} />}
    </>
  );
}

function Reading({ s, margin }: { s: OfflineShipment; margin: number }) {
  const { language, tr } = useLanguage();
  const trouble = shipmentTrouble(s, margin);
  const warm = trouble === 'warm' || trouble === 'late_warm';
  return (
    <span className="inline-block whitespace-nowrap">
      <span className={`font-mono text-[13px] ${warm ? 'font-semibold text-chili' : ''}`}>{formatTemp(s.currentTempCelsius, language)}</span>
      <span className="block text-xs text-ink-3">{warm ? tr(`too warm, target ${formatTemp(s.targetTempCelsius)}`, `বেশি গরম, লক্ষ্য ${formatTemp(s.targetTempCelsius, 'bn')}`) : tr(`target ${formatTemp(s.targetTempCelsius)}`, `লক্ষ্য ${formatTemp(s.targetTempCelsius, 'bn')}`)}</span>
    </span>
  );
}

/** Saves a step without a form, for the two moments that need no details. */
function useStep() {
  const { tr } = useLanguage();
  const { run } = useDesk();
  const { saveShipmentOfflineFirst } = useOfflineSync();
  return (s: OfflineShipment, status: 'in_transit' | 'delivered') => {
    const place = status === 'delivered' ? s.destinationHub : s.originHub;
    const note = status === 'delivered' ? 'Delivered and signed for' : 'Left the hub';
    return run(
      () => saveShipmentOfflineFirst({ ...s, status, checkpoints: [...s.checkpoints, stopNow(place, note, s.currentTempCelsius)] }, 'update', { status, temperature_celsius: s.currentTempCelsius, checkpoint_location: place, checkpoint_note: note }),
      status === 'delivered' ? tr(`Delivered. ${s.orderNumber} is closed and marked paid.`, `পৌঁছে গেছে। ${s.orderNumber} শেষ, পেমেন্ট পরিশোধিত।`) : tr(`${s.trackingCode} is on the road.`, `${s.trackingCode} রওনা হয়েছে।`)
    );
  };
}

function Next({ s, small }: { s: OfflineShipment; small?: boolean }) {
  const { tr } = useLanguage();
  const { start } = useDesk();
  const step = useStep();
  if (s.status === 'delivered') return null;
  const cls = `agri-btn ${small ? 'agri-btn-secondary agri-btn-sm max-md:min-h-11' : 'agri-btn-primary'}`;
  if (s.status === 'assigned') return <button type="button" className={cls} onClick={() => step(s, 'in_transit')}>{tr('It has left', 'রওনা হয়েছে')}</button>;
  return <button type="button" className={cls} onClick={() => start({ kind: 'stop', shipment: s })}>{tr('Log a stop', 'তথ্য লিখুন')}</button>;
}

function ShipmentSheet({ s, onClose }: { s: OfflineShipment; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const { settings, start } = useDesk();
  const navigate = useNavigate();
  const step = useStep();
  const trouble = shipmentTrouble(s, settings.warmMargin);
  const over = s.currentTempCelsius - s.targetTempCelsius;
  return (
    <Dialog
      open
      side
      onClose={onClose}
      title={lotTitle(loadName(s), language)}
      footer={s.status !== 'delivered' && (
        <div className="grid gap-2">
          <Next s={s} />
          {s.status !== 'assigned' && <HoldButton onConfirm={() => step(s, 'delivered')} done={tr('Delivered', 'পৌঁছে গেছে')} className="w-full">{tr('Hold to confirm delivery', 'ডেলিভারি নিশ্চিত করতে চেপে ধরুন')}</HoldButton>}
        </div>
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-mono text-sm text-ink-3">{s.trackingCode}</p><Chip tone={shipmentWords.tone(s.status)}>{shipmentWords.text(s.status, language)}</Chip></div>
      <div className="rounded-xl mt-5 grid grid-cols-2 border border-line">
        <div className="border-r border-line p-4"><p className="label text-ink-3">{tr('Reading', 'তাপমাত্রা')}</p><p className={`display mt-1 text-3xl ${trouble === 'warm' || trouble === 'late_warm' ? 'text-chili' : ''}`}>{formatTemp(s.currentTempCelsius, language)}</p><p className="mt-1 text-xs text-ink-3">{tr(`target ${formatTemp(s.targetTempCelsius)}`, `লক্ষ্য ${formatTemp(s.targetTempCelsius, 'bn')}`)}{over > 0.05 ? tr(`, ${formatNumber(over, 'en', { maximumFractionDigits: 1 })}° over`, `, ${formatNumber(over, 'bn', { maximumFractionDigits: 1 })}° বেশি`) : ''}</p></div>
        <div className="p-4"><p className="label text-ink-3">{s.status === 'delivered' ? tr('Status', 'অবস্থা') : tr('Due', 'পৌঁছাবে')}</p><p className="display mt-1 text-xl leading-tight">{etaText(s as Run, language)}</p></div>
      </div>

      <SheetTitle>{tr('Stops', 'থামার তালিকা')}</SheetTitle>
      <ol className="relative space-y-4 border-l border-line pl-5">
        {[...(s.checkpoints as Checkpoint[])].reverse().map((c, i) => (
          <li key={`${c.time}-${c.location}-${i}`} className="relative text-sm">
            <span aria-hidden className={`absolute -left-[25px] top-1.5 size-[9px] rounded-full ${i === 0 ? 'bg-leaf' : 'bg-line'}`} />
            <p className="flex items-baseline justify-between gap-3"><span className="font-semibold">{placeText(c.location, language)}</span><time className="shrink-0 font-mono text-xs text-ink-3">{language === 'bn' ? toBanglaDigits(c.time) : c.time}</time></p>
            <p className="text-ink-2">{noteText(c.note, language)}{typeof c.temp === 'number' && !/°C/.test(c.note) ? `, ${formatTemp(c.temp, language)}` : ''}</p>
            {i === 0 && s.checkpoints.length > 1 && <button type="button" className="mt-0.5 min-h-11 font-semibold underline decoration-line underline-offset-4 hover:decoration-ink sm:min-h-9" onClick={() => start({ kind: 'correct', shipment: s })}>{tr('Correct this stop', 'এই তথ্য ঠিক করুন')}</button>}
          </li>
        ))}
      </ol>

      <SheetTitle>{tr('Details', 'বিস্তারিত')}</SheetTitle>
      <Facts
        rows={[
          [tr('Order', 'অর্ডার'), <button type="button" className="font-mono text-[13px] underline decoration-line underline-offset-4 hover:decoration-ink" onClick={() => navigate(recordPath('orders', s.orderNumber))}>{s.orderNumber}</button>],
          [tr('From', 'কোথা থেকে'), placeText(s.originHub, language)],
          [tr('To', 'কোথায়'), placeText(s.destinationHub, language)],
          [tr('Carrier', 'পরিবহনকারী'), s.supplierName],
          [tr('Truck', 'ট্রাক'), <span className="font-mono text-[13px]">{s.vehicleNumber}</span>],
          [tr('Driver', 'চালক'), <>{s.driverName}{s.driverPhone && <a className="block underline decoration-line underline-offset-4" href={`tel:${s.driverPhone.replace(/[^\d+]/g, '')}`}>{s.driverPhone}</a>}</>]
        ]}
      />
      <button type="button" className="agri-btn agri-btn-ghost mt-3 w-full" onClick={() => navigate(`/track/${encodeURIComponent(s.trackingCode)}`)}>{tr('See what the buyer sees', 'ক্রেতা যা দেখেন তা দেখুন')}</button>
      {s.status === 'assigned' && <button type="button" className="agri-btn agri-btn-ghost w-full" onClick={() => start({ kind: 'stop', shipment: s })}>{tr('Log a reading before it leaves', 'রওনার আগে তাপমাত্রা লিখুন')}</button>}
    </Dialog>
  );
}

const NOTES: Record<string, string> = { 'Truck booked': 'ট্রাক ঠিক হয়েছে', 'Left the hub': 'হাব ছেড়েছে', 'Delivered and signed for': 'পৌঁছেছে, বুঝে নেওয়া হয়েছে', 'Reading taken': 'তাপমাত্রা দেখা হয়েছে', 'On the road': 'পথে', Delayed: 'দেরি হচ্ছে', Arrived: 'পৌঁছেছে', Delivered: 'বুঝে নিয়েছে', 'Held for inspection': 'পরিদর্শনে আটকে' };
export const noteText = (note: string, language: 'en' | 'bn') => (language === 'bn' ? NOTES[note] ?? placeText(note, 'bn') : note);
