import type { WorkerRecord } from '../../types/models';

export interface DetectedSession {
  minutes: number;
  appTimestampLabel?: string;
  confidence?: number;
}

export interface OcrScanResult {
  sessions: DetectedSession[];
  rawText?: string;
  capturedAt: number;
}

/**
 * Extension point for v2 "Scan Today's Recordings" OCR support.
 * Implementations can plug directly into WorkerDetailSheet's `ocrSlot`
 * without refactoring storage, calculations, or sheet export logic.
 */
export interface OcrScannerPlugin {
  id: string;
  label: { ar: string; en: string };
  scanSessions(image: Blob, worker: WorkerRecord): Promise<OcrScanResult>;
}
