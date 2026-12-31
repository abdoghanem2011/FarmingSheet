import { Banknote, Clock, Hash } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { SortMode } from '../types/models';
import { getPrefixAccentClasses, type SheetTotals } from '../utils/calculations';

interface FilterBarProps {
  groups: { key: string; count: number }[];
  totalWorkers: number;
  selectedGroup: string;
  onSelectGroup: (group: string) => void;
  sortMode: SortMode;
  onChangeSortMode: (mode: SortMode) => void;
  totals: SheetTotals;
  t: Translations;
}

export function FilterBar({
  groups,
  totalWorkers,
  selectedGroup,
  onSelectGroup,
  sortMode,
  onChangeSortMode,
  totals,
  t,
}: FilterBarProps) {
  return (
    <div className="border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-3xl space-y-2 px-3 py-2.5">
        {/* Sort / Mode Toggle Row */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onChangeSortMode('phoneId')}
            className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-bold transition ${
              sortMode === 'phoneId'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Hash className="h-3.5 w-3.5" />
            <span>{t.sortById}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSortMode('waiting')}
            className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-bold transition ${
              sortMode === 'waiting'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{t.sortByWaiting}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSortMode('payout')}
            className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-bold transition ${
              sortMode === 'payout'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Banknote className="h-3.5 w-3.5" />
            <span>{t.payoutMode}</span>
          </button>
        </div>

        {/* Payout Summary Banner when in payout mode */}
        {sortMode === 'payout' && totalWorkers > 0 && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 tabular-nums">
            <span>{t.paidSummary(totals.paidCount, totals.workerCount, totals.remainingAmount, t.currency)}</span>
            <span className="text-emerald-700">
              {totals.paidAmount}/{totals.totalAmount} {t.currency}
            </span>
          </div>
        )}

        {/* Prefix Group Filter Pills */}
        {groups.length > 0 && (
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => onSelectGroup('all')}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition active:scale-95 ${
                selectedGroup === 'all'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{t.all}</span>
              <span
                className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                  selectedGroup === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {totalWorkers}
              </span>
            </button>

            {groups.map(({ key, count }) => {
              const isSelected = selectedGroup === key;
              const accent = getPrefixAccentClasses(key);
              const label = key === 'other' ? t.other : key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectGroup(key)}
                  dir="ltr"
                  className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition active:scale-95 ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-600 text-white'
                      : `${accent.badge} hover:opacity-90`
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                      isSelected ? 'bg-white/25 text-white' : 'bg-white/70 text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
