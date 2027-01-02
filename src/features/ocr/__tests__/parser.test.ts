import { describe, expect, it } from 'vitest';
import type { SessionEntry } from '../../../types/models';
import {
  extractSessionsFromOcr,
  parseCaptionLine,
  parseDurationToken,
  type OcrToken,
} from '../parser';

function tok(text: string, x0: number, y0: number, x1: number, y1: number, confidence = 92): OcrToken {
  return { text, confidence, bbox: { x0, y0, x1, y1 } };
}

describe('OCR parser', () => {
  it('parses valid Minute Data duration tokens and fixes safe OCR noise', () => {
    expect(parseDurationToken('2h')?.minutes).toBe(120);
    expect(parseDurationToken('1h')?.minutes).toBe(60);
    expect(parseDurationToken('1h 28m')?.minutes).toBe(88);
    expect(parseDurationToken('1h28m')?.minutes).toBe(88);
    expect(parseDurationToken('1h 3m')?.minutes).toBe(63);
    expect(parseDurationToken('54m')?.minutes).toBe(54);
    expect(parseDurationToken('1m')?.minutes).toBe(1);
    expect(parseDurationToken('120m')?.minutes).toBe(120);

    // Safe OCR confusions
    expect(parseDurationToken('lh 41m')?.minutes).toBe(101);
    expect(parseDurationToken('Th 41m')?.minutes).toBe(101);
    expect(parseDurationToken('Th 4Im')?.minutes).toBe(101);
    expect(parseDurationToken('Th 11m')?.minutes).toBe(71);
    expect(parseDurationToken('5Om')?.minutes).toBe(50);
    expect(parseDurationToken('1h O3m')?.minutes).toBe(63);
    expect(parseDurationToken('54rn')?.minutes).toBe(54);
    expect(parseDurationToken('(50m)')?.minutes).toBe(50);
  });

  it('rejects clock times, plain numbers, headers, and out-of-range durations', () => {
    expect(parseDurationToken('9:09 AM')).toBeNull();
    expect(parseDurationToken('910')).toBeNull();
    expect(parseDurationToken('208')).toBeNull();
    expect(parseDurationToken('1h 65m')).toBeNull();
    expect(parseDurationToken('3h')).toBeNull();
    expect(parseDurationToken('0m')).toBeNull();
    expect(parseDurationToken('121m')).toBeNull();
    expect(parseDurationToken('M.')).toBeNull();
    expect(parseDurationToken('Accepted')).toBeNull();
    expect(parseDurationToken('IRN')).toBeNull();
    expect(parseDurationToken('Im')).toBeNull();
  });

  it('parses Minute Data caption lines', () => {
    expect(parseCaptionLine('Will retry')).toEqual({
      label: 'Will retry',
      dateGroup: 'Will retry',
      isWillRetry: true,
    });
    expect(parseCaptionLine('will  retry')).toEqual({
      label: 'Will retry',
      dateGroup: 'Will retry',
      isWillRetry: true,
    });
    expect(parseCaptionLine('Dec 23 · 9:09 AM')).toEqual({
      label: 'Dec 23 · 9:09 AM',
      dateGroup: 'Dec 23',
      isWillRetry: false,
    });
    expect(parseCaptionLine('Dec 21 - 8:17 AM')).toEqual({
      label: 'Dec 21 · 8:17 AM',
      dateGroup: 'Dec 21',
      isWillRetry: false,
    });
    expect(parseCaptionLine('All sessions')).toBeNull();
    expect(parseCaptionLine('Not uploaded')).toBeNull();
  });

  it('extracts 3-column grid sessions, ignores header above All sessions, pairs captions, and merges passes', () => {
    const imgSize = { width: 1000, height: 1000 };

    const pass1Lines: OcrToken[] = [
      // Header stats above "All sessions" — should be ignored
      tok('Accepted 910', 100, 120, 300, 150),
      tok('1h 15m', 100, 180, 200, 210), // bogus token above header
      tok('All sessions', 60, 250, 280, 280),

      // Row 1 captions
      tok('Will retry', 70, 460, 230, 485),
      tok('Will retry', 410, 460, 570, 485),
      tok('Dec 23 · 9:09 AM', 710, 460, 920, 485),

      // Row 2 captions (older date Dec 22)
      tok('Dec 22 · 8:50 AM', 70, 680, 280, 705),
    ];

    const pass1Words: OcrToken[] = [
      // Row 1 durations (note tile 2 split into "1h" + "28m")
      tok('2h', 90, 400, 140, 430, 95),
      tok('1h', 410, 400, 450, 430, 90),
      tok('28m', 458, 400, 520, 430, 93),
      tok('50m', 740, 400, 810, 430, 88),

      // Row 2 duration
      tok('53m', 90, 620, 160, 650, 91),
    ];

    // Pass 2 detects tile 3 slightly higher confidence, and overlaps tile 2 with partial "28m"
    const pass2Words: OcrToken[] = [
      tok('28m', 460, 402, 522, 432, 97), // should NOT override "1h 28m"
      tok('50m', 742, 401, 812, 431, 96),
    ];

    const existing: SessionEntry[] = [
      {
        id: 's1',
        minutes: 50,
        recordedAt: 1,
        round: 1,
        source: 'ocr',
        appTimestampLabel: 'Dec 23 · 9:09 AM',
      },
    ];

    const sessions = extractSessionsFromOcr(
      [
        { words: pass1Words, lines: pass1Lines },
        { words: pass2Words, lines: [] },
      ],
      imgSize,
      existing,
    );

    expect(sessions.map((s) => s.minutes)).toEqual([120, 88, 50, 53]);
    expect(sessions.map((s) => s.appTimestampLabel)).toEqual([
      'Will retry',
      'Will retry',
      'Dec 23 · 9:09 AM',
      'Dec 22 · 8:50 AM',
    ]);
    // Duplicate flag only on exact dated match (not generic "Will retry")
    expect(sessions.map((s) => s.isDuplicate)).toEqual([false, false, true, false]);
    // Latest date flag: Will retry + Dec 23 are latest; Dec 22 is older
    expect(sessions.map((s) => s.isLatestDate)).toEqual([true, true, true, false]);
  });

  it('prefers Pass B pill-crop result over noisy Pass A detection on dark tiles', () => {
    const imgSize = { width: 1080, height: 1920 };
    const passA = {
      words: [
        tok('84m', 80, 620, 180, 660, 65), // capsule-merged Pass A misread of 54m
        tok('2h', 80, 380, 140, 420, 96), // clean Will retry Pass A read
      ],
      lines: [
        tok('Will retry', 60, 450, 220, 480, 92),
        tok('Dec 23 · 8:15 AM', 60, 690, 280, 720, 90),
      ],
    };

    const passB = [
      {
        rawText: '54m',
        confidence: 88,
        bbox: { x0: 82, y0: 622, x1: 178, y1: 658 },
        caption: { label: 'Dec 23 · 8:15 AM', dateGroup: 'Dec 23', isWillRetry: false },
      },
    ];

    const sessions = extractSessionsFromOcr([passA], imgSize, [], passB);
    expect(sessions.map((s) => s.minutes)).toEqual([120, 54]);
    expect(sessions.map((s) => s.appTimestampLabel)).toEqual(['Will retry', 'Dec 23 · 8:15 AM']);
  });

  it('flags OCR duplicates logged by an earlier finished holder of the same phone ID', () => {
    const imgSize = { width: 1080, height: 1920 };
    const earlierHolderSessions: SessionEntry[] = [
      {
        id: 'prev_1',
        minutes: 81,
        recordedAt: 1,
        round: 1,
        source: 'ocr',
        appTimestampLabel: 'Dec 23 · 8:15 AM',
      },
    ];
    const passB = [
      {
        rawText: '1h 21m',
        confidence: 90,
        bbox: { x0: 80, y0: 400, x1: 200, y1: 440 },
        caption: { label: 'Dec 23 · 8:15 AM', dateGroup: 'Dec 23', isWillRetry: false },
      },
      {
        rawText: '1h 6m',
        confidence: 92,
        bbox: { x0: 400, y0: 400, x1: 520, y1: 440 },
        caption: { label: 'Dec 23 · 10:30 AM', dateGroup: 'Dec 23', isWillRetry: false },
      },
    ];
    const sessions = extractSessionsFromOcr([{ words: [], lines: [] }], imgSize, earlierHolderSessions, passB);
    expect(sessions.map((s) => s.isDuplicate)).toEqual([true, false]);
  });
});
