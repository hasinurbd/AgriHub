import type { Table } from 'dexie';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { hasConfiguredBackend } from '../api';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { moveOrder, moveShipment } from '../lib/orderFlow';
import { useAuth } from './AuthContext';
import {
  ensureOfflineDbSeeded,
  offlineDb,
  recordActivity,
  type OfflineCategory,
  type OfflineOrder,
  type OfflineProduct,
  type OfflineShipment,
  type OfflineUser,
  type OfflineWarehouse,
  type SyncConflictRecord,
  type SyncEntityType,
  type SyncLogEntry,
  type SyncMetaFields,
  type SyncOperationType,
  type SyncQueueItem
} from '../lib/offlineDb';
import {
  createDemoConflictSample,
  discardQueueItem,
  enqueueOfflineMutation,
  generateTempId,
  resolveSyncConflict,
  runSyncCycle,
  type SyncRunSummary
} from '../lib/syncService';

export type UiSyncStatus = 'online' | 'offline' | 'syncing' | 'synced';

/** Where changes go. `device`: no server is set up, everything is kept in this browser. */
export type SaveMode = 'device' | 'server' | 'unreachable';

type Draft<T extends { id: number }> = Omit<T, 'id' | 'syncStatus' | 'localUpdatedAt'> & { id?: number };

interface OfflineSyncContextType {
  syncStatus: UiSyncStatus;
  saveMode: SaveMode;
  isNavigatorOnline: boolean;
  isBackendReachable: boolean;
  isOnline: boolean;
  statusMessage: string;
  pendingCount: number;
  conflictCount: number;
  lastSyncedAt: string | null;
  queueItems: SyncQueueItem[];
  conflicts: SyncConflictRecord[];
  syncLogs: SyncLogEntry[];
  refreshSyncState: () => Promise<void>;
  triggerSync: (forceAttempt?: boolean) => Promise<SyncRunSummary>;
  recheckConnectivity: () => Promise<boolean>;
  queueAndSyncMutation: (params: {
    entityType: SyncEntityType;
    operation: SyncOperationType;
    entityId: number;
    entityLabel: string;
    payload: Record<string, any>;
    baseServerUpdatedAt?: string;
  }) => Promise<void>;
  saveProductOfflineFirst: (
    product: Draft<OfflineProduct>,
    operation: 'create' | 'update',
    apiPayload: Record<string, any>
  ) => Promise<OfflineProduct>;
  deleteProductOfflineFirst: (product: OfflineProduct) => Promise<void>;
  saveCategoryOfflineFirst: (
    category: Draft<OfflineCategory>,
    operation: 'create' | 'update',
    apiPayload: Record<string, any>
  ) => Promise<OfflineCategory>;
  deleteCategoryOfflineFirst: (category: OfflineCategory) => Promise<void>;
  saveUserOfflineFirst: (
    user: Draft<OfflineUser>,
    operation: 'create' | 'update',
    apiPayload: Record<string, any>
  ) => Promise<OfflineUser>;
  deleteUserOfflineFirst: (user: OfflineUser) => Promise<void>;
  saveOrderStatusOfflineFirst: (order: OfflineOrder, nextStatus: OfflineOrder['orderStatus']) => Promise<OfflineOrder>;
  saveShipmentOfflineFirst: (
    shipment: Draft<OfflineShipment>,
    operation: 'create' | 'update',
    apiPayload: Record<string, any>
  ) => Promise<OfflineShipment>;
  saveWarehouseOfflineFirst: (
    warehouse: Draft<OfflineWarehouse>,
    operation: 'create' | 'update'
  ) => Promise<OfflineWarehouse>;
  deleteWarehouseOfflineFirst: (warehouse: OfflineWarehouse) => Promise<void>;
  resolveConflict: (
    conflictId: number,
    resolution: 'local' | 'server' | 'merge',
    mergedData?: Record<string, any>
  ) => Promise<void>;
  simulateConflict: () => Promise<void>;
  clearCompletedQueue: () => Promise<void>;
  /** Drops one waiting change. */
  discardChange: (queueItemId: number) => Promise<void>;
  /** First passwords the server made for new members. Held in memory only, until dismissed. */
  issuedPasswords: { name: string; password: string }[];
  dismissIssuedPasswords: () => void;
}

