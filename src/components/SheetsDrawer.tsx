import { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  FilePlus2,
  Pencil,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { isOcrEngineWarmed, warmUpOcrEngine } from '../features/ocr/tesseractEngine';
import type { Translations } from '../i18n/translations';
import type { RosterEntry, Sheet } from '../types/models';
import { formatHours, getSheetTotals, getTodayIsoDate } from '../utils/calculations';
import { parseSheetBackup, serializeSheetBackup } from '../services/storage';
import { sanitizeFilename, shareOrDownloadBlob } from '../services/share';

interface SheetsDrawerProps {
  isOpen: boolean;
  sheets: Sheet[];
  activeSheet: Sheet;
  roster: RosterEntry[];
  t: Translations;
  onClose: () => void;
  onSelectSheet: (sheetId: string) => void;
  onCreateSheet: (params: { title: string; date: string; hourlyRate: number }) => void;
  onUpdateSheetMeta: (sheetId: string, params: { title: string; date: string; hourlyRate: number }) => void;
  onDeleteSheet: (sheetId: string) => void;
  onImportSheet: (sheet: Sheet) => void;
  onDeleteRosterName: (name: string) => void;
  onNotify: (msg: string) => void;
}

export function SheetsDrawer({
  isOpen,
  sheets,
  activeSheet,
  roster,
  t,
  onClose,
  onSelectSheet,
  onCreateSheet,
  onUpdateSheetMeta,
  onDeleteSheet,
  onImportSheet,
  onDeleteRosterName,
  onNotify,
}: SheetsDrawerProps) {
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [rate, setRate] = useState(String(activeSheet.hourlyRate));
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [ocrReady, setOcrReady] = useState(() => isOcrEngineWarmed());
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  function openCreate() {
    const today = getTodayIsoDate();
    setTitle(t.defaultSheetTitle(today));
    setDate(today);
    setRate(String(activeSheet.hourlyRate));
    setMode('create');
  }

  function openEdit() {
    setTitle(activeSheet.title);
    setDate(activeSheet.date);
    setRate(String(activeSheet.hourlyRate));
    setMode('edit');
  }

  function handleSubmitForm() {
    const parsedRate = Number(rate);
    const validRate = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 30;
    const validTitle = title.trim() || t.defaultSheetTitle(date || getTodayIsoDate());
    const validDate = date || getTodayIsoDate();

    if (mode === 'create') {
      onCreateSheet({ title: validTitle, date: validDate, hourlyRate: validRate });
      setMode('list');
      onClose();
    } else if (mode === 'edit') {
      onUpdateSheetMeta(activeSheet.id, {
        title: validTitle,
        date: validDate,
        hourlyRate: validRate,
      });
      setMode('list');
    }
  }

  async function handleExportJson() {
    const json = serializeSheetBackup(activeSheet);
    const blob = new Blob([json], { type: 'application/json' });
    const filename = `${sanitizeFilename(activeSheet.title || activeSheet.date)}.json`;
    await shareOrDownloadBlob(blob, filename, activeSheet.title);
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseSheetBackup(text);
      onImportSheet(imported);
      onNotify(t.importSuccess);
      onClose();
    } catch {
      onNotify(t.importFailed);
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={() => {
        setMode('list');
        onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
          <h2 className="text-base font-extrabold text-slate-900">
            {mode === 'create'
              ? t.newSheet
              : mode === 'edit'
                ? t.editCurrentSheet
                : t.sheetsTitle}
          </h2>
          <button
            type="button"
            onClick={() => {
              setMode('list');
              onClose();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 overflow-y-auto px-4 py-4">
          {mode === 'create' || mode === 'edit' ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-extrabold text-slate-700">
                  {t.sheetTitleLabel}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.sheetTitlePlaceholder}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-extrabold text-slate-700">
                    {t.sheetDateLabel}
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-extrabold text-slate-700">
                    {t.hourlyRateLabel} ({t.currency})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="h-11 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleSubmitForm}
                  className="h-11 rounded-xl bg-emerald-600 text-sm font-extrabold text-white"
                >
                  {mode === 'create' ? t.createSheet : t.saveChanges}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Quick Action Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={openCreate}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-extrabold text-white transition active:scale-95"
                >
                  <FilePlus2 className="h-4 w-4" />
                  <span>{t.newSheet}</span>
                </button>
                <button
                  type="button"
                  onClick={openEdit}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-800 transition active:scale-95"
                >
                  <Pencil className="h-4 w-4" />
                  <span>{t.editCurrentSheet}</span>
                </button>
              </div>

              {/* Saved Sheets List */}
              <div className="space-y-2">
                {sheets.map((s) => {
                  const totals = getSheetTotals(s);
                  const isActive = s.id === activeSheet.id;
                  const isConfirming = confirmDeleteId === s.id;
                  return (
                    <div
                      key={s.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl border p-3 ${
                        isActive
                          ? 'border-emerald-500 bg-emerald-50/70'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSheet(s.id);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-start"
                      >
                        <div className="flex items-center gap-1.5">
                          {isActive && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                          <span className="truncate text-sm font-extrabold text-slate-900">
                            {s.title}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-slate-500 tabular-nums">
                          {s.date} · {totals.workerCount} {t.workers} · {formatHours(totals.totalHours)}
                          {t.hoursUnit} · {totals.totalAmount} {t.currency}
                        </div>
                      </button>

                      {sheets.length > 1 &&
                        (isConfirming ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-8 rounded-lg bg-slate-100 px-2 text-[11px] font-bold text-slate-700"
                            >
                              {t.cancel}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSheet(s.id);
                                setConfirmDeleteId(null);
                              }}
                              className="h-8 rounded-lg bg-red-600 px-2 text-[11px] font-bold text-white"
                            >
                              {t.confirm}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(s.id)}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label={t.deleteSheet}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ))}
                    </div>
                  );
                })}
              </div>

              {/* Offline OCR Preparation */}
              <div className="border-t border-slate-100 pt-4">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-slate-600">
                  <Camera className="h-3.5 w-3.5" />
                  <span>{t.ocrOfflineTitle}</span>
                </div>
                <p className="mb-2 text-[11px] font-medium text-slate-500">{t.ocrOfflineHint}</p>
                {ocrReady ? (
                  <div className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-extrabold text-emerald-800">
                    <Check className="h-4 w-4" />
                    <span>{t.ocrOfflineReady}</span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      disabled={ocrLoading}
                      onClick={async () => {
                        setOcrLoading(true);
                        setOcrProgress(0.05);
                        try {
                          await warmUpOcrEngine((p) => setOcrProgress(p.progress));
                          setOcrReady(true);
                        } catch {
                          onNotify(t.ocrScanError);
                        } finally {
                          setOcrLoading(false);
                        }
                      }}
                      className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-600 bg-white text-xs font-extrabold text-emerald-700 transition active:scale-95 disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      <span>
                        {ocrLoading
                          ? `${t.ocrPreparingOffline} ${Math.round(ocrProgress * 100)}%`
                          : t.ocrPrepareOffline}
                      </span>
                    </button>
                    {ocrLoading && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${Math.max(8, Math.round(ocrProgress * 100))}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Handoff / Backup */}
              <div className="border-t border-slate-100 pt-4">
                <div className="mb-2 text-xs font-extrabold text-slate-600">
                  {t.backupSection}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t.exportJsonBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Upload className="h-4 w-4" />
                    <span>{t.importJsonBtn}</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Roster Manager */}
              <div className="border-t border-slate-100 pt-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-slate-600">
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    {t.rosterSection} ({roster.length})
                  </span>
                </div>
                {roster.length === 0 ? (
                  <p className="text-xs font-medium text-slate-400">{t.noSavedRoster}</p>
                ) : (
                  <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                    {roster.map((entry) => (
                      <span
                        key={entry.name}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 py-1 ps-3 pe-1.5 text-xs font-bold text-slate-700"
                      >
                        <span>{entry.name}</span>
                        <button
                          type="button"
                          onClick={() => onDeleteRosterName(entry.name)}
                          className="flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-red-100 hover:text-red-600"
                          aria-label={`Remove ${entry.name}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
