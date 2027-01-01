import type { DetectedSession, OcrBBox } from './types';

export interface PreprocessOptions {
  minWidth?: number;
  maxWidth?: number;
  topCropRatio?: number;
  bottomCropRatio?: number;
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

/**
 * Crops and scales the input photo to an OCR-friendly width:
 * - Upsizes small/low-res WhatsApp frames up to minWidth (1080px)
 * - Caps large 12MP camera shots at maxWidth (1280px) to save mobile RAM
 */
export function renderCroppedSourceCanvas(
  img: HTMLImageElement,
  opts: PreprocessOptions = {},
): HTMLCanvasElement {
  const minWidth = opts.minWidth ?? 1080;
  const maxWidth = opts.maxWidth ?? 1280;
  const topRatio = Math.max(0, Math.min(0.6, opts.topCropRatio ?? 0));
  const bottomRatio = Math.max(0, Math.min(0.6, opts.bottomCropRatio ?? 0));

  const srcX = 0;
  const srcY = Math.round(img.naturalHeight * topRatio);
  const srcW = img.naturalWidth;
  const srcH = Math.max(1, Math.round(img.naturalHeight * (1 - topRatio - bottomRatio)));

  let scale = 1;
  if (srcW > maxWidth) {
    scale = maxWidth / srcW;
  } else if (minWidth > 0 && srcW < minWidth) {
    scale = minWidth / srcW;
  }

  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, dstW, dstH);
  return canvas;
}

/**
 * Fast O(W * H) separable sliding-window box blur on a Float32 grayscale buffer.
 */
function boxBlurGray(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(1, Math.round(radius));
  const horiz = new Float32Array(w * h);
  const out = new Float32Array(w * h);

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    let sum = 0;
    let count = 0;
    for (let x = 0; x <= Math.min(r, w - 1); x++) {
      sum += src[rowOffset + x];
      count++;
    }
    for (let x = 0; x < w; x++) {
      horiz[rowOffset + x] = sum / count;
      const right = x + r + 1;
      if (right < w) {
        sum += src[rowOffset + right];
        count++;
      }
      const left = x - r;
      if (left >= 0) {
        sum -= src[rowOffset + left];
        count--;
      }
    }
  }

  // Vertical pass
  for (let x = 0; x < w; x++) {
    let sum = 0;
    let count = 0;
    for (let y = 0; y <= Math.min(r, h - 1); y++) {
      sum += horiz[y * w + x];
      count++;
    }
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / count;
      const bottom = y + r + 1;
      if (bottom < h) {
        sum += horiz[bottom * w + x];
        count++;
      }
      const top = y - r;
      if (top >= 0) {
        sum -= horiz[top * w + x];
        count--;
      }
    }
  }

  return out;
}

export interface BgDivResult {
  bgDivCanvas: HTMLCanvasElement;
  invGray: Float32Array;
  width: number;
  height: number;
}

/**
 * Full-page Pass A preprocessing:
 * Inverts dark-mode Minute Data screens and subtracts local background blur
 * so captions ("Will retry", "Dec 23 · 9:09 AM") and off-screen-caption pills
 * are crisp black-on-white regardless of uneven brightness or glare.
 */
export function preprocessBgDivCanvas(source: HTMLCanvasElement): BgDivResult {
  const width = source.width;
  const height = source.height;
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const srcData = ctx.getImageData(0, 0, width, height);
  const data = srcData.data;
  const count = width * height;
  const invGray = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const p = i * 4;
    const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    invGray[i] = 255 - lum;
  }

  const radius = Math.max(5, Math.round(width / 105));
  const bg = boxBlurGray(invGray, width, height, radius);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('Canvas 2D context unavailable');
  const outImg = outCtx.createImageData(width, height);
  const outData = outImg.data;

  for (let i = 0; i < count; i++) {
    const diff = invGray[i] - bg[i];
    let val = Math.round(255 + diff * 3.6);
    if (val < 0) val = 0;
    else if (val > 255) val = 255;

    const p = i * 4;
    outData[p] = val;
    outData[p + 1] = val;
    outData[p + 2] = val;
    outData[p + 3] = 255;
  }

  outCtx.putImageData(outImg, 0, 0);
  return { bgDivCanvas: outCanvas, invGray, width, height };
}

function percentileFromArray(values: Float32Array | number[], pct: number): number {
  const arr = values instanceof Float32Array ? Array.from(values) : [...values];
  if (arr.length === 0) return 0;
  arr.sort((a, b) => a - b);
  const idx = Math.max(0, Math.min(arr.length - 1, Math.floor((pct / 100) * (arr.length - 1))));
  return arr[idx];
}

interface Run {
  start: number;
  end: number;
}

