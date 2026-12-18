import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EvoluaDatabase } from '../db/database';
import {
  addMeasurement,
  addPhoto,
  getOrInitSettings,
  updateSettings
} from '../db/repository';
import {
  createFullBackupZip,
  readBlobAsUint8Array,
  restoreValidatedBackup,
  validateBackupZip
} from '../utils/backup';
import { generateMeasurementsCsv } from '../utils/csv';

let dbA: EvoluaDatabase;
let dbB: EvoluaDatabase;
let nameA: string;
let nameB: string;

beforeEach(() => {
  nameA = `evolua_bkp_a_${Math.random().toString(36).slice(2)}`;
  nameB = `evolua_bkp_b_${Math.random().toString(36).slice(2)}`;
  dbA = new EvoluaDatabase(nameA);
  dbB = new EvoluaDatabase(nameB);
});

afterEach(async () => {
  dbA.close();
  dbB.close();
  await EvoluaDatabase.delete(nameA);
  await EvoluaDatabase.delete(nameB);
});

describe('Exportação CSV', () => {
  it('gera CSV UTF-8 com BOM compatível com Excel e escapa vírgulas/aspas', () => {
    const csv = generateMeasurementsCsv([
      {
        id: '2',
        date: '2026-05-02',
        weightKg: null,
        waistCm: 112.5,
        notes: 'Medição "em jejum", sábado',
        createdAt: '2026-05-02T09:00:00.000Z',
        updatedAt: '2026-05-02T09:00:00.000Z'
      },
      {
        id: '1',
        date: '2026-05-01',
        weightKg: 130.25,
        waistCm: null,
        notes: 'Sem obs',
        createdAt: '2026-05-01T09:00:00.000Z',
        updatedAt: '2026-05-01T09:00:00.000Z'
      }
    ]);

    expect(csv.startsWith('\uFEFFData,Peso (kg),Circunferência Abdominal (cm),Observações')).toBe(
      true
    );
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe('01/05/2026,"130,25",,Sem obs');
    expect(lines[2]).toBe('02/05/2026,,"112,5","Medição ""em jejum"", sábado"');
  });
});

describe('Backup completo ZIP e restauração validada', () => {
  it('exporta, valida integridade SHA-256 e restaura configurações, medições e fotos', async () => {
    const settings = await updateSettings(
      {
        appName: 'EVOLUA Pessoal',
        heightCm: 176,
        initialWeightKg: 150,
        targetWeightKg: 110,
        startDate: '2026-01-01',
        onboardingCompleted: true
      },
      dbA
    );

    await addMeasurement(
      { date: '2026-01-01', weightKg: 150, waistCm: 134, notes: 'Início' },
      dbA
    );
    await addMeasurement(
      { date: '2026-02-01', weightKg: 142.5, waistCm: null, notes: 'Progresso' },
      dbA
    );

    const fakePhotoBytes = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]);
    const photoBlob = new Blob([fakePhotoBytes], { type: 'image/webp' });
    await addPhoto(
      {
        date: '2026-01-01',
        notes: 'Foto inicial',
        mimeType: 'image/webp',
        width: 640,
        height: 853,
        sizeBytes: fakePhotoBytes.byteLength,
        imageBlob: photoBlob,
        thumbnailBlob: photoBlob
      },
      dbA
    );

    const measurementsA = await dbA.measurements.toArray();
    const photosA = await dbA.photos.toArray();
    const zipBlob = await createFullBackupZip(settings, measurementsA, photosA);
    const zipBytes = await readBlobAsUint8Array(zipBlob);

    const validation = await validateBackupZip(zipBytes);
    expect(validation.valid).toBe(true);
    if (!validation.valid) return;

    expect(validation.summary.measurementCount).toBe(2);
    expect(validation.summary.photoCount).toBe(1);

    await restoreValidatedBackup(validation.payload, dbB);

    const restoredSettings = await getOrInitSettings(dbB);
    const restoredMeasurements = await dbB.measurements.toArray();
    const restoredPhotos = await dbB.photos.toArray();

    expect(restoredSettings.appName).toBe('EVOLUA Pessoal');
    expect(restoredSettings.targetWeightKg).toBe(110);
    expect(restoredMeasurements).toHaveLength(2);
    expect(restoredPhotos).toHaveLength(1);
    expect(restoredPhotos[0].date).toBe('2026-01-01');
    expect(restoredPhotos[0].imageBlob.size).toBe(fakePhotoBytes.byteLength);
  });

  it('rejeita backup adulterado ou com versão incompatível sem corromper os dados', async () => {
    const settings = await updateSettings({ onboardingCompleted: true }, dbA);
    await addMeasurement(
      { date: '2026-01-01', weightKg: 120, waistCm: null, notes: '' },
      dbA
    );

    const zipBlob = await createFullBackupZip(
      settings,
      await dbA.measurements.toArray(),
      []
    );
    const zip = await JSZip.loadAsync(await readBlobAsUint8Array(zipBlob));
    const rawJson = JSON.parse(await zip.file('backup.json')!.async('string')) as Record<
      string,
      unknown
    >;

    // Teste 1: alteração nos dados quebra o dataHash SHA-256
    const tamperedData = structuredClone(rawJson) as {
      data: { measurements: Array<{ weightKg: number }> };
    };
    tamperedData.data.measurements[0].weightKg = 99;
    zip.file('backup.json', JSON.stringify(tamperedData));
    const tamperedZip = await zip.generateAsync({ type: 'uint8array' });

    const tamperedResult = await validateBackupZip(tamperedZip);
    expect(tamperedResult.valid).toBe(false);

    // Teste 2: versão futura incompatível
    const futureVersion = structuredClone(rawJson) as { schemaVersion: number };
    futureVersion.schemaVersion = 99;
    zip.file('backup.json', JSON.stringify(futureVersion));
    const futureZip = await zip.generateAsync({ type: 'uint8array' });

    const futureResult = await validateBackupZip(futureZip);
    expect(futureResult.valid).toBe(false);
  });
});
