import type {
  AppStatistics,
  BmiHistoryPoint,
  BmiResult,
  GoalProgress,
  Measurement,
  PeriodSummaryRow,
  TimeRange,
  UserSettings,
  WaistGoalProgress,
  WeighInVariation,
  WeightInterval,
  WhtrHistoryPoint,
  WhtrResult
} from '../types/models';
import { daysBetween, getRangeStartDate, getTodayLocalDate } from './dates';

const DAYS_PER_MONTH = 30.4375;
const MONTH_ABBR_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez'
];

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

function computeLinearGoalProgress(
  initial: number | null,
  target: number | null,
  current: number | null
): {
  eliminated: number | null;
  remaining: number | null;
  exceededBy: number | null;
  progressPercent: number | null;
  goalReached: boolean;
  isValidGoal: boolean;
} {
  if (
    initial === null ||
    target === null ||
    !Number.isFinite(initial) ||
    !Number.isFinite(target) ||
    initial <= target
  ) {
    return {
      eliminated:
        initial !== null && current !== null ? round2(initial - current) : null,
      remaining:
        target !== null && current !== null
          ? round2(Math.max(0, current - target))
          : null,
      exceededBy: null,
      progressPercent: null,
      goalReached: false,
      isValidGoal: false
    };
  }

  if (current === null || !Number.isFinite(current)) {
    return {
      eliminated: null,
      remaining: null,
      exceededBy: null,
      progressPercent: null,
      goalReached: false,
      isValidGoal: true
    };
  }

  const totalToLose = initial - target;
  const eliminated = round2(initial - current);
  const rawRemaining = current - target;
  const goalReached = current <= target;
  const remaining = round2(Math.max(0, rawRemaining));
  const exceededBy =
    goalReached && rawRemaining < 0 ? round2(Math.abs(rawRemaining)) : null;

  const rawPercent = (eliminated / totalToLose) * 100;
  const progressPercent = round2(Math.min(100, Math.max(0, rawPercent)));

  return {
    eliminated,
    remaining,
    exceededBy,
    progressPercent,
    goalReached,
    isValidGoal: true
  };
}

export function computeGoalProgress(
  initialWeight: number | null,
  targetWeight: number | null,
  currentWeight: number | null
): GoalProgress {
  const res = computeLinearGoalProgress(initialWeight, targetWeight, currentWeight);
  return {
    initialWeight,
    targetWeight,
    currentWeight,
    eliminatedKg: res.eliminated,
    remainingKg: res.remaining,
    exceededByKg: res.exceededBy,
    progressPercent: res.progressPercent,
    goalReached: res.goalReached,
    isValidGoal: res.isValidGoal
  };
}

