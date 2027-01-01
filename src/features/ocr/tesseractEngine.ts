import type { Worker as TesseractWorker, Page } from 'tesseract.js';
import type { SessionEntry } from '../../types/models';
import {
  extractCaptionsFromPass,
  extractSessionsFromOcr,
  findHeaderCutoffY,
  type OcrPassInput,
  type OcrToken,
  type PillAnchoredResult,
} from './parser';
import {
  extractPillCropCanvas,
  loadImageFromBlob,
  preprocessBgDivCanvas,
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
      const { createWorker, OEM } = await import('tesseract.js');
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
    const { PSM } = await import('tesseract.js');
    const img = await loadImageFromBlob(blob);
    const sourceCanvas = renderCroppedSourceCanvas(img, {
      minWidth: 1080,
      maxWidth: 1280,
      topCropRatio: options.topCropRatio ?? 0,
      bottomCropRatio: options.bottomCropRatio ?? 0,
    });

    const worker = await getWorker((m) => {
      const scaled =
        m.status === 'recognizing text' ? 0.32 : Math.min(0.32, 0.05 + m.progress * 0.27);
      report?.({ status: m.status, progress: scaled });
    });

    // Pass A: Full-page background-subtracted pass (SPARSE_TEXT, no whitelist)
    // Finds "All sessions" cutoff, every caption ("Will retry", "Dec 23 · 9:09 AM"),
    // and fallback durations (e.g. bottom-row tiles whose captions are off-screen).
    report?.({ status: 'recognizing text', progress: 0.36 });
    const { bgDivCanvas, invGray, width, height } = preprocessBgDivCanvas(sourceCanvas);

    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      tessedit_char_whitelist: '',
      preserve_interword_spaces: '1',
    });

    activeLogger = (m) => {
      if (m.status === 'recognizing text') {
        report?.({ status: m.status, progress: 0.36 + m.progress * 0.26 });
      }
    };
    const fullRes = await worker.recognize(bgDivCanvas, {}, { blocks: true, text: true });
    const fullPass = pageToPassInput(fullRes.data);

    const cutoffY = findHeaderCutoffY(fullPass.lines);
    const captions = extractCaptionsFromPass(fullPass, cutoffY, { width, height });

    // Pass B: Caption-guided pill-interior extraction (SINGLE_BLOCK, no whitelist)
    // Strips capsule borders & OLED bloom halos so 5, 3, and 1h stay crisp and open.
    const pillResults: PillAnchoredResult[] = [];
    if (captions.length > 0) {
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        tessedit_char_whitelist: '',
      });
      activeLogger = null;

      for (let i = 0; i < captions.length; i++) {
        const cap = captions[i];
        report?.({
          status: 'recognizing text',
          progress: 0.64 + ((i + 1) / captions.length) * 0.32,
        });
        const crop = extractPillCropCanvas(
          invGray,
          width,
          height,
          cap.bbox,
          cap.caption.isWillRetry,
        );
        if (!crop) continue;

        const cropRes = await worker.recognize(crop.canvas);
        const rawText = (cropRes.data.text ?? '').trim().replace(/\s+/g, ' ');
        if (rawText) {
          pillResults.push({
            rawText,
            confidence: cropRes.data.confidence ?? 0,
            bbox: crop.bbox,
            caption: cap.caption,
          });
        }
      }
    }

    const sessions = extractSessionsFromOcr(
      [fullPass],
      { width, height },
      existingSessions,
      pillResults,
    );

    const previewUrl = renderAnnotatedPreview(sourceCanvas, sessions);
    report?.({ status: 'done', progress: 1 });

    return {
      sessions,
      previewUrl,
      imageWidth: width,
      imageHeight: height,
      durationMs: Math.round(performance.now() - startTime),
    };
  } finally {
    activeLogger = null;
  }
}
