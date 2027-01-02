import { Check, CheckCircle2, Clock, Pause, StickyNote } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { Language, SortMode, WorkerRecord } from '../types/models';
import {
  formatHours,
  formatMinutesLocalized,
  getElapsedMinutes,
  getPhoneIdPrefixGroup,
  getPrefixAccentClasses,
  getWorkerAmountRounded,
  getWorkerHours,
  getWorkerTotalMinutes,
  splitPhoneIdDisplay,
} from '../utils/calculations';

interface WorkerCardProps {
  worker: WorkerRecord;
  hourlyRate: number;
  currentRound: number;
  sortMode: SortMode;
  now: number;
  lang: Language;
  t: Translations;
  onOpen: (workerId: string) => void;
  onTogglePaid: (workerId: string) => void;
}

export function WorkerCard({
  worker,
  hourlyRate,
  currentRound,
  sortMode,
  now,
  lang,
  t,
  onOpen,
  onTogglePaid,
}: WorkerCardProps) {
  const totalMins = getWorkerTotalMinutes(worker);
  const hours = getWorkerHours(totalMins);
  const amount = getWorkerAmountRounded(totalMins, hourlyRate);
  const elapsed = getElapsedMinutes(worker, now);
  const isLoggedThisRound = worker.lastLoggedRound >= currentRound && sortMode !== 'payout';
  const group = getPhoneIdPrefixGroup(worker.phoneId);
  const accent = getPrefixAccentClasses(group);
  const { prefix, suffix } = splitPhoneIdDisplay(worker.phoneId);

  let timerClass = 'bg-slate-100 text-slate-600';
  if (worker.isFinished) {
    timerClass = 'bg-slate-200 text-slate-700';
  } else if (isLoggedThisRound) {
    if (elapsed >= 100) {
      timerClass = 'bg-red-100 text-red-700 ring-1 ring-red-300';
    } else if (elapsed >= 80) {
      timerClass = 'bg-amber-100 text-amber-800 ring-1 ring-amber-300';
    } else {
      timerClass = 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300';
    }
  } else if (elapsed >= 100) {
    timerClass = 'bg-red-100 text-red-700 ring-1 ring-red-200';
  } else if (elapsed >= 80) {
    timerClass = 'bg-amber-100 text-amber-800 ring-1 ring-amber-200';
  } else if (elapsed >= 45) {
    timerClass = 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200';
  }

  return (
    <div
      className={`relative flex flex-col justify-between rounded-2xl border border-slate-200 border-s-4 ${accent.border} bg-white p-3 shadow-sm transition active:scale-[0.98] ${
        isLoggedThisRound ? 'opacity-85 bg-slate-50/90' : ''
      } ${sortMode === 'payout' && worker.isPaid ? 'border-emerald-300 bg-emerald-50/40' : ''}`}
    >
      <button
        type="button"
        onClick={() => onOpen(worker.id)}
        className="flex flex-1 flex-col text-start focus:outline-none"
      >
        {/* Top Row: Phone ID + Live Timer */}
        <div className="flex w-full items-start justify-between gap-1.5">
          <div
            dir="ltr"
            className="flex items-baseline font-black leading-none tracking-tight tabular-nums text-slate-900"
          >
            {prefix && (
              <span className="text-base font-bold text-slate-400">{prefix}</span>
            )}
            <span className="text-[28px]">{suffix}</span>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${timerClass}`}
            >
              {worker.isFinished ? (
                <>
                  <Pause className="h-3 w-3" />
                  <span>{t.finished}</span>
                </>
              ) : isLoggedThisRound ? (
                <>
                  <CheckCircle2 className="h-3 w-3" />
                  <span>{elapsed === 0 ? t.justNow : formatMinutesLocalized(elapsed, lang)}</span>
                </>
              ) : (
                <>
                  <Clock className="h-3 w-3" />
                  <span>{elapsed === 0 ? t.justNow : formatMinutesLocalized(elapsed, lang)}</span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Worker Name */}
        <div className="mt-2 flex w-full items-center gap-1.5">
          <span className="truncate text-base font-extrabold text-slate-800">
            {worker.name}
          </span>
          {worker.notes.trim().length > 0 && (
            <StickyNote
              className="h-3.5 w-3.5 shrink-0 text-amber-500"
              aria-label={t.hasNotes}
            />
          )}
        </div>

        {/* Bottom Stats */}
        <div className="mt-2.5 flex w-full items-end justify-between border-t border-slate-100 pt-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 tabular-nums">
            <span className="font-bold text-slate-800">
              {formatHours(hours)}
              {t.hoursUnit}
            </span>
            <span>·</span>
            <span>{worker.sessions.length}×</span>
          </div>

          <div className="text-sm font-black text-emerald-700 tabular-nums">
            {amount} <span className="text-[11px] font-bold">{t.currency}</span>
          </div>
        </div>
      </button>

      {/* Payout Mode Checkbox Button */}
      {sortMode === 'payout' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePaid(worker.id);
          }}
          className={`mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-extrabold transition active:scale-95 ${
            worker.isPaid
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Check className={`h-4 w-4 ${worker.isPaid ? 'opacity-100' : 'opacity-40'}`} />
          <span>{worker.isPaid ? t.paid : t.unpaid}</span>
        </button>
      )}
    </div>
  );
}
