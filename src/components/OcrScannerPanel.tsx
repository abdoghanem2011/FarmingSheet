import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  Image as ImageIcon,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Trash2,
  X,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { Language, SessionEntry } from '../types/models';
import {
  formatMinutesLocalized,
  formatMinutesShort,
  generateId,
  getWorkerAmountRounded,
} from '../utils/calculations';
import {
  accumulatorToDetectedSessions,
  mergeFrameIntoAccumulator,
  type LiveSessionSlot,
} from '../features/ocr/liveAccumulator';
import {
  captureVideoFrameCanvas,
  computeSharpnessScore,
  renderAnnotatedPreview,
} from '../features/ocr/preprocess';
import {
  scanLiveFrameCanvas,
  scanMinuteDataImage,
  warmUpOcrEngine,
} from '../features/ocr/tesseractEngine';
import type { DetectedSession, OcrProgress } from '../features/ocr/types';

interface ZoomCapabilityRange {
  min?: number;
  max?: number;
  step?: number;
}

interface ExtendedTrackCapabilities extends MediaTrackCapabilities {
  zoom?: ZoomCapabilityRange;
  focusMode?: string[];
}

interface ExtendedTrackConstraintSet extends MediaTrackConstraintSet {
  zoom?: number;
  focusMode?: string;
}

const ZOOM_PRESETS = [1, 1.5, 2, 2.5];

interface OcrScannerPanelProps {
  existingSessions: SessionEntry[];
  hourlyRate: number;
  lang: Language;
  t: Translations;
  onAddSessions: (sessions: DetectedSession[]) => void;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function drawLiveOverlay(
  overlay: HTMLCanvasElement,
  video: HTMLVideoElement,
  slots: LiveSessionSlot[],
) {
  const rect = video.getBoundingClientRect();
  const displayW = Math.max(1, Math.round(rect.width));
  const displayH = Math.max(1, Math.round(rect.height));

  if (overlay.width !== displayW || overlay.height !== displayH) {
    overlay.width = displayW;
    overlay.height = displayH;
  }

  const ctx = overlay.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, displayW, displayH);

  // Subtle corner framing guides
  const pad = 16;
  const corner = 24;
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  // TL
  ctx.moveTo(pad, pad + corner);
  ctx.lineTo(pad, pad);
  ctx.lineTo(pad + corner, pad);
  // TR
  ctx.moveTo(displayW - pad - corner, pad);
  ctx.lineTo(displayW - pad, pad);
  ctx.lineTo(displayW - pad, pad + corner);
  // BL
  ctx.moveTo(pad, displayH - pad - corner);
  ctx.lineTo(pad, displayH - pad);
  ctx.lineTo(pad + corner, displayH - pad);
  // BR
  ctx.moveTo(displayW - pad - corner, displayH - pad);
  ctx.lineTo(displayW - pad, displayH - pad);
  ctx.lineTo(displayW - pad, displayH - pad - corner);
  ctx.stroke();

  if (slots.length === 0 || !video.videoWidth || !video.videoHeight) return;

  // Map object-cover video coordinates (0..1) into overlay display coordinates
  const videoAspect = video.videoWidth / video.videoHeight;
  const viewAspect = displayW / displayH;
  let drawW = displayW;
  let drawH = displayH;
  let offX = 0;
  let offY = 0;
  if (videoAspect > viewAspect) {
    drawW = displayH * videoAspect;
    offX = (displayW - drawW) / 2;
  } else {
    drawH = displayW / videoAspect;
    offY = (displayH - drawH) / 2;
  }

