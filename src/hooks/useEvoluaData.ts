import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, SETTINGS_ID } from '../db/database';
import { getOrInitSettings } from '../db/repository';
import { sortMeasurementsDesc } from '../utils/calculations';

export function useEvoluaData() {
  useEffect(() => {
    void getOrInitSettings();
  }, []);

  const settings = useLiveQuery(() => db.settings.get(SETTINGS_ID), []);
  const measurements = useLiveQuery(async () => {
    const all = await db.measurements.toArray();
    return sortMeasurementsDesc(all);
  }, []);

  const isLoading = settings === undefined || measurements === undefined;

  return {
    settings: settings ?? null,
    measurements: measurements ?? [],
    isLoading
  };
}
