import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  Image as ImageIcon,
  Minus,
  Plus,
  RefreshCw,
  Trash2,
  Video,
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
import { scanMinuteDataImage } from '../features/ocr/tesseractEngine';
import type { DetectedSession, OcrProgress } from '../features/ocr/types';

interface OcrScannerPanelProps {
  existingSessions: SessionEntry[];
  hourlyRate: number;
  lang: Language;
  t: Translations;
  onAddSessions: (sessions: DetectedSession[]) => void;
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
  const streamRef = useRef<MediaStream | null>(null);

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
  const [missingMins, setMissingMins] = useState('');

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setLiveCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, []);

  const hasMultipleDateGroups = useMemo(() => {
    const groups = new Set(sessions.map((s) => s.dateGroup).filter(Boolean));
    return groups.size > 1 && sessions.some((s) => s.isLatestDate === false);
  }, [sessions]);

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

      setPreviewUrl(output.previewUrl);
      setSessions(output.sessions);
      setHasScanned(true);

      const initialSelected = new Set<string>();
      for (const s of output.sessions) {
        if (!s.isDuplicate && s.isLatestDate !== false) {
          initialSelected.add(s.id);
        }
      }
      setSelectedIds(initialSelected);
      setLatestOnly(output.sessions.some((s) => s.isLatestDate === false));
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
    void runScan(file, 0, 0);
    setTopCrop(0);
    setBottomCrop(0);
  }

  async function handleOpenLiveCamera() {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setErrorMsg(t.ocrCameraError);
      return;
    }

    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 1280 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setLiveCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 40);
    } catch {
      setErrorMsg(t.ocrCameraError);
    }
  }

  function handleCaptureLiveFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    stopStream();
    canvas.toBlob(
      (blob) => {
        if (blob) {
          setTopCrop(0);
          setBottomCrop(0);
          void runScan(blob, 0, 0);
        }
      },
      'image/jpeg',
      0.92,
    );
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
      prev.map((s) => (s.id === id ? { ...s, minutes: Math.max(1, Math.min(120, Math.round(num))) } : s)),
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

      {/* Live Camera Viewfinder */}
      {liveCameraOpen ? (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-2xl bg-slate-950">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-72 w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-4 rounded-xl border-2 border-dashed border-emerald-400/80" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={stopStream}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-extrabold text-slate-700"
            >
              <X className="h-4 w-4" />
              <span>{t.ocrCancelCamera}</span>
            </button>
            <button
              type="button"
              onClick={handleCaptureLiveFrame}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-extrabold text-white"
            >
              <Camera className="h-4 w-4" />
              <span>{t.ocrCapture}</span>
            </button>
          </div>
        </div>
      ) : (
        /* Capture Controls */
        <div className="space-y-2">
          <button
            type="button"
            disabled={scanning}
            onClick={() => cameraInputRef.current?.click()}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-extrabold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
          >
            <Camera className="h-5 w-5" />
            <span>{hasScanned ? t.ocrRetake : t.ocrTakePhoto}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={scanning}
              onClick={() => galleryInputRef.current?.click()}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 transition active:scale-95 disabled:opacity-50"
            >
              <ImageIcon className="h-4 w-4" />
              <span>{t.ocrPickImage}</span>
            </button>

            <button
              type="button"
              disabled={scanning}
              onClick={() => void handleOpenLiveCamera()}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 transition active:scale-95 disabled:opacity-50"
            >
              <Video className="h-4 w-4" />
              <span>{t.ocrLiveCamera}</span>
            </button>
          </div>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Scanning Progress */}
      {scanning && (
        <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
          <div className="flex items-center justify-between text-xs font-extrabold text-emerald-900">
            <span>
              {progress.progress < 0.36 ? t.ocrLoadingEngine : t.ocrScanning}
            </span>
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

      {/* Results Area */}
      {!scanning && hasScanned && (
        <div className="space-y-3">
          {/* Annotated Preview */}
          {previewUrl && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900/5">
              <img
                src={previewUrl}
                alt="OCR Preview"
                className="max-h-56 w-full object-contain"
              />
            </div>
          )}

          {/* Optional Crop Trim & Re-scan */}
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

          {/* Zero results tip */}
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

              {/* Editable Session Checklist */}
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

                      {/* Inline minutes editor */}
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

          {/* Add Missing Session Mini-Row */}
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

          {/* Confirm Batch Add */}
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