  for (const slot of slots) {
    const x = offX + slot.normBBox.x0 * drawW;
    const y = offY + slot.normBBox.y0 * drawH;
    const w = Math.max(24, (slot.normBBox.x1 - slot.normBBox.x0) * drawW);
    const h = Math.max(16, (slot.normBBox.y1 - slot.normBBox.y0) * drawH);

    if (x + w < 0 || x > displayW || y + h < 0 || y > displayH) continue;

    const color = slot.isDuplicate ? '#F59E0B' : slot.locked ? '#10B981' : '#FBBF24';
    const wash = slot.isDuplicate
      ? 'rgba(245, 158, 11, 0.22)'
      : slot.locked
        ? 'rgba(16, 185, 129, 0.22)'
        : 'rgba(251, 191, 36, 0.2)';

    ctx.fillStyle = wash;
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    ctx.strokeStyle = color;
    ctx.lineWidth = slot.locked ? 3 : 2;
    ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);

    const badgeText = `${slot.locked ? '✓ ' : ''}${formatMinutesShort(slot.minutes)}`;
    ctx.font = 'bold 12px sans-serif';
    const tw = ctx.measureText(badgeText).width + 12;
    const bx = Math.max(2, Math.min(displayW - tw - 2, x - 3));
    const by = Math.max(2, y - 22);

    ctx.fillStyle = color;
    ctx.fillRect(bx, by, tw, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, bx + 6, by + 9.5);
  }
}

