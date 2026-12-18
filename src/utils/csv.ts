import type { Measurement } from '../types/models';
import { sortMeasurementsAsc } from './calculations';
import { formatDateBR } from './dates';
import { formatNumberBR } from './format';

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Generates an Excel-compatible UTF-8 CSV (with BOM) of all measurements.
 */
export function generateMeasurementsCsv(measurements: Measurement[]): string {
  const sorted = sortMeasurementsAsc(measurements);
  const header = ['Data', 'Peso (kg)', 'Circunferência Abdominal (cm)', 'Observações'].map(
    escapeCsvField
  );

  const rows = sorted.map((item) => {
    const dateCol = formatDateBR(item.date);
    const weightCol =
      item.weightKg !== null ? formatNumberBR(item.weightKg, 1, 2) : '';
    const waistCol =
      item.waistCm !== null ? formatNumberBR(item.waistCm, 1, 2) : '';
    const notesCol = item.notes ?? '';

    return [dateCol, weightCol, waistCol, notesCol].map(escapeCsvField).join(',');
  });

  // Prefix UTF-8 BOM so Microsoft Excel on Windows/Android opens accents correctly
  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
