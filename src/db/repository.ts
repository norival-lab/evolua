import type { Measurement, ProgressPhoto, UserSettings } from '../types/models';
import { createDefaultSettings, db, EvoluaDatabase, SETTINGS_ID } from './database';
import { generateId } from '../utils/id';

export class StorageError extends Error {
  readonly causeError?: unknown;

  constructor(message: string, causeError?: unknown) {
    super(message);
    this.name = 'StorageError';
    this.causeError = causeError;
  }
}

export function mapStorageError(err: unknown, fallbackMessage: string): StorageError {
  if (err instanceof StorageError) {
    return err;
  }

  const domErr = err as { name?: string; message?: string } | null;
  if (domErr?.name === 'QuotaExceededError') {
    return new StorageError(
      'O armazenamento do dispositivo atingiu o limite disponível. Exporte um backup completo e remova fotografias antigas para liberar espaço.',
      err
    );
  }
  if (domErr?.name === 'AbortError' || domErr?.name === 'TransactionInactiveError') {
    return new StorageError(
      'A gravação local foi interrompida pelo navegador. Tente novamente.',
      err
    );
  }

  return new StorageError(fallbackMessage, err);
}

export async function getOrInitSettings(
  database: EvoluaDatabase = db
): Promise<UserSettings> {
  try {
    const existing = await database.settings.get(SETTINGS_ID);
    if (existing) {
      return existing;
    }
    const created = createDefaultSettings();
    await database.settings.put(created);
    return created;
  } catch (err) {
    throw mapStorageError(err, 'Não foi possível carregar as configurações locais.');
  }
}

export async function updateSettings(
  patch: Partial<Omit<UserSettings, 'id' | 'createdAt'>>,
  database: EvoluaDatabase = db
): Promise<UserSettings> {
  try {
    const current = await getOrInitSettings(database);
    const updated: UserSettings = {
      ...current,
      ...patch,
      id: SETTINGS_ID,
      updatedAt: new Date().toISOString()
    };
    await database.settings.put(updated);
    return updated;
  } catch (err) {
    throw mapStorageError(err, 'Não foi possível salvar as configurações.');
  }
}

export async function getMeasurementsByDate(
  date: string,
  database: EvoluaDatabase = db
): Promise<Measurement[]> {
  try {
    return await database.measurements.where('date').equals(date).toArray();
  } catch (err) {
    throw mapStorageError(err, 'Não foi possível consultar registros nesta data.');
  }
}

export interface MeasurementInput {
  date: string;
  weightKg: number | null;
  waistCm: number | null;
  notes?: string;
}

export async function addMeasurement(
  input: MeasurementInput,
  database: EvoluaDatabase = db
): Promise<Measurement> {
  if (input.weightKg === null && input.waistCm === null) {
    throw new StorageError('Informe o peso corporal ou a circunferência abdominal.');
  }

  try {
    const now = new Date().toISOString();
    const record: Measurement = {
      id: generateId(),
      date: input.date,
      weightKg: input.weightKg,
      waistCm: input.waistCm,
      notes: (input.notes ?? '').trim(),
      createdAt: now,
      updatedAt: now
    };
    await database.measurements.add(record);
    return record;
  } catch (err) {
    throw mapStorageError(err, 'Não foi possível salvar o registro.');
  }
}

export async function updateMeasurement(
  id: string,
  patch: Partial<MeasurementInput>,
  database: EvoluaDatabase = db
): Promise<Measurement> {
  try {
    const existing = await database.measurements.get(id);
    if (!existing) {
      throw new StorageError('Registro não encontrado para edição.');
    }

    const nextWeight = patch.weightKg !== undefined ? patch.weightKg : existing.weightKg;
    const nextWaist = patch.waistCm !== undefined ? patch.waistCm : existing.waistCm;

    if (nextWeight === null && nextWaist === null) {
      throw new StorageError('O registro deve conter peso ou circunferência abdominal.');
    }

    const updated: Measurement = {
      ...existing,
      date: patch.date ?? existing.date,
      weightKg: nextWeight,
      waistCm: nextWaist,
      notes: patch.notes !== undefined ? patch.notes.trim() : existing.notes,
      updatedAt: new Date().toISOString()
    };

    await database.measurements.put(updated);
    return updated;
  } catch (err) {
    throw mapStorageError(err, 'Não foi possível atualizar o registro.');
  }
}

