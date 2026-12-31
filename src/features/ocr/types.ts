import type { WorkerRecord } from '../../types/models';

export interface OcrBBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface DetectedSession {
  id: string;
  minutes: number;
  rawText: string;
  appTimestampLabel?: string;
  dateGroup?: string;
  confidence?: number;
  bbox?: OcrBBox;
  isDuplicate?: boolean;
  isLatestDate?: boolean;
}

export interface OcrProgress {
  status: string;
  progress: number;
}

export interface OcrScanOutput {
  sessions: DetectedSession[];
  previewUrl: string;
  imageWidth: number;
  imageHeight: number;
  durationMs: number;
}

/**
 * Extension point for OCR scanning plugins inside WorkerDetailSheet.
 */
export interface OcrScannerPlugin {
  id: string;
  label: { ar: string; en: string };
  scanSessions(image: Blob, worker: WorkerRecord): Promise<OcrScanOutput>;
}
