import { describe, expect, it } from 'vitest';
import { buildExcelWorkbook } from '../exportExcel';
import type { ExportConfig, Sheet } from '../../types/models';

const sampleSheet: Sheet = {
  id: 's1',
  title: 'Test Shift',
  date: '2026-12-31',
  hourlyRate: 30,
  currentRound: 2,
  createdAt: 0,
  updatedAt: 0,
  workers: [
    {
      id: 'w1',
      phoneId: '2086',
      name: 'السيد',
      sessions: [
        { id: '1', minutes: 92, recordedAt: 1, round: 1, source: 'manual' },
        { id: '2', minutes: 45, recordedAt: 2, round: 2, source: 'manual' },
      ],
      notes: 'سلفة 50',
      startedAt: 0,
      lastCheckedAt: 0,
      pausedAt: null,
      isFinished: false,
      lastLoggedRound: 2,
      isPaid: false,
    },
    {
      id: 'w2',
      phoneId: '936',
      name: 'ام معاذ',
      sessions: [{ id: '3', minutes: 60, recordedAt: 1, round: 1, source: 'manual' }],
      notes: '',
      startedAt: 0,
      lastCheckedAt: 0,
      pausedAt: null,
      isFinished: false,
      lastLoggedRound: 1,
      isPaid: true,
    },
  ],
};

describe('exportExcel', () => {
  it('builds RTL Arabic workbook with selected columns and formulas', async () => {
    const config: ExportConfig = {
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
      language: 'ar',
      sortBy: 'phoneId',
    };

    const wb = await buildExcelWorkbook(sampleSheet, config);
    const ws = wb.worksheets[0];
    expect(ws.views[0].rightToLeft).toBe(true);
    // First worker sorted by phoneId should be 936
    expect(ws.getRow(2).getCell(1).value).toBe(936);
    expect(ws.getRow(2).getCell(2).value).toBe('ام معاذ');
    // Hours cell should contain SUM(...)/60 formula
    const hoursCell = ws.getRow(2).getCell(5).value as { formula?: string; result?: number };
    expect(hoursCell.formula).toBe('SUM(C2:D2)/60');
    expect(hoursCell.result).toBe(1);
    // Amount cell should contain ROUND(E2*30,0) formula
    const amtCell = ws.getRow(2).getCell(6).value as { formula?: string; result?: number };
    expect(amtCell.formula).toBe('ROUND(E2*30,0)');
    expect(amtCell.result).toBe(30);
    // Side summary Total Payout cell should sum rounded worker amounts (30 + 69 = 99)
    const summaryAmtCell = ws.getRow(2).getCell(8).value as { formula?: string; result?: number };
    expect(summaryAmtCell.formula).toBe('SUM(F2:F3)');
    expect(summaryAmtCell.result).toBe(99);
    // Buffer serializes cleanly
    const buf = await wb.xlsx.writeBuffer();
    expect(buf.byteLength).toBeGreaterThan(1000);
  });

  it('builds minimal English Payout Summary without phoneId or sessions', async () => {
    const config: ExportConfig = {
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
      language: 'en',
      sortBy: 'amount',
    };

    const wb = await buildExcelWorkbook(sampleSheet, config);
    const ws = wb.worksheets[0];
    expect(ws.views[0].rightToLeft).toBe(false);
    expect(ws.getRow(1).getCell(1).value).toBe('Name');
    expect(ws.getRow(1).getCell(2).value).toBe('Final Hours');
    expect(ws.getRow(1).getCell(3).value).toBe('Amount (EGP)');
    // Sorted by amount desc -> 2086 (137m) comes first
    expect(ws.getRow(2).getCell(1).value).toBe('السيد');
  });

  it('preserves exact insertion order when sortBy is inserted', async () => {
    const config: ExportConfig = {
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
      includeTotals: false,
      language: 'en',
      sortBy: 'inserted',
    };

    const wb = await buildExcelWorkbook(sampleSheet, config);
    const ws = wb.worksheets[0];
    // sampleSheet.workers has 2086 first, then 936
    expect(ws.getRow(2).getCell(1).value).toBe(2086);
    expect(ws.getRow(3).getCell(1).value).toBe(936);
  });
});
