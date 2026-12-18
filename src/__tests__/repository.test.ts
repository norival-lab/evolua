import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EvoluaDatabase } from '../db/database';
import {
  addMeasurement,
  addPhoto,
  deleteMeasurement,
  deletePhoto,
  getMeasurementsByDate,
  getOrInitSettings,
  mergeMeasurementIntoExisting,
  updateMeasurement,
  updateSettings
} from '../db/repository';

let testDb: EvoluaDatabase;
let dbName: string;

beforeEach(() => {
  dbName = `evolua_test_${Math.random().toString(36).slice(2)}`;
  testDb = new EvoluaDatabase(dbName);
});

afterEach(async () => {
  testDb.close();
  await EvoluaDatabase.delete(dbName);
});

describe('Repositório IndexedDB (Dexie)', () => {
  it('inicializa e atualiza configurações de perfil e meta', async () => {
    const initial = await getOrInitSettings(testDb);
    expect(initial.appName).toBe('EVOLUA');
    expect(initial.onboardingCompleted).toBe(false);

    const updated = await updateSettings(
      {
        heightCm: 178,
        initialWeightKg: 145,
        targetWeightKg: 105,
        onboardingCompleted: true
      },
      testDb
    );

    expect(updated.heightCm).toBe(178);
    expect(updated.targetWeightKg).toBe(105);
    expect(updated.onboardingCompleted).toBe(true);
  });

  it('permite registros independentes (só peso, só abdômen, retroativo), edição, exclusão e mesclagem na mesma data', async () => {
    const weightOnly = await addMeasurement(
      { date: '2026-03-01', weightKg: 132.5, waistCm: null, notes: 'Sábado' },
      testDb
    );
    const waistOnly = await addMeasurement(
      { date: '2026-03-02', weightKg: null, waistCm: 118.4, notes: '' },
      testDb
    );
    const retroactive = await addMeasurement(
      { date: '2026-01-10', weightKg: 139.0, waistCm: 123.0, notes: 'Retroativo' },
      testDb
    );

    expect(weightOnly.waistCm).toBeNull();
    expect(waistOnly.weightKg).toBeNull();
    expect(retroactive.date).toBe('2026-01-10');

    // Detecta registro existente na data e completa com abdômen sem sobrescrever peso
    const sameDate = await getMeasurementsByDate('2026-03-01', testDb);
    expect(sameDate).toHaveLength(1);

    const merged = await mergeMeasurementIntoExisting(
      sameDate[0].id,
      { date: '2026-03-01', weightKg: null, waistCm: 117.8, notes: 'Umbigo' },
      false,
      testDb
    );
    expect(merged.weightKg).toBe(132.5);
    expect(merged.waistCm).toBe(117.8);
    expect(merged.notes).toBe('Sábado | Umbigo');

    // Edição
    const edited = await updateMeasurement(
      waistOnly.id,
      { waistCm: 118.0, notes: 'Ajustado' },
      testDb
    );
    expect(edited.waistCm).toBe(118.0);

    // Exclusão
    await deleteMeasurement(retroactive.id, testDb);
    expect(await testDb.measurements.count()).toBe(2);
  });

  it('persiste registros e fotografias após fechar e reabrir o banco IndexedDB', async () => {
    await updateSettings({ onboardingCompleted: true, heightCm: 180 }, testDb);
    await addMeasurement(
      { date: '2026-04-04', weightKg: 126.4, waistCm: 114.2, notes: 'Persistência' },
      testDb
    );

    const imgBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' });
    const photo = await addPhoto(
      {
        date: '2026-04-04',
        notes: 'Frente',
        mimeType: 'image/webp',
        width: 800,
        height: 1000,
        sizeBytes: 4,
        imageBlob: imgBlob,
        thumbnailBlob: imgBlob
      },
      testDb
    );

    // Fecha e reabre o mesmo banco
    testDb.close();
    const reopened = new EvoluaDatabase(dbName);
    const settings = await reopened.settings.get('profile');
    const records = await reopened.measurements.toArray();
    const photos = await reopened.photos.toArray();

    expect(settings?.heightCm).toBe(180);
    expect(records).toHaveLength(1);
    expect(records[0].weightKg).toBe(126.4);
    expect(photos).toHaveLength(1);
    expect(photos[0].id).toBe(photo.id);

    await deletePhoto(photo.id, reopened);
    expect(await reopened.photos.count()).toBe(0);
    reopened.close();
  });
});
