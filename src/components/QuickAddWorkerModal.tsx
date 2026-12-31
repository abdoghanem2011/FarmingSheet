import { useMemo, useRef, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { RosterEntry, WorkerRecord } from '../types/models';
import { cleanPhoneId } from '../utils/calculations';

interface QuickAddWorkerModalProps {
  isOpen: boolean;
  existingWorkers: WorkerRecord[];
  roster: RosterEntry[];
  t: Translations;
  onClose: () => void;
  onAddWorker: (params: { phoneId: string; name: string; notes: string }) => void;
}

export function QuickAddWorkerModal({
  isOpen,
  existingWorkers,
  roster,
  t,
  onClose,
  onAddWorker,
}: QuickAddWorkerModalProps) {
  const [phoneId, setPhoneId] = useState('');
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const idInputRef = useRef<HTMLInputElement>(null);

  const availableRoster = useMemo(() => {
    const usedNames = new Set(existingWorkers.map((w) => w.name.trim().toLowerCase()));
    return roster.filter((r) => !usedNames.has(r.name.trim().toLowerCase()));
  }, [existingWorkers, roster]);

  if (!isOpen) return null;

  function validateAndSubmit(keepOpen: boolean) {
    const cleanedId = cleanPhoneId(phoneId);
    const trimmedName = name.trim();

    if (!cleanedId) {
      setError(t.errPhoneIdRequired);
      idInputRef.current?.focus();
      return;
    }

    const duplicate = existingWorkers.find((w) => cleanPhoneId(w.phoneId) === cleanedId);
    if (duplicate) {
      setError(t.errDuplicatePhoneId(duplicate.name));
      idInputRef.current?.focus();
      return;
    }

    if (!trimmedName) {
      setError(t.errNameRequired);
      return;
    }

    onAddWorker({ phoneId: cleanedId, name: trimmedName, notes: notes.trim() });
    setPhoneId('');
    setName('');
    setNotes('');
    setError(null);

    if (keepOpen) {
      setTimeout(() => idInputRef.current?.focus(), 40);
    } else {
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <UserPlus className="h-5 w-5" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900">{t.quickAddTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="space-y-4 overflow-y-auto px-4 py-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-extrabold text-slate-700">
              {t.phoneIdLabel}
            </label>
            <input
              ref={idInputRef}
              type="text"
              inputMode="numeric"
              autoFocus
              value={phoneId}
              onChange={(e) => {
                setPhoneId(e.target.value);
                if (error) setError(null);
              }}
              placeholder={t.phoneIdPlaceholder}
              dir="ltr"
              className="h-14 w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-center text-3xl font-black tracking-wider text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white tabular-nums"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-extrabold text-slate-700">
              {t.workerNameLabel}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder={t.workerNamePlaceholder}
              className="h-12 w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-base font-bold text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white"
            />
          </div>

          {availableRoster.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-extrabold text-slate-500">
                {t.savedWorkersTitle}
              </div>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                {availableRoster.map((entry) => {
                  const selected = name.trim() === entry.name;
                  return (
                    <button
                      key={entry.name}
                      type="button"
                      onClick={() => {
                        setName(entry.name);
                        if (error) setError(null);
                      }}
                      className={`h-9 rounded-full border px-3 text-xs font-bold transition active:scale-95 ${
                        selected
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-emerald-50 hover:border-emerald-200'
                      }`}
                    >
                      {entry.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-extrabold text-slate-700">
              {t.noteOptionalLabel}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.notePlaceholder}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
          <button
            type="button"
            onClick={() => validateAndSubmit(false)}
            className="h-12 rounded-2xl border border-slate-300 bg-white text-sm font-extrabold text-slate-800 transition active:scale-95 hover:bg-slate-50"
          >
            {t.saveAndClose}
          </button>
          <button
            type="button"
            onClick={() => validateAndSubmit(true)}
            className="h-12 rounded-2xl bg-emerald-600 text-sm font-extrabold text-white shadow-sm transition active:scale-95 hover:bg-emerald-700"
          >
            {t.saveAndAddNext}
          </button>
        </div>
      </div>
    </div>
  );
}
