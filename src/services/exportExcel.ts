import ExcelJS from 'exceljs';
import { translations } from '../i18n/translations';
import type { ExportConfig, Sheet, WorkerRecord } from '../types/models';
import {
  getWorkerAmountRounded,
  getWorkerTotalMinutes,
  sortWorkersByPhoneId,
} from '../utils/calculations';

export function sortWorkersForExport(
  workers: WorkerRecord[],
  sortBy: ExportConfig['sortBy'],
  lang: ExportConfig['language'],
): WorkerRecord[] {
  if (sortBy === 'inserted') {
    return [...workers];
  }
  if (sortBy === 'phoneId') {
    return sortWorkersByPhoneId(workers);
  }
  if (sortBy === 'name') {
    const locale = lang === 'ar' ? 'ar' : 'en';
    return [...workers].sort((a, b) => a.name.localeCompare(b.name, locale));
  }
  // amount descending
  return [...workers].sort((a, b) => getWorkerTotalMinutes(b) - getWorkerTotalMinutes(a));
}

function getColumnLetter(colIndex1Based: number): string {
  let index = colIndex1Based;
  let letter = '';
  while (index > 0) {
    const rem = (index - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    index = Math.floor((index - 1) / 26);
  }
  return letter;
}

export async function buildExcelWorkbook(
  sheet: Sheet,
  config: ExportConfig,
): Promise<ExcelJS.Workbook> {
  const t = translations[config.language];
  const isRtl = config.language === 'ar';
  const sortedWorkers = sortWorkersForExport(sheet.workers, config.sortBy, config.language);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'FarmingSheet';
  wb.created = new Date();

  const sheetName = (sheet.title || sheet.date).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet1';
  const ws = wb.addWorksheet(sheetName, {
    views: [{ rightToLeft: isRtl }],
  });

  const maxSessions = config.columns.sessions
    ? Math.max(1, ...sortedWorkers.map((w) => w.sessions.length))
    : 0;

  interface ColDef {
    kind: 'phoneId' | 'name' | 'session' | 'totalMinutes' | 'hours' | 'amount' | 'notes' | 'paid';
    header: string;
    width: number;
    sessionIdx?: number;
  }

  const colDefs: ColDef[] = [];
  if (config.columns.phoneId) {
    colDefs.push({ kind: 'phoneId', header: t.colPhoneId, width: 12 });
  }
  if (config.columns.name) {
    colDefs.push({ kind: 'name', header: t.colName, width: 22 });
  }
  if (config.columns.sessions) {
    for (let s = 0; s < maxSessions; s++) {
      colDefs.push({
        kind: 'session',
        header: t.colSessions,
        width: 8,
        sessionIdx: s,
      });
    }
  }
  if (config.columns.totalMinutes) {
    colDefs.push({ kind: 'totalMinutes', header: t.colTotalMinutes, width: 15 });
  }
  if (config.columns.hours) {
    colDefs.push({ kind: 'hours', header: t.colHours, width: 14 });
  }
  if (config.columns.amount) {
    colDefs.push({ kind: 'amount', header: t.colAmount, width: 16 });
  }
  if (config.columns.paid) {
    colDefs.push({ kind: 'paid', header: t.colPaid, width: 13 });
  }
  if (config.columns.notes) {
    colDefs.push({ kind: 'notes', header: t.colNotes, width: 26 });
  }

  // Fallback: always include at least name & amount if user unchecks everything
  if (colDefs.length === 0) {
    colDefs.push({ kind: 'name', header: t.colName, width: 22 });
    colDefs.push({ kind: 'amount', header: t.colAmount, width: 16 });
  }

  // Add side totals columns (like the user's original Excel template) if enabled
  const summaryStartCol = colDefs.length + 1;
  const hasSummaryCols = config.includeTotals;
  const totalHeadersCount = hasSummaryCols ? colDefs.length + 2 : colDefs.length;

  // Header row (Row 1)
  const headerRow = ws.getRow(1);
  headerRow.height = 28;
  for (let i = 0; i < colDefs.length; i++) {
    const cell = headerRow.getCell(i + 1);
    cell.value = colDefs[i].header;
  }

  // Merge session headers across all session columns
  const sessionIndices = colDefs
    .map((c, idx) => (c.kind === 'session' ? idx + 1 : -1))
    .filter((i) => i !== -1);
  if (sessionIndices.length > 1) {
    ws.mergeCells(1, sessionIndices[0], 1, sessionIndices[sessionIndices.length - 1]);
  }

  if (hasSummaryCols) {
    headerRow.getCell(summaryStartCol).value = t.excelHeaderTotalsAmount;
    headerRow.getCell(summaryStartCol + 1).value = t.excelHeaderTotalsHours;
  }

  // Style header row
  for (let c = 1; c <= totalHeadersCount; c++) {
    const cell = headerRow.getCell(c);
    const isSummary = hasSummaryCols && c >= summaryStartCol;
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isSummary ? 'FF065F46' : 'FF059669' },
    };
    cell.font = {
      name: 'Cairo',
      bold: true,
      size: 11,
      color: { argb: 'FFFFFFFF' },
    };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF047857' } },
      bottom: { style: 'medium', color: { argb: 'FF064E3B' } },
      left: { style: 'thin', color: { argb: 'FF047857' } },
      right: { style: 'thin', color: { argb: 'FF047857' } },
    };
  }

  // Find column indices (1-based) for formula wiring
  const totalMinutesColIdx = colDefs.findIndex((c) => c.kind === 'totalMinutes') + 1;
  const hoursColIdx = colDefs.findIndex((c) => c.kind === 'hours') + 1;
  const amountColIdx = colDefs.findIndex((c) => c.kind === 'amount') + 1;

  // Populate worker rows starting at row 2
  const firstDataRow = 2;
  const lastDataRow = Math.max(firstDataRow, firstDataRow + sortedWorkers.length - 1);

  for (let r = 0; r < sortedWorkers.length; r++) {
    const w = sortedWorkers[r];
    const rowNum = firstDataRow + r;
    const row = ws.getRow(rowNum);
    row.height = 22;

    const totalMins = getWorkerTotalMinutes(w);
    const exactHours = totalMins / 60;
    const roundedAmt = getWorkerAmountRounded(totalMins, sheet.hourlyRate);
    const isEven = r % 2 === 1;

    for (let c = 0; c < colDefs.length; c++) {
      const def = colDefs[c];
      const cell = row.getCell(c + 1);

      switch (def.kind) {
        case 'phoneId': {
          const asNum = /^\d+$/.test(w.phoneId) ? Number(w.phoneId) : w.phoneId;
          cell.value = asNum;
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
          break;
        }
        case 'name':
          cell.value = w.name;
          cell.alignment = { horizontal: isRtl ? 'right' : 'left', vertical: 'middle' };
          break;
        case 'session': {
          const sIdx = def.sessionIdx ?? 0;
          const entry = w.sessions[sIdx];
          cell.value = entry ? entry.minutes : null;
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
          break;
        }
        case 'totalMinutes': {
          if (sessionIndices.length > 0) {
            const startLetter = getColumnLetter(sessionIndices[0]);
            const endLetter = getColumnLetter(sessionIndices[sessionIndices.length - 1]);
            cell.value = {
              formula: `SUM(${startLetter}${rowNum}:${endLetter}${rowNum})`,
              result: totalMins,
            };
          } else {
            cell.value = totalMins;
          }
          cell.numFmt = '0';
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
          break;
        }
        case 'hours': {
          if (totalMinutesColIdx > 0) {
            const minsLetter = getColumnLetter(totalMinutesColIdx);
            cell.value = {
              formula: `${minsLetter}${rowNum}/60`,
              result: Number(exactHours.toFixed(4)),
            };
          } else if (sessionIndices.length > 0) {
            const startLetter = getColumnLetter(sessionIndices[0]);
            const endLetter = getColumnLetter(sessionIndices[sessionIndices.length - 1]);
            cell.value = {
              formula: `SUM(${startLetter}${rowNum}:${endLetter}${rowNum})/60`,
              result: Number(exactHours.toFixed(4)),
            };
          } else {
            cell.value = Number(exactHours.toFixed(4));
          }
          cell.numFmt = '0.0';
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
          break;
        }
        case 'amount': {
          if (hoursColIdx > 0) {
            const hoursLetter = getColumnLetter(hoursColIdx);
            cell.value = {
              formula: `ROUND(${hoursLetter}${rowNum}*${sheet.hourlyRate},0)`,
              result: roundedAmt,
            };
          } else if (totalMinutesColIdx > 0) {
            const minsLetter = getColumnLetter(totalMinutesColIdx);
            cell.value = {
              formula: `ROUND((${minsLetter}${rowNum}/60)*${sheet.hourlyRate},0)`,
              result: roundedAmt,
            };
          } else {
            cell.value = roundedAmt;
          }
          cell.numFmt = '0';
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
          break;
        }
        case 'paid':
          cell.value = w.isPaid ? t.paid : t.unpaid;
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
          break;
        case 'notes':
          cell.value = w.notes || '';
          cell.alignment = {
            horizontal: isRtl ? 'right' : 'left',
            vertical: 'middle',
            wrapText: true,
          };
          break;
      }

      cell.font = {
        name: 'Cairo',
        size: 11,
        bold: def.kind === 'phoneId' || def.kind === 'amount',
        color: { argb: 'FF0F172A' },
      };
      if (isEven) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    }
  }

  // Summary totals cells in row 2 (matching user's original Excel layout)
  if (hasSummaryCols) {
    const totalMinutesAll = sortedWorkers.reduce((acc, w) => acc + getWorkerTotalMinutes(w), 0);
    const totalHoursAll = totalMinutesAll / 60;
    const totalAmountAll = Math.round(totalHoursAll * sheet.hourlyRate);

    const amountSummaryCell = ws.getRow(2).getCell(summaryStartCol);
    const hoursSummaryCell = ws.getRow(2).getCell(summaryStartCol + 1);

    if (sortedWorkers.length > 0 && hoursColIdx > 0) {
      const hLetter = getColumnLetter(hoursColIdx);
      hoursSummaryCell.value = {
        formula: `SUM(${hLetter}${firstDataRow}:${hLetter}${lastDataRow})`,
        result: Number(totalHoursAll.toFixed(4)),
      };
      const sumHoursLetter = getColumnLetter(summaryStartCol + 1);
      amountSummaryCell.value = {
        formula: `ROUND(${sumHoursLetter}2*${sheet.hourlyRate},0)`,
        result: totalAmountAll,
      };
    } else if (sortedWorkers.length > 0 && amountColIdx > 0) {
      const aLetter = getColumnLetter(amountColIdx);
      amountSummaryCell.value = {
        formula: `SUM(${aLetter}${firstDataRow}:${aLetter}${lastDataRow})`,
        result: totalAmountAll,
      };
      hoursSummaryCell.value = Number(totalHoursAll.toFixed(4));
    } else {
      amountSummaryCell.value = totalAmountAll;
      hoursSummaryCell.value = Number(totalHoursAll.toFixed(4));
    }

    amountSummaryCell.numFmt = '0';
    hoursSummaryCell.numFmt = '0.0';

    for (const cell of [amountSummaryCell, hoursSummaryCell]) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFECFDF5' },
      };
      cell.font = {
        name: 'Cairo',
        bold: true,
        size: 12,
        color: { argb: 'FF065F46' },
      };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF10B981' } },
        bottom: { style: 'medium', color: { argb: 'FF059669' } },
        left: { style: 'thin', color: { argb: 'FF10B981' } },
        right: { style: 'thin', color: { argb: 'FF10B981' } },
      };
    }

    // Add bottom totals row if sheet has workers and either hours or amount column
    if (sortedWorkers.length > 0) {
      const footerRowNum = lastDataRow + 1;
      const footerRow = ws.getRow(footerRowNum);
      footerRow.height = 24;

      for (let c = 1; c <= colDefs.length; c++) {
        const cell = footerRow.getCell(c);
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFECFDF5' },
        };
        cell.font = {
          name: 'Cairo',
          bold: true,
          size: 11,
          color: { argb: 'FF065F46' },
        };
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF059669' } },
          bottom: { style: 'medium', color: { argb: 'FF059669' } },
          left: { style: 'thin', color: { argb: 'FFA7F3D0' } },
          right: { style: 'thin', color: { argb: 'FFA7F3D0' } },
        };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };

        const def = colDefs[c - 1];
        if (c === 1) {
          cell.value = t.totalLabel;
        } else if (def.kind === 'totalMinutes') {
          const mLetter = getColumnLetter(c);
          cell.value = {
            formula: `SUM(${mLetter}${firstDataRow}:${mLetter}${lastDataRow})`,
            result: totalMinutesAll,
          };
          cell.numFmt = '0';
        } else if (def.kind === 'hours') {
          const hLetter = getColumnLetter(c);
          cell.value = {
            formula: `SUM(${hLetter}${firstDataRow}:${hLetter}${lastDataRow})`,
            result: Number(totalHoursAll.toFixed(4)),
          };
          cell.numFmt = '0.0';
        } else if (def.kind === 'amount') {
          const aLetter = getColumnLetter(c);
          cell.value = {
            formula: `SUM(${aLetter}${firstDataRow}:${aLetter}${lastDataRow})`,
            result: sortedWorkers.reduce(
              (acc, w) => acc + getWorkerAmountRounded(getWorkerTotalMinutes(w), sheet.hourlyRate),
              0,
            ),
          };
          cell.numFmt = '0';
        }
      }
    }
  }

  // Set column widths
  for (let c = 0; c < colDefs.length; c++) {
    ws.getColumn(c + 1).width = colDefs[c].width;
  }
  if (hasSummaryCols) {
    ws.getColumn(summaryStartCol).width = 18;
    ws.getColumn(summaryStartCol + 1).width = 18;
  }

  // Ensure row 2 exists even with zero workers
  if (sortedWorkers.length === 0) {
    ws.getRow(2).height = 22;
  }

  return wb;
}

export async function exportSheetToExcelBlob(
  sheet: Sheet,
  config: ExportConfig,
): Promise<Blob> {
  const wb = await buildExcelWorkbook(sheet, config);
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
