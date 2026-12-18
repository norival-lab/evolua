import { useMemo, useState } from 'react';
import { Award, PlusCircle, ArrowRight } from 'lucide-react';
import type { BmiTone, Measurement, TimeRange, UserSettings } from '../types/models';
import { WeightChart } from '../components/WeightChart';
import {
  computeStatistics,
  filterMeasurementsByRange
} from '../utils/calculations';
import { formatDateBR } from '../utils/dates';
import {
  formatCm,
  formatKg,
  formatNumberBR,
  formatSignedCm,
  formatSignedKg
} from '../utils/format';

interface DashboardPageProps {
  settings: UserSettings;
  measurements: Measurement[];
  onGoToRegister: () => void;
  onGoToEvolutionStats: () => void;
  onGoToSettings: () => void;
}

const PERIOD_OPTIONS: Array<{ id: Exclude<TimeRange, 'custom'>; label: string }> = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: '6m', label: '6M' },
  { id: '1y', label: '1A' },
  { id: 'all', label: 'Tudo' }
];

function toneBadgeClass(tone: BmiTone): string {
  if (tone === 'positive') return 'badge-positive';
  if (tone === 'attention') return 'badge-attention';
  if (tone === 'alert') return 'badge-alert';
  return '';
}

export function DashboardPage({
  settings,
  measurements,
  onGoToRegister,
  onGoToEvolutionStats,
  onGoToSettings
}: DashboardPageProps) {
  const [selectedPeriod, setSelectedPeriod] = useState<Exclude<TimeRange, 'custom'> | null>(
    null
  );
  const [showTrend, setShowTrend] = useState(true);

  const stats = useMemo(
    () => computeStatistics(measurements, settings),
    [measurements, settings]
  );

  // Smart default: show 90D when recent weights exist, otherwise fall back to Tudo
  const effectivePeriod = useMemo<Exclude<TimeRange, 'custom'>>(() => {
    if (selectedPeriod !== null) {
      return selectedPeriod;
    }
    const has90dWeights = filterMeasurementsByRange(measurements, '90d').some(
      (m) => m.weightKg !== null
    );
    if (!has90dWeights && stats.weightRecordsCount > 0) {
      return 'all';
    }
    return '90d';
  }, [selectedPeriod, measurements, stats.weightRecordsCount]);

  const chartMeasurements = useMemo(
    () => filterMeasurementsByRange(measurements, effectivePeriod),
    [measurements, effectivePeriod]
  );

  const chartWeightCount = useMemo(
    () => chartMeasurements.filter((m) => m.weightKg !== null).length,
    [chartMeasurements]
  );

  const hasAnyRecord = measurements.length > 0;
  const { goalProgress, waistGoalProgress } = stats;

  const weightDeltaTone =
    stats.lastWeighInVariation === null
      ? ''
      : stats.lastWeighInVariation.deltaKg < 0
        ? 'tone-positive'
        : stats.lastWeighInVariation.deltaKg > 0
          ? 'tone-attention'
          : '';

  const totalLostDisplay =
    stats.totalWeightLost === null
      ? '—'
      : stats.totalWeightLost >= 0
        ? `${formatNumberBR(stats.totalWeightLost, 1, 2)} kg`
        : `+${formatNumberBR(Math.abs(stats.totalWeightLost), 1, 2)} kg`;

  return (
    <div className="form-stack">
      {/* Resumo Principal */}
      <section className="card">
        <div className="section-header">
          <span className="section-title">Situação atual</span>
          {stats.currentWeightDate && (
            <span className="metric-helper tabular-nums">
              Última pesagem: {formatDateBR(stats.currentWeightDate)}
            </span>
          )}
        </div>

        <div className="grid-2">
          <div className="field" style={{ gap: 4 }}>
            <span className="metric-label">Peso atual</span>
            <span className="metric-hero tabular-nums">
              {formatKg(stats.currentWeight)}
            </span>
            <span className={`metric-helper tabular-nums ${weightDeltaTone}`}>
              {stats.lastWeighInVariation
                ? `${formatSignedKg(stats.lastWeighInVariation.deltaKg)} vs anterior`
                : stats.currentWeight !== null
                  ? 'Primeiro registro de peso'
                  : 'Sem pesagens registradas'}
            </span>
          </div>

          <div className="field" style={{ gap: 4 }}>
            <span className="metric-label">Circunferência abdominal</span>
            <span className="metric-hero tabular-nums" style={{ fontSize: '1.65rem' }}>
              {formatCm(stats.currentWaist)}
            </span>
            <span className="metric-helper tabular-nums">
              {stats.waistTotalDiff !== null
                ? `${formatSignedCm(stats.waistTotalDiff)} desde o início`
                : stats.currentWaistDate
                  ? `Em ${formatDateBR(stats.currentWaistDate)}`
                  : 'Sem medições registradas'}
            </span>
          </div>
        </div>

        {!hasAnyRecord && (
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={onGoToRegister}
          >
            <PlusCircle size={18} />
            <span>Registrar primeira medição</span>
          </button>
        )}
      </section>

      {/* Metas e Progresso */}
      <section className="card">
        <div className="section-header">
          <span className="section-title">Meta de peso</span>
          {goalProgress.goalReached && (
            <span className="badge badge-positive">
              <Award size={14} />
              <span>Meta atingida</span>
            </span>
          )}
        </div>

        {goalProgress.isValidGoal ? (
          <>
            <div className="grid-3">
              <div className="stat-tile">
                <span className="metric-label">Peso inicial</span>
                <span className="metric-value tabular-nums">
                  {formatKg(goalProgress.initialWeight)}
                </span>
              </div>
              <div className="stat-tile">
                <span className="metric-label">Peso desejado</span>
                <span className="metric-value tabular-nums">
                  {formatKg(goalProgress.targetWeight)}
                </span>
              </div>
              <div className="stat-tile">
                <span className="metric-label">
                  {goalProgress.goalReached ? 'Além da meta' : 'Faltam'}
                </span>
                <span className="metric-value tabular-nums">
                  {goalProgress.goalReached
                    ? goalProgress.exceededByKg !== null
                      ? formatKg(goalProgress.exceededByKg)
                      : '0,0 kg'
                    : formatKg(goalProgress.remainingKg)}
                </span>
              </div>
            </div>

            <div className="field" style={{ gap: 8 }}>
              <div className="section-header">
                <span className="metric-label">Progresso rumo à meta</span>
                <span className="metric-label tabular-nums tone-positive" style={{ fontWeight: 600 }}>
                  {goalProgress.progressPercent !== null
                    ? `${formatNumberBR(goalProgress.progressPercent, 0, 1)}%`
                    : '—'}
                </span>
              </div>
              <div
                className="progress-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={goalProgress.progressPercent ?? 0}
              >
                <div
                  className="progress-fill"
                  style={{ width: `${goalProgress.progressPercent ?? 0}%` }}
                />
              </div>
              <div className="section-header">
                <span className="metric-helper tabular-nums">
                  Eliminados:{' '}
                  {goalProgress.eliminatedKg !== null
                    ? `${formatNumberBR(goalProgress.eliminatedKg, 1, 2)} kg`
                    : '—'}
                </span>
                {goalProgress.currentWeight === null && (
                  <span className="metric-helper">
                    Registre um peso atual para calcular
                  </span>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="section-header" style={{ flexWrap: 'wrap' }}>
            <p className="page-subtitle">
              Defina seu peso inicial e peso desejado para acompanhar o percentual de progresso.
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onGoToSettings}
            >
              Configurar meta
            </button>
          </div>
        )}

        {waistGoalProgress.isValidGoal && (
          <>
            <hr className="divider" />
            <div className="field" style={{ gap: 8 }}>
              <div className="section-header">
                <span className="section-title">Meta abdominal</span>
                {waistGoalProgress.goalReached ? (
                  <span className="badge badge-positive">
                    <Award size={14} />
                    <span>Meta atingida</span>
                  </span>
                ) : (
                  <span className="metric-label tabular-nums tone-blue" style={{ fontWeight: 600 }}>
                    {waistGoalProgress.progressPercent !== null
                      ? `${formatNumberBR(waistGoalProgress.progressPercent, 0, 1)}%`
                      : '—'}
                  </span>
                )}
              </div>

              <div
                className="progress-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={waistGoalProgress.progressPercent ?? 0}
              >
                <div
                  className="progress-fill"
                  style={{
                    width: `${waistGoalProgress.progressPercent ?? 0}%`,
                    background: 'var(--accent-blue)'
                  }}
                />
              </div>

              <div className="section-header" style={{ flexWrap: 'wrap' }}>
                <span className="metric-helper tabular-nums">
                  {formatCm(waistGoalProgress.initialWaist)} →{' '}
                  {formatCm(waistGoalProgress.targetWaist)}
                </span>
                <span className="metric-helper tabular-nums">
                  {waistGoalProgress.goalReached
                    ? waistGoalProgress.exceededByCm !== null
                      ? `${formatCm(waistGoalProgress.exceededByCm)} além da meta`
                      : 'Objetivo alcançado'
                    : waistGoalProgress.remainingCm !== null
                      ? `Faltam ${formatCm(waistGoalProgress.remainingCm)}`
                      : 'Registre uma medição abdominal'}
                </span>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Gráfico Principal */}
      <section className="card">
        <div className="section-header" style={{ flexWrap: 'wrap' }}>
          <span className="section-title">Evolução do peso</span>
          <div className="chip-row" role="tablist" aria-label="Período do gráfico">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={effectivePeriod === opt.id}
                className={`chip ${effectivePeriod === opt.id ? 'active' : ''}`}
                onClick={() => setSelectedPeriod(opt.id)}
              >
                {opt.label}
              </button>
            ))}
            {chartWeightCount >= 3 && (
              <button
                type="button"
                aria-pressed={showTrend}
                className={`chip ${showTrend ? 'active' : ''}`}
                onClick={() => setShowTrend((prev) => !prev)}
              >
                Tendência
              </button>
            )}
          </div>
        </div>

        <WeightChart
          measurements={chartMeasurements}
          metric="weight"
          style="area"
          targetWeightKg={settings.targetWeightKg}
          showTrend={showTrend}
          height={230}
        />
      </section>

      {/* Outros Indicadores */}
      <section className="card">
        <span className="section-title">Indicadores de ritmo</span>
        <div className="grid-2">
          <div className="stat-tile">
            <span className="metric-label">Total eliminado</span>
            <span
              className={`metric-value tabular-nums ${
                stats.totalWeightLost !== null && stats.totalWeightLost > 0
                  ? 'tone-positive'
                  : ''
              }`}
            >
              {totalLostDisplay}
            </span>
            <span className="metric-helper">
              {stats.initialWeight !== null
                ? `Início: ${formatKg(stats.initialWeight)}`
                : 'Aguardando peso inicial'}
            </span>
          </div>

          <div className="stat-tile">
            <span className="metric-label">Diferença abdominal</span>
            <span
              className={`metric-value tabular-nums ${
                stats.waistTotalDiff !== null && stats.waistTotalDiff < 0
                  ? 'tone-positive'
                  : ''
              }`}
            >
              {formatSignedCm(stats.waistTotalDiff)}
            </span>
            <span className="metric-helper">
              {stats.initialWaist !== null && stats.waistTotalDiff !== null
                ? `Inicial: ${formatCm(stats.initialWaist)}`
                : 'Requer 2+ medições'}
            </span>
          </div>

          <div className="stat-tile">
            <span className="metric-label">Média semanal</span>
            <span className="metric-value tabular-nums">
              {stats.weeklyAverageLoss !== null
                ? `${formatNumberBR(stats.weeklyAverageLoss, 2, 2)} kg/sem`
                : '—'}
            </span>
            <span className="metric-helper">
              {stats.weeklyAverageLoss !== null
                ? 'Baseado nas datas reais'
                : 'Dados insuficientes (7+ dias)'}
            </span>
          </div>

          <div className="stat-tile">
            <span className="metric-label">Média mensal</span>
            <span className="metric-value tabular-nums">
              {stats.monthlyAverageLoss !== null
                ? `${formatNumberBR(stats.monthlyAverageLoss, 2, 2)} kg/mês`
                : '—'}
            </span>
            <span className="metric-helper">
              {stats.monthlyAverageLoss !== null
                ? 'Baseado nas datas reais'
                : 'Dados insuficientes (28+ dias)'}
            </span>
          </div>
        </div>
      </section>

      {/* IMC e RCE Complementares */}
      {(stats.currentBmi || stats.currentWhtr) && (
        <section className="card">
          <div className="section-header">
            <span className="section-title">Indicadores de triagem (IMC e RCE)</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onGoToEvolutionStats}
            >
              <span>Detalhes</span>
              <ArrowRight size={15} />
            </button>
          </div>

          <div className="grid-2">
            {stats.currentBmi && (
              <div className="stat-tile" style={{ gap: 6 }}>
                <span className="metric-label">IMC atual</span>
                <span className="metric-value tabular-nums">
                  {formatNumberBR(stats.currentBmi.value, 1, 1)}
                </span>
                <span className={`badge ${toneBadgeClass(stats.currentBmi.tone)}`}>
                  {stats.currentBmi.classification}
                </span>
              </div>
            )}

            {stats.currentWhtr && (
              <div className="stat-tile" style={{ gap: 6 }}>
                <span className="metric-label">Cintura / Altura (RCE)</span>
                <span className="metric-value tabular-nums">
                  {formatNumberBR(stats.currentWhtr.value, 2, 2)}
                </span>
                <span className={`badge ${toneBadgeClass(stats.currentWhtr.tone)}`}>
                  {stats.currentWhtr.classification}
                </span>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