const OfflineSyncContext = createContext<OfflineSyncContextType | undefined>(undefined);

export function OfflineSyncProvider({ children }: { children: React.ReactNode }) {
  const network = useNetworkStatus(30000);
  const [isSyncing, setIsSyncing] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [queueItems, setQueueItems] = useState<SyncQueueItem[]>([]);
  const [conflicts, setConflicts] = useState<SyncConflictRecord[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [issuedPasswords, setIssuedPasswords] = useState<{ name: string; password: string }[]>([]);
  const prevOnlineRef = useRef<boolean>(false);
  const justSyncedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (justSyncedTimerRef.current) window.clearTimeout(justSyncedTimerRef.current);
    };
  }, []);

  const refreshSyncState = useCallback(async () => {
    await ensureOfflineDbSeeded();
    const [q, c, logs] = await Promise.all([
      offlineDb.syncQueue.orderBy('id').reverse().limit(100).toArray(),
      offlineDb.conflicts.where('status').equals('unresolved').toArray(),
      offlineDb.syncLogs.orderBy('id').reverse().limit(60).toArray()
    ]);
    setQueueItems(q);
    setConflicts(c);
    setSyncLogs(logs);
  }, []);

  useEffect(() => {
    refreshSyncState();
  }, [refreshSyncState]);

  const triggerSync = useCallback(
    async (forceAttempt = false): Promise<SyncRunSummary> => {
      setIsSyncing(true);
      try {
        const summary = await runSyncCycle(forceAttempt);
        if (summary.issuedPasswords?.length) setIssuedPasswords((now) => [...now, ...summary.issuedPasswords!]);
        if (summary.synced > 0) {
          setLastSyncedAt(new Date().toISOString());
          setJustSynced(true);
          if (justSyncedTimerRef.current) window.clearTimeout(justSyncedTimerRef.current);
          justSyncedTimerRef.current = window.setTimeout(() => setJustSynced(false), 5000);
        }
        await refreshSyncState();
        return summary;
      } finally {
        setIsSyncing(false);
      }
    },
    [refreshSyncState]
  );

  // The server came back: send what is waiting.
  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = network.isOnline;

    if (network.isOnline && !wasOnline) {
      void triggerSync(true);
    }
  }, [network.isOnline, triggerSync]);

  /* Who made the change, for the activity history. */
  const { currentUser, apiUrl } = useAuth();
  const actor = currentUser?.full_name || 'AgriHub';
  const actorRole = currentUser?.role || 'system';
  const note = useCallback(
    (action: string, target: string, details: Record<string, any> = {}) => recordActivity({ action, target, details, actor, role: actorRole }),
    [actor, actorRole]
  );

  // A new server address applies at once.
  const { recheckConnectivity } = network;
  useEffect(() => {
    void recheckConnectivity();
  }, [apiUrl, recheckConnectivity]);

  const queueAndSyncMutation = useCallback(
    async (params: {
      entityType: SyncEntityType;
      operation: SyncOperationType;
      entityId: number;
      entityLabel: string;
      payload: Record<string, any>;
      baseServerUpdatedAt?: string;
    }) => {
      await enqueueOfflineMutation(params);
      await refreshSyncState();
      if (network.isOnline) {
        await triggerSync(true);
      }
    },
    [network.isOnline, refreshSyncState, triggerSync]
  );

  /* Saves a record here first, then puts it on the list for the server. */
  const saveRecord = useCallback(
    async <T extends SyncMetaFields & { id: number }>(
      type: 'product' | 'category' | 'user',
      table: Table<T, number>,
      draft: Draft<T>,
      operation: 'create' | 'update',
      label: string,
      apiPayload: Record<string, any>
    ): Promise<T> => {
      await ensureOfflineDbSeeded();
      const id = operation === 'create' ? draft.id ?? generateTempId() : Number(draft.id);
      const record = { ...draft, id, syncStatus: 'pending', localUpdatedAt: new Date().toISOString() } as unknown as T;
      await table.put(record);
      await queueAndSyncMutation({ entityType: type, operation, entityId: id, entityLabel: label, payload: apiPayload, baseServerUpdatedAt: draft.serverUpdatedAt });
      return record;
    },
    [queueAndSyncMutation]
  );

  const removeRecord = useCallback(
    async (type: 'product' | 'category' | 'user', table: Table<any, number>, row: SyncMetaFields & { id: number }, label: string) => {
      await ensureOfflineDbSeeded();
      await table.delete(row.id);
      await queueAndSyncMutation({ entityType: type, operation: 'delete', entityId: row.id, entityLabel: label, payload: { id: row.id }, baseServerUpdatedAt: row.serverUpdatedAt });
    },
    [queueAndSyncMutation]
  );

  const saveProductOfflineFirst: OfflineSyncContextType['saveProductOfflineFirst'] = useCallback(
    async (product, operation, apiPayload) => {
      await note(operation === 'create' ? 'LOT_ADDED' : 'LOT_CHANGED', product.title, {
        batch: product.batchNumber,
        in_stock: `${product.quantityAvailable} ${product.unitType}`,
        price_bdt: product.unitPrice,
        status: product.status
      });
      return saveRecord('product', offlineDb.products, product, operation, product.title, apiPayload);
    },
    [note, saveRecord]
  );

  const deleteProductOfflineFirst = useCallback(
    async (product: OfflineProduct) => {
      await note('LOT_REMOVED', product.title, { batch: product.batchNumber });
      await removeRecord('product', offlineDb.products, product, product.title);
    },
    [note, removeRecord]
  );

  const saveCategoryOfflineFirst: OfflineSyncContextType['saveCategoryOfflineFirst'] = useCallback(
    async (category, operation, apiPayload) => {
      await note(operation === 'create' ? 'CATEGORY_ADDED' : 'CATEGORY_CHANGED', category.name, { address: category.slug });
      const saved = await saveRecord('category', offlineDb.categories, category, operation, category.name, apiPayload);
      // Lots carry the name of their category.
      await offlineDb.products.where('category_id').equals(saved.id).modify({ category: saved.name });
      return saved;
    },
    [note, saveRecord]
  );

  const deleteCategoryOfflineFirst = useCallback(
    async (category: OfflineCategory) => {
      await note('CATEGORY_REMOVED', category.name);
      await removeRecord('category', offlineDb.categories, category, category.name);
    },
    [note, removeRecord]
  );

  const saveUserOfflineFirst: OfflineSyncContextType['saveUserOfflineFirst'] = useCallback(
    async (user, operation, apiPayload) => {
      const action = operation === 'create' ? 'MEMBER_ADDED' : apiPayload._verificationOnly ? (user.is_verified ? 'MEMBER_VERIFIED' : 'MEMBER_UNVERIFIED') : 'MEMBER_CHANGED';
      await note(action, user.full_name, { member_role: user.role, business: user.business_name });
      const saved = await saveRecord('user', offlineDb.users, user, operation, user.full_name, apiPayload);
      // Lots carry the name of their grower.
      if (saved.role === 'farmer') {
        await offlineDb.products.where('farmer_id').equals(saved.id).modify({ farmerName: saved.business_name ? `${saved.full_name} (${saved.business_name})` : saved.full_name });
      }
      return saved;
    },
    [note, saveRecord]
  );

  const deleteUserOfflineFirst = useCallback(
    async (user: OfflineUser) => {
      await note('MEMBER_REMOVED', user.full_name, { member_role: user.role });
      await removeRecord('user', offlineDb.users, user, user.full_name);
    },
    [note, removeRecord]
  );

  const saveOrderStatusOfflineFirst: OfflineSyncContextType['saveOrderStatusOfflineFirst'] = useCallback(
    async (order, nextStatus) => {
      const { order: updated, changed } = await moveOrder(order, nextStatus);
      if (!changed) return updated;
      await note(`ORDER_${nextStatus.toUpperCase()}`, updated.orderNumber, { produce: updated.productTitle, buyer: updated.buyerName, quantity: `${updated.quantity} ${updated.unitType}` });
      await queueAndSyncMutation({
        entityType: 'order',
        operation: 'update',
        entityId: updated.id,
        entityLabel: updated.orderNumber,
        payload: { order_id: updated.id, orderStatus: nextStatus, status: nextStatus },
        baseServerUpdatedAt: updated.serverUpdatedAt
      });
      return updated;
    },
    [note, queueAndSyncMutation]
  );

  const saveShipmentOfflineFirst: OfflineSyncContextType['saveShipmentOfflineFirst'] = useCallback(
    async (shipment, operation, apiPayload) => {
      await ensureOfflineDbSeeded();
      const targetId = operation === 'create' ? shipment.id ?? generateTempId() : Number(shipment.id);
      const record: OfflineShipment = { ...shipment, id: targetId, syncStatus: 'pending', localUpdatedAt: new Date().toISOString() };
      const { changed } = await moveShipment(record);
      await note(operation === 'create' ? 'TRUCK_BOOKED' : changed ? `SHIPMENT_${record.status.toUpperCase()}` : 'STOP_LOGGED', record.trackingCode, {
        order: record.orderNumber,
        truck: record.vehicleNumber,
        reading: `${record.currentTempCelsius}°C`,
        ...(record.checkpoints.length ? { place: record.checkpoints[record.checkpoints.length - 1].location } : {})
      });
      await queueAndSyncMutation({
        entityType: 'shipment',
        operation,
        entityId: targetId,
        entityLabel: record.trackingCode,
        payload: apiPayload,
        baseServerUpdatedAt: shipment.serverUpdatedAt
      });
      return record;
    },
    [note, queueAndSyncMutation]
  );

  // Warehouses have no server record: they live on this device only.
  const saveWarehouseOfflineFirst: OfflineSyncContextType['saveWarehouseOfflineFirst'] = useCallback(
    async (warehouse, operation) => {
      await ensureOfflineDbSeeded();
      const id = operation === 'create' ? warehouse.id ?? generateTempId() : Number(warehouse.id);
      const record: OfflineWarehouse = { ...warehouse, id, syncStatus: 'pending', localUpdatedAt: new Date().toISOString() };
      await offlineDb.warehouses.put(record);
      await note(operation === 'create' ? 'WAREHOUSE_ADDED' : 'WAREHOUSE_CHANGED', record.name, { code: record.code, stored: `${record.occupiedTons} of ${record.capacityTons} t` });
      return record;
    },
    [note]
  );

  const deleteWarehouseOfflineFirst = useCallback(
    async (warehouse: OfflineWarehouse) => {
      await offlineDb.warehouses.delete(warehouse.id);
      await note('WAREHOUSE_REMOVED', warehouse.name, { code: warehouse.code });
    },
    [note]
  );

  const resolveConflict = useCallback(
    async (
      conflictId: number,
      resolution: 'local' | 'server' | 'merge',
      mergedData?: Record<string, any>
    ) => {
      await resolveSyncConflict(conflictId, resolution, mergedData);
      await refreshSyncState();
      if (network.isOnline && resolution !== 'server') {
        await triggerSync(true);
      }
    },
    [network.isOnline, refreshSyncState, triggerSync]
  );

  const simulateConflict = useCallback(async () => {
    await createDemoConflictSample();
    await refreshSyncState();
  }, [refreshSyncState]);

  const clearCompletedQueue = useCallback(async () => {
    const completedIds = await offlineDb.syncQueue
      .where('status')
      .equals('completed')
      .primaryKeys();
    if (completedIds.length > 0) {
      await offlineDb.syncQueue.bulkDelete(completedIds);
    }
    await refreshSyncState();
  }, [refreshSyncState]);

  const discardChange = useCallback(
    async (queueItemId: number) => {
      await discardQueueItem(queueItemId);
      await refreshSyncState();
    },
    [refreshSyncState]
  );
  const dismissIssuedPasswords = useCallback(() => setIssuedPasswords([]), []);

  const saveMode: SaveMode = !hasConfiguredBackend() ? 'device' : network.isOnline ? 'server' : 'unreachable';
  const waiting = useMemo(
    () =>
      queueItems.filter(
        (item) => item.status === 'pending' || item.status === 'failed' || item.status === 'syncing'
      ).length,
    [queueItems]
  );
  // Without a server nothing is waiting: what is saved here is all there is.
  const pendingCount = saveMode === 'device' ? 0 : waiting;
  const conflictCount = conflicts.length;

  const syncStatus: UiSyncStatus = isSyncing
    ? 'syncing'
    : saveMode === 'device'
    ? 'synced'
    : !network.isOnline
    ? 'offline'
    : justSynced || (pendingCount === 0 && lastSyncedAt !== null)
    ? 'synced'
    : 'online';

  const contextValue = useMemo<OfflineSyncContextType>(
    () => ({
      syncStatus,
      saveMode,
      isNavigatorOnline: network.isNavigatorOnline,
      isBackendReachable: network.isBackendReachable,
      isOnline: network.isOnline,
      statusMessage: network.statusMessage,
      pendingCount,
      conflictCount,
      lastSyncedAt,
      queueItems,
      conflicts,
      syncLogs,
      refreshSyncState,
      triggerSync,
      recheckConnectivity: network.recheckConnectivity,
      queueAndSyncMutation,
      saveProductOfflineFirst,
      deleteProductOfflineFirst,
      saveCategoryOfflineFirst,
      deleteCategoryOfflineFirst,
      saveUserOfflineFirst,
      deleteUserOfflineFirst,
      saveOrderStatusOfflineFirst,
      saveShipmentOfflineFirst,
      saveWarehouseOfflineFirst,
      deleteWarehouseOfflineFirst,
      resolveConflict,
      simulateConflict,
      clearCompletedQueue,
      discardChange,
      issuedPasswords,
      dismissIssuedPasswords
    }),
    [
      syncStatus,
      saveMode,
      network.isNavigatorOnline,
      network.isBackendReachable,
      network.isOnline,
      network.statusMessage,
      network.recheckConnectivity,
      pendingCount,
      conflictCount,
      lastSyncedAt,
      queueItems,
      conflicts,
      syncLogs,
      refreshSyncState,
      triggerSync,
      queueAndSyncMutation,
      saveProductOfflineFirst,
      deleteProductOfflineFirst,
      saveCategoryOfflineFirst,
      deleteCategoryOfflineFirst,
      saveUserOfflineFirst,
      deleteUserOfflineFirst,
      saveOrderStatusOfflineFirst,
      saveShipmentOfflineFirst,
      saveWarehouseOfflineFirst,
      deleteWarehouseOfflineFirst,
      resolveConflict,
      simulateConflict,
      clearCompletedQueue,
      discardChange,
      issuedPasswords,
      dismissIssuedPasswords
    ]
  );

  return (
    <OfflineSyncContext.Provider value={contextValue}>
      {children}
    </OfflineSyncContext.Provider>
  );
}

export function useOfflineSync() {
  const ctx = useContext(OfflineSyncContext);
  if (!ctx) {
    throw new Error('useOfflineSync must be used within an OfflineSyncProvider');
  }
  return ctx;
}
