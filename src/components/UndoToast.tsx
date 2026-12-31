import { Undo2 } from 'lucide-react';
import type { Translations } from '../i18n/translations';

export interface ToastMessage {
  id: string;
  text: string;
  onUndo?: () => void;
}

interface UndoToastProps {
  toast: ToastMessage | null;
  t: Translations;
  onDismiss: () => void;
}

export function UndoToast({ toast, t, onDismiss }: UndoToastProps) {
  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-3 safe-bottom">
      <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-xl">
        <span className="truncate">{toast.text}</span>
        {toast.onUndo && (
          <button
            type="button"
            onClick={() => {
              toast.onUndo?.();
              onDismiss();
            }}
            className="flex shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-900 transition active:scale-95"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>{t.undo}</span>
          </button>
        )}
      </div>
    </div>
  );
}
