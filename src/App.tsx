import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { ExportModal } from './components/ExportModal';
import { FilterBar } from './components/FilterBar';
import { QuickAddWorkerModal } from './components/QuickAddWorkerModal';
import { SheetsDrawer } from './components/SheetsDrawer';
import { TopHeader } from './components/TopHeader';
import { UndoToast, type ToastMessage } from './components/UndoToast';
import { WorkerDetailSheet } from './components/WorkerDetailSheet';
import { WorkerGrid } from './components/WorkerGrid';
import type { DetectedSession } from './features/ocr/types';
import { useI18n } from './i18n/translations';
import {
  createDefaultSettings,
  createNewSheet,
  deleteRosterName,
  deleteSheet,
  loadAllState,
  saveSettings,
  saveSheet,
  upsertRosterName,
} from './services/storage';
import type {
  AppSettings,
  ExportConfig,
  RosterEntry,
  SessionEntry,
  Sheet,
  SortMode,
  WorkerRecord,
} from './types/models';
import {
  comparePrefixGroups,
  formatMinutesLocalized,
  generateId,
  getPhoneIdPrefixGroup,
  getSessionsForPhoneId,
  getSheetTotals,
} from './utils/calculations';

export function App() {
  const [ready, setReady] = useState(false);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(createDefaultSettings);

  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('phoneId');
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [activeWorkerId, setActiveWorkerId] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [prefillPhoneId, setPrefillPhoneId] = useState('');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isSheetsOpen, setIsSheetsOpen] = useState(false);
  const [isFinishAllConfirmOpen, setIsFinishAllConfirmOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const toastTimerRef = useRef<number | null>(null);

  const { t, dir } = useI18n(settings.language);

  // Sync <html lang dir> for proper RTL/LTR everywhere
  useEffect(() => {
    document.documentElement.lang = settings.language;
    document.documentElement.dir = dir;
  }, [settings.language, dir]);

  // Load IndexedDB state once on mount
  useEffect(() => {
    let cancelled = false;
    loadAllState().then((loaded) => {
      if (cancelled) return;
      setSheets(loaded.sheets);
      setRoster(loaded.roster);
      setSettings(loaded.settings);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Tick every 30s so elapsed waiting badges stay live
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const showToast = useCallback((text: string, onUndo?: () => void) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: generateId('toast'), text, onUndo });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5000);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const activeSheet = useMemo(() => {
    if (sheets.length === 0) return null;
    return sheets.find((s) => s.id === settings.activeSheetId) ?? sheets[0];
  }, [sheets, settings.activeSheetId]);

  const totals = useMemo(
    () => (activeSheet ? getSheetTotals(activeSheet) : null),
    [activeSheet],
  );

  const prefixGroups = useMemo(() => {
    if (!activeSheet) return [];
    const counts = new Map<string, number>();
    for (const w of activeSheet.workers) {
      const g = getPhoneIdPrefixGroup(w.phoneId);
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => comparePrefixGroups(a[0], b[0]))
      .map(([key, count]) => ({ key, count }));
  }, [activeSheet]);

  const filteredWorkers = useMemo(() => {
    if (!activeSheet) return [];
    let list =
      selectedGroup === 'all'
        ? activeSheet.workers
        : activeSheet.workers.filter((w) => getPhoneIdPrefixGroup(w.phoneId) === selectedGroup);
    if (sortMode === 'payout' && unpaidOnly) {
      list = list.filter((w) => !w.isPaid);
    }
    return list;
  }, [activeSheet, selectedGroup, sortMode, unpaidOnly]);

  const activeWorker = useMemo(() => {
    if (!activeSheet || !activeWorkerId) return null;
    return activeSheet.workers.find((w) => w.id === activeWorkerId) ?? null;
  }, [activeSheet, activeWorkerId]);

  const activePhoneSessions = useMemo(() => {
    if (!activeSheet || !activeWorker) return [];
    return getSessionsForPhoneId(activeSheet.workers, activeWorker.phoneId);
  }, [activeSheet, activeWorker]);

  const activeWorkersCount = useMemo(() => {
    if (!activeSheet) return 0;
    return activeSheet.workers.filter((w) => !w.isFinished).length;
  }, [activeSheet]);

  // Reset selected group filter if it becomes empty
  useEffect(() => {
    if (selectedGroup !== 'all' && !prefixGroups.some((g) => g.key === selectedGroup)) {
      setSelectedGroup('all');
    }
  }, [selectedGroup, prefixGroups]);

  const mutateActiveSheet = useCallback(
    (updater: (sheet: Sheet) => Sheet) => {
      setSheets((prev) => {
        const targetId = settings.activeSheetId ?? prev[0]?.id;
        return prev.map((s) => {
          if (s.id !== targetId) return s;
          const updated: Sheet = { ...updater(s), updatedAt: Date.now() };
          void saveSheet(updated);
          return updated;
        });
      });
    },
    [settings.activeSheetId],
  );

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    void saveSettings(next);
  }, []);

  function handleToggleLanguage() {
    const nextLang = settings.language === 'ar' ? 'en' : 'ar';
    updateSettings({
      ...settings,
      language: nextLang,
      lastExportConfig: {
        ...settings.lastExportConfig,
        language: nextLang,
      },
    });
  }

  function handleAddWorker(params: {
    phoneId: string;
    name: string;
    notes: string;
    finishExistingWorkerId?: string;
  }) {
    if (!activeSheet) return;
    const timestamp = Date.now();
    const prevHolder = params.finishExistingWorkerId
      ? activeSheet.workers.find((w) => w.id === params.finishExistingWorkerId)
      : undefined;

    const newWorker: WorkerRecord = {
      id: generateId('wrk'),
      phoneId: params.phoneId,
      name: params.name,
      sessions: [],
      notes: params.notes,
      startedAt: timestamp,
      lastCheckedAt: timestamp,
      pausedAt: null,
      isFinished: false,
      lastLoggedRound: 0,
      isPaid: false,
    };

    mutateActiveSheet((s) => ({
      ...s,
      workers: [
        ...s.workers.map((w) =>
          w.id === params.finishExistingWorkerId
            ? { ...w, isFinished: true, pausedAt: timestamp }
            : w,
        ),
        newWorker,
      ],
    }));

    void upsertRosterName(params.name).then(setRoster);
    if (prevHolder) {
      showToast(t.handOverToast(params.phoneId, prevHolder.name, params.name));
    } else {
      showToast(t.workerAddedToast(params.phoneId, params.name));
    }
  }

  function handleHandOverPhone(worker: WorkerRecord) {
    const timestamp = Date.now();
    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) =>
        w.id === worker.id ? { ...w, isFinished: true, pausedAt: timestamp } : w,
      ),
    }));
    setNow(timestamp);
    setActiveWorkerId(null);
    setPrefillPhoneId(worker.phoneId);
    setIsAddOpen(true);
  }

  function handleAddSession(workerId: string, minutes: number) {
    if (!activeSheet) return;
    const worker = activeSheet.workers.find((w) => w.id === workerId);
    if (!worker) return;

    const timestamp = Date.now();
    const prevLastChecked = worker.lastCheckedAt;
    const prevLastLoggedRound = worker.lastLoggedRound;
    const entry: SessionEntry = {
      id: generateId('sess'),
      minutes,
      recordedAt: timestamp,
      round: activeSheet.currentRound,
      source: 'manual',
    };

    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) =>
        w.id === workerId
          ? {
              ...w,
              sessions: [...w.sessions, entry],
              lastCheckedAt: timestamp,
              lastLoggedRound: s.currentRound,
            }
          : w,
      ),
    }));

    setNow(timestamp);
    showToast(
      t.sessionAddedToast(worker.phoneId, worker.name, formatMinutesLocalized(minutes, settings.language)),
      () => {
        mutateActiveSheet((s) => ({
          ...s,
          workers: s.workers.map((w) =>
            w.id === workerId
              ? {
                  ...w,
                  sessions: w.sessions.filter((sess) => sess.id !== entry.id),
                  lastCheckedAt: prevLastChecked,
                  lastLoggedRound: prevLastLoggedRound,
                }
              : w,
          ),
        }));
      },
    );
  }

  function handleAddSessionsBatch(workerId: string, detected: DetectedSession[]) {
    if (!activeSheet || detected.length === 0) return;
    const worker = activeSheet.workers.find((w) => w.id === workerId);
    if (!worker) return;

    const timestamp = Date.now();
    const prevLastChecked = worker.lastCheckedAt;
    const prevLastLoggedRound = worker.lastLoggedRound;
    const newEntries: SessionEntry[] = detected.map((d, idx) => ({
      id: generateId('sess'),
      minutes: d.minutes,
      recordedAt: timestamp + idx,
      round: activeSheet.currentRound,
      source: 'ocr',
      appTimestampLabel: d.appTimestampLabel,
    }));
    const addedIds = new Set(newEntries.map((e) => e.id));
    const totalAddedMins = newEntries.reduce((acc, e) => acc + e.minutes, 0);

    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) =>
        w.id === workerId
          ? {
              ...w,
              sessions: [...w.sessions, ...newEntries],
              lastCheckedAt: timestamp,
              lastLoggedRound: s.currentRound,
            }
          : w,
      ),
    }));

    setNow(timestamp);
    showToast(
      t.sessionsBatchAddedToast(
        worker.phoneId,
        worker.name,
        newEntries.length,
        formatMinutesLocalized(totalAddedMins, settings.language),
      ),
      () => {
        mutateActiveSheet((s) => ({
          ...s,
          workers: s.workers.map((w) =>
            w.id === workerId
              ? {
                  ...w,
                  sessions: w.sessions.filter((sess) => !addedIds.has(sess.id)),
                  lastCheckedAt: prevLastChecked,
                  lastLoggedRound: prevLastLoggedRound,
                }
              : w,
          ),
        }));
      },
    );
  }

  function handleUpdateSession(workerId: string, sessionId: string, minutes: number) {
    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) =>
        w.id === workerId
          ? {
              ...w,
              sessions: w.sessions.map((sess) =>
                sess.id === sessionId ? { ...sess, minutes } : sess,
              ),
            }
          : w,
      ),
    }));
  }

  function handleDeleteSession(workerId: string, session: SessionEntry) {
    if (!activeSheet) return;
    const worker = activeSheet.workers.find((w) => w.id === workerId);
    if (!worker) return;

    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) =>
        w.id === workerId
          ? {
              ...w,
              sessions: w.sessions.filter((sess) => sess.id !== session.id),
            }
          : w,
      ),
    }));

    showToast(
      t.sessionDeletedToast(
        worker.phoneId,
        formatMinutesLocalized(session.minutes, settings.language),
      ),
      () => {
        mutateActiveSheet((s) => ({
          ...s,
          workers: s.workers.map((w) =>
            w.id === workerId
              ? {
                  ...w,
                  sessions: [...w.sessions, session].sort((a, b) => a.recordedAt - b.recordedAt),
                }
              : w,
          ),
        }));
      },
    );
  }

  function handleUpdateNotes(workerId: string, notes: string) {
    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) => (w.id === workerId ? { ...w, notes } : w)),
    }));
  }

  function handleUpdateWorkerInfo(workerId: string, phoneId: string, name: string): string | null {
    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) => (w.id === workerId ? { ...w, phoneId, name } : w)),
    }));
    void upsertRosterName(name).then(setRoster);
    return null;
  }

  function handleToggleFinished(workerId: string) {
    const timestamp = Date.now();
    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) => {
        if (w.id !== workerId) return w;
        if (w.isFinished) {
          return { ...w, isFinished: false, pausedAt: null, lastCheckedAt: timestamp };
        }
        return { ...w, isFinished: true, pausedAt: timestamp };
      }),
    }));
    setNow(timestamp);
  }

  function handleResetTimer(workerId: string) {
    const timestamp = Date.now();
    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) =>
        w.id === workerId ? { ...w, lastCheckedAt: timestamp } : w,
      ),
    }));
    setNow(timestamp);
    showToast(t.resetTimerDone);
  }

  function handleTogglePaid(workerId: string) {
    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) => (w.id === workerId ? { ...w, isPaid: !w.isPaid } : w)),
    }));
  }

  function handleDeleteWorker(workerId: string) {
    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.filter((w) => w.id !== workerId),
    }));
    setActiveWorkerId(null);
  }

  function handleNextRound() {
    if (!activeSheet) return;
    const nextRound = activeSheet.currentRound + 1;
    mutateActiveSheet((s) => ({ ...s, currentRound: nextRound }));
    showToast(t.nextRoundToast(nextRound));
  }

  function handleFinishAllWorkers() {
    if (!activeSheet) return;
    const activeToFinish = activeSheet.workers.filter((w) => !w.isFinished);
    if (activeToFinish.length === 0) {
      setIsFinishAllConfirmOpen(false);
      return;
    }
    const snapshot = new Map(
      activeToFinish.map((w) => [w.id, { isFinished: w.isFinished, pausedAt: w.pausedAt }]),
    );
    const timestamp = Date.now();

    mutateActiveSheet((s) => ({
      ...s,
      workers: s.workers.map((w) =>
        w.isFinished ? w : { ...w, isFinished: true, pausedAt: timestamp },
      ),
    }));
    setNow(timestamp);
    setIsFinishAllConfirmOpen(false);

    showToast(t.finishAllToast(activeToFinish.length), () => {
      mutateActiveSheet((s) => ({
        ...s,
        workers: s.workers.map((w) => {
          const prev = snapshot.get(w.id);
          return prev ? { ...w, isFinished: prev.isFinished, pausedAt: prev.pausedAt } : w;
        }),
      }));
    });
  }

  function handleCreateSheet(params: { title: string; date: string; hourlyRate: number }) {
    const newSheet = createNewSheet(params);
    setSheets((prev) => [newSheet, ...prev]);
    void saveSheet(newSheet);
    updateSettings({
      ...settings,
      defaultHourlyRate: params.hourlyRate,
      activeSheetId: newSheet.id,
    });
    setSelectedGroup('all');
  }

  function handleUpdateSheetMeta(
    sheetId: string,
    params: { title: string; date: string; hourlyRate: number },
  ) {
    setSheets((prev) =>
      prev.map((s) => {
        if (s.id !== sheetId) return s;
        const updated = { ...s, ...params, updatedAt: Date.now() };
        void saveSheet(updated);
        return updated;
      }),
    );
    updateSettings({
      ...settings,
      defaultHourlyRate: params.hourlyRate,
    });
  }

  function handleDeleteSheet(sheetId: string) {
    if (sheets.length <= 1) {
      showToast(t.cannotDeleteLastSheet);
      return;
    }
    const remaining = sheets.filter((s) => s.id !== sheetId);
    setSheets(remaining);
    void deleteSheet(sheetId);
    if (settings.activeSheetId === sheetId) {
      updateSettings({
        ...settings,
        activeSheetId: remaining[0].id,
      });
    }
  }

  function handleImportSheet(imported: Sheet) {
    setSheets((prev) => [imported, ...prev]);
    void saveSheet(imported);
    updateSettings({
      ...settings,
      activeSheetId: imported.id,
    });
    setSelectedGroup('all');
  }

  function handleChangeExportConfig(nextConfig: ExportConfig) {
    updateSettings({
      ...settings,
      lastExportConfig: nextConfig,
    });
  }

  if (!ready || !activeSheet || !totals) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <TopHeader
        sheet={activeSheet}
        totals={totals}
        activeWorkersCount={activeWorkersCount}
        lang={settings.language}
        t={t}
        onToggleLanguage={handleToggleLanguage}
        onOpenSheets={() => setIsSheetsOpen(true)}
        onOpenExport={() => setIsExportOpen(true)}
        onNextRound={handleNextRound}
        onRequestFinishAll={() => setIsFinishAllConfirmOpen(true)}
      />

      <FilterBar
        groups={prefixGroups}
        totalWorkers={activeSheet.workers.length}
        selectedGroup={selectedGroup}
        onSelectGroup={setSelectedGroup}
        sortMode={sortMode}
        onChangeSortMode={(mode) => {
          setSortMode(mode);
          if (mode !== 'payout') setUnpaidOnly(false);
        }}
        unpaidOnly={unpaidOnly}
        onToggleUnpaidOnly={() => setUnpaidOnly((prev) => !prev)}
        totals={totals}
        t={t}
      />

      <main>
        <WorkerGrid
          workers={filteredWorkers}
          totalSheetWorkers={activeSheet.workers.length}
          hourlyRate={activeSheet.hourlyRate}
          currentRound={activeSheet.currentRound}
          sortMode={sortMode}
          selectedGroup={selectedGroup}
          unpaidOnly={unpaidOnly}
          now={now}
          lang={settings.language}
          t={t}
          onOpenWorker={(id) => setActiveWorkerId(id)}
          onTogglePaid={handleTogglePaid}
          onOpenAddWorker={() => setIsAddOpen(true)}
          onResetFilter={() => {
            setSelectedGroup('all');
            setUnpaidOnly(false);
          }}
        />
      </main>

      {/* Floating Add Worker Button */}
      {activeSheet.workers.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4 safe-bottom">
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="pointer-events-auto flex h-14 items-center gap-2 rounded-full bg-emerald-600 px-6 text-sm font-extrabold text-white shadow-xl shadow-emerald-900/25 transition active:scale-95 hover:bg-emerald-700"
          >
            <Plus className="h-5 w-5" />
            <span>{t.addWorker}</span>
          </button>
        </div>
      )}

      <QuickAddWorkerModal
        isOpen={isAddOpen}
        initialPhoneId={prefillPhoneId}
        existingWorkers={activeSheet.workers}
        roster={roster}
        t={t}
        onClose={() => {
          setIsAddOpen(false);
          setPrefillPhoneId('');
        }}
        onAddWorker={handleAddWorker}
      />

      <WorkerDetailSheet
        sheet={activeSheet}
        worker={activeWorker}
        existingWorkers={activeSheet.workers}
        allPhoneSessions={activePhoneSessions}
        now={now}
        lang={settings.language}
        t={t}
        onClose={() => setActiveWorkerId(null)}
        onAddSession={handleAddSession}
        onAddSessionsBatch={handleAddSessionsBatch}
        onUpdateSession={handleUpdateSession}
        onDeleteSession={handleDeleteSession}
        onUpdateNotes={handleUpdateNotes}
        onUpdateWorkerInfo={handleUpdateWorkerInfo}
        onToggleFinished={handleToggleFinished}
        onHandOverPhone={handleHandOverPhone}
        onResetTimer={handleResetTimer}
        onDeleteWorker={handleDeleteWorker}
      />

      <ExportModal
        isOpen={isExportOpen}
        sheet={activeSheet}
        config={settings.lastExportConfig}
        t={t}
        onChangeConfig={handleChangeExportConfig}
        onClose={() => setIsExportOpen(false)}
      />

      <SheetsDrawer
        isOpen={isSheetsOpen}
        sheets={sheets}
        activeSheet={activeSheet}
        roster={roster}
        t={t}
        onClose={() => setIsSheetsOpen(false)}
        onSelectSheet={(id) => {
          updateSettings({ ...settings, activeSheetId: id });
          setSelectedGroup('all');
        }}
        onCreateSheet={handleCreateSheet}
        onUpdateSheetMeta={handleUpdateSheetMeta}
        onDeleteSheet={handleDeleteSheet}
        onImportSheet={handleImportSheet}
        onDeleteRosterName={(name) => {
          void deleteRosterName(name).then(setRoster);
        }}
        onNotify={(msg) => showToast(msg)}
      />

      <UndoToast toast={toast} t={t} onDismiss={dismissToast} />

      {isFinishAllConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
          onClick={() => setIsFinishAllConfirmOpen(false)}
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h2 className="text-base font-extrabold text-slate-900">{t.finishAllTitle}</h2>
              <p className="text-sm font-medium text-slate-600">
                {t.finishAllBody(activeWorkersCount)}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsFinishAllConfirmOpen(false)}
                className="h-11 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleFinishAllWorkers}
                className="h-11 rounded-xl bg-emerald-600 text-sm font-extrabold text-white transition active:scale-95 hover:bg-emerald-700"
              >
                {t.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