function findRuns(indices: number[], maxGap: number): Run[] {
  if (indices.length === 0) return [];
  const runs: Run[] = [];
  let start = indices[0];
  let prev = indices[0];
  for (let i = 1; i < indices.length; i++) {
    if (indices[i] - prev > maxGap) {
      runs.push({ start, end: prev });
      start = indices[i];
    }
    prev = indices[i];
  }
  runs.push({ start, end: prev });
  return runs;
}

export interface PillCropResult {
  canvas: HTMLCanvasElement;
  bbox: OcrBBox;
}

/**
 * Extracts and cleans the interior of the duration pill directly above a detected caption.
 * - Strips the curved "(" and ")" capsule border via inset
 * - Normalizes the pill's own local contrast
 * - Applies the benchmark-winning core threshold (t35 on dark tiles) so bold OLED digits
 *   don't merge (preventing 5 -> 8, 3 -> 8, and 1h -> missing)
 */
export function extractPillCropCanvas(
  invGray: Float32Array,
  imageW: number,
  imageH: number,
  capBox: OcrBBox,
  isWillRetry: boolean,
): PillCropResult | null {
  const cw = Math.max(1, capBox.x1 - capBox.x0);
  const ch = Math.max(1, capBox.y1 - capBox.y0);
  const ccx = (capBox.x0 + capBox.x1) / 2;

  const tileW = Math.max(cw * 1.45, ch * 9.0, imageW * 0.26);
  const rx0 = Math.max(0, Math.floor(ccx - tileW * 0.52));
  const rx1 = Math.min(imageW, Math.floor(ccx + tileW * 0.48));
  const ry0 = Math.max(0, Math.floor(capBox.y0 - Math.max(ch * 4.2, imageH * 0.068)));
  const ry1 = Math.max(ry0 + 10, Math.floor(capBox.y0 - Math.max(3, ch * 0.25)));

  const rw = rx1 - rx0;
  const rh = ry1 - ry0;
  if (rw < 20 || rh < 10) return null;

  const roi = new Float32Array(rw * rh);
  for (let y = 0; y < rh; y++) {
    const srcOff = (ry0 + y) * imageW + rx0;
    const dstOff = y * rw;
    for (let x = 0; x < rw; x++) {
      roi[dstOff + x] = invGray[srcOff + x];
    }
  }

  let pillData: Float32Array;
  let pillW: number;
  let pillH: number;
  let cropX0: number;
  let cropY0: number;
  let cropX1: number;
  let cropY1: number;

  if (isWillRetry) {
    // On inverted photo thumbnails, the duration pill sits as a bright capsule at bottom-left
    const sw = Math.max(32, Math.floor(rw * 0.75));
    const sub = new Float32Array(sw * rh);
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < sw; x++) {
        sub[y * sw + x] = roi[y * rw + x];
      }
    }
    const thrW = Math.max(155, percentileFromArray(sub, 62));
    const activeRows: number[] = [];
    const minRowPx = Math.max(14, sw * 0.16);
    for (let y = 0; y < rh; y++) {
      let cnt = 0;
      for (let x = 0; x < sw; x++) {
        if (sub[y * sw + x] > thrW) cnt++;
      }
      if (cnt >= minRowPx) activeRows.push(y);
    }

    let py0 = Math.floor(rh * 0.35);
    let py1 = rh - 1;
    let px0 = 0;
    let px1 = sw - 1;

    if (activeRows.length >= 6) {
      const runs = findRuns(activeRows, 3);
      const valid = runs.filter((r) => r.end - r.start + 1 >= Math.max(8, Math.floor(ch * 0.6)));
      const pick = valid.length > 0 ? valid[valid.length - 1] : runs[runs.length - 1];
      py0 = pick.start;
      py1 = pick.end;

      const bandH = py1 - py0 + 1;
      const activeCols: number[] = [];
      for (let x = 0; x < sw; x++) {
        let cnt = 0;
        for (let y = py0; y <= py1; y++) {
          if (sub[y * sw + x] > thrW) cnt++;
        }
        if (cnt / bandH >= 0.35) activeCols.push(x);
      }
      if (activeCols.length >= 16) {
        const cruns = findRuns(activeCols, 4);
        const widest = cruns.reduce((best, r) => (r.end - r.start > best.end - best.start ? r : best));
        px0 = widest.start;
        px1 = widest.end;
      }
    }

    const rawPh = py1 - py0 + 1;
    const rawPw = px1 - px0 + 1;
    const iy = Math.max(1, Math.floor(rawPh * 0.1));
    const ix = Math.max(2, Math.floor(rawPh * 0.18));
    const iy0 = py0 + iy;
    const iy1 = Math.max(iy0 + 5, py1 + 1 - iy);
    const ix0 = px0 + ix;
    const ix1 = Math.max(ix0 + 10, px1 + 1 - ix);

    pillW = Math.min(sw - ix0, ix1 - ix0);
    pillH = Math.min(rh - iy0, iy1 - iy0);
    if (pillW < 8 || pillH < 5 || rawPw < 12) return null;

    pillData = new Float32Array(pillW * pillH);
    for (let y = 0; y < pillH; y++) {
      for (let x = 0; x < pillW; x++) {
        pillData[y * pillW + x] = sub[(iy0 + y) * sw + (ix0 + x)];
      }
    }
    cropX0 = rx0 + ix0;
    cropY0 = ry0 + iy0;
    cropX1 = rx0 + ix0 + pillW;
    cropY1 = ry0 + iy0 + pillH;
  } else {
    // Standard dark M. tile (inverted: white tile bg, dark grey pill, black text core)
    const tileBg = percentileFromArray(roi, 85);
    const tileLo = percentileFromArray(roi, 15);
    const pillThr = tileBg - Math.max(18, (tileBg - tileLo) * 0.28);

    const activeRows: number[] = [];
    const minRowPx = Math.max(16, rw * 0.16);
    const edgeSkip = rw > 12 ? 3 : 0;

    for (let y = 0; y < rh; y++) {
      let cnt = 0;
      for (let x = edgeSkip; x < rw - edgeSkip; x++) {
        if (roi[y * rw + x] < pillThr) cnt++;
      }
      if (cnt >= minRowPx) activeRows.push(y);
    }

    let py0 = Math.floor(rh * 0.28);
    let py1 = rh - 2;
    if (activeRows.length >= 6) {
      const runs = findRuns(activeRows, 3);
      const valid = runs.filter((r) => r.end - r.start + 1 >= Math.max(8, Math.floor(ch * 0.65)));
      const pick = valid.length > 0 ? valid[valid.length - 1] : runs[runs.length - 1];
      py0 = pick.start;
      py1 = pick.end;
    }

    const bandH = py1 - py0 + 1;
    const activeCols: number[] = [];
    for (let x = edgeSkip; x < rw - edgeSkip; x++) {
      let cnt = 0;
      for (let y = py0; y <= py1; y++) {
        if (roi[y * rw + x] < pillThr) cnt++;
      }
      if (cnt / bandH >= 0.45) activeCols.push(x);
    }

    let px0 = 0;
    let px1 = rw - 1;
    if (activeCols.length >= 18) {
      const cruns = findRuns(activeCols, 5);
      const minW = Math.max(24, Math.floor(bandH * 1.35));
      const wideEnough = cruns.filter((r) => r.end - r.start + 1 >= minW);
      const pool = wideEnough.length > 0 ? wideEnough : cruns;
      // Pick the WIDEST horizontal run so thin vertical phone bezels are never chosen
      const widest = pool.reduce((best, r) => (r.end - r.start > best.end - best.start ? r : best));
      px0 = widest.start;
      px1 = widest.end;

      const maxPw = Math.max(Math.floor(rw * 0.72), Math.floor(bandH * 4.8));
      if (px1 - px0 > maxPw) {
        px1 = px0 + maxPw;
      }
    }

    // Inset inside rounded capsule to strip "(" and ")" curved borders completely
    const rawPh = py1 - py0 + 1;
    const iy = Math.max(1, Math.floor(rawPh * 0.14));
    const ix = Math.max(2, Math.floor(rawPh * 0.22));
    let iy0 = Math.max(0, py0 + iy);
    let iy1 = Math.min(rh, py1 + 1 - iy);
    let ix0 = Math.max(0, px0 + ix);
    let ix1 = Math.min(rw, px1 + 1 - ix);

    if (iy1 - iy0 < 6 || ix1 - ix0 < 12) {
      iy0 = py0;
      iy1 = Math.min(rh, py1 + 1);
      ix0 = px0;
      ix1 = Math.min(rw, px1 + 1);
    }

    pillW = ix1 - ix0;
    pillH = iy1 - iy0;
    if (pillW < 8 || pillH < 5) return null;

    pillData = new Float32Array(pillW * pillH);
    for (let y = 0; y < pillH; y++) {
      for (let x = 0; x < pillW; x++) {
        pillData[y * pillW + x] = roi[(iy0 + y) * rw + (ix0 + x)];
      }
    }
    cropX0 = rx0 + ix0;
    cropY0 = ry0 + iy0;
    cropX1 = rx0 + ix1;
    cropY1 = ry0 + iy1;
  }

  // Normalize inside the pill crop and upscale cleanly to 72px tall with white quiet-zone padding
  const pLo = percentileFromArray(pillData, isWillRetry ? 4 : 3);
  const pHi = percentileFromArray(pillData, isWillRetry ? 66 : 72);
  const range = Math.max(8, pHi - pLo);
  const gamma = isWillRetry ? 0.72 : 0.65;

  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = pillW;
  smallCanvas.height = pillH;
  const sCtx = smallCanvas.getContext('2d');
  if (!sCtx) return null;
  const sImg = sCtx.createImageData(pillW, pillH);

  for (let i = 0; i < pillData.length; i++) {
    let lin = (pillData[i] - pLo) / range;
    if (lin < 0) lin = 0;
    else if (lin > 1) lin = 1;
    let out = Math.round(Math.pow(lin, gamma) * 255);
    if (isWillRetry && out > 185) out = 255;

    const p = i * 4;
    sImg.data[p] = out;
    sImg.data[p + 1] = out;
    sImg.data[p + 2] = out;
    sImg.data[p + 3] = 255;
  }
  sCtx.putImageData(sImg, 0, 0);

  const targetH = 72;
  const scale = targetH / Math.max(1, pillH);
  const upW = Math.max(1, Math.round(pillW * scale));
  const pad = 24;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = upW + pad * 2;
  outCanvas.height = targetH + pad * 2;
  const oCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!oCtx) return null;

  oCtx.fillStyle = '#FFFFFF';
  oCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  oCtx.drawImage(smallCanvas, pad, pad, upW, targetH);

  // On standard dark tiles, apply the winning t35 core threshold to open bold OLED digits (5, 3, 1h)
  if (!isWillRetry) {
    const upImg = oCtx.getImageData(0, 0, outCanvas.width, outCanvas.height);
    const d = upImg.data;
    for (let i = 0; i < d.length; i += 4) {
      const bw = d[i] < 35 ? 0 : 255;
      d[i] = bw;
      d[i + 1] = bw;
      d[i + 2] = bw;
    }
    oCtx.putImageData(upImg, 0, 0);
  }

  return {
    canvas: outCanvas,
    bbox: { x0: cropX0, y0: cropY0, x1: cropX1, y1: cropY1 },
  };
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

    ctx.fillStyle = s.isDuplicate
      ? 'rgba(245, 158, 11, 0.16)'
      : s.isLatestDate === false
        ? 'rgba(100, 116, 139, 0.16)'
        : 'rgba(16, 185, 129, 0.16)';
    ctx.fillRect(x, y, w, h);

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

