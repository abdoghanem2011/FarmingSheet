import type { SessionEntry, Sheet, WorkerRecord } from '../types/models';

const EASTERN_ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Maps Eastern Arabic (٠-٩) and Persian (۰-۹) digits to ASCII (0-9).
 */
export function normalizeDigits(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const eaIdx = EASTERN_ARABIC_DIGITS.indexOf(ch);
    if (eaIdx !== -1) {
      out += String(eaIdx);
      continue;
    }
    const faIdx = PERSIAN_DIGITS.indexOf(ch);
    if (faIdx !== -1) {
      out += String(faIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

export function cleanPhoneId(input: string): string {
  return normalizeDigits(input).trim().replace(/\s+/g, '');
}

export function getWorkerTotalMinutes(worker: WorkerRecord): number {
  let total = 0;
  for (let i = 0; i < worker.sessions.length; i++) {
    total += worker.sessions[i].minutes;
  }
  return total;
}

export function getWorkerHours(totalMinutes: number): number {
  return totalMinutes / 60;
}

export function formatHours(hours: number): string {
  // Match Excel's decimal half-up rounding (e.g. 321 / 60 = 5.35 -> "5.4")
  const rounded = Math.round((hours + Number.EPSILON) * 10) / 10;
  return rounded.toFixed(1);
}

/**
 * Matches the Excel formula: `=ROUND((minutes / 60) * hourlyRate, 0)`.
 */
export function getWorkerAmountRounded(totalMinutes: number, hourlyRate: number): number {
  // Multiply before dividing to avoid IEEE-754 .49999999999999 drift (e.g. 247/60*30 = 123.49999999999999)
  return Math.round((totalMinutes * hourlyRate) / 60);
}

export interface SheetTotals {
  totalMinutes: number;
  totalHours: number;
  totalAmount: number;
  workerCount: number;
  paidCount: number;
  paidAmount: number;
  remainingAmount: number;
}

export function getSheetTotals(sheet: Sheet): SheetTotals {
  let totalMinutes = 0;
  let paidCount = 0;
  let paidAmount = 0;
  let remainingAmount = 0;

  for (let i = 0; i < sheet.workers.length; i++) {
    const w = sheet.workers[i];
    const mins = getWorkerTotalMinutes(w);
    const roundedAmt = getWorkerAmountRounded(mins, sheet.hourlyRate);
    totalMinutes += mins;
    if (w.isPaid) {
      paidCount += 1;
      paidAmount += roundedAmt;
    } else {
      remainingAmount += roundedAmt;
    }
  }

  const totalHours = totalMinutes / 60;
  // Total payout equals the sum of each worker's rounded cash payout so Paid + Unpaid === Total
  const totalAmount = paidAmount + remainingAmount;

  return {
    totalMinutes,
    totalHours,
    totalAmount,
    workerCount: sheet.workers.length,
    paidCount,
    paidAmount,
    remainingAmount,
  };
}

export function formatMinutesShort(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) {
    return `${safe}m`;
  }
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (m === 0) {
    return `${h}h`;
  }
  return `${h}h ${m}m`;
}

export function formatMinutesLocalized(minutes: number, lang: 'ar' | 'en'): string {
  const safe = Math.max(0, Math.round(minutes));
  if (lang === 'en') {
    return formatMinutesShort(safe);
  }
  if (safe < 60) {
    return `${safe} د`;
  }
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (m === 0) {
    return `${h} س`;
  }
  return `${h} س ${m} د`;
}

export function getElapsedMinutes(worker: WorkerRecord, now: number): number {
  const endTime = worker.isFinished && worker.pausedAt !== null ? worker.pausedAt : now;
  const diffMs = Math.max(0, endTime - worker.lastCheckedAt);
  return Math.floor(diffMs / 60000);
}

export function getPhoneIdPrefixGroup(phoneId: string): string {
  const normalized = normalizeDigits(phoneId).trim();
  if (!/^\d+$/.test(normalized)) {
    return 'other';
  }
  const num = parseInt(normalized, 10);
  if (num < 1000) {
    return '<1000';
  }
  return `${Math.floor(num / 100)}xx`;
}

export function splitPhoneIdDisplay(phoneId: string): { prefix: string; suffix: string } {
  const normalized = normalizeDigits(phoneId).trim();
  if (/^\d{4,}$/.test(normalized)) {
    return {
      prefix: normalized.slice(0, normalized.length - 2),
      suffix: normalized.slice(-2),
    };
  }
  return {
    prefix: '',
    suffix: normalized,
  };
}

export function comparePrefixGroups(a: string, b: string): number {
  if (a === b) return 0;
  if (a === '<1000') return -1;
  if (b === '<1000') return 1;
  if (a === 'other') return 1;
  if (b === 'other') return -1;
  const na = parseInt(a, 10);
  const nb = parseInt(b, 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb)) {
    return na - nb;
  }
  return a.localeCompare(b);
}

export function sortWorkersByPhoneId(workers: WorkerRecord[]): WorkerRecord[] {
  return [...workers].sort((a, b) => {
    const na = normalizeDigits(a.phoneId).trim();
    const nb = normalizeDigits(b.phoneId).trim();
    const isNumA = /^\d+$/.test(na);
    const isNumB = /^\d+$/.test(nb);
    if (isNumA && isNumB) {
      const diff = parseInt(na, 10) - parseInt(nb, 10);
      if (diff !== 0) return diff;
    } else if (isNumA) {
      return -1;
    } else if (isNumB) {
      return 1;
    }
    return na.localeCompare(nb);
  });
}

export function getPrefixAccentClasses(group: string): {
  header: string;
  badge: string;
  border: string;
} {
  switch (group) {
    case '<1000':
      return {
        header: 'text-sky-700',
        badge: 'bg-sky-100 text-sky-800 border-sky-200',
        border: 'border-s-sky-500',
      };
    case '20xx':
      return {
        header: 'text-emerald-700',
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        border: 'border-s-emerald-500',
      };
    case '21xx':
      return {
        header: 'text-amber-700',
        badge: 'bg-amber-100 text-amber-800 border-amber-200',
        border: 'border-s-amber-500',
      };
    case '22xx':
      return {
        header: 'text-violet-700',
        badge: 'bg-violet-100 text-violet-800 border-violet-200',
        border: 'border-s-violet-500',
      };
    default:
      return {
        header: 'text-slate-700',
        badge: 'bg-slate-200 text-slate-800 border-slate-300',
        border: 'border-s-slate-500',
      };
  }
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function getTodayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function findActivePhoneConflict(
  workers: WorkerRecord[],
  phoneId: string,
  excludeWorkerId?: string,
): WorkerRecord | undefined {
  const cleaned = cleanPhoneId(phoneId);
  if (!cleaned) return undefined;
  return workers.find(
    (w) => !w.isFinished && w.id !== excludeWorkerId && cleanPhoneId(w.phoneId) === cleaned,
  );
}

export function findFinishedPhoneHolders(
  workers: WorkerRecord[],
  phoneId: string,
  excludeWorkerId?: string,
): WorkerRecord[] {
  const cleaned = cleanPhoneId(phoneId);
  if (!cleaned) return [];
  return workers.filter(
    (w) => w.isFinished && w.id !== excludeWorkerId && cleanPhoneId(w.phoneId) === cleaned,
  );
}

/**
 * Aggregates all sessions logged on a given phone ID across every holder (finished + active)
 * so cross-worker OCR duplicate detection flags sessions from earlier holders too.
 */
export function getSessionsForPhoneId(workers: WorkerRecord[], phoneId: string): SessionEntry[] {
  const cleaned = cleanPhoneId(phoneId);
  if (!cleaned) return [];
  const all: SessionEntry[] = [];
  for (const w of workers) {
    if (cleanPhoneId(w.phoneId) === cleaned) {
      all.push(...w.sessions);
    }
  }
  return all;
}
