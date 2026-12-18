import JSZip from 'jszip';
import type {
  BackupDataPayload,
  BackupManifest,
  BackupPhotoMetadata,
  BackupValidationResult,
  Measurement,
  ProgressPhoto,
  RestorableBackupPayload,
  UserSettings
} from '../types/models';
import { createDefaultSettings, db, EvoluaDatabase, SETTINGS_ID } from '../db/database';
import { mapStorageError } from '../db/repository';
import { isValidYmd } from './dates';
import { createThumbnailFromBlob } from './image';
import { sha256Hex } from './sha256';

export const BACKUP_SCHEMA_VERSION = 1;

function getExtensionFromMime(mimeType: string): string {
  if (mimeType === 'image/webp') return 'webp';
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') return 'jpg';
  return 'bin';
}

function getMimeFromExtension(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

export async function readBlobAsUint8Array(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    const buffer = await blob.arrayBuffer();
    return new Uint8Array(buffer);
  }

  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao ler os bytes do arquivo.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Erro ao ler arquivo.'));
    reader.readAsArrayBuffer(blob);
  });
  return new Uint8Array(buffer);
}

async function blobToUint8Array(blob: Blob): Promise<Uint8Array> {
  return readBlobAsUint8Array(blob);
}

export async function createFullBackupZip(
  settings: UserSettings,
  measurements: Measurement[],
  photos: ProgressPhoto[]
): Promise<Blob> {
  const zip = new JSZip();
  const photoMetadataList: BackupPhotoMetadata[] = [];

  for (const photo of photos) {
    const ext = getExtensionFromMime(photo.mimeType);
    const fileName = `photos/${photo.id}.${ext}`;
    const bytes = await blobToUint8Array(photo.imageBlob);
    const hash = sha256Hex(bytes);

    zip.file(fileName, bytes, { binary: true });
    photoMetadataList.push({
      id: photo.id,
      date: photo.date,
      notes: photo.notes,
      mimeType: photo.mimeType,
      width: photo.width,
      height: photo.height,
      sizeBytes: bytes.byteLength,
      fileName,
      sha256: hash,
      createdAt: photo.createdAt,
      updatedAt: photo.updatedAt
    });
  }

  const dataPayload: BackupDataPayload = {
    settings: {
      ...settings,
      id: SETTINGS_ID
    },
    measurements: [...measurements].sort((a, b) => a.date.localeCompare(b.date)),
    photos: photoMetadataList.sort((a, b) => a.date.localeCompare(b.date))
  };

  const dataHash = sha256Hex(JSON.stringify(dataPayload));
  const manifest: BackupManifest = {
    app: 'EVOLUA',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    dataHash,
    data: dataPayload
  };

  zip.file('backup.json', JSON.stringify(manifest, null, 2));

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableFiniteNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function validateSettingsShape(raw: unknown): raw is UserSettings {
  if (!isPlainObject(raw)) return false;
  if (typeof raw.appName !== 'string') return false;
  if (!isNullableFiniteNumber(raw.heightCm)) return false;
  if (!isNullableFiniteNumber(raw.initialWeightKg)) return false;
  if (!isNullableFiniteNumber(raw.targetWeightKg)) return false;
  if (raw.startDate !== null && (typeof raw.startDate !== 'string' || !isValidYmd(raw.startDate))) {
    return false;
  }
  if (typeof raw.onboardingCompleted !== 'boolean') return false;
  return true;
}

function validateMeasurementShape(raw: unknown): raw is Measurement {
  if (!isPlainObject(raw)) return false;
  if (typeof raw.id !== 'string' || raw.id.length === 0) return false;
  if (typeof raw.date !== 'string' || !isValidYmd(raw.date)) return false;
  if (!isNullableFiniteNumber(raw.weightKg)) return false;
  if (!isNullableFiniteNumber(raw.waistCm)) return false;
  if (raw.weightKg === null && raw.waistCm === null) return false;
  if (typeof raw.notes !== 'string') return false;
  if (typeof raw.createdAt !== 'string' || typeof raw.updatedAt !== 'string') return false;
  return true;
}

function validatePhotoMetaShape(raw: unknown): raw is BackupPhotoMetadata {
  if (!isPlainObject(raw)) return false;
  if (typeof raw.id !== 'string' || raw.id.length === 0) return false;
  if (typeof raw.date !== 'string' || !isValidYmd(raw.date)) return false;
  if (typeof raw.notes !== 'string') return false;
  if (typeof raw.mimeType !== 'string') return false;
  if (typeof raw.fileName !== 'string' || !raw.fileName.startsWith('photos/')) return false;
  if (typeof raw.sha256 !== 'string' || raw.sha256.length !== 64) return false;
  if (typeof raw.width !== 'number' || typeof raw.height !== 'number') return false;
  if (typeof raw.sizeBytes !== 'number') return false;
  if (typeof raw.createdAt !== 'string' || typeof raw.updatedAt !== 'string') return false;
  return true;
}

export async function validateBackupZip(
  source: File | Blob | ArrayBuffer | Uint8Array
): Promise<BackupValidationResult> {
  let zip: JSZip;
  try {
    const inputData =
      source instanceof Blob ? await readBlobAsUint8Array(source) : source;
    zip = await JSZip.loadAsync(inputData);
  } catch {
    return {
      valid: false,
      error: 'O arquivo selecionado não é um pacote ZIP de backup válido.'
    };
  }

  const manifestFile = zip.file('backup.json');
  if (!manifestFile) {
    return {
      valid: false,
      error: 'Arquivo inválido: backup.json não encontrado no pacote.'
    };
  }

  let parsed: unknown;
  try {
    const text = await manifestFile.async('string');
    parsed = JSON.parse(text);
  } catch {
    return {
      valid: false,
      error: 'Não foi possível ler os dados JSON do arquivo de backup.'
    };
  }

  if (!isPlainObject(parsed)) {
    return { valid: false, error: 'Estrutura de backup inválida.' };
  }

  if (parsed.app !== 'EVOLUA') {
    return {
      valid: false,
      error: 'Este backup não pertence ao aplicativo EVOLUA.'
    };
  }

  if (
    typeof parsed.schemaVersion !== 'number' ||
    !Number.isInteger(parsed.schemaVersion) ||
    parsed.schemaVersion < 1
  ) {
    return { valid: false, error: 'Versão de backup desconhecida ou inválida.' };
  }

  if (parsed.schemaVersion > BACKUP_SCHEMA_VERSION) {
    return {
      valid: false,
      error: `Este backup foi gerado em uma versão mais nova (v${parsed.schemaVersion}) que não é compatível com esta versão do aplicativo.`
    };
  }

  if (typeof parsed.dataHash !== 'string' || typeof parsed.exportedAt !== 'string') {
    return { valid: false, error: 'Assinatura de integridade ausente no backup.' };
  }

  if (!isPlainObject(parsed.data)) {
    return { valid: false, error: 'Conteúdo principal ausente no arquivo de backup.' };
  }

  const rawData = parsed.data;
  if (!validateSettingsShape(rawData.settings)) {
    return { valid: false, error: 'Configurações do backup inválidas ou corrompidas.' };
  }

  if (!Array.isArray(rawData.measurements) || !rawData.measurements.every(validateMeasurementShape)) {
    return { valid: false, error: 'Registros de medição inválidos ou corrompidos no backup.' };
  }

  if (!Array.isArray(rawData.photos) || !rawData.photos.every(validatePhotoMetaShape)) {
    return { valid: false, error: 'Metadados de fotografias inválidos ou corrompidos no backup.' };
  }

  const computedDataHash = sha256Hex(JSON.stringify(rawData));
  if (computedDataHash !== parsed.dataHash) {
    return {
      valid: false,
      error:
        'Falha na verificação de integridade: os dados do backup foram alterados ou corrompidos.'
    };
  }

  const photoBlobs: Record<string, Blob> = {};
  for (const photoMeta of rawData.photos) {
    const entry = zip.file(photoMeta.fileName);
    if (!entry) {
      return {
        valid: false,
        error: `Fotografia ausente no pacote de backup (${photoMeta.fileName}).`
      };
    }

    const bytes = await entry.async('uint8array');
    const actualHash = sha256Hex(bytes);
    if (actualHash !== photoMeta.sha256) {
      return {
        valid: false,
        error: `Falha de integridade na fotografia de ${photoMeta.date}: arquivo corrompido.`
      };
    }

    const mime = photoMeta.mimeType || getMimeFromExtension(photoMeta.fileName);
    const bufferCopy = new Uint8Array(bytes.byteLength);
    bufferCopy.set(bytes);
    photoBlobs[photoMeta.id] = new Blob([bufferCopy], { type: mime });
  }

  const manifest: BackupManifest = {
    app: 'EVOLUA',
    schemaVersion: parsed.schemaVersion,
    exportedAt: parsed.exportedAt,
    dataHash: parsed.dataHash,
    data: {
      settings: {
        ...createDefaultSettings(),
        ...rawData.settings,
        id: SETTINGS_ID
      },
      measurements: rawData.measurements,
      photos: rawData.photos
    }
  };

  return {
    valid: true,
    summary: {
      exportedAt: manifest.exportedAt,
      schemaVersion: manifest.schemaVersion,
      measurementCount: manifest.data.measurements.length,
      photoCount: manifest.data.photos.length,
      hasSettings: true
    },
    payload: {
      manifest,
      photoBlobs
    }
  };
}

export async function restoreValidatedBackup(
  payload: RestorableBackupPayload,
  database: EvoluaDatabase = db
): Promise<void> {
  const { manifest, photoBlobs } = payload;

  const preparedPhotos: ProgressPhoto[] = [];
  for (const meta of manifest.data.photos) {
    const imageBlob = photoBlobs[meta.id];
    const thumbnailBlob = await createThumbnailFromBlob(imageBlob);
    preparedPhotos.push({
      id: meta.id,
      date: meta.date,
      notes: meta.notes,
      mimeType: meta.mimeType,
      width: meta.width,
      height: meta.height,
      sizeBytes: imageBlob.size,
      imageBlob,
      thumbnailBlob,
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt
    });
  }

  const restoredSettings: UserSettings = {
    ...manifest.data.settings,
    id: SETTINGS_ID,
    onboardingCompleted: true,
    updatedAt: new Date().toISOString()
  };

  try {
    await database.transaction(
      'rw',
      database.settings,
      database.measurements,
      database.photos,
      async () => {
        await database.settings.clear();
        await database.measurements.clear();
        await database.photos.clear();

        await database.settings.put(restoredSettings);
        if (manifest.data.measurements.length > 0) {
          await database.measurements.bulkPut(manifest.data.measurements);
        }
        if (preparedPhotos.length > 0) {
          await database.photos.bulkPut(preparedPhotos);
        }
      }
    );
  } catch (err) {
    throw mapStorageError(err, 'Não foi possível restaurar o backup no armazenamento local.');
  }
}
