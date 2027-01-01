import type { SessionEntry } from '../../types/models';
import { generateId } from '../../utils/calculations';
import type { DetectedSession, OcrBBox } from './types';

export interface OcrToken {
  text: string;
  confidence: number;
  bbox: OcrBBox;
}

export interface OcrPassInput {
  words: OcrToken[];
  lines: OcrToken[];
}

export interface CaptionAnchor {
  caption: ParsedCaption;
  bbox: OcrBBox;
  confidence: number;
}

export interface PillAnchoredResult {
  rawText: string;
  confidence: number;
  bbox: OcrBBox;
  caption: ParsedCaption;
}

export interface ParsedDuration {
  minutes: number;
  normalized: string;
  hasHoursPart: boolean;
}

export interface ParsedCaption {
  label: string;
  dateGroup: string;
  isWillRetry: boolean;
}

const MONTH_MAP: Record<string, string> = {
  jan: 'Jan',
  feb: 'Feb',
  mar: 'Mar',
  apr: 'Apr',
  may: 'May',
  jun: 'Jun',
  jul: 'Jul',
  aug: 'Aug',
  sep: 'Sep',
  oct: 'Oct',
  nov: 'Nov',
  dec: 'Dec',
};

function sanitizeCandidate(raw: string): string {
  let s = raw
    .trim()
    .replace(/[•·.,;'"`~^*()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Fix common end-of-word OCR confusion "rn" -> "m"
  s = s.replace(/rn\b/gi, 'm');

  // Fix leading T/t before "h" ("Th 11m" -> "1h 11m", "Th 41m" -> "1h 41m")
  s = s.replace(/^t(?=h\b)/i, '1');

  // Fix O/o -> 0 when adjacent to digits, h, or m
  s = s.replace(/(?<=\d)[Oo]|[Oo](?=\d|[hm]\b)/g, '0');

  // Fix l/I/| -> 1 when adjacent to digits or before h/m
  s = s.replace(/[lI|](?=\d|[hm]\b)/g, '1');
  s = s.replace(/(?<=\d)[lI|]/g, '1');

  // Second pass after replacements (e.g. "lO" -> "10", "1h O3m" -> "1h 03m")
  s = s.replace(/(?<=\d)[Oo]|[Oo](?=\d|[hm]\b)/g, '0');
  s = s.replace(/[lI|](?=\d|[hm]\b)/g, '1');

  return s.toLowerCase();
}

/**
 * Parses a Minute Data duration pill such as "2h", "1h 28m", "1h 3m", "54m", "1h".
 * Rejects clock times ("9:09 AM"), plain numbers ("910", "208"), and invalid ranges (>120m).
 */
export function parseDurationToken(raw: string): ParsedDuration | null {
  if (!raw || typeof raw !== 'string') return null;

  // Reject clock times or AM/PM tokens immediately
  if (/:/.test(raw) || /\b(am|pm)\b/i.test(raw)) return null;

  // Require at least one real ASCII digit so garbage words like "IRN" or "Im" never become "1m"
  if (!/\d/.test(raw)) return null;

  const cleaned = sanitizeCandidate(raw);
  if (!cleaned) return null;

  // Reject if there are leftover letters outside h/m
  if (/[^0-9hm\s]/.test(cleaned)) return null;

  // Pattern 1: "1h 28m" or "1h28m" or "2h 0m"
  const hmMatch = cleaned.match(/^([0-2])\s*h\s*(\d{1,2})\s*m$/);
  if (hmMatch) {
    const h = Number(hmMatch[1]);
    const m = Number(hmMatch[2]);
    if (m > 59) return null;
    const total = h * 60 + m;
    if (total < 1 || total > 120) return null;
    return {
      minutes: total,
      normalized: m === 0 ? `${h}h` : `${h}h ${m}m`,
      hasHoursPart: true,
    };
  }

  // Pattern 2: "2h" or "1h"
  const hMatch = cleaned.match(/^([12])\s*h$/);
  if (hMatch) {
    const h = Number(hMatch[1]);
    return {
      minutes: h * 60,
      normalized: `${h}h`,
      hasHoursPart: true,
    };
  }

  // Pattern 3: "54m" (allow 1-120m when explicitly suffixed with m)
  const mMatch = cleaned.match(/^(\d{1,3})\s*m$/);
  if (mMatch) {
    const m = Number(mMatch[1]);
    if (m < 1 || m > 120) return null;
    return {
      minutes: m,
      normalized: `${m}m`,
      hasHoursPart: false,
    };
  }

  return null;
}

/**
 * Parses a caption line directly below a Minute Data tile:
 * - "Will retry"
 * - "Dec 23 · 9:09 AM" / "Dec 21 - 8:17 AM"
 */
export function parseCaptionLine(raw: string): ParsedCaption | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;

  if (/\bwill\s*retry\b/i.test(trimmed)) {
    return {
      label: 'Will retry',
      dateGroup: 'Will retry',
      isWillRetry: true,
    };
  }

  const dateMatch = trimmed.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b(?:\s*[·•\-–—,]\s*(\d{1,2}:\d{2}\s*(?:am|pm)?))?/i,
  );
  if (dateMatch) {
    const monthKey = dateMatch[1].slice(0, 3).toLowerCase();
    const month = MONTH_MAP[monthKey];
    const day = Number(dateMatch[2]);
    if (!month || day < 1 || day > 31) return null;

    const dateGroup = `${month} ${day}`;
    const timePart = dateMatch[3]
      ? dateMatch[3].toUpperCase().replace(/\s+/g, ' ').trim()
      : undefined;

    return {
      label: timePart ? `${dateGroup} · ${timePart}` : dateGroup,
      dateGroup,
      isWillRetry: false,
    };
  }

  return null;
}

