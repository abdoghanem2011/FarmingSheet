import { Banknote, Clock, Hash, ListOrdered } from 'lucide-react';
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
  unpaidOnly: boolean;
  onToggleUnpaidOnly: () => void;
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
  unpaidOnly,
  onToggleUnpaidOnly,
  totals,
  t,
}: FilterBarProps) {
  const unpaidCount = totals.workerCount - totals.paidCount;

  return (
    <div className="border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-3xl space-y-2 px-3 py-2.5">
        {/* Sort / Mode Toggle Row */}
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onChangeSortMode('phoneId')}
            className={`flex h-9 items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-bold transition sm:text-xs ${
              sortMode === 'phoneId'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Hash className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.sortById}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSortMode('inserted')}
            className={`flex h-9 items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-bold transition sm:text-xs ${
              sortMode === 'inserted'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ListOrdered className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.sortByInserted}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSortMode('waiting')}
            className={`flex h-9 items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-bold transition sm:text-xs ${
              sortMode === 'waiting'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.sortByWaiting}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSortMode('payout')}
            className={`flex h-9 items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-bold transition sm:text-xs ${
              sortMode === 'payout'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Banknote className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.payoutMode}</span>
          </button>
        </div>

        {/* Payout Summary Breakdown & Unpaid Filter when in payout mode */}
        {sortMode === 'payout' && totalWorkers > 0 && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center tabular-nums">
                <div className="text-[11px] font-bold text-emerald-700">
                  {t.paidAmountLabel} ({totals.paidCount}/{totals.workerCount})
                </div>
                <div className="text-base font-black text-emerald-900">
                  {totals.paidAmount} <span className="text-xs font-bold">{t.currency}</span>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center tabular-nums">
                <div className="text-[11px] font-bold text-amber-800">
                  {t.unpaidAmountLabel} ({unpaidCount})
                </div>
                <div className="text-base font-black text-amber-900">
                  {totals.remainingAmount} <span className="text-xs font-bold">{t.currency}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleUnpaidOnly}
              className={`flex h-9 w-full items-center justify-center gap-2 rounded-xl border text-xs font-extrabold transition active:scale-[0.99] ${
                unpaidOnly
                  ? 'border-amber-600 bg-amber-500 text-white shadow-sm'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>{t.unpaidOnly}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                  unpaidOnly ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {unpaidCount}
              </span>
            </button>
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