export function computeWaistGoalProgress(
  initialWaist: number | null,
  targetWaist: number | null,
  currentWaist: number | null
): WaistGoalProgress {
  const res = computeLinearGoalProgress(initialWaist, targetWaist, currentWaist);
  return {
    initialWaist,
    targetWaist,
    currentWaist,
    eliminatedCm: res.eliminated,
    remainingCm: res.remaining,
    exceededByCm: res.exceededBy,
    progressPercent: res.progressPercent,
    goalReached: res.goalReached,
    isValidGoal: res.isValidGoal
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

export function computeWhtr(
  waistCm: number | null,
  heightCm: number | null
): WhtrResult | null {
  if (
    waistCm === null ||
    heightCm === null ||
    !Number.isFinite(waistCm) ||
    !Number.isFinite(heightCm) ||
    waistCm <= 0 ||
    heightCm <= 0
  ) {
    return null;
  }

  const value = round2(waistCm / heightCm);

  if (value < 0.4) {
    return { value, classification: 'Abaixo da faixa usual', tone: 'attention' };
  }
  if (value < 0.5) {
    return { value, classification: 'Faixa saudável (< 0,50)', tone: 'positive' };
  }
  if (value < 0.6) {
    return { value, classification: 'Atenção metabólica (0,50–0,59)', tone: 'attention' };
  }
  return { value, classification: 'Risco metabólico elevado (≥ 0,60)', tone: 'alert' };
}

export function computeWhtrHistory(
  measurements: Measurement[],
  heightCm: number | null
): WhtrHistoryPoint[] {
  if (heightCm === null || heightCm <= 0) {
    return [];
  }

  const asc = sortMeasurementsAsc(measurements);
  const points: WhtrHistoryPoint[] = [];

  for (const item of asc) {
    if (item.waistCm !== null && Number.isFinite(item.waistCm)) {
      points.push({
        date: item.date,
        waistCm: item.waistCm,
        rce: round2(item.waistCm / heightCm)
      });
    }
  }

  return points;
}

export function computeMovingAverage(
  values: Array<number | null>,
  windowSize = 4
): Array<number | null> {
  const result: Array<number | null> = [];
  const recentNonNull: number[] = [];

  for (const val of values) {
    if (val === null || !Number.isFinite(val)) {
      result.push(null);
      continue;
    }

    recentNonNull.push(val);
    if (recentNonNull.length > windowSize) {
      recentNonNull.shift();
    }

    if (recentNonNull.length < 2) {
      result.push(null);
      continue;
    }

    const sum = recentNonNull.reduce((acc, cur) => acc + cur, 0);
    result.push(round2(sum / recentNonNull.length));
  }

  return result;
}

export function computePeriodSummaries(
  measurements: Measurement[],
  granularity: 'month' | 'quarter'
): PeriodSummaryRow[] {
  const asc = sortMeasurementsAsc(measurements);
  if (asc.length === 0) {
    return [];
  }

  interface Bucket {
    key: string;
    label: string;
    recordCount: number;
    firstWeight: number | null;
    endWeight: number | null;
    weightCount: number;
    firstWaist: number | null;
    endWaist: number | null;
    waistCount: number;
  }

  const buckets = new Map<string, Bucket>();

  for (const item of asc) {
    const yearStr = item.date.slice(0, 4);
    const monthNum = Number(item.date.slice(5, 7));
    if (!Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) {
      continue;
    }

    let key: string;
    let label: string;
    if (granularity === 'month') {
      key = item.date.slice(0, 7);
      label = `${MONTH_ABBR_PT[monthNum - 1]}/${yearStr}`;
    } else {
      const quarter = Math.ceil(monthNum / 3);
      key = `${yearStr}-Q${quarter}`;
      label = `${quarter}º Tri ${yearStr}`;
    }

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        key,
        label,
        recordCount: 0,
        firstWeight: null,
        endWeight: null,
        weightCount: 0,
        firstWaist: null,
        endWaist: null,
        waistCount: 0
      };
      buckets.set(key, bucket);
    }

    bucket.recordCount += 1;

    if (item.weightKg !== null && Number.isFinite(item.weightKg)) {
      if (bucket.firstWeight === null) bucket.firstWeight = item.weightKg;
      bucket.endWeight = item.weightKg;
      bucket.weightCount += 1;
    }

    if (item.waistCm !== null && Number.isFinite(item.waistCm)) {
      if (bucket.firstWaist === null) bucket.firstWaist = item.waistCm;
      bucket.endWaist = item.waistCm;
      bucket.waistCount += 1;
    }
  }

  const rows: PeriodSummaryRow[] = [];
  let prevEndWeight: number | null = null;
  let prevEndWaist: number | null = null;

  for (const bucket of buckets.values()) {
    let weightDeltaKg: number | null = null;
    if (bucket.endWeight !== null) {
      if (prevEndWeight !== null) {
        weightDeltaKg = round2(bucket.endWeight - prevEndWeight);
      } else if (bucket.weightCount >= 2 && bucket.firstWeight !== null) {
        weightDeltaKg = round2(bucket.endWeight - bucket.firstWeight);
      }
      prevEndWeight = bucket.endWeight;
    }

    let waistDeltaCm: number | null = null;
    if (bucket.endWaist !== null) {
      if (prevEndWaist !== null) {
        waistDeltaCm = round2(bucket.endWaist - prevEndWaist);
      } else if (bucket.waistCount >= 2 && bucket.firstWaist !== null) {
        waistDeltaCm = round2(bucket.endWaist - bucket.firstWaist);
      }
      prevEndWaist = bucket.endWaist;
    }

    rows.push({
      key: bucket.key,
      label: bucket.label,
      recordCount: bucket.recordCount,
      endWeightKg: bucket.endWeight,
      weightDeltaKg,
      endWaistCm: bucket.endWaist,
      waistDeltaCm
    });
  }

  return rows.reverse();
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

  const initialWaist =
    settings.initialWaistCm !== null && settings.initialWaistCm !== undefined
      ? settings.initialWaistCm
      : firstWaistEntry
        ? firstWaistEntry.waistCm
        : null;
  const initialWaistDate =
    settings.initialWaistCm !== null && settings.initialWaistCm !== undefined
      ? settings.startDate ?? (firstWaistEntry ? firstWaistEntry.date : null)
      : firstWaistEntry
        ? firstWaistEntry.date
        : null;

  const hasExplicitInitialWaist =
    settings.initialWaistCm !== null && settings.initialWaistCm !== undefined;
  const waistTotalDiff =
    initialWaist !== null &&
    currentWaist !== null &&
    (hasExplicitInitialWaist || waistEntries.length >= 2)
      ? round2(currentWaist - initialWaist)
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

  const waistGoalProgress = computeWaistGoalProgress(
    initialWaist,
    settings.targetWaistCm ?? null,
    currentWaist
  );

  const currentBmi = computeBmi(currentWeight, settings.heightCm);
  const currentWhtr = computeWhtr(currentWaist, settings.heightCm);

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
    waistGoalProgress,
    currentBmi,
    currentWhtr,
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
