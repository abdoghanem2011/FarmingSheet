import { generateId } from '../../utils/calculations';
import type { DetectedSession, OcrBBox } from './types';

export interface VoteEntry {
  count: number;
  maxConf: number;
  totalConf: number;
  rawText: string;
}

export interface LiveSessionSlot {
  id: string;
  minutes: number;
  votes: Record<number, VoteEntry>;
  seenFrames: number;
  lastSeenFrame: number;
  normBBox: OcrBBox;
  appTimestampLabel?: string;
  dateGroup?: string;
  isDuplicate: boolean;
  isLatestDate: boolean;
  locked: boolean;
  confidence: number;
  rawText: string;
}

function normalizeCaptionKey(label?: string): string | null {
  if (!label) return null;
  const norm = label.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!norm || norm === 'will retry') return null;
  return norm;
}

function toNormBBox(bbox: OcrBBox | undefined, width: number, height: number): OcrBBox {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  if (!bbox) {
    return { x0: 0, y0: 0, x1: 0, y1: 0 };
  }
  return {
    x0: Math.max(0, Math.min(1, bbox.x0 / w)),
    y0: Math.max(0, Math.min(1, bbox.y0 / h)),
    x1: Math.max(0, Math.min(1, bbox.x1 / w)),
    y1: Math.max(0, Math.min(1, bbox.y1 / h)),
  };
}

function normCenter(b: OcrBBox): { x: number; y: number } {
  return {
    x: (b.x0 + b.x1) / 2,
    y: (b.y0 + b.y1) / 2,
  };
}

function isCaptionCompatible(slotLabel?: string, nextLabel?: string): boolean {
  const aKey = normalizeCaptionKey(slotLabel);
  const bKey = normalizeCaptionKey(nextLabel);
  if (aKey && bKey) return aKey === bKey;
  const aWr = slotLabel?.toLowerCase() === 'will retry';
  const bWr = nextLabel?.toLowerCase() === 'will retry';
  if (aWr && bKey) return false;
  if (bWr && aKey) return false;
  return true;
}

function pickWinningVote(votes: Record<number, VoteEntry>): {
  minutes: number;
  entry: VoteEntry;
} {
  let bestMins = 0;
  let bestEntry: VoteEntry = { count: 0, maxConf: 0, totalConf: 0, rawText: '' };
  let bestScore = -1;

  for (const [key, entry] of Object.entries(votes)) {
    const mins = Number(key);
    const score = entry.count * 100 + entry.maxConf;
    if (score > bestScore) {
      bestScore = score;
      bestMins = mins;
      bestEntry = entry;
    }
  }

  return { minutes: bestMins, entry: bestEntry };
}

/**
 * Merges detections from one live video frame into the multi-frame consensus accumulator.
 * Consistent readings across frames automatically override single-frame glare misreads.
 */
