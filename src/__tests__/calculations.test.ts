import { describe, expect, it } from 'vitest';
import type { Measurement, UserSettings } from '../types/models';
import {
  computeBmi,
  computeBmiHistory,
  computeGoalProgress,
  computeMovingAverage,
  computePeriodComparison,
  computePeriodSummaries,
  computeStatistics,
  computeWaistGoalProgress,
  computeWhtr,
  computeWhtrHistory,
  filterMeasurementsByRange
} from '../utils/calculations';

function makeSettings(overrides: Partial<UserSettings> = {}): UserSettings {
  return {
    id: 'profile',
    appName: 'EVOLUA',
    heightCm: 175,
    initialWeightKg: 150,
    targetWeightKg: 110,
    initialWaistCm: null,
    targetWaistCm: null,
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

describe('computeMovingAverage', () => {
  it('calcula média móvel ignorando lacunas nulas e exige ao menos 2 pontos válidos', () => {
    const res = computeMovingAverage([100, null, 98, 96, 94, 92], 4);
    expect(res).toEqual([null, null, 99, 98, 97, 95]);
  });
});

describe('computeWaistGoalProgress', () => {
  it('calcula progresso abdominal normal, trava em 100% e trava em 0%', () => {
    const half = computeWaistGoalProgress(120, 100, 110);
    expect(half.eliminatedCm).toBe(10);
    expect(half.remainingCm).toBe(10);
    expect(half.progressPercent).toBe(50);
    expect(half.goalReached).toBe(false);

    const exceeded = computeWaistGoalProgress(120, 100, 96);
    expect(exceeded.progressPercent).toBe(100);
    expect(exceeded.remainingCm).toBe(0);
    expect(exceeded.goalReached).toBe(true);
    expect(exceeded.exceededByCm).toBe(4);

    const above = computeWaistGoalProgress(120, 100, 123);
    expect(above.progressPercent).toBe(0);
    expect(above.goalReached).toBe(false);
  });
});

describe('computeWhtr e computeWhtrHistory', () => {
  it('calcula relação cintura/altura e classifica todas as faixas', () => {
    expect(computeWhtr(68, 175)?.classification).toBe('Abaixo da faixa usual');
    expect(computeWhtr(84, 175)?.classification).toBe('Faixa saudável (< 0,50)');
    expect(computeWhtr(96, 175)?.classification).toBe('Atenção metabólica (0,50–0,59)');
    expect(computeWhtr(112, 175)?.classification).toBe('Risco metabólico elevado (≥ 0,60)');
  });

  it('gera histórico de RCE apenas com registros abdominais', () => {
    const list = [
      makeMeasurement('1', '2026-01-01', 120, 100),
      makeMeasurement('2', '2026-01-10', 118, null),
      makeMeasurement('3', '2026-01-20', null, 90)
    ];
    expect(computeWhtrHistory(list, 200)).toEqual([
      { date: '2026-01-01', waistCm: 100, rce: 0.5 },
      { date: '2026-01-20', waistCm: 90, rce: 0.45 }
    ]);
  });
});

describe('computePeriodSummaries', () => {
  it('agrupa registros por mês e por trimestre calculando variação contínua entre períodos', () => {
    const list = [
      makeMeasurement('1', '2026-01-05', 140, 125),
      makeMeasurement('2', '2026-01-25', 137, 123),
      makeMeasurement('3', '2026-02-15', 133, null),
      makeMeasurement('4', '2026-04-10', 128, 118)
    ];

    const monthly = computePeriodSummaries(list, 'month');
    expect(monthly.map((m) => m.label)).toEqual(['Abr/2026', 'Fev/2026', 'Jan/2026']);
    expect(monthly[2]).toMatchObject({
      recordCount: 2,
      endWeightKg: 137,
      weightDeltaKg: -3,
      endWaistCm: 123,
      waistDeltaCm: -2
    });
    expect(monthly[1]).toMatchObject({
      endWeightKg: 133,
      weightDeltaKg: -4,
      endWaistCm: null,
      waistDeltaCm: null
    });
    expect(monthly[0]).toMatchObject({
      endWeightKg: 128,
      weightDeltaKg: -5,
      endWaistCm: 118,
      waistDeltaCm: -5
    });

    const quarterly = computePeriodSummaries(list, 'quarter');
    expect(quarterly.map((q) => q.label)).toEqual(['2º Tri 2026', '1º Tri 2026']);
    expect(quarterly[1]).toMatchObject({
      recordCount: 3,
      endWeightKg: 133,
      weightDeltaKg: -7,
      endWaistCm: 123,
      waistDeltaCm: -2
    });
    expect(quarterly[0]).toMatchObject({
      recordCount: 1,
      endWeightKg: 128,
      weightDeltaKg: -5,
      endWaistCm: 118,
      waistDeltaCm: -5
    });
  });
});
