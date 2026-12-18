import Dexie, { type Table } from 'dexie';
import type { Measurement, UserSettings } from '../types/models';

export const SETTINGS_ID = 'profile' as const;

export function createDefaultSettings(now = new Date().toISOString()): UserSettings {
  return {
    id: SETTINGS_ID,
    appName: 'EVOLUA',
    heightCm: null,
    initialWeightKg: null,
    targetWeightKg: null,
    initialWaistCm: null,
    targetWaistCm: null,
    startDate: null,
    onboardingCompleted: false,
    lastBackupAt: null,
    createdAt: now,
    updatedAt: now
  };
}

export class EvoluaDatabase extends Dexie {
  settings!: Table<UserSettings, 'profile'>;
  measurements!: Table<Measurement, string>;

  constructor(name = 'evolua_db') {
    super(name);
    this.version(1).stores({
      settings: 'id',
      measurements: 'id, date, createdAt',
      photos: 'id, date, createdAt'
    });
    this.version(2).stores({
      settings: 'id',
      measurements: 'id, date, createdAt',
      photos: null
    });
  }
}

export const db = new EvoluaDatabase();
