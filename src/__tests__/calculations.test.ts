import { describe, expect, it } from 'vitest';
import type { Measurement, UserSettings } from '../types/models';
import {
  computeBmi,
  computeBmiHistory,
  computeGoalProgress,
  computePeriodComparison,
  computeStatistics,
  filterMeasurementsByRange
} from '../utils/calculations';

function makeSettings(overrides: Partial<UserSettings> = {}): UserSettings {
  return {
    id: 'profile',
    appName: 'EVOLUA',
    heightCm: 175,
    initialWeightKg: 150,
    targetWeightKg: 110,
    startDate: '2026-01-01',
    onboardingCompleted: true,
    lastBackupAt: null,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides
  };
}

function makeMeasurement(
  id: string,
  date: string,
  weightKg: number | null,
  waistCm: number | null,
  notes = ''
): Measurement {
  return {
    id,
    date,
    weightKg,
    waistCm,
    notes,
    createdAt: `${date}T08:00:00.000Z`,
    updatedAt: `${date}T08:00:00.000Z`
  };
}

describe('computeGoalProgress', () => {
  it('calcula exatamente o exemplo da especificação (150 -> 110, atual 130 => 50%)', () => {
    const res = computeGoalProgress(150, 110, 130);
    expect(res.eliminatedKg).toBe(20);
    expect(res.remainingKg).toBe(20);
    expect(res.progressPercent).toBe(50);
    expect(res.goalReached).toBe(false);
    expect(res.exceededByKg).toBeNull();
  });

  it('limita o percentual em 100% quando a meta é ultrapassada', () => {
    const res = computeGoalProgress(150, 110, 105);
    expect(res.eliminatedKg).toBe(45);
    expect(res.remainingKg).toBe(0);
    expect(res.progressPercent).toBe(100);
    expect(res.goalReached).toBe(true);
    expect(res.exceededByKg).toBe(5);
  });

  it('não permite percentual negativo quando o peso atual está acima do inicial', () => {
    const res = computeGoalProgress(150, 110, 154);
    expect(res.eliminatedKg).toBe(-4);
    expect(res.remainingKg).toBe(44);
    expect(res.progressPercent).toBe(0);
    expect(res.goalReached).toBe(false);
  });
});

describe('computeBmi e computeBmiHistory', () => {
  it('calcula IMC e classifica corretamente todas as faixas da OMS', () => {
    expect(computeBmi(54, 175)?.classification).toBe('Abaixo do peso');
    expect(computeBmi(70, 175)?.classification).toBe('Peso adequado');
    expect(computeBmi(82, 175)?.classification).toBe('Sobrepeso');
    expect(computeBmi(98, 175)?.classification).toBe('Obesidade grau I');
    expect(computeBmi(112, 175)?.classification).toBe('Obesidade grau II');
    expect(computeBmi(130, 175)?.classification).toBe('Obesidade grau III');
  });

  it('gera histórico apenas com registros que possuem peso', () => {
    const list = [
      makeMeasurement('1', '2026-01-01', 100, 110),
      makeMeasurement('2', '2026-01-05', null, 108),
      makeMeasurement('3', '2026-01-10', 96, null)
    ];
    const history = computeBmiHistory(list, 200); // 2.00m => IMC = peso / 4
    expect(history).toEqual([
      { date: '2026-01-01', weightKg: 100, bmi: 25 },
      { date: '2026-01-10', weightKg: 96, bmi: 24 }
    ]);
  });
});

describe('computeStatistics', () => {
  it('não inventa valores quando não há registros', () => {
    const stats = computeStatistics([], makeSettings({ initialWeightKg: null, targetWeightKg: null }));
    expect(stats.currentWeight).toBeNull();
    expect(stats.currentWaist).toBeNull();
    expect(stats.totalWeightLost).toBeNull();
    expect(stats.weeklyAverageLoss).toBeNull();
    expect(stats.monthlyAverageLoss).toBeNull();
    expect(stats.largestIntervalReduction).toBeNull();
    expect(stats.currentBmi).toBeNull();
  });

  it('exige intervalos reais mínimos de 7 e 28 dias para médias semanal e mensal', () => {
    const shortList = [
      makeMeasurement('1', '2026-02-01', 140, 120),
      makeMeasurement('2', '2026-02-05', 138, 119)
    ];
    const shortStats = computeStatistics(shortList, makeSettings({ initialWeightKg: 140 }));
    expect(shortStats.weeklyAverageLoss).toBeNull();
    expect(shortStats.monthlyAverageLoss).toBeNull();
    expect(shortStats.weeklyInsufficientReason).toBeTruthy();

    const longList = [
      makeMeasurement('1', '2026-01-01', 140, 122),
      makeMeasurement('2', '2026-01-15', 137, null),
      makeMeasurement('3', '2026-02-05', 133, 116)
    ];
    // Span = 35 dias, perda = 7 kg => 1.40 kg/semana
    const longStats = computeStatistics(longList, makeSettings({ initialWeightKg: 140 }));
    expect(longStats.weeklyAverageLoss).toBe(1.4);
    expect(longStats.monthlyAverageLoss).toBe(6.09);
    expect(longStats.largestIntervalReduction).toEqual({
      amountKg: 4,
      fromDate: '2026-01-15',
      toDate: '2026-02-05',
      days: 21
    });
    expect(longStats.waistTotalDiff).toBe(-6);
    expect(longStats.lastWeighInVariation).toEqual({
      deltaKg: -4,
      fromDate: '2026-01-15',
      toDate: '2026-02-05',
      days: 21
    });
  });

  it('filtra períodos personalizados e compara início/fim do intervalo', () => {
    const list = [
      makeMeasurement('1', '2026-01-01', 150, 130),
      makeMeasurement('2', '2026-02-01', 145, 126),
      makeMeasurement('3', '2026-03-01', 141, 122)
    ];
    const custom = filterMeasurementsByRange(list, 'custom', '2026-01-15', '2026-03-01');
    expect(custom).toHaveLength(2);
    const comp = computePeriodComparison(custom, 'weight');
    expect(comp?.delta).toBe(-4);
    expect(comp?.firstDate).toBe('2026-02-01');
    expect(comp?.lastDate).toBe('2026-03-01');
  });
});
