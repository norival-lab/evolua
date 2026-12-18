import type { TimeRange } from '../types/models';

const YMD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function formatYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayLocalDate(): string {
  return formatYmd(new Date());
}

export function isValidYmd(ymd: string): boolean {
  if (!YMD_PATTERN.test(ymd)) {
    return false;
  }
  const [y, m, d] = ymd.split('-').map(Number);
  const candidate = new Date(y, m - 1, d, 12, 0, 0, 0);
  return (
    candidate.getFullYear() === y &&
    candidate.getMonth() === m - 1 &&
    candidate.getDate() === d
  );
}

/**
 * Parses YYYY-MM-DD at local noon to prevent UTC offset shifts from changing the calendar day.
 */
export function parseLocalDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function daysBetween(startYmd: string, endYmd: string): number {
  const start = parseLocalDate(startYmd).getTime();
  const end = parseLocalDate(endYmd).getTime();
  return Math.round((end - start) / MS_PER_DAY);
}

export function formatDateBR(ymd: string): string {
  if (!isValidYmd(ymd)) {
    return ymd;
  }
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}

export function formatShortDateBR(ymd: string, includeYear = false): string {
  if (!isValidYmd(ymd)) {
    return ymd;
  }
  const [y, m, d] = ymd.split('-');
  return includeYear ? `${d}/${m}/${y.slice(-2)}` : `${d}/${m}`;
}

export function formatDateTimeBR(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(parsed);
}

export function getRangeStartDate(
  range: Exclude<TimeRange, 'custom'>,
  anchorYmd: string = getTodayLocalDate()
): string | null {
  if (range === 'all') {
    return null;
  }

  const base = parseLocalDate(anchorYmd);
  switch (range) {
    case '7d':
      base.setDate(base.getDate() - 6);
      break;
    case '30d':
      base.setDate(base.getDate() - 29);
      break;
    case '90d':
      base.setDate(base.getDate() - 89);
      break;
    case '6m':
      base.setMonth(base.getMonth() - 6);
      break;
    case '1y':
      base.setFullYear(base.getFullYear() - 1);
      break;
  }
  return formatYmd(base);
}