export function mergeFrameIntoAccumulator(
  existingSlots: LiveSessionSlot[],
  frameSessions: DetectedSession[],
  frameSize: { width: number; height: number },
  frameIndex: number,
): LiveSessionSlot[] {
  const nextSlots: LiveSessionSlot[] = existingSlots.map((slot) => ({
    ...slot,
    votes: { ...slot.votes },
    normBBox: { ...slot.normBBox },
  }));

  const matchedSlotIds = new Set<string>();

  for (const det of frameSessions) {
    const detNorm = toNormBBox(det.bbox, frameSize.width, frameSize.height);
    const detCenter = normCenter(detNorm);
    const detKey = normalizeCaptionKey(det.appTimestampLabel);

    let match: LiveSessionSlot | null = null;

    // 1. Exact caption match first (handles hand drift between frames cleanly)
    if (detKey) {
      match =
        nextSlots.find(
          (slot) =>
            !matchedSlotIds.has(slot.id) &&
            normalizeCaptionKey(slot.appTimestampLabel) === detKey,
        ) ?? null;
    }

    // 2. Spatial proximity fallback (e.g. two "Will retry" tiles or bottom-row pills without captions)
    if (!match) {
      let bestDist = Number.POSITIVE_INFINITY;
      for (const slot of nextSlots) {
        if (matchedSlotIds.has(slot.id)) continue;
        if (!isCaptionCompatible(slot.appTimestampLabel, det.appTimestampLabel)) continue;

        const sc = normCenter(slot.normBBox);
        const dx = Math.abs(sc.x - detCenter.x);
        const dy = Math.abs(sc.y - detCenter.y);
        if (dx < 0.14 && dy < 0.08) {
          const dist = Math.hypot(dx, dy);
          if (dist < bestDist) {
            bestDist = dist;
            match = slot;
          }
        }
      }
    }

    const conf = Math.max(0, Math.min(100, Math.round(det.confidence ?? 0)));

    if (match) {
      matchedSlotIds.add(match.id);
      const prevVote = match.votes[det.minutes] ?? {
        count: 0,
        maxConf: 0,
        totalConf: 0,
        rawText: det.rawText,
      };
      match.votes[det.minutes] = {
        count: prevVote.count + 1,
        maxConf: Math.max(prevVote.maxConf, conf),
        totalConf: prevVote.totalConf + conf,
        rawText: conf >= prevVote.maxConf ? det.rawText : prevVote.rawText,
      };

      const winner = pickWinningVote(match.votes);
      match.minutes = winner.minutes;
      match.confidence = winner.entry.maxConf;
      match.rawText = winner.entry.rawText;
      match.seenFrames += 1;
      match.lastSeenFrame = frameIndex;
      match.locked = winner.entry.count >= 2 || winner.entry.maxConf >= 82;

      // Update AR overlay position smoothly to follow camera movement
      if (det.bbox) {
        match.normBBox = detNorm;
      }
      if (!match.appTimestampLabel && det.appTimestampLabel) {
        match.appTimestampLabel = det.appTimestampLabel;
        match.dateGroup = det.dateGroup;
      }
      if (det.isDuplicate) {
        match.isDuplicate = true;
      }
      if (det.isLatestDate === false) {
        match.isLatestDate = false;
      }
    } else {
      const newSlot: LiveSessionSlot = {
        id: det.id || generateId('live'),
        minutes: det.minutes,
        votes: {
          [det.minutes]: {
            count: 1,
            maxConf: conf,
            totalConf: conf,
            rawText: det.rawText,
          },
        },
        seenFrames: 1,
        lastSeenFrame: frameIndex,
        normBBox: detNorm,
        appTimestampLabel: det.appTimestampLabel,
        dateGroup: det.dateGroup,
        isDuplicate: Boolean(det.isDuplicate),
        isLatestDate: det.isLatestDate !== false,
        locked: conf >= 82,
        confidence: conf,
        rawText: det.rawText,
      };
      nextSlots.push(newSlot);
      matchedSlotIds.add(newSlot.id);
    }
  }

  return nextSlots;
}

/**
 * Converts accumulated live slots into DetectedSession[] sorted in 3-column grid reading order.
 */
export function accumulatorToDetectedSessions(
  slots: LiveSessionSlot[],
  targetSize: { width: number; height: number },
): DetectedSession[] {
  const sorted = [...slots].sort((a, b) => {
    const ya = (a.normBBox.y0 + a.normBBox.y1) / 2;
    const yb = (b.normBBox.y0 + b.normBBox.y1) / 2;
    if (Math.abs(ya - yb) > 0.06) {
      return ya - yb;
    }
    const xa = (a.normBBox.x0 + a.normBBox.x1) / 2;
    const xb = (b.normBBox.x0 + b.normBBox.x1) / 2;
    return xa - xb;
  });

  // Re-evaluate latest date group across the accumulated set
  const topDatedGroup = sorted.find(
    (s) => s.dateGroup && s.dateGroup !== 'Will retry',
  )?.dateGroup;

  return sorted.map((slot) => ({
    id: slot.id,
    minutes: slot.minutes,
    rawText: slot.rawText,
    appTimestampLabel: slot.appTimestampLabel,
    dateGroup: slot.dateGroup,
    confidence: slot.confidence,
    bbox: {
      x0: Math.round(slot.normBBox.x0 * targetSize.width),
      y0: Math.round(slot.normBBox.y0 * targetSize.height),
      x1: Math.round(slot.normBBox.x1 * targetSize.width),
      y1: Math.round(slot.normBBox.y1 * targetSize.height),
    },
    isDuplicate: slot.isDuplicate,
    isLatestDate: topDatedGroup
      ? !slot.dateGroup || slot.dateGroup === 'Will retry' || slot.dateGroup === topDatedGroup
      : slot.isLatestDate,
  }));
}
