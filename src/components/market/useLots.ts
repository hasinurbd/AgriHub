/* The lots on sale: read live from this device's records, refreshed from the server when there is one. */
import { useCallback, useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { AgriHubApi, hasConfiguredBackend } from '../../api';
import { ensureOfflineDbSeeded, openRecords, offlineDb } from '../../lib/offlineDb';
import { pastSellBy } from '../../lib/orderFlow';
import { mergeServerCategoriesToDexie, mergeServerProductsToDexie } from '../../lib/syncService';
import type { CategoryItem, ProductItem } from '../../mockData';

function lotFromApi(p: any): ProductItem {
  const farmer = p.farmer?.name || p.farmer_name || '';
  return {
    id: Number(p.id),
    farmer_id: Number(p.farmer_id ?? p.farmer?.id ?? 0),
    farmerName: p.farmerName || (p.farmer?.business_name ? `${farmer} (${p.farmer.business_name})` : farmer),
    farmLocation: p.farmLocation || p.farmer?.location || '',
    category: typeof p.category === 'string' ? p.category : p.category?.name || p.category_name || '',
    category_id: Number(p.category_id ?? p.category?.id ?? 0),
    title: p.title || '',
    batchNumber: p.batchNumber || p.batch_number || '',
    harvestDate: p.harvestDate || p.harvest_date || '',
    expiryDate: p.expiryDate || p.expiry_date || '',
    unitPrice: Number(p.unitPrice ?? p.unit_price ?? 0),
    unitType: p.unitType || p.unit_type || 'kg',
    quantityAvailable: Number(p.quantityAvailable ?? p.quantity_available ?? 0),
    // NaN when the farm gave none: the pages leave it out instead of inventing one.
    storageTempCelsius: Number(p.storageTempCelsius ?? p.storage_temp_celsius ?? NaN),
    // MySQL sends "0" and "1" as text through some drivers.
    isOrganic: Number(p.isOrganic ?? p.is_organic ?? 0) === 1,
    status: p.status || 'active',
    imageUrl: p.imageUrl || p.image_url || undefined
  };
}

function categoryFromApi(c: any): CategoryItem {
  return {
    id: Number(c.id),
    name: c.name || '',
    slug: c.slug || '',
    description: c.description || '',
    skuCount: Number(c.skuCount ?? c.product_count ?? 0),
    tempRange: c.tempRange || c.temp_range || '',
    iconName: c.iconName || 'Leaf'
  };
}

/** Brings the server's catalogue into this device's records. */
async function refresh(): Promise<void> {
  const [lots, cats] = await Promise.all([AgriHubApi.getProducts(), AgriHubApi.getCategories()]);
  const now = new Date().toISOString();
  if (!lots.success || !Array.isArray(lots.data)) throw new Error(lots.message);
  await mergeServerProductsToDexie(lots.data.map((raw: any) => ({ ...lotFromApi(raw), syncStatus: 'synced' as const, localUpdatedAt: now, serverUpdatedAt: raw.updated_at || raw.created_at || now })));
  if (cats.success && Array.isArray(cats.data)) {
    await mergeServerCategoriesToDexie(cats.data.map((raw: any) => ({ ...categoryFromApi(raw), syncStatus: 'synced' as const, localUpdatedAt: now, serverUpdatedAt: raw.created_at || now })));
  }
}

export interface Lots {
  /** Undefined until the first read. Archived lots are left out. */
  lots: ProductItem[] | undefined;
  categories: CategoryItem[];
  refreshing: boolean;
  /** 'stale': the server did not answer, so these are the last saved lots. 'unreadable': nothing to show. */
  problem: 'stale' | 'unreadable' | null;
  reload: () => void;
}

/** `past` also returns lots whose sell-by date has gone, which nobody can order. */
export function useLots(past = false): Lots {
  const [data, setData] = useState<{ lots: ProductItem[]; categories: CategoryItem[] }>();
  const [refreshing, setRefreshing] = useState(hasConfiguredBackend);
  const [problem, setProblem] = useState<Lots['problem']>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let sub: { unsubscribe(): void } | undefined, gone = false;
    const unreadable = () => !gone && setProblem('unreadable');
    openRecords()
      .then(() => {
        if (gone) return;
        sub = liveQuery(async () => ({
          lots: (await offlineDb.products.toArray()).filter((p) => p.status !== 'archived' && !p.isDeleted && (past || !pastSellBy(p))),
          categories: await offlineDb.categories.toArray()
        })).subscribe({ next: setData, error: unreadable });
      })
      .catch(unreadable);
    return () => {
      gone = true;
      sub?.unsubscribe();
    };
  }, [round, past]);

  useEffect(() => {
    if (!hasConfiguredBackend()) return;
    let gone = false;
    setRefreshing(true);
    ensureOfflineDbSeeded()
      .then(refresh)
      .then(() => !gone && setProblem(null))
      .catch(() => !gone && setProblem((p) => p ?? 'stale'))
      .finally(() => !gone && setRefreshing(false));
    return () => {
      gone = true;
    };
  }, [round]);

  const reload = useCallback(() => {
    setProblem(null);
    setRound((n) => n + 1);
  }, []);
  return { lots: data?.lots, categories: data?.categories ?? [], refreshing, problem, reload };
}
