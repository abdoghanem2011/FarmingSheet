import type { DetectedSession } from './types';

export interface PreprocessOptions {
  maxWidth?: number;
  topCropRatio?: number;
  bottomCropRatio?: number;
  invert?: boolean;
  binarize?: boolean;
}

export function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image'));
    };
    img.src = url;
  });
}

export function renderCroppedSourceCanvas(
  img: HTMLImageElement,
  opts: Pick<PreprocessOptions, 'maxWidth' | 'topCropRatio' | 'bottomCropRatio'> = {},
): HTMLCanvasElement {
  const maxWidth = opts.maxWidth ?? 1280;
  const topRatio = Math.max(0, Math.min(0.6, opts.topCropRatio ?? 0));
  const bottomRatio = Math.max(0, Math.min(0.6, opts.bottomCropRatio ?? 0));

  const srcX = 0;
  const srcY = Math.round(img.naturalHeight * topRatio);
  const srcW = img.naturalWidth;
  const srcH = Math.max(1, Math.round(img.naturalHeight * (1 - topRatio - bottomRatio)));

  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, dstW, dstH);
  return canvas;
}

/**
 * Produces a high-contrast OCR-friendly canvas from a cropped source canvas.
 * Inverting dark-mode Minute Data screens turns white duration pills into crisp dark-on-light text.
 */
export function preprocessCanvas(
  source: HTMLCanvasElement,
  opts: Pick<PreprocessOptions, 'invert' | 'binarize'> = {},
): HTMLCanvasElement {
  const invert = opts.invert ?? true;
  const binarize = opts.binarize ?? false;

  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.drawImage(source, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const pixelCount = canvas.width * canvas.height;
  const grays = new Uint8Array(pixelCount);
  const hist = new Uint32Array(256);

  for (let i = 0; i < pixelCount; i++) {
    const p = i * 4;
    const lum = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
    const val = invert ? 255 - lum : lum;
    grays[i] = val;
    hist[val]++;
  }

  // Percentile contrast stretch (2% low, 98% high)
  const lowTarget = Math.floor(pixelCount * 0.02);
  const highTarget = Math.floor(pixelCount * 0.98);
  let cumulative = 0;
  let low = 0;
  let high = 255;

  for (let i = 0; i < 256; i++) {
    cumulative += hist[i];
    if (cumulative >= lowTarget) {
      low = i;
      break;
    }
  }
  cumulative = 0;
  for (let i = 0; i < 256; i++) {
    cumulative += hist[i];
    if (cumulative >= highTarget) {
      high = i;
      break;
    }
  }
  const range = Math.max(1, high - low);

  for (let i = 0; i < pixelCount; i++) {
    let stretched = ((grays[i] - low) * 255) / range;
    if (stretched < 0) stretched = 0;
    else if (stretched > 255) stretched = 255;

    let out = Math.round(stretched);
    if (binarize) {
      // After inversion, bright white glyphs on the phone screen become low values (dark text)
      out = out < 115 ? 0 : 255;
    }

    const p = i * 4;
    data[p] = out;
    data[p + 1] = out;
    data[p + 2] = out;
    data[p + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/**
 * Draws numbered emerald/amber boxes over each detected duration pill for instant visual checking.
 */
export function renderAnnotatedPreview(
  source: HTMLCanvasElement,
  sessions: DetectedSession[],
): string {
  const preview = document.createElement('canvas');
  preview.width = source.width;
  preview.height = source.height;
  const ctx = preview.getContext('2d');
  if (!ctx) return source.toDataURL('image/jpeg', 0.82);

  ctx.drawImage(source, 0, 0);

  const lineW = Math.max(2, Math.round(source.width / 320));
  const badgeRadius = Math.max(12, Math.round(source.width / 60));

  for (let i = 0; i < sessions.length; i++) {
    const s = sessions[i];
    if (!s.bbox) continue;

    const pad = Math.max(4, Math.round(source.width / 180));
    const x = Math.max(0, s.bbox.x0 - pad);
    const y = Math.max(0, s.bbox.y0 - pad);
    const w = Math.min(source.width - x, s.bbox.x1 - s.bbox.x0 + pad * 2);
    const h = Math.min(source.height - y, s.bbox.y1 - s.bbox.y0 + pad * 2);

    const color = s.isDuplicate ? '#F59E0B' : s.isLatestDate === false ? '#64748B' : '#10B981';

    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.strokeRect(x, y, w, h);

    // Light highlight wash
    ctx.fillStyle = s.isDuplicate
      ? 'rgba(245, 158, 11, 0.16)'
      : s.isLatestDate === false
        ? 'rgba(100, 116, 139, 0.16)'
        : 'rgba(16, 185, 129, 0.16)';
    ctx.fillRect(x, y, w, h);

    // Number badge at top-left corner of box
    const bx = Math.max(badgeRadius, x);
    const by = Math.max(badgeRadius, y);
    ctx.beginPath();
    ctx.arc(bx, by, badgeRadius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.round(badgeRadius * 1.15)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), bx, by + 1);
  }

  return preview.toDataURL('image/jpeg', 0.85);
}