/**
 * Fast strided gradient-energy sharpness score over the central 70% of a canvas (~1-2ms).
 * Used during live scanning to pick the sharpest frame across a brief burst and skip hand shake.
 */
export function computeSharpnessScore(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 0;

  const w = canvas.width;
  const h = canvas.height;
  if (w < 16 || h < 16) return 0;

  const x0 = Math.floor(w * 0.15);
  const y0 = Math.floor(h * 0.15);
  const cw = Math.floor(w * 0.7);
  const ch = Math.floor(h * 0.7);

  const img = ctx.getImageData(x0, y0, cw, ch);
  const d = img.data;
  const step = 4;
  let energy = 0;
  let samples = 0;

  for (let y = 0; y < ch - step; y += step) {
    const row = y * cw * 4;
    const rowDown = (y + step) * cw * 4;
    for (let x = 0; x < cw - step; x += step) {
      const idx = row + x * 4;
      const idxRight = idx + step * 4;
      const idxDown = rowDown + x * 4;

      const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
      const lumR = 0.299 * d[idxRight] + 0.587 * d[idxRight + 1] + 0.114 * d[idxRight + 2];
      const lumD = 0.299 * d[idxDown] + 0.587 * d[idxDown + 1] + 0.114 * d[idxDown + 2];

      const gx = lumR - lum;
      const gy = lumD - lum;
      energy += gx * gx + gy * gy;
      samples++;
    }
  }

  return samples > 0 ? energy / samples : 0;
}

export interface VideoFrameOptions {
  softwareZoom?: number;
  minWidth?: number;
  maxWidth?: number;
}

/**
 * Grabs a frame from an active <video> element with optional centered digital zoom,
 * sized for fast live OCR scans (~1-1.5s per pass on Android Chrome and iPhone Safari).
 */
export function captureVideoFrameCanvas(
  video: HTMLVideoElement,
  opts: VideoFrameOptions = {},
): HTMLCanvasElement | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const zoom = Math.max(1, Math.min(4, opts.softwareZoom ?? 1));
  const minWidth = opts.minWidth ?? 960;
  const maxWidth = opts.maxWidth ?? 1120;

  const cropW = vw / zoom;
  const cropH = vh / zoom;
  const cropX = (vw - cropW) / 2;
  const cropY = (vh - cropH) / 2;

  let scale = 1;
  if (cropW > maxWidth) {
    scale = maxWidth / cropW;
  } else if (minWidth > 0 && cropW < minWidth) {
    scale = minWidth / cropW;
  }

  const dstW = Math.max(1, Math.round(cropW * scale));
  const dstH = Math.max(1, Math.round(cropH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, dstW, dstH);
  return canvas;
}
