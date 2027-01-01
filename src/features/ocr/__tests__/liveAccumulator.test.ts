import { describe, expect, it } from 'vitest';
import {
  accumulatorToDetectedSessions,
  mergeFrameIntoAccumulator,
  type LiveSessionSlot,
} from '../liveAccumulator';
import type { DetectedSession } from '../types';

const FRAME = { width: 1000, height: 1000 };

function det(
  minutes: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  opts: Partial<DetectedSession> = {},
): DetectedSession {
  return {
    id: opts.id ?? `d_${minutes}_${x0}_${y0}`,
    minutes,
    rawText: opts.rawText ?? `${minutes}m`,
    confidence: opts.confidence ?? 60,
    bbox: { x0, y0, x1, y1 },
    appTimestampLabel: opts.appTimestampLabel,
    dateGroup: opts.dateGroup,
    isDuplicate: opts.isDuplicate ?? false,
    isLatestDate: opts.isLatestDate ?? true,
  };
}

describe('liveAccumulator', () => {
  it('locks in by consensus voting and overrides a single noisy glare misread', () => {
    let slots: LiveSessionSlot[] = [];

    // Frame 1: noisy single glare misread of 54m -> 84m (low conf 45)
    slots = mergeFrameIntoAccumulator(
      slots,
      [det(84, 100, 500, 200, 540, { confidence: 45, appTimestampLabel: 'Dec 23 · 8:15 AM', dateGroup: 'Dec 23' })],
      FRAME,
      1,
    );
    expect(slots).toHaveLength(1);
    expect(slots[0].minutes).toBe(84);
    expect(slots[0].locked).toBe(false);

    // Frame 2: clean read 54m (conf 72) — still 1 vs 1, higher conf wins!
    slots = mergeFrameIntoAccumulator(
      slots,
      [det(54, 110, 505, 210, 545, { confidence: 72, appTimestampLabel: 'Dec 23 · 8:15 AM', dateGroup: 'Dec 23' })],
      FRAME,
      2,
    );
    expect(slots).toHaveLength(1);
    expect(slots[0].minutes).toBe(54);

    // Frame 3: confirmed 54m again -> locked = true!
    slots = mergeFrameIntoAccumulator(
      slots,
      [det(54, 115, 510, 215, 550, { confidence: 68, appTimestampLabel: 'Dec 23 · 8:15 AM', dateGroup: 'Dec 23' })],
      FRAME,
      3,
    );
    expect(slots).toHaveLength(1);
    expect(slots[0].minutes).toBe(54);
    expect(slots[0].locked).toBe(true);
    expect(slots[0].seenFrames).toBe(3);
  });

  it('locks immediately on high-confidence detections (>= 82)', () => {
    const slots = mergeFrameIntoAccumulator(
      [],
      [det(50, 700, 300, 800, 340, { confidence: 93, appTimestampLabel: 'Dec 23 · 9:09 AM', dateGroup: 'Dec 23' })],
      FRAME,
      1,
    );
    expect(slots).toHaveLength(1);
    expect(slots[0].locked).toBe(true);
  });

  it('matches by exact caption even when hand shifts significantly across frames', () => {
    let slots = mergeFrameIntoAccumulator(
      [],
      [det(53, 700, 500, 800, 540, { confidence: 70, appTimestampLabel: 'Dec 22 · 8:50 AM', dateGroup: 'Dec 22' })],
      FRAME,
      1,
    );
    // Shifted > 0.20 horizontally
    slots = mergeFrameIntoAccumulator(
      slots,
      [det(53, 450, 400, 550, 440, { confidence: 75, appTimestampLabel: 'Dec 22 · 8:50 AM', dateGroup: 'Dec 22' })],
      FRAME,
      2,
    );
    expect(slots).toHaveLength(1);
    expect(slots[0].locked).toBe(true);
    expect(slots[0].normBBox.x0).toBeCloseTo(0.45, 2);
  });

  it('keeps two side-by-side Will retry tiles separate', () => {
    const slots = mergeFrameIntoAccumulator(
      [],
      [
        det(120, 80, 300, 180, 340, { confidence: 88, appTimestampLabel: 'Will retry', dateGroup: 'Will retry' }),
        det(88, 400, 300, 520, 340, { confidence: 91, appTimestampLabel: 'Will retry', dateGroup: 'Will retry' }),
      ],
      FRAME,
      1,
    );
    expect(slots).toHaveLength(2);
    expect(slots.map((s) => s.minutes)).toEqual([120, 88]);
  });

  it('exports accumulated slots in 3-column grid reading order with latest-date flags', () => {
    const slots = mergeFrameIntoAccumulator(
      [],
      [
        det(53, 700, 520, 800, 560, { confidence: 90, appTimestampLabel: 'Dec 22 · 8:50 AM', dateGroup: 'Dec 22' }),
        det(50, 700, 300, 800, 340, { confidence: 90, appTimestampLabel: 'Dec 23 · 9:09 AM', dateGroup: 'Dec 23' }),
        det(120, 100, 300, 200, 340, { confidence: 90, appTimestampLabel: 'Will retry', dateGroup: 'Will retry' }),
      ],
      FRAME,
      1,
    );

    const out = accumulatorToDetectedSessions(slots, { width: 1080, height: 1920 });
    expect(out.map((s) => s.minutes)).toEqual([120, 50, 53]);
    expect(out.map((s) => s.isLatestDate)).toEqual([true, true, false]);
    expect(out[0].bbox?.x0).toBe(108);
  });
});