export function OcrScannerPanel({
  existingSessions,
  hourlyRate,
  lang,
  t,
  onAddSessions,
}: OcrScannerPanelProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveActiveRef = useRef(false);
  const slotsRef = useRef<LiveSessionSlot[]>([]);
  const lastFrameRef = useRef<HTMLCanvasElement | null>(null);
  const zoomRef = useRef(1);
  const hardwareZoomRef = useRef<boolean>(false);
  const existingSessionsRef = useRef(existingSessions);

  useEffect(() => {
    existingSessionsRef.current = existingSessions;
  }, [existingSessions]);

  const [sourceBlob, setSourceBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sessions, setSessions] = useState<DetectedSession[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [latestOnly, setLatestOnly] = useState(true);
  const [hasScanned, setHasScanned] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<OcrProgress>({ status: '', progress: 0 });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showTrim, setShowTrim] = useState(false);
  const [topCrop, setTopCrop] = useState(0);
  const [bottomCrop, setBottomCrop] = useState(0);

  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [liveSlots, setLiveSlots] = useState<LiveSessionSlot[]>([]);
  const [liveStatus, setLiveStatus] = useState<'loading' | 'scanning'>('loading');
  const [zoom, setZoom] = useState(1);
  const [hasHardwareZoom, setHasHardwareZoom] = useState(false);
  const [missingMins, setMissingMins] = useState('');

  const stopStream = useCallback(() => {
    liveActiveRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    hardwareZoomRef.current = false;
    setHasHardwareZoom(false);
    setLiveCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  const hasMultipleDateGroups = useMemo(() => {
    const groups = new Set(sessions.map((s) => s.dateGroup).filter(Boolean));
    return groups.size > 1 && sessions.some((s) => s.isLatestDate === false);
  }, [sessions]);

  function applyDetectedSessions(detected: DetectedSession[], nextPreviewUrl: string) {
    setPreviewUrl(nextPreviewUrl);
    setSessions(detected);
    setHasScanned(true);

    const initialSelected = new Set<string>();
    for (const s of detected) {
      if (!s.isDuplicate && s.isLatestDate !== false) {
        initialSelected.add(s.id);
      }
    }
    setSelectedIds(initialSelected);
    setLatestOnly(detected.some((s) => s.isLatestDate === false));
  }

  async function runScan(blob: Blob, top = topCrop, bottom = bottomCrop) {
    setSourceBlob(blob);
    setScanning(true);
    setErrorMsg(null);
    setProgress({ status: 'loading', progress: 0.05 });

    try {
      const output = await scanMinuteDataImage(blob, existingSessions, {
        topCropRatio: top,
        bottomCropRatio: bottom,
        onProgress: setProgress,
      });

      applyDetectedSessions(output.sessions, output.previewUrl);
    } catch {
      setErrorMsg(t.ocrScanError);
    } finally {
      setScanning(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setTopCrop(0);
    setBottomCrop(0);
    void runScan(file, 0, 0);
  }

  async function applyZoom(nextZoom: number) {
    setZoom(nextZoom);
    zoomRef.current = nextZoom;

    const track = streamRef.current?.getVideoTracks()[0];
    if (track && hardwareZoomRef.current) {
      try {
        const caps = (track.getCapabilities?.() ?? {}) as ExtendedTrackCapabilities;
        const min = caps.zoom?.min ?? 1;
        const max = caps.zoom?.max ?? 1;
        const clamped = Math.max(min, Math.min(max, nextZoom));
        const advanced: ExtendedTrackConstraintSet = { zoom: clamped };
        await track.applyConstraints({ advanced: [advanced] });
      } catch {
        // Fallback smoothly to software crop if native constraint fails
        hardwareZoomRef.current = false;
        setHasHardwareZoom(false);
      }
    }
  }

  async function runLiveLoop() {
    let frameIndex = 0;
    try {
      setLiveStatus('loading');
      await warmUpOcrEngine();
      if (!liveActiveRef.current) return;
      setLiveStatus('scanning');

      while (liveActiveRef.current) {
        const video = videoRef.current;
        if (!video || video.readyState < 2 || !video.videoWidth) {
          await delay(100);
          continue;
        }

        // Brief sharpness burst: sample 3 quick frames and pick the sharpest one
        const swZoom = hardwareZoomRef.current ? 1 : zoomRef.current;
        let bestCanvas: HTMLCanvasElement | null = null;
        let bestScore = -1;

        for (let b = 0; b < 3; b++) {
          if (!liveActiveRef.current) return;
          const cand = captureVideoFrameCanvas(video, {
            softwareZoom: swZoom,
            minWidth: 960,
            maxWidth: 1120,
          });
          if (cand) {
            const score = computeSharpnessScore(cand);
            if (score > bestScore) {
              bestScore = score;
              bestCanvas = cand;
            }
          }
          if (b < 2) await delay(55);
        }

        if (!bestCanvas || !liveActiveRef.current) continue;
        lastFrameRef.current = bestCanvas;

        const out = await scanLiveFrameCanvas(bestCanvas, existingSessionsRef.current);
        if (!liveActiveRef.current) return;

        frameIndex += 1;
        const updatedSlots = mergeFrameIntoAccumulator(
          slotsRef.current,
          out.sessions,
          { width: out.imageWidth, height: out.imageHeight },
          frameIndex,
        );
        slotsRef.current = updatedSlots;
        setLiveSlots(updatedSlots);

        if (overlayRef.current && videoRef.current) {
          drawLiveOverlay(overlayRef.current, videoRef.current, updatedSlots);
        }

        await delay(150);
      }
    } catch {
      if (liveActiveRef.current) {
        setErrorMsg(t.ocrScanError);
        stopStream();
      }
    }
  }

  async function handleStartLiveScan() {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setErrorMsg(t.ocrCameraError);
      return;
    }

    setErrorMsg(null);
    slotsRef.current = [];
    setLiveSlots([]);
    lastFrameRef.current = null;
    setZoom(1);
    zoomRef.current = 1;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 1280 },
        },
        audio: false,
      });

      const track = stream.getVideoTracks()[0];
      let hwZoom = false;
      if (track && typeof track.getCapabilities === 'function') {
        try {
          const caps = track.getCapabilities() as ExtendedTrackCapabilities;
          if (caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > 1.2) {
            hwZoom = true;
          }
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            const focusConstraint: ExtendedTrackConstraintSet = { focusMode: 'continuous' };
            void track.applyConstraints({ advanced: [focusConstraint] }).catch(() => {});
          }
        } catch {
          // ignore unsupported capability queries
        }
      }

      streamRef.current = stream;
      hardwareZoomRef.current = hwZoom;
      setHasHardwareZoom(hwZoom);
      liveActiveRef.current = true;
      setLiveCameraOpen(true);

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().then(() => {
            if (overlayRef.current && videoRef.current) {
              drawLiveOverlay(overlayRef.current, videoRef.current, []);
            }
            void runLiveLoop();
          });
        }
      }, 40);
    } catch {
      setErrorMsg(t.ocrCameraError);
    }
  }

  function handleResetLive() {
    slotsRef.current = [];
    setLiveSlots([]);
    if (overlayRef.current && videoRef.current) {
      drawLiveOverlay(overlayRef.current, videoRef.current, []);
    }
  }

  function handleUseLiveSessions() {
    const slots = slotsRef.current;
    const lastCanvas = lastFrameRef.current;
    stopStream();

    if (slots.length === 0) return;

    const targetSize = lastCanvas
      ? { width: lastCanvas.width, height: lastCanvas.height }
      : { width: 1080, height: 1920 };
    const detected = accumulatorToDetectedSessions(slots, targetSize);
    const preview = lastCanvas ? renderAnnotatedPreview(lastCanvas, detected) : '';

    setSourceBlob(null);
    applyDetectedSessions(detected, preview);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleToggleLatestOnly() {
    const nextLatestOnly = !latestOnly;
    setLatestOnly(nextLatestOnly);
    setSelectedIds(() => {
      const next = new Set<string>();
      for (const s of sessions) {
        if (s.isDuplicate) continue;
        if (nextLatestOnly && s.isLatestDate === false) continue;
        next.add(s.id);
      }
      return next;
    });
  }

  function adjustMinutes(id: string, delta: number) {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, minutes: Math.max(1, Math.min(120, s.minutes + delta)) } : s,
      ),
    );
  }

  function setMinutesDirect(id: string, raw: string) {
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, minutes: Math.max(1, Math.min(120, Math.round(num))) } : s,
      ),
    );
  }

  function removeRow(id: string) {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  function handleAddMissing() {
    const mins = Math.round(Number(missingMins));
    if (!Number.isFinite(mins) || mins < 1 || mins > 120) return;
    const item: DetectedSession = {
      id: generateId('ocr_manual'),
      minutes: mins,
      rawText: `${mins}m`,
      isDuplicate: false,
      isLatestDate: true,
    };
    setSessions((prev) => [...prev, item]);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
    setMissingMins('');
  }

  const selectedSessions = useMemo(
    () => sessions.filter((s) => selectedIds.has(s.id)),
    [sessions, selectedIds],
  );
  const selectedTotalMins = useMemo(
    () => selectedSessions.reduce((acc, s) => acc + s.minutes, 0),
    [selectedSessions],
  );
  const selectedAmount = getWorkerAmountRounded(selectedTotalMins, hourlyRate);

  return (
    <div className="space-y-3">
      {/* Hidden native inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Live Continuous Scan Viewfinder */}
      {liveCameraOpen ? (
        <div className="space-y-2.5">
          <div className="relative overflow-hidden rounded-2xl bg-slate-950">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-80 w-full object-cover transition-transform duration-150"
              style={!hasHardwareZoom && zoom > 1 ? { transform: `scale(${zoom})` } : undefined}
            />
            <canvas
              ref={overlayRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
            <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/75 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                {liveStatus === 'loading' ? t.ocrLoadingEngine : t.ocrLiveScanning}
              </span>
            </div>
          </div>

          {/* Zoom Controls (hardware zoom when available, centered digital crop otherwise) */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <span className="text-[11px] font-extrabold text-slate-600">{t.ocrZoomLabel}</span>
            <div className="flex items-center gap-1" dir="ltr">
              {ZOOM_PRESETS.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => void applyZoom(z)}
                  className={`h-7 rounded-lg px-2.5 text-xs font-extrabold transition active:scale-95 ${
                    zoom === z
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {z}×
                </button>
              ))}
            </div>
          </div>

          {/* Hint or Live Accumulated Pills Tray */}
          {liveSlots.length === 0 ? (
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-[11px] font-semibold text-emerald-900">
              {t.ocrLiveHint}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5" dir="ltr">
              {liveSlots.map((slot) => (
                <span
                  key={slot.id}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-extrabold tabular-nums ${
                    slot.isDuplicate
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : slot.locked
                        ? 'border-emerald-500 bg-emerald-100 text-emerald-900'
                        : 'border-amber-300 bg-amber-50 text-amber-800'
                  }`}
                >
                  {slot.locked && <Check className="h-3 w-3 text-emerald-700" />}
                  <span>{formatMinutesShort(slot.minutes)}</span>
                </span>
              ))}
            </div>
          )}

          {/* Live Actions */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleUseLiveSessions}
              disabled={liveSlots.length === 0}
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-extrabold text-white shadow-sm transition active:scale-95 disabled:opacity-40"
            >
              <Check className="h-4 w-4" />
              <span>{t.ocrUseDetected(liveSlots.length)}</span>
            </button>

            <button
              type="button"
              onClick={handleResetLive}
              disabled={liveSlots.length === 0}
              className="flex h-11 shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 disabled:opacity-40"
              aria-label={t.ocrResetLive}
              title={t.ocrResetLive}
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={stopStream}
              className="flex h-11 shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-extrabold text-slate-700"
              aria-label={t.close}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        /* Capture Controls */
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={scanning}
              onClick={() => void handleStartLiveScan()}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-extrabold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
            >
              <ScanLine className="h-5 w-5" />
              <span>{t.ocrLiveScan}</span>
            </button>

            <button
              type="button"
              disabled={scanning}
              onClick={() => cameraInputRef.current?.click()}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl border-2 border-emerald-600 bg-white text-sm font-extrabold text-emerald-700 transition active:scale-[0.98] disabled:opacity-50"
            >
              <Camera className="h-5 w-5" />
              <span>{hasScanned ? t.ocrRetake : t.ocrTakePhoto}</span>
            </button>
          </div>

          <button
            type="button"
            disabled={scanning}
            onClick={() => galleryInputRef.current?.click()}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 transition active:scale-95 disabled:opacity-50"
          >
            <ImageIcon className="h-4 w-4" />
            <span>{t.ocrPickImage}</span>
          </button>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Still-Photo Scanning Progress */}
      {scanning && (
        <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
          <div className="flex items-center justify-between text-xs font-extrabold text-emerald-900">
            <span>{progress.progress < 0.36 ? t.ocrLoadingEngine : t.ocrScanning}</span>
            <span className="tabular-nums">{Math.round(progress.progress * 100)}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-200/70">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-150"
              style={{ width: `${Math.max(8, Math.round(progress.progress * 100))}%` }}
            />
          </div>
        </div>
      )}

      {/* Results Area (hidden while live viewfinder is open) */}
      {!liveCameraOpen && !scanning && hasScanned && (
        <div className="space-y-3">
          {previewUrl && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900/5">
              <img
                src={previewUrl}
                alt="OCR Preview"
                className="max-h-56 w-full object-contain"
              />
            </div>
          )}

          {/* Optional Crop Trim & Re-scan (for still photo scans) */}
          {sourceBlob && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <button
                type="button"
                onClick={() => setShowTrim((prev) => !prev)}
                className="flex w-full items-center justify-between text-xs font-bold text-slate-700"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Crop className="h-3.5 w-3.5" />
                  {t.ocrTrimTitle}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {Math.round(topCrop * 100)}% / {Math.round(bottomCrop * 100)}%
                </span>
              </button>

              {showTrim && (
                <div className="mt-2.5 space-y-2">
                  <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
                    <span className="w-12">{t.ocrTopTrim}</span>
                    <input
                      type="range"
                      min={0}
                      max={45}
                      step={5}
                      value={Math.round(topCrop * 100)}
                      onChange={(e) => setTopCrop(Number(e.target.value) / 100)}
                      className="flex-1 accent-emerald-600"
                    />
                    <span className="w-8 text-end tabular-nums">{Math.round(topCrop * 100)}%</span>
                  </label>
                  <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
                    <span className="w-12">{t.ocrBottomTrim}</span>
                    <input
                      type="range"
                      min={0}
                      max={45}
                      step={5}
                      value={Math.round(bottomCrop * 100)}
                      onChange={(e) => setBottomCrop(Number(e.target.value) / 100)}
                      className="flex-1 accent-emerald-600"
                    />
                    <span className="w-8 text-end tabular-nums">
                      {Math.round(bottomCrop * 100)}%
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => void runScan(sourceBlob, topCrop, bottomCrop)}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 text-xs font-extrabold text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t.ocrRescan}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {sessions.length === 0 ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center">
              <div className="text-sm font-extrabold text-amber-900">{t.ocrNoResultsTitle}</div>
              <p className="mt-1 text-xs font-medium text-amber-800">{t.ocrNoResultsTip}</p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700">
                  {t.ocrDetectedTitle(sessions.length)}
                </span>

                {hasMultipleDateGroups && (
                  <button
                    type="button"
                    onClick={handleToggleLatestOnly}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                      latestOnly
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {t.ocrLatestOnly}
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {sessions.map((s, idx) => {
                  const checked = selectedIds.has(s.id);
                  return (
                    <div
                      key={s.id}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 transition ${
                        checked
                          ? 'border-emerald-400 bg-emerald-50/60'
                          : s.isDuplicate
                            ? 'border-amber-200 bg-amber-50/40 opacity-80'
                            : 'border-slate-200 bg-white opacity-75'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSelect(s.id)}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition ${
                          checked
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                        aria-label={`Select session ${idx + 1}`}
                      >
                        {checked && <Check className="h-4 w-4" />}
                      </button>

                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-black text-white tabular-nums">
                        {idx + 1}
                      </span>

                      <div className="flex items-center gap-1" dir="ltr">
                        <button
                          type="button"
                          onClick={() => adjustMinutes(s.id, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 active:scale-95"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={120}
                          value={s.minutes}
                          onChange={(e) => setMinutesDirect(s.id, e.target.value)}
                          className="h-7 w-12 rounded-lg border border-slate-200 bg-white text-center text-xs font-black text-slate-900 tabular-nums outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => adjustMinutes(s.id, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 active:scale-95"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-xs font-extrabold text-slate-900" dir="ltr">
                            {formatMinutesShort(s.minutes)}
                          </span>
                          {s.isDuplicate && (
                            <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                              {t.ocrDuplicateBadge}
                            </span>
                          )}
                          {s.isLatestDate === false && (
                            <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              {t.ocrOlderDateBadge}
                            </span>
                          )}
                        </div>
                        {s.appTimestampLabel && (
                          <div className="truncate text-[10px] font-semibold text-slate-500" dir="ltr">
                            {s.appTimestampLabel}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => removeRow(s.id)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={t.deleteSession}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              value={missingMins}
              onChange={(e) => setMissingMins(e.target.value)}
              placeholder={t.ocrAddMissingPlaceholder}
              className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white tabular-nums"
            />
            <button
              type="button"
              onClick={handleAddMissing}
              disabled={!missingMins || Number(missingMins) < 1 || Number(missingMins) > 120}
              className="flex h-10 shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-extrabold text-slate-800 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.ocrAddMissing}</span>
            </button>
          </div>

          {selectedSessions.length > 0 && (
            <button
              type="button"
              onClick={() => onAddSessions(selectedSessions)}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-extrabold text-white shadow-sm transition active:scale-[0.98] hover:bg-emerald-700"
            >
              <Check className="h-5 w-5" />
              <span>
                {t.ocrAddSelectedBtn(
                  selectedSessions.length,
                  formatMinutesLocalized(selectedTotalMins, lang),
                  selectedAmount,
                  t.currency,
                )}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
