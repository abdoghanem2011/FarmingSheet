import { describe, expect, it } from 'vitest';
import type { Sheet, WorkerRecord } from '../../types/models';
import {
  findActivePhoneConflict,
  findFinishedPhoneHolders,
  formatHours,
  formatMinutesShort,
  getElapsedMinutes,
  getPhoneIdPrefixGroup,
  getSessionsForPhoneId,
  getSheetTotals,
  getWorkerAmountRounded,
  getWorkerHours,
  getWorkerTotalMinutes,
  normalizeDigits,
  sortWorkersByPhoneId,
  splitPhoneIdDisplay,
} from '../calculations';

function makeWorker(phoneId: string, name: string, mins: number[], overrides: Partial<WorkerRecord> = {}): WorkerRecord {
  const now = 1_700_000_000_000;
  return {
    id: `w_${phoneId}`,
    phoneId,
    name,
    sessions: mins.map((m, i) => ({
      id: `s_${phoneId}_${i}`,
      minutes: m,
      recordedAt: now + i * 1000,
      round: i + 1,
      source: 'manual',
    })),
    notes: '',
    startedAt: now,
    lastCheckedAt: now,
    pausedAt: null,
    isFinished: false,
    lastLoggedRound: 0,
    isPaid: false,
    ...overrides,
  };
}

