import type { Worker as TesseractWorker, Page } from 'tesseract.js';
import type { SessionEntry } from '../../types/models';
import { extractSessionsFromOcr, type OcrPassInput, type OcrToken } from './parser';
import {
  loadImageFromBlob,
  preprocessCanvas,
  renderAnnotatedPreview,
  renderCroppedSourceCanvas,
} from './preprocess';
import type { OcrProgress, OcrScanOutput } from './types';

const WARMED_STORAGE_KEY = 'farming_sheet_ocr_warmed_v1';

let workerPromise: Promise<TesseractWorker> | null = null;
let workerReady = false;
let activeLogger: ((msg: OcrProgress) => void) | null = null;

export function isOcrEngineWarmed(): boolean {
  if (workerReady) return true;
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(WARMED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

async function getWorker(onProgress?: (progress: OcrProgress) => void): Promise<TesseractWorker> {
  if (onProgress) {
    activeLogger = onProgress;
  }
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM, PSM } = await import('tesseract.js');
      const worker = await createWorker('eng', OEM.LSTM_ONLY, {
        logger: (m) => {
          if (activeLogger) {
            activeLogger({
              status: m.status,
              progress: typeof m.progress === 'number' ? m.progress : 0,
            });
          }
        },
      });
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        preserve_interword_spaces: '1',
      });
      workerReady = true;
      try {
        localStorage.setItem(WARMED_STORAGE_KEY, '1');
      } catch {
        // ignore storage errors in private mode
      }
      return worker;
    })().catch((err) => {
      workerPromise = null;
      workerReady = false;
      throw err;
    });
  }
  return workerPromise;
}

export async function warmUpOcrEngine(
  onProgress?: (progress: OcrProgress) => void,
): Promise<void> {
  try {
    await getWorker(onProgress);
    onProgress?.({ status: 'ready', progress: 1 });
  } finally {
    activeLogger = null;
  }
}

function pageToPassInput(page: Page): OcrPassInput {
  const lines: OcrToken[] = [];
  const words: OcrToken[] = [];

  if (Array.isArray(page.blocks)) {
    for (const block of page.blocks) {
      for (const paragraph of block.paragraphs ?? []) {
        for (const line of paragraph.lines ?? []) {
          if (line.text?.trim()) {
            lines.push({
              text: line.text.trim(),
              confidence: line.confidence ?? 0,
              bbox: {
                x0: line.bbox.x0,
                y0: line.bbox.y0,
                x1: line.bbox.x1,
                y1: line.bbox.y1,
              },
            });
          }
          for (const word of line.words ?? []) {
            if (word.text?.trim()) {
              words.push({
                text: word.text.trim(),
                confidence: word.confidence ?? 0,
                bbox: {
                  x0: word.bbox.x0,
                  y0: word.bbox.y0,
                  x1: word.bbox.x1,
                  y1: word.bbox.y1,
                },
              });
            }
          }
        }
      }
    }
  }

  return { lines, words };
}

export interface ScanOptions {
  topCropRatio?: number;
  bottomCropRatio?: number;
  onProgress?: (progress: OcrProgress) => void;
}

export async function scanMinuteDataImage(
  blob: Blob,
  existingSessions: SessionEntry[],
  options: ScanOptions = {},
): Promise<OcrScanOutput> {
  const startTime = performance.now();
  const report = options.onProgress;

  report?.({ status: 'loading', progress: 0.05 });

  try {
    const img = await loadImageFromBlob(blob);
    const sourceCanvas = renderCroppedSourceCanvas(img, {
      maxWidth: 1280,
      topCropRatio: options.topCropRatio ?? 0,
      bottomCropRatio: options.bottomCropRatio ?? 0,
    });

    const worker = await getWorker((m) => {
      // Scale engine loading progress into 0.05..0.35
      const scaled = m.status === 'recognizing text' ? 0.35 : Math.min(0.35, 0.05 + m.progress * 0.3);
      report?.({ status: m.status, progress: scaled });
    });

    // Pass 1: Inverted contrast-stretched grayscale (best for clean dark-mode Minute Data tiles)
    report?.({ status: 'recognizing text', progress: 0.4 });
    const pass1Canvas = preprocessCanvas(sourceCanvas, { invert: true, binarize: false });
    activeLogger = (m) => {
      if (m.status === 'recognizing text') {
        report?.({ status: m.status, progress: 0.4 + m.progress * 0.28 });
      }
    };
    const res1 = await worker.recognize(pass1Canvas, {}, { blocks: true, text: true });
    const pass1 = pageToPassInput(res1.data);

    // Pass 2: Inverted binarized (catches white duration pills on bright/busy photo thumbnails)
    const pass2Canvas = preprocessCanvas(sourceCanvas, { invert: true, binarize: true });
    activeLogger = (m) => {
      if (m.status === 'recognizing text') {
        report?.({ status: m.status, progress: 0.68 + m.progress * 0.28 });
      }
    };
    const res2 = await worker.recognize(pass2Canvas, {}, { blocks: true, text: true });
    const pass2 = pageToPassInput(res2.data);

    const sessions = extractSessionsFromOcr(
      [pass1, pass2],
      { width: sourceCanvas.width, height: sourceCanvas.height },
      existingSessions,
    );

    const previewUrl = renderAnnotatedPreview(sourceCanvas, sessions);
    report?.({ status: 'done', progress: 1 });

    return {
      sessions,
      previewUrl,
      imageWidth: sourceCanvas.width,
      imageHeight: sourceCanvas.height,
      durationMs: Math.round(performance.now() - startTime),
    };
  } finally {
    activeLogger = null;
  }
}
