import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EvoluaDatabase } from '../db/database';
import {
  addMeasurement,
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
import { sha256Hex } from '../utils/sha256';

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
  it('exporta, valida integridade SHA-256 e restaura configurações e medições', async () => {
    const settings = await updateSettings(
      {
        appName: 'EVOLUA Pessoal',
        heightCm: 176,
        initialWeightKg: 150,
        targetWeightKg: 110,
        initialWaistCm: 134,
        targetWaistCm: 100,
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

    const measurementsA = await dbA.measurements.toArray();
    const zipBlob = await createFullBackupZip(settings, measurementsA);
    const zipBytes = await readBlobAsUint8Array(zipBlob);

    const validation = await validateBackupZip(zipBytes);
    expect(validation.valid).toBe(true);
    if (!validation.valid) return;

    expect(validation.summary.measurementCount).toBe(2);

    await restoreValidatedBackup(validation.payload, dbB);

    const restoredSettings = await getOrInitSettings(dbB);
    const restoredMeasurements = await dbB.measurements.toArray();

    expect(restoredSettings.appName).toBe('EVOLUA Pessoal');
    expect(restoredSettings.targetWeightKg).toBe(110);
    expect(restoredSettings.initialWaistCm).toBe(134);
    expect(restoredSettings.targetWaistCm).toBe(100);
    expect(restoredMeasurements).toHaveLength(2);
  });

  it('restaura backup antigo sem campos de meta abdominal mantendo compatibilidade', async () => {
    const legacyData = {
      settings: {
        id: 'profile',
        appName: 'EVOLUA',
        heightCm: 175,
        initialWeightKg: 140,
        targetWeightKg: 100,
        startDate: '2026-01-01',
        onboardingCompleted: true,
        lastBackupAt: null,
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-01T10:00:00.000Z'
      },
      measurements: []
    };
    const manifest = {
      app: 'EVOLUA',
      schemaVersion: 1,
      exportedAt: '2026-01-01T10:00:00.000Z',
      dataHash: sha256Hex(JSON.stringify(legacyData)),
      data: legacyData
    };
    const zip = new JSZip();
    zip.file('backup.json', JSON.stringify(manifest));
    const bytes = await zip.generateAsync({ type: 'uint8array' });

    const validation = await validateBackupZip(bytes);
    expect(validation.valid).toBe(true);
    if (!validation.valid) return;

    await restoreValidatedBackup(validation.payload, dbB);
    const restoredSettings = await getOrInitSettings(dbB);
    expect(restoredSettings.initialWaistCm).toBeNull();
    expect(restoredSettings.targetWaistCm).toBeNull();
  });

  it('rejeita backup adulterado ou com versão incompatível sem corromper os dados', async () => {
    const settings = await updateSettings({ onboardingCompleted: true }, dbA);
    await addMeasurement(
      { date: '2026-01-01', weightKg: 120, waistCm: null, notes: '' },
      dbA
    );

    const zipBlob = await createFullBackupZip(
      settings,
      await dbA.measurements.toArray()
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