export async function mergeMeasurementIntoExisting(
  existingId: string,
  input: MeasurementInput,
  overwriteExistingMetrics = false,
  database: EvoluaDatabase = db
): Promise<Measurement> {
  try {
    const existing = await database.measurements.get(existingId);
    if (!existing) {
      throw new StorageError('Registro existente não encontrado.');
    }

    const mergedWeight = overwriteExistingMetrics
      ? input.weightKg
      : input.weightKg !== null
        ? input.weightKg
        : existing.weightKg;

    const mergedWaist = overwriteExistingMetrics
      ? input.waistCm
      : input.waistCm !== null
        ? input.waistCm
        : existing.waistCm;

    if (mergedWeight === null && mergedWaist === null) {
      throw new StorageError('Informe o peso corporal ou a circunferência abdominal.');
    }

    const incomingNotes = (input.notes ?? '').trim();
    let mergedNotes = existing.notes;
    if (overwriteExistingMetrics) {
      mergedNotes = incomingNotes;
    } else if (incomingNotes) {
      mergedNotes = existing.notes
        ? existing.notes === incomingNotes
          ? existing.notes
          : `${existing.notes} | ${incomingNotes}`
        : incomingNotes;
    }

    const updated: Measurement = {
      ...existing,
      date: input.date,
      weightKg: mergedWeight,
      waistCm: mergedWaist,
      notes: mergedNotes,
      updatedAt: new Date().toISOString()
    };

    await database.measurements.put(updated);
    return updated;
  } catch (err) {
    throw mapStorageError(err, 'Não foi possível atualizar o registro existente.');
  }
}

export async function deleteMeasurement(
  id: string,
  database: EvoluaDatabase = db
): Promise<void> {
  try {
    await database.measurements.delete(id);
  } catch (err) {
    throw mapStorageError(err, 'Não foi possível excluir o registro.');
  }
}

export interface PhotoInput {
  date: string;
  notes?: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  imageBlob: Blob;
  thumbnailBlob: Blob;
}

export async function addPhoto(
  input: PhotoInput,
  database: EvoluaDatabase = db
): Promise<ProgressPhoto> {
  try {
    const now = new Date().toISOString();
    const record: ProgressPhoto = {
      id: generateId(),
      date: input.date,
      notes: (input.notes ?? '').trim(),
      mimeType: input.mimeType,
      width: input.width,
      height: input.height,
      sizeBytes: input.sizeBytes,
      imageBlob: input.imageBlob,
      thumbnailBlob: input.thumbnailBlob,
      createdAt: now,
      updatedAt: now
    };
    await database.photos.add(record);
    return record;
  } catch (err) {
    throw mapStorageError(err, 'Não foi possível salvar a fotografia localmente.');
  }
}

export async function deletePhoto(
  id: string,
  database: EvoluaDatabase = db
): Promise<void> {
  try {
    await database.photos.delete(id);
  } catch (err) {
    throw mapStorageError(err, 'Não foi possível excluir a fotografia.');
  }
}

export async function getStorageEstimate(): Promise<{
  usageBytes: number | null;
  quotaBytes: number | null;
}> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const estimate = await navigator.storage.estimate();
      return {
        usageBytes: typeof estimate.usage === 'number' ? estimate.usage : null,
        quotaBytes: typeof estimate.quota === 'number' ? estimate.quota : null
      };
    }
  } catch {
    // Ignore unsupported environments
  }
  return { usageBytes: null, quotaBytes: null };
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.persist === 'function'
    ) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported environments
  }
  return false;
}