function bboxCenter(b: OcrBBox): { x: number; y: number; w: number; h: number } {
  return {
    x: (b.x0 + b.x1) / 2,
    y: (b.y0 + b.y1) / 2,
    w: Math.max(1, b.x1 - b.x0),
    h: Math.max(1, b.y1 - b.y0),
  };
}

function mergeBBox(a: OcrBBox, b: OcrBBox): OcrBBox {
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

function bboxesNear(a: OcrBBox, b: OcrBBox, imageWidth: number, imageHeight: number): boolean {
  const ca = bboxCenter(a);
  const cb = bboxCenter(b);

  const overlapX = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
  const overlapY = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  if (overlapX > 0 && overlapY > 0) {
    const overlapArea = overlapX * overlapY;
    const minArea = Math.min(ca.w * ca.h, cb.w * cb.h);
    if (overlapArea / minArea >= 0.25) return true;
  }

  const dx = Math.abs(ca.x - cb.x);
  const dy = Math.abs(ca.y - cb.y);
  return dx < imageWidth * 0.1 && dy < imageHeight * 0.04;
}

interface RawCandidate {
  minutes: number;
  rawText: string;
  normalized: string;
  hasHoursPart: boolean;
  confidence: number;
  bbox: OcrBBox;
  anchoredCaption?: ParsedCaption;
  fromPillCrop?: boolean;
}

export function findHeaderCutoffY(lines: OcrToken[]): number {
  let cutoffY = 0;
  for (const line of lines) {
    if (/\ball\s+sessions\b/i.test(line.text)) {
      cutoffY = Math.max(cutoffY, line.bbox.y1);
    } else if (/uploads\s+resume/i.test(line.text)) {
      cutoffY = Math.max(cutoffY, line.bbox.y1);
    }
  }
  return cutoffY;
}

export function extractCaptionsFromPass(
  pass: OcrPassInput,
  cutoffY: number,
  imageSize: { width: number; height: number },
): CaptionAnchor[] {
  const raw: CaptionAnchor[] = [];
  for (const line of pass.lines) {
    if (line.bbox.y1 <= cutoffY) continue;
    const caption = parseCaptionLine(line.text);
    if (caption) {
      raw.push({ caption, bbox: line.bbox, confidence: line.confidence });
    }
  }

  const deduped: CaptionAnchor[] = [];
  for (const cap of [...raw].sort((a, b) => b.confidence - a.confidence)) {
    const exists = deduped.some((m) =>
      bboxesNear(m.bbox, cap.bbox, imageSize.width, imageSize.height),
    );
    if (!exists) deduped.push(cap);
  }
  return deduped;
}

function extractCandidatesFromPass(
  pass: OcrPassInput,
  imageSize: { width: number; height: number },
  cutoffY: number,
): { durations: RawCandidate[]; captions: CaptionAnchor[] } {
  const durations: RawCandidate[] = [];
  const captions: CaptionAnchor[] = [];

  for (const line of pass.lines) {
    if (line.bbox.y1 <= cutoffY) continue;
    const caption = parseCaptionLine(line.text);
    if (caption) {
      captions.push({ caption, bbox: line.bbox, confidence: line.confidence });
      continue;
    }
    const dur = parseDurationToken(line.text);
    if (dur) {
      durations.push({
        minutes: dur.minutes,
        rawText: line.text.trim(),
        normalized: dur.normalized,
        hasHoursPart: dur.hasHoursPart,
        confidence: line.confidence,
        bbox: line.bbox,
      });
    }
  }

  const words = pass.words
    .filter((w) => w.bbox.y1 > cutoffY && w.text.trim().length > 0)
    .sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);

  const consumedPairIndices = new Set<number>();

  for (let i = 0; i < words.length; i++) {
    const w1 = words[i];
    const c1 = bboxCenter(w1.bbox);

    for (let j = i + 1; j < words.length; j++) {
      const w2 = words[j];
      const c2 = bboxCenter(w2.bbox);
      const dy = Math.abs(c1.y - c2.y);
      const avgH = (c1.h + c2.h) / 2;
      if (dy > avgH * 0.75) continue;

      const gapX = w2.bbox.x0 - w1.bbox.x1;
      if (gapX < -avgH * 0.3 || gapX > imageSize.width * 0.08) continue;

      const combinedText = `${w1.text.trim()} ${w2.text.trim()}`;
      const pairDur = parseDurationToken(combinedText);
      if (pairDur && pairDur.hasHoursPart) {
        durations.push({
          minutes: pairDur.minutes,
          rawText: combinedText,
          normalized: pairDur.normalized,
          hasHoursPart: true,
          confidence: (w1.confidence + w2.confidence) / 2,
          bbox: mergeBBox(w1.bbox, w2.bbox),
        });
        consumedPairIndices.add(i);
        consumedPairIndices.add(j);
        break;
      }
    }
  }

  for (let i = 0; i < words.length; i++) {
    if (consumedPairIndices.has(i)) continue;
    const w = words[i];
    const dur = parseDurationToken(w.text);
    if (dur) {
      durations.push({
        minutes: dur.minutes,
        rawText: w.text.trim(),
        normalized: dur.normalized,
        hasHoursPart: dur.hasHoursPart,
        confidence: w.confidence,
        bbox: w.bbox,
      });
    }
  }

  return { durations, captions };
}

