import { translations } from '../i18n/translations';
import type { ExportColumnKey, ExportConfig, Language, Sheet, WorkerRecord } from '../types/models';
import {
  formatHours,
  formatMinutesLocalized,
  getSheetTotals,
  getWorkerAmountRounded,
  getWorkerHours,
  getWorkerTotalMinutes,
} from '../utils/calculations';
import { sortWorkersForExport } from './exportExcel';

const FONT_FAMILY =
  '"Cairo", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to generate PNG image'));
      },
      'image/png',
      1,
    );
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  let out = text;
  while (out.length > 0 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return out ? `${out}…` : '';
}

interface ImageColumn {
  key: ExportColumnKey;
  label: string;
  weight: number;
  minWidth: number;
  align: 'center' | 'start';
}

export async function renderSheetImage(sheet: Sheet, config: ExportConfig): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const t = translations[config.language];
  const isRtl = config.language === 'ar';
  const sortedWorkers = sortWorkersForExport(sheet.workers, config.sortBy, config.language);
  const totals = getSheetTotals(sheet);

  const cols: ImageColumn[] = [];
  if (config.columns.phoneId) {
    cols.push({ key: 'phoneId', label: 'ID', weight: 0.85, minWidth: 80, align: 'center' });
  }
  if (config.columns.name) {
    cols.push({ key: 'name', label: t.colName, weight: 1.65, minWidth: 160, align: 'start' });
  }
  if (config.columns.sessions) {
    cols.push({ key: 'sessions', label: t.colSessions, weight: 2.0, minWidth: 190, align: 'center' });
  }
  if (config.columns.totalMinutes) {
    cols.push({
      key: 'totalMinutes',
      label: t.colTotalMinutes,
      weight: 1.0,
      minWidth: 100,
      align: 'center',
    });
  }
  if (config.columns.hours) {
    cols.push({ key: 'hours', label: t.hoursLabel, weight: 0.9, minWidth: 92, align: 'center' });
  }
  if (config.columns.amount) {
    cols.push({ key: 'amount', label: t.amountLabel, weight: 1.0, minWidth: 105, align: 'center' });
  }
  if (config.columns.paid) {
    cols.push({ key: 'paid', label: t.colPaid, weight: 0.95, minWidth: 95, align: 'center' });
  }
  if (config.columns.notes) {
    cols.push({ key: 'notes', label: t.colNotes, weight: 1.6, minWidth: 150, align: 'start' });
  }

  if (cols.length === 0) {
    cols.push({ key: 'name', label: t.colName, weight: 1.7, minWidth: 180, align: 'start' });
    cols.push({ key: 'amount', label: t.amountLabel, weight: 1.0, minWidth: 110, align: 'center' });
  }

  const paddingX = 32;
  const headerHeight = 112;
  const summaryCardsHeight = config.includeTotals ? 96 : 0;
  const tableHeaderHeight = 46;
  const rowHeight = 46;
  const footerRowHeight = config.includeTotals && sortedWorkers.length > 0 ? 50 : 0;
  const bottomPadding = 32;

  const sumMinWidth = cols.reduce((acc, c) => acc + c.minWidth, 0);
  const tableWidth = Math.max(760, sumMinWidth);
  const totalWidth = tableWidth + paddingX * 2;
  const totalHeight =
    headerHeight +
    summaryCardsHeight +
    tableHeaderHeight +
    Math.max(1, sortedWorkers.length) * rowHeight +
    footerRowHeight +
    bottomPadding +
    20;

  // Compute exact column widths in visual order (reverse for RTL)
  const totalWeight = cols.reduce((acc, c) => acc + c.weight, 0);
  const colWidths = cols.map((c) => Math.max(c.minWidth, (c.weight / totalWeight) * tableWidth));
  const widthScale = tableWidth / colWidths.reduce((a, b) => a + b, 0);
  const finalWidths = colWidths.map((w) => w * widthScale);

  const visualCols = isRtl ? [...cols].reverse() : cols;
  const visualWidths = isRtl ? [...finalWidths].reverse() : finalWidths;

  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(totalWidth * dpr);
  canvas.height = Math.round(totalHeight * dpr);

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.scale(dpr, dpr);
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textBaseline = 'middle';

  // Background
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 0, totalWidth, totalHeight);

  // Top Header Card
  ctx.fillStyle = '#059669';
  ctx.fillRect(0, 0, totalWidth, headerHeight - 16);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 28px ${FONT_FAMILY}`;
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.fillText(
    truncateText(ctx, sheet.title || sheet.date, tableWidth - 180),
    isRtl ? totalWidth - paddingX : paddingX,
    38,
  );

  ctx.fillStyle = '#D1FAE5';
  ctx.font = `600 15px ${FONT_FAMILY}`;
  const subtitle = `${t.dateLabel}: ${sheet.date}   ·   ${t.hourlyRateLabel}: ${sheet.hourlyRate} ${t.currency}`;
  ctx.fillText(subtitle, isRtl ? totalWidth - paddingX : paddingX, 72);

  // Brand tag on opposite side
  ctx.textAlign = isRtl ? 'left' : 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `700 15px ${FONT_FAMILY}`;
  ctx.fillText('FarmingSheet', isRtl ? paddingX : totalWidth - paddingX, 40);

  let cursorY = headerHeight;

  // Summary Cards
  if (config.includeTotals) {
    const gap = 16;
    const cardW = (tableWidth - gap * 2) / 3;
    const cardH = 74;
    const cards = [
      { label: t.totalAmount, value: `${totals.totalAmount} ${t.currency}`, color: '#065F46', bg: '#ECFDF5', border: '#6EE7B7' },
      { label: t.totalHours, value: `${formatHours(totals.totalHours)} ${t.hoursUnit}`, color: '#0F172A', bg: '#FFFFFF', border: '#CBD5E1' },
      { label: t.workers, value: `${totals.workerCount}`, color: '#0F172A', bg: '#FFFFFF', border: '#CBD5E1' },
    ];
    const visualCards = isRtl ? cards : cards;
    for (let i = 0; i < visualCards.length; i++) {
      const card = visualCards[i];
      const cx = isRtl
        ? totalWidth - paddingX - (i + 1) * cardW - i * gap
        : paddingX + i * (cardW + gap);
      drawRoundedRect(ctx, cx, cursorY, cardW, cardH, 14);
      ctx.fillStyle = card.bg;
      ctx.fill();
      ctx.strokeStyle = card.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#475569';
      ctx.font = `600 13px ${FONT_FAMILY}`;
      ctx.fillText(card.label, cx + cardW / 2, cursorY + 23);

      ctx.fillStyle = card.color;
      ctx.font = `800 22px ${FONT_FAMILY}`;
      ctx.fillText(card.value, cx + cardW / 2, cursorY + 51);
    }
    cursorY += summaryCardsHeight;
  }

  // Table Container
  const tableStartY = cursorY;
  const bodyRowsCount = Math.max(1, sortedWorkers.length);
  const tableCardHeight = tableHeaderHeight + bodyRowsCount * rowHeight + footerRowHeight;
  drawRoundedRect(ctx, paddingX, tableStartY, tableWidth, tableCardHeight, 14);
  ctx.save();
  ctx.clip();

  // Table Header
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(paddingX, tableStartY, tableWidth, tableHeaderHeight);

  let xPos = paddingX;
  for (let c = 0; c < visualCols.length; c++) {
    const col = visualCols[c];
    const w = visualWidths[c];
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 14px ${FONT_FAMILY}`;
    if (col.align === 'center') {
      ctx.textAlign = 'center';
      ctx.fillText(col.label, xPos + w / 2, tableStartY + tableHeaderHeight / 2);
    } else {
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillText(col.label, isRtl ? xPos + w - 14 : xPos + 14, tableStartY + tableHeaderHeight / 2);
    }
    xPos += w;
  }

  // Rows
  let rowY = tableStartY + tableHeaderHeight;
  if (sortedWorkers.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(paddingX, rowY, tableWidth, rowHeight);
    ctx.fillStyle = '#64748B';
    ctx.font = `600 15px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText(t.noWorkersTitle, paddingX + tableWidth / 2, rowY + rowHeight / 2);
    rowY += rowHeight;
  } else {
    for (let r = 0; r < sortedWorkers.length; r++) {
      const worker = sortedWorkers[r];
      const mins = getWorkerTotalMinutes(worker);
      const hrs = getWorkerHours(mins);
      const amt = getWorkerAmountRounded(mins, sheet.hourlyRate);

      ctx.fillStyle = r % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
      ctx.fillRect(paddingX, rowY, tableWidth, rowHeight);

      // Divider
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(paddingX, rowY + rowHeight - 1, tableWidth, 1);

      let cx = paddingX;
      for (let c = 0; c < visualCols.length; c++) {
        const col = visualCols[c];
        const w = visualWidths[c];
        let text = '';
        let bold = false;
        let color = '#0F172A';

        switch (col.key) {
          case 'phoneId':
            text = worker.phoneId;
            bold = true;
            color = '#059669';
            break;
          case 'name':
            text = worker.name;
            bold = true;
            break;
          case 'sessions':
            text = worker.sessions.length
              ? worker.sessions.map((s) => `${s.minutes}`).join(' + ')
              : '-';
            color = '#334155';
            break;
          case 'totalMinutes':
            text = `${mins}`;
            break;
          case 'hours':
            text = formatHours(hrs);
            break;
          case 'amount':
            text = `${amt}`;
            bold = true;
            color = '#065F46';
            break;
          case 'paid':
            text = worker.isPaid ? t.paid : t.unpaid;
            color = worker.isPaid ? '#059669' : '#B45309';
            bold = true;
            break;
          case 'notes':
            text = worker.notes || '-';
            color = '#475569';
            break;
        }

        ctx.fillStyle = color;
        ctx.font = `${bold ? 700 : 500} 15px ${FONT_FAMILY}`;
        const clipped = truncateText(ctx, text, w - 20);
        if (col.align === 'center') {
          ctx.textAlign = 'center';
          ctx.fillText(clipped, cx + w / 2, rowY + rowHeight / 2);
        } else {
          ctx.textAlign = isRtl ? 'right' : 'left';
          ctx.fillText(clipped, isRtl ? cx + w - 14 : cx + 14, rowY + rowHeight / 2);
        }
        cx += w;
      }

      rowY += rowHeight;
    }
  }

  // Footer Totals Row
  if (footerRowHeight > 0) {
    ctx.fillStyle = '#ECFDF5';
    ctx.fillRect(paddingX, rowY, tableWidth, footerRowHeight);
    ctx.fillStyle = '#059669';
    ctx.fillRect(paddingX, rowY, tableWidth, 2);

    let cx = paddingX;
    for (let c = 0; c < visualCols.length; c++) {
      const col = visualCols[c];
      const w = visualWidths[c];
      const isLabelCol = isRtl ? c === visualCols.length - 1 : c === 0;
      let text = '';
      if (col.key === 'totalMinutes') {
        text = `${totals.totalMinutes}`;
      } else if (col.key === 'hours') {
        text = formatHours(totals.totalHours);
      } else if (col.key === 'amount') {
        text = `${totals.totalAmount} ${t.currency}`;
      } else if (isLabelCol) {
        text = t.totalLabel;
      }

      if (text) {
        ctx.fillStyle = '#065F46';
        ctx.font = `800 15px ${FONT_FAMILY}`;
        if (col.align === 'center') {
          ctx.textAlign = 'center';
          ctx.fillText(text, cx + w / 2, rowY + footerRowHeight / 2);
        } else {
          ctx.textAlign = isRtl ? 'right' : 'left';
          ctx.fillText(text, isRtl ? cx + w - 14 : cx + 14, rowY + footerRowHeight / 2);
        }
      }
      cx += w;
    }
  }

  ctx.restore();

  // Table border outline
  drawRoundedRect(ctx, paddingX, tableStartY, tableWidth, tableCardHeight, 14);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  return canvasToBlob(canvas);
}

export async function renderWorkerReceiptImage(
  sheet: Sheet,
  worker: WorkerRecord,
  lang: Language,
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const t = translations[lang];
  const isRtl = lang === 'ar';
  const totalMins = getWorkerTotalMinutes(worker);
  const hours = getWorkerHours(totalMins);
  const amount = getWorkerAmountRounded(totalMins, sheet.hourlyRate);

  const width = 560;
  const pad = 28;
  const innerW = width - pad * 2;
  const chipCols = 3;
  const chipRows = worker.sessions.length > 0 ? Math.ceil(worker.sessions.length / chipCols) : 1;
  const notesHeight = worker.notes.trim() ? 66 : 0;

  const height = 278 + chipRows * 46 + notesHeight + 36;
  const dpr = 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.scale(dpr, dpr);
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textBaseline = 'middle';

  // Outer card background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Header band
  ctx.fillStyle = '#059669';
  ctx.fillRect(0, 0, width, 112);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = `700 13px ${FONT_FAMILY}`;
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.fillText(`${t.receiptTitle} · ${sheet.date}`, isRtl ? width - pad : pad, 28);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 30px ${FONT_FAMILY}`;
  ctx.fillText(truncateText(ctx, worker.name, innerW - 110), isRtl ? width - pad : pad, 66);

  // ID badge
  drawRoundedRect(ctx, isRtl ? pad : width - pad - 102, 42, 102, 44, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 22px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText(worker.phoneId, (isRtl ? pad : width - pad - 102) + 51, 65);

  // Sessions section
  let y = 138;
  ctx.fillStyle = '#475569';
  ctx.font = `700 14px ${FONT_FAMILY}`;
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.fillText(t.loggedSessionsTitle, isRtl ? width - pad : pad, y);
  y += 22;

  if (worker.sessions.length === 0) {
    drawRoundedRect(ctx, pad, y, innerW, 38, 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 14px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText(t.noSessionsYet, width / 2, y + 19);
    y += 46;
  } else {
    const gap = 10;
    const chipW = (innerW - gap * (chipCols - 1)) / chipCols;
    for (let i = 0; i < worker.sessions.length; i++) {
      const row = Math.floor(i / chipCols);
      const col = i % chipCols;
      const cx = isRtl
        ? width - pad - (col + 1) * chipW - col * gap
        : pad + col * (chipW + gap);
      const cy = y + row * 46;
      drawRoundedRect(ctx, cx, cy, chipW, 38, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = `700 14px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillText(formatMinutesLocalized(worker.sessions[i].minutes, lang), cx + chipW / 2, cy + 19);
    }
    y += chipRows * 46;
  }

  // Notes
  if (worker.notes.trim()) {
    y += 10;
    drawRoundedRect(ctx, pad, y, innerW, 48, 12);
    ctx.fillStyle = '#FEF3C7';
    ctx.fill();
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#92400E';
    ctx.font = `600 13px ${FONT_FAMILY}`;
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.fillText(
      truncateText(ctx, `${t.notesLabel}: ${worker.notes.trim()}`, innerW - 24),
      isRtl ? width - pad - 12 : pad + 12,
      y + 24,
    );
    y += 56;
  }

  // Totals box
  y += 12;
  drawRoundedRect(ctx, pad, y, innerW, 86, 16);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.strokeStyle = '#6EE7B7';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const half = innerW / 2;
  ctx.textAlign = 'center';
  // Amount
  const amountX = isRtl ? pad + half * 1.5 : pad + half * 0.5;
  const hoursX = isRtl ? pad + half * 0.5 : pad + half * 1.5;

  ctx.fillStyle = '#065F46';
  ctx.font = `600 13px ${FONT_FAMILY}`;
  ctx.fillText(t.amountLabel, amountX, y + 24);
  ctx.font = `800 28px ${FONT_FAMILY}`;
  ctx.fillText(`${amount} ${t.currency}`, amountX, y + 58);

  // Vertical divider
  ctx.fillStyle = '#A7F3D0';
  ctx.fillRect(pad + half - 0.5, y + 16, 1, 54);

  ctx.fillStyle = '#475569';
  ctx.font = `600 13px ${FONT_FAMILY}`;
  ctx.fillText(t.hoursLabel, hoursX, y + 24);
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 24px ${FONT_FAMILY}`;
  ctx.fillText(`${formatHours(hours)} ${t.hoursUnit} (${totalMins})`, hoursX, y + 58);

  return canvasToBlob(canvas);
}
