import { type ReactNode, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Camera,
  Check,
  Clock,
  Delete,
  Grid,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { DetectedSession } from '../features/ocr/types';
import { OcrScannerPanel } from './OcrScannerPanel';
import type { Translations } from '../i18n/translations';
import type { Language, SessionEntry, Sheet, WorkerRecord } from '../types/models';
import {
  cleanPhoneId,
  findActivePhoneConflict,
  formatHours,
  formatMinutesLocalized,
  formatMinutesShort,
  getElapsedMinutes,
  getWorkerAmountRounded,
  getWorkerHours,
  getWorkerTotalMinutes,
} from '../utils/calculations';
import {
  appendDigit,
  backspace,
  clearKeypad,
  createInitialKeypadState,
  getKeypadMinutes,
  minutesToKeypadState,
  setHoursMode,
  type HoursMode,
  type KeypadState,
} from '../utils/keypad';
import { renderWorkerReceiptImage } from '../services/exportImage';
import { sanitizeFilename, shareOrDownloadBlob } from '../services/share';

interface WorkerDetailSheetProps {
  sheet: Sheet;
  worker: WorkerRecord | null;
  existingWorkers: WorkerRecord[];
  allPhoneSessions: SessionEntry[];
  now: number;
  lang: Language;
  t: Translations;
  /** v2 OCR plugin slot ("Scan Today's Recordings") */
  ocrSlot?: ReactNode;
  onClose: () => void;
  onAddSession: (workerId: string, minutes: number) => void;
  onAddSessionsBatch: (workerId: string, sessions: DetectedSession[]) => void;
  onUpdateSession: (workerId: string, sessionId: string, minutes: number) => void;
  onDeleteSession: (workerId: string, session: SessionEntry) => void;
  onUpdateNotes: (workerId: string, notes: string) => void;
  onUpdateWorkerInfo: (workerId: string, phoneId: string, name: string) => string | null;
  onToggleFinished: (workerId: string) => void;
  onHandOverPhone: (worker: WorkerRecord) => void;
  onResetTimer: (workerId: string) => void;
  onDeleteWorker: (workerId: string) => void;
}

export function WorkerDetailSheet({
  sheet,
  worker,
  existingWorkers,
  allPhoneSessions,
  now,
  lang,
  t,
  ocrSlot,
  onClose,
  onAddSession,
  onAddSessionsBatch,
  onUpdateSession,
  onDeleteSession,
  onUpdateNotes,
  onUpdateWorkerInfo,
  onToggleFinished,
  onHandOverPhone,
  onResetTimer,
  onDeleteWorker,
}: WorkerDetailSheetProps) {
  const [keypad, setKeypad] = useState<KeypadState>(createInitialKeypadState);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [editPhoneId, setEditPhoneId] = useState('');
  const [editName, setEditName] = useState('');
  const [infoError, setInfoError] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [activeTab, setActiveTab] = useState<'keypad' | 'scan'>('keypad');

  useEffect(() => {
    setKeypad(createInitialKeypadState());
    setEditingSessionId(null);
    setIsEditingInfo(false);
    setInfoError(null);
    setConfirmDelete(false);
    setActiveTab('keypad');
    if (worker) {
      setEditPhoneId(worker.phoneId);
      setEditName(worker.name);
    }
  }, [worker?.id]);

  if (!worker) return null;

  const currentTotalMins = getWorkerTotalMinutes(worker);
  const currentHours = getWorkerHours(currentTotalMins);
  const currentAmount = getWorkerAmountRounded(currentTotalMins, sheet.hourlyRate);
  const elapsed = getElapsedMinutes(worker, now);

  const enteredMins = getKeypadMinutes(keypad);
  const editingSession = editingSessionId
    ? worker.sessions.find((s) => s.id === editingSessionId) ?? null
    : null;

  const projectedMins = editingSession
    ? currentTotalMins - editingSession.minutes + enteredMins
    : currentTotalMins + enteredMins;
  const projectedHours = getWorkerHours(projectedMins);
  const projectedAmount = getWorkerAmountRounded(projectedMins, sheet.hourlyRate);

  function handleSaveKeypad() {
    if (!worker || enteredMins <= 0) return;
    if (editingSession) {
      onUpdateSession(worker.id, editingSession.id, enteredMins);
      setEditingSessionId(null);
      setKeypad(clearKeypad());
    } else {
      onAddSession(worker.id, enteredMins);
      setKeypad(clearKeypad());
      onClose();
    }
  }

  function handleStartEditSession(session: SessionEntry) {
    if (editingSessionId === session.id) {
      setEditingSessionId(null);
      setKeypad(clearKeypad());
    } else {
      setEditingSessionId(session.id);
      setKeypad(minutesToKeypadState(session.minutes));
    }
  }

  function handleSaveInfo() {
    if (!worker) return;
    const cleaned = cleanPhoneId(editPhoneId);
    const trimmed = editName.trim();
    if (!cleaned) {
      setInfoError(t.errPhoneIdRequired);
      return;
    }
    if (!worker.isFinished) {
      const dup = findActivePhoneConflict(existingWorkers, cleaned, worker.id);
      if (dup) {
        setInfoError(t.errDuplicatePhoneId(dup.name));
        return;
      }
    }
    if (!trimmed) {
      setInfoError(t.errNameRequired);
      return;
    }
    const err = onUpdateWorkerInfo(worker.id, cleaned, trimmed);
    if (err) {
      setInfoError(err);
      return;
    }
    setInfoError(null);
    setIsEditingInfo(false);
  }

  async function handleShareReceipt() {
    if (!worker || isSharing) return;
    setIsSharing(true);
    try {
      const blob = await renderWorkerReceiptImage(sheet, worker, lang);
      const fname = `${sanitizeFilename(worker.phoneId)}-${sanitizeFilename(worker.name)}-${sheet.date}.png`;
      await shareOrDownloadBlob(blob, fname, `${worker.name} — ${sheet.date}`);
    } finally {
      setIsSharing(false);
    }
  }

  const keypadDigits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[95vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
          {!isEditingInfo ? (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    dir="ltr"
                    className="rounded-xl bg-emerald-600 px-2.5 py-1 text-lg font-black leading-none text-white tabular-nums"
                  >
                    {worker.phoneId}
                  </span>
                  <h2 className="truncate text-lg font-extrabold text-slate-900">
                    {worker.name}
                  </h2>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-slate-600 tabular-nums">
                  <span>
                    {formatHours(currentHours)} {t.hoursUnit} ({currentTotalMins} {t.minutesUnit})
                  </span>
                  <span className="text-emerald-700">
                    {currentAmount} {t.currency}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    {worker.isFinished
                      ? t.finished
                      : elapsed === 0
                        ? t.justNow
                        : formatMinutesLocalized(elapsed, lang)}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditPhoneId(worker.phoneId);
                    setEditName(worker.name);
                    setIsEditingInfo(true);
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-200/70"
                  aria-label={t.edit}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleShareReceipt}
                  disabled={isSharing}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                  aria-label={t.shareReceipt}
                  title={t.shareReceipt}
                >
                  <Share2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70"
                  aria-label={t.close}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-slate-900">{t.editWorkerTitle}</span>
                <button
                  type="button"
                  onClick={() => setIsEditingInfo(false)}
                  className="text-xs font-bold text-slate-500"
                >
                  {t.cancel}
                </button>
              </div>
              {infoError && (
                <div className="rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700">
                  {infoError}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={editPhoneId}
                  onChange={(e) => setEditPhoneId(e.target.value)}
                  className="h-10 rounded-xl border border-slate-300 bg-white px-2 text-center text-base font-black text-slate-900 tabular-nums"
                />
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="col-span-2 h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveInfo}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-extrabold text-white"
              >
                <Check className="h-4 w-4" />
                <span>{t.saveChanges}</span>
              </button>
            </div>
          )}
        </div>

        {/* Mode Switcher: Keypad vs Scan Screen */}
        <div className="border-b border-slate-100 bg-white px-4 py-2">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('keypad')}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition ${
                activeTab === 'keypad'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
              <span>{t.tabKeypad}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('scan')}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition ${
                activeTab === 'scan'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{t.tabScanScreen}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="space-y-3 overflow-y-auto px-4 py-3">
          {activeTab === 'scan' ? (
            ocrSlot ?? (
              <OcrScannerPanel
                existingSessions={allPhoneSessions}
                hourlyRate={sheet.hourlyRate}
                lang={lang}
                t={t}
                onAddSessions={(detected) => {
                  onAddSessionsBatch(worker.id, detected);
                  onClose();
                }}
              />
            )
          ) : (
            <>
              {/* Smart Time Display */}
          <div
            className={`rounded-2xl border-2 px-4 py-2.5 text-center transition ${
              editingSession
                ? 'border-amber-400 bg-amber-50'
                : 'border-emerald-200 bg-emerald-50/60'
            }`}
          >
            {editingSession && (
              <div className="mb-0.5 flex items-center justify-center gap-2 text-[11px] font-extrabold text-amber-800">
                <span>
                  {t.editSession} ({formatMinutesShort(editingSession.minutes)})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingSessionId(null);
                    setKeypad(clearKeypad());
                  }}
                  className="underline"
                >
                  {t.cancel}
                </button>
              </div>
            )}

            <div className="flex items-baseline justify-center gap-2 tabular-nums" dir="ltr">
              <span className="text-4xl font-black tracking-tight text-slate-900">
                {enteredMins > 0 ? formatMinutesShort(enteredMins) : '0m'}
              </span>
              {enteredMins > 0 && (
                <span className="text-base font-bold text-slate-500">({enteredMins}m)</span>
              )}
            </div>

            <div className="mt-0.5 text-xs font-bold text-emerald-800 tabular-nums">
              {enteredMins > 0 ? (
                <>
                  {t.projectedTotal}: {formatHours(projectedHours)}
                  {t.hoursUnit} · {projectedAmount} {t.currency}
                </>
              ) : (
                <span className="text-slate-500">
                  {t.timerSinceCheck}:{' '}
                  {elapsed === 0 ? t.justNow : formatMinutesLocalized(elapsed, lang)}
                </span>
              )}
            </div>
          </div>

          {/* 0h / 1h / 2h Selector Pills */}
          <div className="grid grid-cols-3 gap-2" dir="ltr">
            {([0, 1, 2] as HoursMode[]).map((mode) => {
              const active = keypad.hoursMode === mode;
              const label = mode === 2 ? '2h (120m)' : `${mode}h`;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setKeypad((prev) => setHoursMode(prev, mode))}
                  className={`h-11 rounded-xl border-2 text-sm font-black transition active:scale-95 ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2" dir="ltr">
            {keypadDigits.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setKeypad((prev) => appendDigit(prev, d))}
                className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-2xl font-black text-slate-900 shadow-xs transition active:scale-95 active:bg-slate-200 hover:bg-slate-100 tabular-nums"
              >
                {d}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setKeypad(clearKeypad())}
              className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-base font-black text-slate-600 transition active:scale-95 active:bg-slate-200"
              aria-label="Clear"
            >
              C
            </button>

            <button
              type="button"
              onClick={() => setKeypad((prev) => appendDigit(prev, '0'))}
              className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-2xl font-black text-slate-900 shadow-xs transition active:scale-95 active:bg-slate-200 hover:bg-slate-100 tabular-nums"
            >
              0
            </button>

            <button
              type="button"
              onClick={() => setKeypad((prev) => backspace(prev))}
              className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 transition active:scale-95 active:bg-slate-200"
              aria-label="Backspace"
            >
              <Delete className="h-6 w-6" />
            </button>
          </div>

          {/* Primary Save Action */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSaveKeypad}
              disabled={enteredMins <= 0}
              className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-extrabold text-white shadow-sm transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
                editingSession
                  ? 'bg-amber-500 hover:bg-amber-600'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {editingSession ? <Check className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
              <span>{editingSession ? t.saveChanges : t.addSession}</span>
            </button>

            {editingSession && (
              <button
                type="button"
                onClick={() => {
                  onDeleteSession(worker.id, editingSession);
                  setEditingSessionId(null);
                  setKeypad(clearKeypad());
                }}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-red-200 bg-red-50 text-red-600 transition active:scale-95"
                aria-label={t.deleteSession}
              >
                <Trash2 className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onResetTimer(worker.id)}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 transition active:scale-95 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.resetTimer}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('scan')}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-700 transition active:scale-95 hover:bg-emerald-100"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{t.tabScanScreen}</span>
            </button>
          </div>
            </>
          )}

          {/* Logged Sessions Chips */}
          <div className="border-t border-slate-100 pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700">
                {t.loggedSessionsTitle} ({worker.sessions.length})
              </span>
              {worker.sessions.length > 0 && (
                <span className="text-[11px] font-semibold text-slate-400">{t.edit}</span>
              )}
            </div>

            {worker.sessions.length === 0 ? (
              <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-center text-xs font-semibold text-slate-400">
                {t.noSessionsYet}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5" dir="ltr">
                {worker.sessions.map((s) => {
                  const isEditingThis = s.id === editingSessionId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleStartEditSession(s)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold tabular-nums transition active:scale-95 ${
                        isEditingThis
                          ? 'border-amber-500 bg-amber-100 text-amber-900'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-300 hover:bg-emerald-50'
                      }`}
                    >
                      <span>{formatMinutesShort(s.minutes)}</span>
                      <span className="text-[10px] font-semibold text-slate-400">
                        ({s.minutes}m)
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="border-t border-slate-100 pt-3">
            <label className="mb-1.5 block text-xs font-extrabold text-slate-700">
              {t.notesLabel}
            </label>
            <textarea
              rows={2}
              value={worker.notes}
              onChange={(e) => onUpdateNotes(worker.id, e.target.value)}
              placeholder={t.notePlaceholder}
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white"
            />
          </div>

          {/* Secondary Actions: Finish Shift / Hand Over / Delete Worker */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 pb-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleFinished(worker.id)}
                className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition active:scale-95 ${
                  worker.isFinished
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {worker.isFinished ? (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>{t.resumeWorker}</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>{t.markFinished}</span>
                  </>
                )}
              </button>

              {!worker.isFinished && (
                <button
                  type="button"
                  onClick={() => onHandOverPhone(worker)}
                  className="flex h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-extrabold text-amber-800 transition active:scale-95 hover:bg-amber-100"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  <span>{t.handOverPhone}</span>
                </button>
              )}
            </div>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex h-10 items-center gap-1 rounded-xl border border-red-200 bg-white px-3 text-xs font-extrabold text-red-600 transition active:scale-95 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t.deleteWorker}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-10 rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteWorker(worker.id);
                    onClose();
                  }}
                  className="h-10 rounded-xl bg-red-600 px-3 text-xs font-extrabold text-white"
                >
                  {t.confirm}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
