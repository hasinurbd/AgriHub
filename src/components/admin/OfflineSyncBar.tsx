import React, { useState } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Database,
  Clock,
  Layers,
  X,
  Check,
  GitMerge,
  Trash2,
  Activity,
  Download,
  LogIn
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { useLanguage } from '../../context/LanguageContext';
import type { SyncConflictRecord } from '../../lib/offlineDb';
import type { OrderItem } from '../../mockData';
import type { SqlExportResult } from '../../utils/sqlExport';

interface OfflineSyncBarProps {
  extraOrders?: OrderItem[];
  onRequestServerLogin?: () => void;
  onSqlDownloaded?: (result: SqlExportResult) => void;
}

const OfflineSyncBar = React.memo(function OfflineSyncBar({
  extraOrders = [],
  onRequestServerLogin,
  onSqlDownloaded
}: OfflineSyncBarProps) {
  const { currentUser } = useAuth();
  const { tr } = useLanguage();
  const {
    syncStatus,
    isBackendReachable,
    pendingCount,
    conflictCount,
    lastSyncedAt,
    queueItems,
    conflicts,
    syncLogs,
    triggerSync,
    resolveConflict,
    simulateConflict,
    clearCompletedQueue
  } = useOfflineSync();

  const [monitorOpen, setMonitorOpen] = useState(false);
  const [monitorTab, setMonitorTab] = useState<'logs' | 'queue' | 'conflicts'>('logs');
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [mergePrice, setMergePrice] = useState<Record<number, string>>({});
  const [mergeQty, setMergeQty] = useState<Record<number, string>>({});
  const [downloadingSql, setDownloadingSql] = useState(false);

  const isLocalSessionWithLiveServer = Boolean(isBackendReachable && currentUser?.is_demo);

  const handleSyncClick = async () => {
    const summary = await triggerSync(true);
    if (summary.awaitingAuth && onRequestServerLogin) {
      onRequestServerLogin();
    }
  };

  const handleDownloadSqlClick = async () => {
    setDownloadingSql(true);
    try {
      const { downloadUpdatedSqlFile } = await import('../../utils/sqlExport');
      const result = await downloadUpdatedSqlFile(extraOrders);
      onSqlDownloaded?.(result);
    } finally {
      setDownloadingSql(false);
    }
  };

  const statusConfig = {
    online: {
      label: tr('Online', 'অনলাইন'),
      classes: 'bg-leaf-soft text-leaf border-leaf/35',
      icon: <Wifi className="w-3.5 h-3.5 text-leaf" strokeWidth={1.75} />
    },
    offline: {
      label: tr('Offline', 'অফলাইন'),
      classes: 'bg-grain-soft text-grain border-grain/70',
      icon: <WifiOff className="w-3.5 h-3.5 text-grain" strokeWidth={1.75} />
    },
    syncing: {
      label: tr('Syncing...', 'সিঙ্ক হচ্ছে...'),
      classes: 'bg-river-soft text-river border-river/70',
      icon: <RefreshCw className="w-3.5 h-3.5 text-river animate-spin" strokeWidth={1.75} />
    },
    synced: {
      label: tr('Synced', 'সিঙ্ক সম্পন্ন'),
      classes: 'bg-leaf-soft text-leaf border-leaf/40',
      icon: <CheckCircle2 className="w-3.5 h-3.5 text-leaf" strokeWidth={1.75} />
    }
  }[syncStatus];

  const handleResolve = async (
    conflict: SyncConflictRecord,
    mode: 'local' | 'server' | 'merge'
  ) => {
    if (!conflict.id) return;
    setResolvingId(conflict.id);
    try {
      if (mode === 'merge') {
        const nextPrice = Number(
          mergePrice[conflict.id] ??
            conflict.localData.unitPrice ??
            conflict.serverData.unit_price ??
            0
        );
        const nextQty = Number(
          mergeQty[conflict.id] ??
            conflict.localData.quantityAvailable ??
            conflict.serverData.quantity_available ??
            0
        );
        await resolveConflict(conflict.id, 'merge', {
          ...conflict.serverData,
          ...conflict.localData,
          unit_price: nextPrice,
          unitPrice: nextPrice,
          quantity_available: nextQty,
          quantityAvailable: nextQty
        });
      } else {
        await resolveConflict(conflict.id, mode);
      }
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <>
      <div className="bg-surface border border-line rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Primary Sync Status Badge */}
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold ${statusConfig.classes}`}
          >
            {statusConfig.icon}
            <span>{statusConfig.label}</span>
          </span>

          {isBackendReachable && !currentUser?.is_demo && (
            <span className="inline-flex items-center gap-1.5 text-ink-2 font-medium">
              <Database className="w-3.5 h-3.5 text-leaf" strokeWidth={1.75} />
              <span>{tr('Live Sync Connected', 'লাইভ সিঙ্ক সংযুক্ত')}</span>
            </span>
          )}

          {isLocalSessionWithLiveServer && (
            <button
              type="button"
              onClick={onRequestServerLogin}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-leaf-soft border border-leaf/35 text-leaf font-bold hover:bg-leaf-soft transition"
            >
              <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{tr('Server Online — Sign In to Sync', 'সার্ভার অনলাইন — সিঙ্ক করতে সাইন ইন করুন')}</span>
            </button>
          )}

          {/* Pending Queue Count */}
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setMonitorTab('queue');
                setMonitorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-grain-soft border border-grain/35 text-grain font-bold hover:bg-grain-soft transition"
            >
              <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>
                {pendingCount} {tr('Pending Sync', 'সিঙ্ক বাকি')}
              </span>
            </button>
          )}

          {/* Conflict Alert Badge */}
          {conflictCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setMonitorTab('conflicts');
                setMonitorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-chili-soft border border-chili/35 text-chili font-bold hover:bg-chili-soft transition"
            >
              <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>
                {conflictCount} {tr('Conflict(s)', 'দ্বন্দ্ব')}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lastSyncedAt && (
            <span className="hidden md:inline text-[11px] text-ink-3 font-mono">
              {tr('Last sync:', 'সর্বশেষ সিঙ্ক:')}{' '}
              {new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}

          <button
            type="button"
            onClick={handleDownloadSqlClick}
            disabled={downloadingSql}
            title={tr(
              'Download updated MySQL (.sql) file with latest Admin changes',
              'সর্বশেষ অ্যাডমিন পরিবর্তনসহ আপডেটেড MySQL (.sql) ফাইল ডাউনলোড করুন'
            )}
            className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-sunken text-ink-2 hover:text-leaf font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-leaf" strokeWidth={1.75} />
            <span>{downloadingSql ? tr('Exporting...', 'তৈরি হচ্ছে...') : tr('Download SQL', 'SQL ডাউনলোড')}</span>
          </button>

          <button
            type="button"
            onClick={handleSyncClick}
            disabled={syncStatus === 'syncing'}
            className="h-8 px-3 rounded-lg border border-line bg-canvas hover:bg-leaf-soft text-leaf font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
            />
            <span>{tr('Sync Now', 'এখনই সিঙ্ক করুন')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMonitorTab(conflictCount > 0 ? 'conflicts' : 'logs');
              setMonitorOpen(true);
            }}
            className="h-8 px-3 rounded-lg bg-leaf hover:bg-leaf text-on-leaf font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Activity className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{tr('Sync Monitor', 'সিঙ্ক মনিটর')}</span>
          </button>
        </div>
      </div>

      {/* ================= SYNC MONITOR, QUEUE & CONFLICT RESOLVER MODAL ================= */}
      {monitorOpen && (
        <div className="fixed inset-0 z-50 bg-night/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-line rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden text-xs">
            <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-3 bg-canvas">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-leaf-soft text-leaf flex items-center justify-center">
                  <Database className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="font-bold text-ink text-sm">
                    {tr('Sync & Activity Monitor', 'সিঙ্ক ও অ্যাক্টিভিটি মনিটর')}
                  </h3>
                  <p className="text-[11px] text-ink-3">
                    {tr(
                      'Background sync queue, activity logs, and conflict resolution',
                      'ব্যাকগ্রাউন্ড সিঙ্ক কিউ, লগ এবং কনফ্লিক্ট সমাধান ব্যবস্থা'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMonitorOpen(false)}
                className="p-1.5 rounded-lg text-ink-3 hover:bg-line transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs & Quick Judge Controls */}
            <div className="px-6 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2 bg-surface">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMonitorTab('logs')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    monitorTab === 'logs'
                      ? 'bg-leaf text-on-leaf'
                      : 'bg-sunken text-ink-2 hover:bg-leaf-soft'
                  }`}
                >
                  {tr('Sync Logs', 'সিঙ্ক লগ')} ({syncLogs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMonitorTab('queue')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    monitorTab === 'queue'
                      ? 'bg-leaf text-on-leaf'
                      : 'bg-sunken text-ink-2 hover:bg-leaf-soft'
                  }`}
                >
                  {tr('Offline Queue', 'অফলাইন কিউ')} ({queueItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMonitorTab('conflicts')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition inline-flex items-center gap-1 ${
                    monitorTab === 'conflicts'
                      ? 'bg-leaf text-on-leaf'
                      : conflictCount > 0
                      ? 'bg-chili-soft text-chili border border-chili/35'
                      : 'bg-sunken text-ink-2 hover:bg-leaf-soft'
                  }`}
                >
                  <span>{tr('Conflicts', 'দ্বন্দ্ব')} ({conflictCount})</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    simulateConflict();
                    setMonitorTab('conflicts');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-grain/35 bg-grain-soft text-grain font-semibold hover:bg-grain-soft transition inline-flex items-center gap-1"
                >
                  <GitMerge className="w-3.5 h-3.5" />
                  <span>{tr('Simulate Conflict', 'কনফ্লিক্ট টেস্ট করুন')}</span>
                </button>
                {queueItems.some((q) => q.status === 'completed') && (
                  <button
                    type="button"
                    onClick={clearCompletedQueue}
                    className="px-2.5 py-1.5 rounded-lg border border-line bg-surface text-ink-2 font-semibold hover:bg-sunken transition inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{tr('Clear Completed', 'সম্পন্ন মুছুন')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-3 bg-canvas">
              {monitorTab === 'logs' && (
                <div className="space-y-2">
                  {syncLogs.length === 0 ? (
                    <div className="text-center py-8 text-ink-3">
                      {tr('No sync events recorded yet.', 'কোনো সিঙ্ক লগ নেই।')}
                    </div>
                  ) : (
                    syncLogs.map((log) => (
                      <div
                        key={log.id}
                        className="bg-surface border border-line rounded-xl px-4 py-2.5 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                log.level === 'success'
                                  ? 'bg-leaf-soft text-leaf'
                                  : log.level === 'warning'
                                  ? 'bg-grain-soft text-grain'
                                  : log.level === 'error'
                                  ? 'bg-chili-soft text-chili'
                                  : 'bg-sunken text-ink-2'
                              }`}
                            >
                              {log.action}
                            </span>
                            <span className="text-[11px] font-mono text-ink-3">
                              {log.entityType}
                              {log.entityId ? ` #${log.entityId}` : ''}
                            </span>
                          </div>
                          <p className="text-ink font-medium">{log.message}</p>
                        </div>
                        <span className="text-[10px] font-mono text-ink-3 shrink-0">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {monitorTab === 'queue' && (
                <div className="space-y-2">
                  {queueItems.length === 0 ? (
                    <div className="text-center py-8 text-ink-3">
                      {tr(
                        'Offline queue is empty. Edit or create a record to observe local-first queuing.',
                        'অফলাইন কিউ খালি।'
                      )}
                    </div>
                  ) : (
                    queueItems.map((item) => (
                      <div
                        key={item.id}
                        className="bg-surface border border-line rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold uppercase text-[10px] px-2 py-0.5 rounded bg-sunken text-leaf border border-leaf/25">
                              {item.operation} • {item.entityType}
                            </span>
                            <span className="font-bold text-ink">{item.entityLabel}</span>
                          </div>
                          <div className="text-[10px] font-mono text-ink-3">
                            Idempotency Key: {item.idempotencyKey}
                          </div>
                          {item.lastError && (
                            <div className="text-[11px] text-chili">{item.lastError}</div>
                          )}
                        </div>
                        <span
                          className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-lg ${
                            item.status === 'completed'
                              ? 'bg-leaf-soft text-leaf'
                              : item.status === 'conflict'
                              ? 'bg-chili-soft text-chili'
                              : item.status === 'syncing'
                              ? 'bg-river-soft text-river'
                              : 'bg-grain-soft text-grain'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {monitorTab === 'conflicts' && (
                <div className="space-y-3">
                  {conflicts.length === 0 ? (
                    <div className="bg-surface border border-line rounded-xl p-8 text-center space-y-2">
                      <Layers className="w-7 h-7 text-leaf mx-auto" strokeWidth={1.75} />
                      <div className="font-bold text-ink">
                        {tr('No Unresolved Sync Conflicts', 'কোনো অনিষ্পন্ন দ্বন্দ্ব নেই')}
                      </div>
                      <p className="text-ink-3 max-w-md mx-auto">
                        {tr(
                          'If a record is modified both locally offline and on the server, it appears here for manual resolution.',
                          'একই তথ্য অফলাইনে এবং সার্ভারে আলাদাভাবে পরিবর্তন হলে এখানে সমাধানের জন্য দেখা যাবে।'
                        )}
                      </p>
                    </div>
                  ) : (
                    conflicts.map((c) => {
                      const localPrice = c.localData.unitPrice ?? c.localData.unit_price ?? '';
                      const serverPrice = c.serverData.unit_price ?? c.serverData.unitPrice ?? '';
                      const localQty =
                        c.localData.quantityAvailable ?? c.localData.quantity_available ?? '';
                      const serverQty =
                        c.serverData.quantity_available ?? c.serverData.quantityAvailable ?? '';

                      return (
                        <div
                          key={c.id}
                          className="bg-surface border border-chili/35 rounded-xl p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <AlertTriangle className="w-4 h-4 text-chili" />
                              <span className="font-bold text-ink text-sm">
                                {c.entityLabel}
                              </span>
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sunken text-ink-2">
                                {c.entityType} #{c.entityId}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-ink-3">
                              {new Date(c.detectedAt).toLocaleString()}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="p-3 rounded-xl bg-grain-soft border border-grain/35 space-y-1">
                              <div className="font-bold text-grain">
                                {tr('Local Offline Change', 'লোকাল অফলাইন পরিবর্তন')}
                              </div>
                              <div className="font-mono text-[11px] text-ink-2">
                                Price: {String(localPrice)} | Qty: {String(localQty)}
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-river-soft border border-river/35 space-y-1">
                              <div className="font-bold text-river">
                                {tr('Server Version', 'সার্ভার সংস্করণ')}
                              </div>
                              <div className="font-mono text-[11px] text-ink-2">
                                Price: {String(serverPrice)} | Qty: {String(serverQty)}
                              </div>
                            </div>
                          </div>

                          {/* Optional custom merge values */}
                          <div className="grid grid-cols-2 gap-3 pt-1">
                            <div>
                              <label className="block text-[11px] font-semibold text-ink-2 mb-1">
                                {tr('Merged Price (Optional)', 'মার্জ মূল্য')}
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                value={mergePrice[c.id!] ?? String(localPrice)}
                                onChange={(e) =>
                                  setMergePrice((prev) => ({ ...prev, [c.id!]: e.target.value }))
                                }
                                className="agri-input h-8 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-ink-2 mb-1">
                                {tr('Merged Stock Qty (Optional)', 'মার্জ পরিমাণ')}
                              </label>
                              <input
                                type="number"
                                step="1"
                                value={mergeQty[c.id!] ?? String(localQty)}
                                onChange={(e) =>
                                  setMergeQty((prev) => ({ ...prev, [c.id!]: e.target.value }))
                                }
                                className="agri-input h-8 text-xs font-mono"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-line">
                            <button
                              type="button"
                              disabled={resolvingId === c.id}
                              onClick={() => handleResolve(c, 'server')}
                              className="px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-sunken text-ink-2 font-semibold transition"
                            >
                              {tr('Use Server Version', 'সার্ভার গ্রহণ করুন')}
                            </button>
                            <button
                              type="button"
                              disabled={resolvingId === c.id}
                              onClick={() => handleResolve(c, 'local')}
                              className="px-3 py-1.5 rounded-lg bg-grain hover:bg-grain text-on-leaf font-semibold transition inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{tr('Keep Local Edit', 'লোকাল রাখুন')}</span>
                            </button>
                            <button
                              type="button"
                              disabled={resolvingId === c.id}
                              onClick={() => handleResolve(c, 'merge')}
                              className="px-3 py-1.5 rounded-lg bg-leaf hover:bg-leaf text-on-leaf font-semibold transition inline-flex items-center gap-1"
                            >
                              <GitMerge className="w-3.5 h-3.5" />
                              <span>{tr('Apply Merge', 'মার্জ করুন')}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
});

export default OfflineSyncBar;
