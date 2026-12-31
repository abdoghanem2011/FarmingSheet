import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  DEFAULT_EXPORT_CONFIG,
  type AppSettings,
  type RosterEntry,
  type Sheet,
} from '../types/models';
import { generateId, getTodayIsoDate } from '../utils/calculations';

interface FarmingSheetDB extends DBSchema {
  sheets: {
    key: string;
    value: Sheet;
  };
  roster: {
    key: string;
    value: RosterEntry;
  };
  meta: {
    key: string;
    value: {
      key: string;
      value: AppSettings;
    };
  };
}

const DB_NAME = 'farming-sheet-db';
const DB_VERSION = 1;
const SETTINGS_KEY = 'app-settings';

let dbPromise: Promise<IDBPDatabase<FarmingSheetDB>> | null = null;

function getDb(): Promise<IDBPDatabase<FarmingSheetDB>> {
  if (!dbPromise) {
    dbPromise = openDB<FarmingSheetDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sheets')) {
          db.createObjectStore('sheets', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('roster')) {
          db.createObjectStore('roster', { keyPath: 'name' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export function createDefaultSettings(): AppSettings {
  return {
    language: 'ar',
    defaultHourlyRate: 30,
    activeSheetId: null,
    lastExportConfig: DEFAULT_EXPORT_CONFIG,
  };
}

export function createNewSheet(params: {
  title: string;
  date?: string;
  hourlyRate?: number;
}): Sheet {
  const now = Date.now();
  return {
    id: generateId('sheet'),
    title: params.title.trim(),
    date: params.date || getTodayIsoDate(),
    hourlyRate: params.hourlyRate ?? 30,
    currentRound: 1,
    workers: [],
    createdAt: now,
    updatedAt: now,
  };
}

export async function loadAllState(): Promise<{
  sheets: Sheet[];
  roster: RosterEntry[];
  settings: AppSettings;
}> {
  const db = await getDb();
  const [sheets, roster, settingsRecord] = await Promise.all([
    db.getAll('sheets'),
    db.getAll('roster'),
    db.get('meta', SETTINGS_KEY),
  ]);

  sheets.sort((a, b) => b.updatedAt - a.updatedAt);
  roster.sort((a, b) => b.usageCount - a.usageCount || b.lastUsedAt - a.lastUsedAt);

  const settings = settingsRecord?.value
    ? {
        ...createDefaultSettings(),
        ...settingsRecord.value,
        lastExportConfig: {
          ...DEFAULT_EXPORT_CONFIG,
          ...settingsRecord.value.lastExportConfig,
          columns: {
            ...DEFAULT_EXPORT_CONFIG.columns,
            ...settingsRecord.value.lastExportConfig?.columns,
          },
        },
      }
    : createDefaultSettings();

  if (sheets.length === 0) {
    const today = getTodayIsoDate();
    const initialSheet = createNewSheet({
      title: settings.language === 'ar' ? `شيت ${today}` : `Sheet ${today}`,
      date: today,
      hourlyRate: settings.defaultHourlyRate,
    });
    await db.put('sheets', initialSheet);
    settings.activeSheetId = initialSheet.id;
    await db.put('meta', { key: SETTINGS_KEY, value: settings });
    return { sheets: [initialSheet], roster, settings };
  }

  if (!settings.activeSheetId || !sheets.some((s) => s.id === settings.activeSheetId)) {
    settings.activeSheetId = sheets[0].id;
    await db.put('meta', { key: SETTINGS_KEY, value: settings });
  }

  return { sheets, roster, settings };
}

export async function saveSheet(sheet: Sheet): Promise<void> {
  const db = await getDb();
  await db.put('sheets', sheet);
}

export async function deleteSheet(sheetId: string): Promise<void> {
  const db = await getDb();
  await db.delete('sheets', sheetId);
}

export async function upsertRosterName(name: string): Promise<RosterEntry[]> {
  const trimmed = name.trim();
  if (!trimmed) {
    const db = await getDb();
    return db.getAll('roster');
  }
  const db = await getDb();
  const existing = await db.get('roster', trimmed);
  const entry: RosterEntry = {
    name: trimmed,
    usageCount: (existing?.usageCount ?? 0) + 1,
    lastUsedAt: Date.now(),
  };
  await db.put('roster', entry);
  const all = await db.getAll('roster');
  all.sort((a, b) => b.usageCount - a.usageCount || b.lastUsedAt - a.lastUsedAt);
  return all;
}

export async function deleteRosterName(name: string): Promise<RosterEntry[]> {
  const db = await getDb();
  await db.delete('roster', name);
  const all = await db.getAll('roster');
  all.sort((a, b) => b.usageCount - a.usageCount || b.lastUsedAt - a.lastUsedAt);
  return all;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put('meta', { key: SETTINGS_KEY, value: settings });
}

interface SheetBackupPayload {
  app: 'farming-sheet';
  version: 1;
  exportedAt: number;
  sheet: Sheet;
}

export function serializeSheetBackup(sheet: Sheet): string {
  const payload: SheetBackupPayload = {
    app: 'farming-sheet',
    version: 1,
    exportedAt: Date.now(),
    sheet,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseSheetBackup(jsonText: string): Sheet {
  const raw = JSON.parse(jsonText) as Partial<SheetBackupPayload> & Partial<Sheet>;
  const candidate = raw && typeof raw === 'object' && 'sheet' in raw && raw.sheet ? raw.sheet : raw;

  if (
    !candidate ||
    typeof candidate !== 'object' ||
    typeof candidate.title !== 'string' ||
    typeof candidate.date !== 'string' ||
    typeof candidate.hourlyRate !== 'number' ||
    !Array.isArray(candidate.workers)
  ) {
    throw new Error('Invalid FarmingSheet backup JSON');
  }

  const now = Date.now();
  const validatedWorkers = candidate.workers.map((w) => {
    if (!w || typeof w.phoneId !== 'string' || typeof w.name !== 'string') {
      throw new Error('Invalid worker record in backup');
    }
    const sessions = Array.isArray(w.sessions)
      ? w.sessions
          .filter((s) => s && typeof s.minutes === 'number' && Number.isFinite(s.minutes) && s.minutes >= 0)
          .map((s) => ({
            id: typeof s.id === 'string' ? s.id : generateId('sess'),
            minutes: Math.round(s.minutes),
            recordedAt: typeof s.recordedAt === 'number' ? s.recordedAt : now,
            round: typeof s.round === 'number' ? s.round : 1,
            source: (s.source === 'ocr' ? 'ocr' : 'manual') as 'manual' | 'ocr',
            appTimestampLabel:
              typeof s.appTimestampLabel === 'string' ? s.appTimestampLabel : undefined,
          }))
      : [];

    return {
      id: typeof w.id === 'string' ? w.id : generateId('wrk'),
      phoneId: w.phoneId.trim(),
      name: w.name.trim(),
      sessions,
      notes: typeof w.notes === 'string' ? w.notes : '',
      startedAt: typeof w.startedAt === 'number' ? w.startedAt : now,
      lastCheckedAt: typeof w.lastCheckedAt === 'number' ? w.lastCheckedAt : now,
      pausedAt: typeof w.pausedAt === 'number' ? w.pausedAt : null,
      isFinished: Boolean(w.isFinished),
      lastLoggedRound: typeof w.lastLoggedRound === 'number' ? w.lastLoggedRound : 0,
      isPaid: Boolean(w.isPaid),
    };
  });

  return {
    id: generateId('sheet'),
    title: candidate.title.trim() || `Imported ${candidate.date}`,
    date: candidate.date,
    hourlyRate: candidate.hourlyRate > 0 ? candidate.hourlyRate : 30,
    currentRound:
      typeof candidate.currentRound === 'number' && candidate.currentRound >= 1
        ? candidate.currentRound
        : 1,
    workers: validatedWorkers,
    createdAt: now,
    updatedAt: now,
  };
}
