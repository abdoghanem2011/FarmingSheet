import { CheckCheck, ChevronDown, Languages, RotateCw, Share, Users } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { Language, Sheet } from '../types/models';
import { formatHours, type SheetTotals } from '../utils/calculations';

interface TopHeaderProps {
  sheet: Sheet;
  totals: SheetTotals;
  activeWorkersCount: number;
  lang: Language;
  t: Translations;
  onToggleLanguage: () => void;
  onOpenSheets: () => void;
  onOpenExport: () => void;
  onNextRound: () => void;
  onRequestFinishAll: () => void;
}

export function TopHeader({
  sheet,
  totals,
  activeWorkersCount,
  lang,
  t,
  onToggleLanguage,
  onOpenSheets,
  onOpenExport,
  onNextRound,
  onRequestFinishAll,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-emerald-700 text-white shadow-md safe-top">
      {/* Row 1: Sheet Selector & Actions */}
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2.5">
        <button
          type="button"
          onClick={onOpenSheets}
          className="flex min-w-0 items-center gap-1.5 rounded-xl bg-emerald-800/70 px-3 py-2 text-start transition active:scale-[0.98] hover:bg-emerald-800"
        >
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold leading-tight">{sheet.title}</div>
            <div className="text-[11px] font-medium text-emerald-100/90 tabular-nums leading-tight">
              {sheet.date} · {sheet.hourlyRate} {t.currency}/{t.hoursUnit}
            </div>
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 text-emerald-200" />
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="flex h-10 items-center gap-1 rounded-xl bg-emerald-800/70 px-2.5 text-xs font-bold text-white transition active:scale-95 hover:bg-emerald-800"
            aria-label="Toggle language"
          >
            <Languages className="h-4 w-4" />
            <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-emerald-800 shadow-sm transition active:scale-95 hover:bg-emerald-50"
          >
            <Share className="h-4 w-4" />
            <span>{t.exportBtn}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Live Summary Bar */}
      <div className="border-t border-emerald-600/80 bg-emerald-800/50">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2">
          <div className="flex items-center gap-3.5 sm:gap-5">
            <div>
              <div className="text-[10px] font-semibold text-emerald-100/85">{t.totalHours}</div>
              <div className="text-base font-extrabold leading-tight tabular-nums">
                {formatHours(totals.totalHours)}
                <span className="ms-0.5 text-xs font-semibold text-emerald-200">
                  {t.hoursUnit}
                </span>
              </div>
            </div>

            <div className="h-7 w-px bg-emerald-600/80" />

            <div>
              <div className="text-[10px] font-semibold text-emerald-100/85">{t.totalAmount}</div>
              <div className="text-base font-extrabold leading-tight tabular-nums">
                {totals.totalAmount}
                <span className="ms-1 text-xs font-semibold text-emerald-200">{t.currency}</span>
              </div>
            </div>

            <div className="hidden h-7 w-px bg-emerald-600/80 sm:block" />

            <div className="hidden sm:block">
              <div className="text-[10px] font-semibold text-emerald-100/85">{t.workers}</div>
              <div className="flex items-center gap-1 text-base font-extrabold leading-tight tabular-nums">
                <Users className="h-3.5 w-3.5 text-emerald-200" />
                {totals.workerCount}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {totals.workerCount > 0 &&
              (activeWorkersCount > 0 ? (
                <button
                  type="button"
                  onClick={onRequestFinishAll}
                  className="flex h-9 items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-900/70 px-2.5 text-[11px] font-extrabold text-emerald-50 transition active:scale-95 hover:bg-emerald-900"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>{t.finishAllBtn}</span>
                </button>
              ) : (
                <span className="inline-flex h-9 items-center gap-1 rounded-full bg-emerald-500/30 px-2.5 text-[11px] font-extrabold text-emerald-100">
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>{t.allFinishedBadge}</span>
                </span>
              ))}

            <button
              type="button"
              onClick={onNextRound}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-amber-400 px-3 text-xs font-extrabold text-slate-900 shadow-sm transition active:scale-95 hover:bg-amber-300"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span className="tabular-nums">
                {t.round} {sheet.currentRound}
              </span>
            </button>
          </div>
        </div>

        {totals.paidCount > 0 && (
          <div className="mx-auto max-w-3xl border-t border-emerald-700/60 px-3 py-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
              <span className="text-emerald-200">
                {t.paidAmountLabel}: {totals.paidAmount} {t.currency} ({totals.paidCount}/{totals.workerCount})
              </span>
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-amber-200">
                {t.unpaidAmountLabel}: {totals.remainingAmount} {t.currency}
              </span>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
