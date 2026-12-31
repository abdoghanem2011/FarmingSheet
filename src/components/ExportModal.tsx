import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Image as ImageIcon, Share2, X } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { ExportColumnKey, ExportConfig, ExportSortBy, Sheet } from '../types/models';
import { exportSheetToExcelBlob } from '../services/exportExcel';
import { renderSheetImage } from '../services/exportImage';
import { downloadBlob, sanitizeFilename, shareOrDownloadBlob } from '../services/share';

interface ExportModalProps {
  isOpen: boolean;
  sheet: Sheet;
  config: ExportConfig;
  t: Translations;
  onChangeConfig: (config: ExportConfig) => void;
  onClose: () => void;
}

const PRESETS: {
  id: 'payout' | 'simple' | 'full';
  columns: Record<ExportColumnKey, boolean>;
  includeTotals: boolean;
}[] = [
  {
    id: 'payout',
    columns: {
      phoneId: false,
      name: true,
      sessions: false,
      totalMinutes: false,
      hours: true,
      amount: true,
      notes: false,
      paid: false,
    },
    includeTotals: true,
  },
  {
    id: 'simple',
    columns: {
      phoneId: false,
      name: true,
      sessions: false,
      totalMinutes: false,
      hours: false,
      amount: true,
      notes: false,
      paid: false,
    },
    includeTotals: true,
  },
  {
    id: 'full',
    columns: {
      phoneId: true,
      name: true,
      sessions: true,
      totalMinutes: false,
      hours: true,
      amount: true,
      notes: true,
      paid: false,
    },
    includeTotals: true,
  },
];

export function ExportModal({
  isOpen,
  sheet,
  config,
  t,
  onChangeConfig,
  onClose,
}: ExportModalProps) {
  const [busy, setBusy] = useState<'excel' | 'image' | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!isOpen) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setPreviewBlob(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const columnOptions: { key: ExportColumnKey; label: string }[] = [
    { key: 'phoneId', label: t.colPhoneId },
    { key: 'name', label: t.colName },
    { key: 'sessions', label: t.colSessions },
    { key: 'totalMinutes', label: t.colTotalMinutes },
    { key: 'hours', label: t.colHours },
    { key: 'amount', label: t.colAmount },
    { key: 'paid', label: t.colPaid },
    { key: 'notes', label: t.colNotes },
  ];

  function toggleColumn(key: ExportColumnKey) {
    onChangeConfig({
      ...config,
      columns: {
        ...config.columns,
        [key]: !config.columns[key],
      },
    });
  }

  async function handleExportExcel() {
    setBusy('excel');
    try {
      const blob = await exportSheetToExcelBlob(sheet, config);
      const filename = `${sanitizeFilename(sheet.title || sheet.date)}.xlsx`;
      await shareOrDownloadBlob(blob, filename, sheet.title);
    } finally {
      setBusy(null);
    }
  }

  async function handleGenerateImage() {
    setBusy('image');
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const blob = await renderSheetImage(sheet, config);
      setPreviewBlob(blob);
      setPreviewUrl(URL.createObjectURL(blob));
    } finally {
      setBusy(null);
    }
  }

  async function handleShareImage() {
    if (!previewBlob) return;
    const filename = `${sanitizeFilename(sheet.title || sheet.date)}.png`;
    await shareOrDownloadBlob(previewBlob, filename, sheet.title);
  }

  function handleDownloadImage() {
    if (!previewBlob) return;
    const filename = `${sanitizeFilename(sheet.title || sheet.date)}.png`;
    downloadBlob(previewBlob, filename);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
          <h2 className="text-base font-extrabold text-slate-900">{t.exportTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto px-4 py-4">
          {previewUrl ? (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 p-2">
                <img
                  src={previewUrl}
                  alt={sheet.title}
                  className="max-h-[55vh] w-full rounded-xl object-contain"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadImage}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-sm font-extrabold text-slate-800 active:scale-95"
                >
                  <Download className="h-4 w-4" />
                  <span>{t.downloadPngBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareImage}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-extrabold text-white active:scale-95"
                >
                  <Share2 className="h-4 w-4" />
                  <span>{t.shareBtn}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                  setPreviewBlob(null);
                }}
                className="h-10 w-full rounded-xl bg-slate-100 text-xs font-extrabold text-slate-700"
              >
                {t.closePreview}
              </button>
            </div>
          ) : (
            <>
              {/* Presets */}
              <div>
                <div className="mb-2 text-xs font-extrabold text-slate-600">{t.presetsTitle}</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PRESETS.map((p) => {
                    const label =
                      p.id === 'payout'
                        ? t.presetPayout
                        : p.id === 'simple'
                          ? t.presetSimpleCash
                          : t.presetFull;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          onChangeConfig({
                            ...config,
                            columns: { ...p.columns },
                            includeTotals: p.includeTotals,
                          })
                        }
                        className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-800 transition active:scale-95 hover:border-emerald-300 hover:bg-emerald-50"
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Columns */}
              <div>
                <div className="mb-2 text-xs font-extrabold text-slate-600">{t.columnsTitle}</div>
                <div className="grid grid-cols-2 gap-2">
                  {columnOptions.map(({ key, label }) => {
                    const checked = config.columns[key];
                    return (
                      <label
                        key={key}
                        className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                          checked
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleColumn(key)}
                          className="h-4 w-4 accent-emerald-600"
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>

                <label className="mt-2 flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-extrabold text-slate-800">
                  <input
                    type="checkbox"
                    checked={config.includeTotals}
                    onChange={() =>
                      onChangeConfig({ ...config, includeTotals: !config.includeTotals })
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>{t.includeTotals}</span>
                </label>
              </div>

              {/* Language & Sort */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1.5 text-xs font-extrabold text-slate-600">
                    {t.exportLanguage}
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => onChangeConfig({ ...config, language: 'ar' })}
                      className={`h-8 rounded-lg text-xs font-bold ${
                        config.language === 'ar'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      العربية
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeConfig({ ...config, language: 'en' })}
                      className={`h-8 rounded-lg text-xs font-bold ${
                        config.language === 'en'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-extrabold text-slate-600">
                    {t.exportSortBy}
                  </div>
                  <select
                    value={config.sortBy}
                    onChange={(e) =>
                      onChangeConfig({ ...config, sortBy: e.target.value as ExportSortBy })
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 outline-none"
                  >
                    <option value="phoneId">{t.sortOptionPhoneId}</option>
                    <option value="inserted">{t.sortOptionInserted}</option>
                    <option value="name">{t.sortOptionName}</option>
                    <option value="amount">{t.sortOptionAmount}</option>
                  </select>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        {!previewUrl && (
          <div className="grid grid-cols-2 gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={busy !== null}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-emerald-600 bg-white text-sm font-extrabold text-emerald-700 transition active:scale-95 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-5 w-5" />
              <span>{busy === 'excel' ? t.generating : t.exportExcelBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleGenerateImage}
              disabled={busy !== null}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-extrabold text-white shadow-sm transition active:scale-95 disabled:opacity-50"
            >
              <ImageIcon className="h-5 w-5" />
              <span>{busy === 'image' ? t.generating : t.generateImageBtn}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
