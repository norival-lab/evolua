import type {
  AppStatistics,
  BmiHistoryPoint,
  BmiResult,
  GoalProgress,
  Measurement,
  TimeRange,
  UserSettings,
  WeighInVariation,
  WeightInterval
} from '../types/models';
import { daysBetween, getRangeStartDate, getTodayLocalDate } from './dates';

const DAYS_PER_MONTH = 30.4375;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function sortMeasurementsAsc(list: Measurement[]): Measurement[] {
  return [...list].sort((a, b) => {
    const dateDiff = a.date.localeCompare(b.date);
    if (dateDiff !== 0) {
      return dateDiff;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function sortMeasurementsDesc(list: Measurement[]): Measurement[] {
  return [...list].sort((a, b) => {
    const dateDiff = b.date.localeCompare(a.date);
    if (dateDiff !== 0) {
      return dateDiff;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function computeGoalProgress(
  initialWeight: number | null,
  targetWeight: number | null,
  currentWeight: number | null
): GoalProgress {
  if (
    initialWeight === null ||
    targetWeight === null ||
    !Number.isFinite(initialWeight) ||
    !Number.isFinite(targetWeight) ||
    initialWeight <= targetWeight
  ) {
    return {
      initialWeight,
      targetWeight,
      currentWeight,
      eliminatedKg:
        initialWeight !== null && currentWeight !== null
          ? round2(initialWeight - currentWeight)
          : null,
      remainingKg:
        targetWeight !== null && currentWeight !== null
          ? round2(Math.max(0, currentWeight - targetWeight))
          : null,
      exceededByKg: null,
      progressPercent: null,
      goalReached: false,
      isValidGoal: false
    };
  }

  if (currentWeight === null || !Number.isFinite(currentWeight)) {
    return {
      initialWeight,
      targetWeight,
      currentWeight: null,
      eliminatedKg: null,
      remainingKg: null,
      exceededByKg: null,
      progressPercent: null,
      goalReached: false,
      isValidGoal: true
    };
  }

  const totalToLose = initialWeight - targetWeight;
  const eliminatedKg = round2(initialWeight - currentWeight);
  const rawRemaining = currentWeight - targetWeight;
  const goalReached = currentWeight <= targetWeight;
  const remainingKg = round2(Math.max(0, rawRemaining));
  const exceededByKg = goalReached && rawRemaining < 0 ? round2(Math.abs(rawRemaining)) : null;

  const rawPercent = (eliminatedKg / totalToLose) * 100;
  const clampedPercent = round2(Math.min(100, Math.max(0, rawPercent)));

  return {
    initialWeight,
    targetWeight,
    currentWeight,
    eliminatedKg,
    remainingKg,
    exceededByKg,
    progressPercent: clampedPercent,
    goalReached,
    isValidGoal: true
  };
}

export function computeBmi(
  weightKg: number | null,
  heightCm: number | null
): BmiResult | null {
  if (
    weightKg === null ||
    heightCm === null ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(heightCm) ||
    heightCm <= 0 ||
    weightKg <= 0
  ) {
    return null;
  }

  const heightMeters = heightCm / 100;
  const value = round2(weightKg / (heightMeters * heightMeters));

  if (value < 18.5) {
    return { value, classification: 'Abaixo do peso', tone: 'attention' };
  }
  if (value < 25) {
    return { value, classification: 'Peso adequado', tone: 'positive' };
  }
  if (value < 30) {
    return { value, classification: 'Sobrepeso', tone: 'attention' };
  }
  if (value < 35) {
    return { value, classification: 'Obesidade grau I', tone: 'alert' };
  }
  if (value < 40) {
    return { value, classification: 'Obesidade grau II', tone: 'alert' };
  }
  return { value, classification: 'Obesidade grau III', tone: 'alert' };
}

export function computeBmiHistory(
  measurements: Measurement[],
  heightCm: number | null
): BmiHistoryPoint[] {
  if (heightCm === null || heightCm <= 0) {
    return [];
  }

  const heightMeters = heightCm / 100;
  const asc = sortMeasurementsAsc(measurements);
  const points: BmiHistoryPoint[] = [];

  for (const item of asc) {
    if (item.weightKg !== null && Number.isFinite(item.weightKg)) {
      points.push({
        date: item.date,
        weightKg: item.weightKg,
        bmi: round2(item.weightKg / (heightMeters * heightMeters))
      });
    }
  }

  return points;
}

export function computeStatistics(
  measurements: Measurement[],
  settings: UserSettings
): AppStatistics {
  const asc = sortMeasurementsAsc(measurements);
  const weightEntries = asc.filter(
    (m): m is Measurement & { weightKg: number } =>
      m.weightKg !== null && Number.isFinite(m.weightKg)
  );
  const waistEntries = asc.filter(
    (m): m is Measurement & { waistCm: number } =>
      m.waistCm !== null && Number.isFinite(m.waistCm)
  );

  const firstWeightEntry = weightEntries.length > 0 ? weightEntries[0] : null;
  const lastWeightEntry =
    weightEntries.length > 0 ? weightEntries[weightEntries.length - 1] : null;
  const prevWeightEntry =
    weightEntries.length > 1 ? weightEntries[weightEntries.length - 2] : null;

  const currentWeight = lastWeightEntry ? lastWeightEntry.weightKg : null;
  const currentWeightDate = lastWeightEntry ? lastWeightEntry.date : null;

  // Prefer explicit configured initial weight; otherwise use earliest recorded weight
  const initialWeight =
    settings.initialWeightKg !== null
      ? settings.initialWeightKg
      : firstWeightEntry
        ? firstWeightEntry.weightKg
        : null;
  const initialWeightDate =
    settings.initialWeightKg !== null
      ? settings.startDate ?? (firstWeightEntry ? firstWeightEntry.date : null)
      : firstWeightEntry
        ? firstWeightEntry.date
        : null;

  const totalWeightLost =
    initialWeight !== null && currentWeight !== null
      ? round2(initialWeight - currentWeight)
      : null;

  const lastWeighInVariation: WeighInVariation | null =
    prevWeightEntry && lastWeightEntry
      ? {
          deltaKg: round2(lastWeightEntry.weightKg - prevWeightEntry.weightKg),
          fromDate: prevWeightEntry.date,
          toDate: lastWeightEntry.date,
          days: Math.max(0, daysBetween(prevWeightEntry.date, lastWeightEntry.date))
        }
      : null;

  const firstWaistEntry = waistEntries.length > 0 ? waistEntries[0] : null;
  const lastWaistEntry =
    waistEntries.length > 0 ? waistEntries[waistEntries.length - 1] : null;

  const currentWaist = lastWaistEntry ? lastWaistEntry.waistCm : null;
  const currentWaistDate = lastWaistEntry ? lastWaistEntry.date : null;
  const initialWaist = firstWaistEntry ? firstWaistEntry.waistCm : null;
  const initialWaistDate = firstWaistEntry ? firstWaistEntry.date : null;

  const waistTotalDiff =
    firstWaistEntry && lastWaistEntry && waistEntries.length >= 2
      ? round2(lastWaistEntry.waistCm - firstWaistEntry.waistCm)
      : null;

  let averageLossPerWeighIn: number | null = null;
  let weeklyAverageLoss: number | null = null;
  let weeklyInsufficientReason: string | null = null;
  let monthlyAverageLoss: number | null = null;
  let monthlyInsufficientReason: string | null = null;

  if (weightEntries.length >= 2 && firstWeightEntry && lastWeightEntry) {
    const netLossAcrossRecords = firstWeightEntry.weightKg - lastWeightEntry.weightKg;
    averageLossPerWeighIn = round2(netLossAcrossRecords / (weightEntries.length - 1));

    const spanDays = daysBetween(firstWeightEntry.date, lastWeightEntry.date);
    if (spanDays >= 7) {
      weeklyAverageLoss = round2((netLossAcrossRecords / spanDays) * 7);
    } else {
      weeklyInsufficientReason =
        'São necessários pelo menos 7 dias entre o primeiro e o último registro de peso.';
    }

    if (spanDays >= 28) {
      monthlyAverageLoss = round2((netLossAcrossRecords / spanDays) * DAYS_PER_MONTH);
    } else {
      monthlyInsufficientReason =
        'São necessários pelo menos 28 dias entre o primeiro e o último registro de peso.';
    }
  } else {
    weeklyInsufficientReason =
      'Registre pelo menos duas pesagens em datas diferentes para calcular a média semanal.';
    monthlyInsufficientReason =
      'Registre pelo menos duas pesagens com intervalo mínimo de 28 dias para calcular a média mensal.';
  }

  let largestIntervalReduction: WeightInterval | null = null;
  if (weightEntries.length >= 2) {
    for (let i = 1; i < weightEntries.length; i += 1) {
      const prev = weightEntries[i - 1];
      const curr = weightEntries[i];
      const reduction = round2(prev.weightKg - curr.weightKg);
      if (
        reduction > 0 &&
        (largestIntervalReduction === null ||
          reduction > largestIntervalReduction.amountKg)
      ) {
        largestIntervalReduction = {
          amountKg: reduction,
          fromDate: prev.date,
          toDate: curr.date,
          days: Math.max(0, daysBetween(prev.date, curr.date))
        };
      }
    }
  }

  const goalProgress = computeGoalProgress(
    initialWeight,
    settings.targetWeightKg,
    currentWeight
  );

  const currentBmi = computeBmi(currentWeight, settings.heightCm);

  return {
    currentWeight,
    currentWeightDate,
    initialWeight,
    initialWeightDate,
    totalWeightLost,
    lastWeighInVariation,
    currentWaist,
    currentWaistDate,
    initialWaist,
    initialWaistDate,
    waistTotalDiff,
    averageLossPerWeighIn,
    weeklyAverageLoss,
    weeklyInsufficientReason,
    monthlyAverageLoss,
    monthlyInsufficientReason,
    largestIntervalReduction,
    goalProgress,
    currentBmi,
    weightRecordsCount: weightEntries.length,
    waistRecordsCount: waistEntries.length
  };
}

export function filterMeasurementsByRange(
  measurements: Measurement[],
  range: TimeRange,
  customStart?: string,
  customEnd?: string,
  anchorYmd: string = getTodayLocalDate()
): Measurement[] {
  const asc = sortMeasurementsAsc(measurements);

  if (range === 'all') {
    return asc;
  }

  if (range === 'custom') {
    return asc.filter((item) => {
      if (customStart && item.date < customStart) {
        return false;
      }
      if (customEnd && item.date > customEnd) {
        return false;
      }
      return true;
    });
  }

  const startDate = getRangeStartDate(range, anchorYmd);
  if (!startDate) {
    return asc;
  }

  return asc.filter((item) => item.date >= startDate && item.date <= anchorYmd);
}

export function computePeriodComparison(
  measurements: Measurement[],
  metric: 'weight' | 'waist'
): {
  firstValue: number;
  firstDate: string;
  lastValue: number;
  lastDate: string;
  delta: number;
  count: number;
} | null {
  const asc = sortMeasurementsAsc(measurements);
  const filtered = asc.filter((item) =>
    metric === 'weight'
      ? item.weightKg !== null && Number.isFinite(item.weightKg)
      : item.waistCm !== null && Number.isFinite(item.waistCm)
  );

  if (filtered.length === 0) {
    return null;
  }

  const first = filtered[0];
  const last = filtered[filtered.length - 1];
  const firstValue = metric === 'weight' ? first.weightKg! : first.waistCm!;
  const lastValue = metric === 'weight' ? last.weightKg! : last.waistCm!;

  return {
    firstValue,
    firstDate: first.date,
    lastValue,
    lastDate: last.date,
    delta: round2(lastValue - firstValue),
    count: filtered.length
  };
}