function normalizeLabelForDupCheck(label: string): string {
  return label.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function extractSessionsFromOcr(
  passes: OcrPassInput[],
  imageSize: { width: number; height: number },
  existingSessions: SessionEntry[],
  pillResults: PillAnchoredResult[] = [],
): DetectedSession[] {
  const cutoffY = passes.reduce((maxY, p) => Math.max(maxY, findHeaderCutoffY(p.lines)), 0);

  const allDurations: RawCandidate[] = [];
  const allCaptions: CaptionAnchor[] = [];

  for (const pass of passes) {
    const { durations, captions } = extractCandidatesFromPass(pass, imageSize, cutoffY);
    allDurations.push(...durations);
    allCaptions.push(...captions);
  }

  // Add caption-anchored Pass B pill-crop results (higher accuracy on dark M. tiles)
  for (const pr of pillResults) {
    const parsed = parseDurationToken(pr.rawText);
    if (!parsed) continue;
    allDurations.push({
      minutes: parsed.minutes,
      rawText: pr.rawText.trim(),
      normalized: parsed.normalized,
      hasHoursPart: parsed.hasHoursPart,
      confidence: pr.confidence,
      bbox: pr.bbox,
      anchoredCaption: pr.caption,
      fromPillCrop: true,
    });
  }

  // Merge duplicate duration detections across passes:
  // 1) Prefer Pass B pill-crop detections over raw Pass A full-page detections on dark tiles
  //    (except on "Will retry" photo tiles where high-confidence Pass A can be cleaner)
  // 2) Prefer detections with hours part ("1h 28m" over partial "28m")
  // 3) Then higher confidence
  const mergedDurations: RawCandidate[] = [];
  const sortedCandidates = [...allDurations].sort((a, b) => {
    const aIsCleanPill = Boolean(a.fromPillCrop && !a.anchoredCaption?.isWillRetry);
    const bIsCleanPill = Boolean(b.fromPillCrop && !b.anchoredCaption?.isWillRetry);
    if (aIsCleanPill !== bIsCleanPill) return aIsCleanPill ? -1 : 1;
    if (a.hasHoursPart !== b.hasHoursPart) return a.hasHoursPart ? -1 : 1;
    return b.confidence - a.confidence;
  });

  for (const cand of sortedCandidates) {
    const existing = mergedDurations.find((m) =>
      bboxesNear(m.bbox, cand.bbox, imageSize.width, imageSize.height),
    );
    if (!existing) {
      mergedDurations.push(cand);
    } else if (!existing.anchoredCaption && cand.anchoredCaption) {
      existing.anchoredCaption = cand.anchoredCaption;
    }
  }

  // Deduplicate captions across passes
  const mergedCaptions: CaptionAnchor[] = [];
  for (const cap of [...allCaptions].sort((a, b) => b.confidence - a.confidence)) {
    const exists = mergedCaptions.some((m) =>
      bboxesNear(m.bbox, cap.bbox, imageSize.width, imageSize.height),
    );
    if (!exists) mergedCaptions.push(cap);
  }

  const maxCaptionDistY = imageSize.height * 0.25;
  const maxCaptionDistX = imageSize.width * 0.16;

  const existingLabels = new Set(
    existingSessions
      .map((s) => s.appTimestampLabel)
      .filter((l): l is string => Boolean(l && l.trim()))
      .map(normalizeLabelForDupCheck)
      .filter((l) => l !== 'will retry'),
  );

  const paired: DetectedSession[] = mergedDurations.map((dur) => {
    let matchedCaption = dur.anchoredCaption ?? null;

    if (!matchedCaption) {
      const dc = bboxCenter(dur.bbox);
      let bestCaption: CaptionAnchor | null = null;
      let bestScore = Number.POSITIVE_INFINITY;

      for (const cap of mergedCaptions) {
        const cc = bboxCenter(cap.bbox);
        const dy = cc.y - dc.y;
        if (dy <= 0 || dy > maxCaptionDistY) continue;
        const dx = Math.abs(cc.x - dc.x);
        if (dx > maxCaptionDistX) continue;
        const score = dy + dx * 1.5;
        if (score < bestScore) {
          bestScore = score;
          bestCaption = cap;
        }
      }
      matchedCaption = bestCaption?.caption ?? null;
    }

    const appTimestampLabel = matchedCaption?.label;
    const dateGroup = matchedCaption?.dateGroup;
    const isDuplicate = Boolean(
      appTimestampLabel &&
        !matchedCaption?.isWillRetry &&
        existingLabels.has(normalizeLabelForDupCheck(appTimestampLabel)),
    );

    return {
      id: generateId('ocr'),
      minutes: dur.minutes,
      rawText: dur.rawText,
      appTimestampLabel,
      dateGroup,
      confidence: Math.round(dur.confidence),
      bbox: dur.bbox,
      isDuplicate,
      isLatestDate: true,
    };
  });

  // Sort in 3-column grid reading order: row bands top-to-bottom, then left-to-right
  const rowTolerance = imageSize.height * 0.06;
  paired.sort((a, b) => {
    const ya = a.bbox ? (a.bbox.y0 + a.bbox.y1) / 2 : 0;
    const yb = b.bbox ? (b.bbox.y0 + b.bbox.y1) / 2 : 0;
    if (Math.abs(ya - yb) > rowTolerance) {
      return ya - yb;
    }
    const xa = a.bbox ? (a.bbox.x0 + a.bbox.x1) / 2 : 0;
    const xb = b.bbox ? (b.bbox.x0 + b.bbox.x1) / 2 : 0;
    return xa - xb;
  });

  const topDatedGroup = paired.find(
    (s) => s.dateGroup && s.dateGroup !== 'Will retry',
  )?.dateGroup;

  if (topDatedGroup) {
    for (const s of paired) {
      if (!s.dateGroup || s.dateGroup === 'Will retry' || s.dateGroup === topDatedGroup) {
        s.isLatestDate = true;
      } else {
        s.isLatestDate = false;
      }
    }
  }

  return paired;
}