describe('calculations', () => {
  it('normalizes Eastern Arabic and Persian digits', () => {
    expect(normalizeDigits('٢٢٠٣')).toBe('2203');
    expect(normalizeDigits('۹۳۶')).toBe('936');
    expect(normalizeDigits('2086')).toBe('2086');
  });

  it('matches real Excel numbers from السيد.xlsx', () => {
    // Row 2: صباح — 28, 61, 58, 70, 81, 22 = 320m -> 5.3h, 160 EGP
    const sabah = makeWorker('2203', 'صباح', [28, 61, 58, 70, 81, 22]);
    expect(getWorkerTotalMinutes(sabah)).toBe(320);
    expect(formatHours(getWorkerHours(320))).toBe('5.3');
    expect(getWorkerAmountRounded(320, 30)).toBe(160);

    // Row 3: فاطمه — 91, 57, 69, 82, 22 = 321m -> 5.4h, 161 EGP
    const fatma = makeWorker('2014', 'فاطمه', [91, 57, 69, 82, 22]);
    expect(getWorkerTotalMinutes(fatma)).toBe(321);
    expect(formatHours(getWorkerHours(321))).toBe('5.4');
    expect(getWorkerAmountRounded(321, 30)).toBe(161);

    // Full sheet totals from السيد.xlsx: 5911m -> 98.5h, sum of individual rounded payouts = 2959 EGP
    const workers = [
      sabah,
      fatma,
      makeWorker('936', 'ام معاذ', [92, 103, 66, 89]),
      makeWorker('2004', 'ام وليد', [90, 58, 70, 88]),
      makeWorker('2224', 'ام رشا', [91, 45, 78, 86, 11]),
      makeWorker('2099', 'هبه', [91, 53, 69, 75, 7]),
      makeWorker('2148', 'احلام', [90, 68, 81, 2, 6]),
      makeWorker('2036', 'رشا', [91, 52, 73, 86, 8]),
      makeWorker('922', 'ام عطا', [90, 51, 73, 88]),
      makeWorker('2162', 'ام احمد', [91, 50, 72, 80, 19]),
      makeWorker('897', 'اسراء', [91, 49, 42, 10, 2]),
      makeWorker('2034', 'غادة', [92, 48, 78, 62, 2]),
      makeWorker('2106', 'ام عبده', [91, 51, 59, 50, 38]),
      makeWorker('932', 'ناديا', [92, 50, 67, 26, 60, 5]),
      makeWorker('776', 'ام عمار', [91, 49, 62, 89, 3]),
      makeWorker('2104', 'ام يوسف', [92, 48, 23, 72, 88, 6]),
      makeWorker('2073', 'ام فارس', [92, 46, 56, 81, 19]),
      makeWorker('2086', 'السيد', [92, 45, 75, 81, 21]),
      makeWorker('779', 'محمد السيد', [92, 44, 73, 83, 25]),
      makeWorker('2202', 'ام سيف', [44, 29, 64, 81, 6]),
    ];

    const sheet: Sheet = {
      id: 'sheet_1',
      title: 'السيد',
      date: '2026-12-31',
      hourlyRate: 30,
      currentRound: 1,
      workers,
      createdAt: 0,
      updatedAt: 0,
    };

    const totals = getSheetTotals(sheet);
    expect(totals.totalMinutes).toBe(5911);
    expect(formatHours(totals.totalHours)).toBe('98.5');
    expect(totals.totalAmount).toBe(2959);
    expect(totals.workerCount).toBe(20);
  });

  it('tracks paid and remaining amounts accurately so Paid + Unpaid === Total', () => {
    const sheet: Sheet = {
      id: 's',
      title: 't',
      date: '2026-12-31',
      hourlyRate: 30,
      currentRound: 1,
      workers: [
        makeWorker('2055', 'ام محمد', [93, 22], { isPaid: true }), // 115m -> 57.5 -> 58
        makeWorker('663', 'علي', [73, 12, 11], { isPaid: false }), // 96m -> 48
        makeWorker('6936', 'فتحي', [63, 85], { isPaid: false }), // 148m -> 74
        makeWorker('666', 'سامح', [23], { isPaid: false }), // 23m -> 11.5 -> 12
      ],
      createdAt: 0,
      updatedAt: 0,
    };
    const totals = getSheetTotals(sheet);
    expect(totals.paidCount).toBe(1);
    expect(totals.paidAmount).toBe(58);
    expect(totals.remainingAmount).toBe(134);
    expect(totals.totalAmount).toBe(192);
    expect(totals.paidAmount + totals.remainingAmount).toBe(totals.totalAmount);
  });

  it('formats short durations', () => {
    expect(formatMinutesShort(0)).toBe('0m');
    expect(formatMinutesShort(54)).toBe('54m');
    expect(formatMinutesShort(60)).toBe('1h');
    expect(formatMinutesShort(108)).toBe('1h 48m');
    expect(formatMinutesShort(120)).toBe('2h');
  });

  it('groups and splits phone IDs cleanly', () => {
    expect(getPhoneIdPrefixGroup('936')).toBe('<1000');
    expect(getPhoneIdPrefixGroup('2086')).toBe('20xx');
    expect(getPhoneIdPrefixGroup('٢١٤٨')).toBe('21xx');
    expect(getPhoneIdPrefixGroup('2203')).toBe('22xx');
    expect(getPhoneIdPrefixGroup('A-1')).toBe('other');

    expect(splitPhoneIdDisplay('2086')).toEqual({ prefix: '20', suffix: '86' });
    expect(splitPhoneIdDisplay('932')).toEqual({ prefix: '', suffix: '932' });
  });

  it('sorts workers numerically by phoneId', () => {
    const sorted = sortWorkersByPhoneId([
      makeWorker('2203', 'C', []),
      makeWorker('936', 'A', []),
      makeWorker('2004', 'B', []),
    ]);
    expect(sorted.map((w) => w.phoneId)).toEqual(['936', '2004', '2203']);
  });

  it('computes elapsed minutes and respects paused finished state', () => {
    const base = 1_000_000;
    const active = makeWorker('2001', 'A', [], { lastCheckedAt: base });
    expect(getElapsedMinutes(active, base + 52 * 60_000)).toBe(52);

    const finished = makeWorker('2002', 'B', [], {
      lastCheckedAt: base,
      isFinished: true,
      pausedAt: base + 35 * 60_000,
    });
    expect(getElapsedMinutes(finished, base + 120 * 60_000)).toBe(35);
  });

  it('allows reusing phone IDs after previous holder finishes and aggregates phone sessions', () => {
    const prevHolder = makeWorker('2064', 'ام ابراهيم', [81, 87, 81], {
      isFinished: true,
      pausedAt: 1_700_005_000_000,
    });
    const nextHolder = makeWorker('٢٠٦٤', 'عم عطوه', [66], {
      isFinished: false,
    });

    // Finished holder does not conflict when handing over
    expect(findActivePhoneConflict([prevHolder], '2064')).toBeUndefined();
    expect(findFinishedPhoneHolders([prevHolder], '2064')).toEqual([prevHolder]);

    // Active holder IS detected as conflict (even with Arabic digits)
    expect(findActivePhoneConflict([prevHolder, nextHolder], '2064')?.name).toBe('عم عطوه');
    expect(findActivePhoneConflict([prevHolder, nextHolder], '2064', nextHolder.id)).toBeUndefined();

    // Cross-worker session aggregation for OCR duplicate checks
    const allSessions = getSessionsForPhoneId([prevHolder, nextHolder], '2064');
    expect(allSessions.map((s) => s.minutes)).toEqual([81, 87, 81, 66]);
  });
});
