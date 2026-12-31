export type Language = 'ar' | 'en';

export type SessionSource = 'manual' | 'ocr';

export interface SessionEntry {
  id: string;
  minutes: number;
  recordedAt: number;
  round: number;
  source: SessionSource;
  appTimestampLabel?: string;
}

export interface WorkerRecord {
  id: string;
  phoneId: string;
  name: string;
  sessions: SessionEntry[];
  notes: string;
  startedAt: number;
  lastCheckedAt: number;
  pausedAt: number | null;
  isFinished: boolean;
  lastLoggedRound: number;
  isPaid: boolean;
}

export interface Sheet {
  id: string;
  title: string;
  date: string;
  hourlyRate: number;
  currentRound: number;
  workers: WorkerRecord[];
  createdAt: number;
  updatedAt: number;
}

export interface RosterEntry {
  name: string;
  usageCount: number;
  lastUsedAt: number;
}

export type ExportColumnKey =
  | 'phoneId'
  | 'name'
  | 'sessions'
  | 'totalMinutes'
  | 'hours'
  | 'amount'
  | 'notes'
  | 'paid';

export type ExportSortBy = 'phoneId' | 'inserted' | 'name' | 'amount';

export interface ExportConfig {
  columns: Record<ExportColumnKey, boolean>;
  includeTotals: boolean;
  language: Language;
  sortBy: ExportSortBy;
}

export interface AppSettings {
  language: Language;
  defaultHourlyRate: number;
  activeSheetId: string | null;
  lastExportConfig: ExportConfig;
}

export type SortMode = 'phoneId' | 'inserted' | 'waiting' | 'payout';

export const DEFAULT_EXPORT_CONFIG: ExportConfig = {
  columns: {
    phoneId: true,
    name: true,
    sessions: false,
    totalMinutes: false,
    hours: true,
    amount: true,
    notes: false,
    paid: false,
  },
  includeTotals: true,
  language: 'ar',
  sortBy: 'phoneId',
};
