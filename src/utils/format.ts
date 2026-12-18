export function parseDecimalInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  // Reject characters other than digits, comma, dot, or leading minus
  if (!/^-?\d+(?:[.,]\d+)?$/.test(trimmed)) {
    return null;
  }

  const normalized = trimmed.replace(',', '.');
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  return Math.round(parsed * 100) / 100;
}

export function validateWeight(val: number): string | null {
  if (!Number.isFinite(val) || val < 20 || val > 400) {
    return 'Informe um peso válido entre 20 kg e 400 kg.';
  }
  return null;
}

export function validateWaist(val: number): string | null {
  if (!Number.isFinite(val) || val < 30 || val > 250) {
    return 'Informe uma circunferência abdominal válida entre 30 cm e 250 cm.';
  }
  return null;
}

export function validateHeight(val: number): string | null {
  if (!Number.isFinite(val) || val < 100 || val > 250) {
    return 'Informe uma altura válida entre 100 cm e 250 cm.';
  }
  return null;
}

export function formatNumberBR(
  val: number,
  minDecimals = 1,
  maxDecimals = 2
): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals
  }).format(val);
}

export function formatKg(val: number | null): string {
  if (val === null || !Number.isFinite(val)) {
    return '—';
  }
  return `${formatNumberBR(val, 1, 2)} kg`;
}

export function formatCm(val: number | null): string {
  if (val === null || !Number.isFinite(val)) {
    return '—';
  }
  return `${formatNumberBR(val, 1, 2)} cm`;
}

export function formatSignedKg(val: number | null): string {
  if (val === null || !Number.isFinite(val)) {
    return '—';
  }
  if (Math.abs(val) < 0.005) {
    return '0,0 kg';
  }
  const sign = val > 0 ? '+' : '-';
  return `${sign}${formatNumberBR(Math.abs(val), 1, 2)} kg`;
}

export function formatSignedCm(val: number | null): string {
  if (val === null || !Number.isFinite(val)) {
    return '—';
  }
  if (Math.abs(val) < 0.005) {
    return '0,0 cm';
  }
  const sign = val > 0 ? '+' : '-';
  return `${sign}${formatNumberBR(Math.abs(val), 1, 2)} cm`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${formatNumberBR(bytes / 1024, 1, 1)} KB`;
  }
  return `${formatNumberBR(bytes / (1024 * 1024), 1, 2)} MB`;
}
