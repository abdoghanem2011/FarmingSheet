import { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Pause, Plus, Smartphone } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { Language, SortMode, WorkerRecord } from '../types/models';
import {
  comparePrefixGroups,
  getElapsedMinutes,
  getPhoneIdPrefixGroup,
  getPrefixAccentClasses,
  sortWorkersByPhoneId,
} from '../utils/calculations';
import { WorkerCard } from './WorkerCard';

interface WorkerGridProps {
  workers: WorkerRecord[];
  totalSheetWorkers: number;
  hourlyRate: number;
  currentRound: number;
  sortMode: SortMode;
  selectedGroup: string;
  unpaidOnly?: boolean;
  now: number;
  lang: Language;
  t: Translations;
  onOpenWorker: (workerId: string) => void;
  onTogglePaid: (workerId: string) => void;
  onOpenAddWorker: () => void;
  onResetFilter: () => void;
}

export function WorkerGrid({
  workers,
  totalSheetWorkers,
  hourlyRate,
  currentRound,
  sortMode,
  selectedGroup,
  unpaidOnly = false,
  now,
  lang,
  t,
  onOpenWorker,
  onTogglePaid,
  onOpenAddWorker,
  onResetFilter,
}: WorkerGridProps) {
  const [loggedExpanded, setLoggedExpanded] = useState(true);
  const [finishedExpanded, setFinishedExpanded] = useState(false);

  const { activeWorkers, loggedWorkers, finishedWorkers } = useMemo(() => {
    if (sortMode === 'payout') {
      return {
        activeWorkers: sortWorkersByPhoneId(workers),
        loggedWorkers: [] as WorkerRecord[],
        finishedWorkers: [] as WorkerRecord[],
      };
    }
    const active: WorkerRecord[] = [];
    const logged: WorkerRecord[] = [];
    const finished: WorkerRecord[] = [];
    for (const w of workers) {
      if (w.isFinished) {
        finished.push(w);
      } else if (w.lastLoggedRound >= currentRound) {
        logged.push(w);
      } else {
        active.push(w);
      }
    }

    if (sortMode === 'inserted') {
      return {
        activeWorkers: active,
        loggedWorkers: logged,
        finishedWorkers: finished,
      };
    }

    if (sortMode === 'waiting') {
      active.sort((a, b) => getElapsedMinutes(b, now) - getElapsedMinutes(a, now));
      return {
        activeWorkers: active,
        loggedWorkers: sortWorkersByPhoneId(logged),
        finishedWorkers: sortWorkersByPhoneId(finished),
      };
    }

    return {
      activeWorkers: sortWorkersByPhoneId(active),
      loggedWorkers: sortWorkersByPhoneId(logged),
      finishedWorkers: sortWorkersByPhoneId(finished),
    };
  }, [workers, sortMode, currentRound, now]);

  const groupedActive = useMemo(() => {
    if (sortMode !== 'phoneId' || selectedGroup !== 'all') {
      return null;
    }
    const map = new Map<string, WorkerRecord[]>();
    for (const w of activeWorkers) {
      const g = getPhoneIdPrefixGroup(w.phoneId);
      const list = map.get(g) ?? [];
      list.push(w);
      map.set(g, list);
    }
    return [...map.entries()].sort((a, b) => comparePrefixGroups(a[0], b[0]));
  }, [activeWorkers, sortMode, selectedGroup]);

  if (totalSheetWorkers === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center px-6 py-16 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <Smartphone className="h-8 w-8" />
        </div>
        <h2 className="text-lg font-extrabold text-slate-900">{t.noWorkersTitle}</h2>
        <p className="mt-1.5 text-sm text-slate-600">{t.noWorkersSubtitle}</p>
        <button
          type="button"
          onClick={onOpenAddWorker}
          className="mt-6 flex h-12 items-center gap-2 rounded-2xl bg-emerald-600 px-6 text-sm font-extrabold text-white shadow-md transition active:scale-95 hover:bg-emerald-700"
        >
          <Plus className="h-5 w-5" />
          <span>{t.addWorker}</span>
        </button>
      </div>
    );
  }

  if (workers.length === 0) {
    if (sortMode === 'payout' && unpaidOnly && totalSheetWorkers > 0) {
      return (
        <div className="mx-auto flex max-w-md flex-col items-center justify-center px-6 py-14 text-center">
          <CheckCircle2 className="mb-2 h-10 w-10 text-emerald-600" />
          <p className="text-sm font-extrabold text-emerald-900">{t.allPaidDone}</p>
          <button
            type="button"
            onClick={onResetFilter}
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
          >
            {t.showAll}
          </button>
        </div>
      );
    }

    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center px-6 py-14 text-center">
        <p className="text-sm font-bold text-slate-600">{t.noMatchesInFilter}</p>
        <button
          type="button"
          onClick={onResetFilter}
          className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
        >
          {t.showAll}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-3 pb-28 pt-3">
      {/* Active Section */}
      {sortMode !== 'payout' && activeWorkers.length === 0 && loggedWorkers.length > 0 && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-5 text-center">
          <CheckCircle2 className="mx-auto mb-1.5 h-8 w-8 text-emerald-600" />
          <p className="text-sm font-extrabold text-emerald-900">{t.allLoggedInRound}</p>
        </div>
      )}

      {groupedActive ? (
        <div className="space-y-4">
          {groupedActive.map(([group, list]) => {
            const accent = getPrefixAccentClasses(group);
            return (
              <section key={group} className="space-y-2">
                <div className="flex items-center gap-2 px-0.5">
                  <span
                    dir="ltr"
                    className={`rounded-lg border px-2 py-0.5 text-xs font-black ${accent.badge}`}
                  >
                    {group === 'other' ? t.other : group}
                  </span>
                  <span className="text-xs font-bold text-slate-500 tabular-nums">
                    {list.length}
                  </span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {list.map((w) => (
                    <WorkerCard
                      key={w.id}
                      worker={w}
                      hourlyRate={hourlyRate}
                      currentRound={currentRound}
                      sortMode={sortMode}
                      now={now}
                      lang={lang}
                      t={t}
                      onOpen={onOpenWorker}
                      onTogglePaid={onTogglePaid}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        activeWorkers.length > 0 && (
          <section className="space-y-2">
            {sortMode !== 'payout' && loggedWorkers.length > 0 && (
              <div className="flex items-center gap-2 px-0.5">
                <span className="text-xs font-extrabold text-slate-600">
                  {t.activeSection} ({activeWorkers.length})
                </span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {activeWorkers.map((w) => (
                <WorkerCard
                  key={w.id}
                  worker={w}
                  hourlyRate={hourlyRate}
                  currentRound={currentRound}
                  sortMode={sortMode}
                  now={now}
                  lang={lang}
                  t={t}
                  onOpen={onOpenWorker}
                  onTogglePaid={onTogglePaid}
                />
              ))}
            </div>
          </section>
        )
      )}

      {/* Logged in Current Round Section */}
      {loggedWorkers.length > 0 && (
        <section className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => setLoggedExpanded((prev) => !prev)}
            className="flex w-full items-center gap-2 rounded-xl bg-slate-200/70 px-3 py-2 text-xs font-extrabold text-slate-700"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>
              {t.loggedInRound} {currentRound} ({loggedWorkers.length})
            </span>
            <span className="ms-auto">
              {loggedExpanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>

          {loggedExpanded && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {loggedWorkers.map((w) => (
                <WorkerCard
                  key={w.id}
                  worker={w}
                  hourlyRate={hourlyRate}
                  currentRound={currentRound}
                  sortMode={sortMode}
                  now={now}
                  lang={lang}
                  t={t}
                  onOpen={onOpenWorker}
                  onTogglePaid={onTogglePaid}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Finished Shift Section (separate so reused phone IDs don't clash with active holders) */}
      {finishedWorkers.length > 0 && (() => {
        const showFinished =
          finishedExpanded || (activeWorkers.length === 0 && loggedWorkers.length === 0);
        return (
          <section className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => setFinishedExpanded((prev) => !prev)}
              className="flex w-full items-center gap-2 rounded-xl bg-slate-200/80 px-3 py-2 text-xs font-extrabold text-slate-600"
            >
              <Pause className="h-4 w-4 text-slate-500" />
              <span>
                {t.finishedSection} ({finishedWorkers.length})
              </span>
              <span className="ms-auto">
                {showFinished ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </span>
            </button>

            {showFinished && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 opacity-80">
                {finishedWorkers.map((w) => (
                  <WorkerCard
                    key={w.id}
                    worker={w}
                    hourlyRate={hourlyRate}
                    currentRound={currentRound}
                    sortMode={sortMode}
                    now={now}
                    lang={lang}
                    t={t}
                    onOpen={onOpenWorker}
                    onTogglePaid={onTogglePaid}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })()}
    </div>
  );
}
