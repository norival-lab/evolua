import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import type {
  BmiTone,
  ChartMetric,
  ChartStyle,
  Measurement,
  TimeRange,
  UserSettings
} from '../types/models';
import { WeightChart } from '../components/WeightChart';
import {
  computeBmiHistory,
  computePeriodComparison,
  computePeriodSummaries,
  computeStatistics,
  computeWhtrHistory,
  filterMeasurementsByRange,
  sortMeasurementsAsc
} from '../utils/calculations';
import { formatDateBR, formatShortDateBR, getTodayLocalDate } from '../utils/dates';
import {
  formatCm,
  formatKg,
  formatNumberBR,
  formatSignedCm,
  formatSignedKg
} from '../utils/format';

export type EvolutionSubTab = 'charts' | 'stats';

interface EvolutionPageProps {
  settings: UserSettings;
  measurements: Measurement[];
  initialSubTab?: EvolutionSubTab;
}

const CHART_METRICS: Array<{ id: ChartMetric; label: string }> = [
  { id: 'weight', label: 'Peso' },
  { id: 'waist', label: 'Abdômen' },
  { id: 'both', label: 'Peso + Abdômen' }
];

const CHART_STYLES: Array<{ id: ChartStyle; label: string }> = [
  { id: 'line', label: 'Linha' },
  { id: 'area', label: 'Área' },
  { id: 'bar', label: 'Barras' },
  { id: 'points', label: 'Pontos' }
];

const TIME_RANGES: Array<{ id: TimeRange; label: string }> = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: '6m', label: '6M' },
  { id: '1y', label: '1A' },
  { id: 'all', label: 'Tudo' },
  { id: 'custom', label: 'Personalizado' }
];

function toneBadgeClass(tone: BmiTone): string {
  if (tone === 'positive') return 'badge-positive';
  if (tone === 'attention') return 'badge-attention';
  if (tone === 'alert') return 'badge-alert';
  return '';
}

export function EvolutionPage({
  settings,
  measurements,
  initialSubTab = 'charts'
}: EvolutionPageProps) {
  const [subTab, setSubTab] = useState<EvolutionSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Charts State
  const [metric, setMetric] = useState<ChartMetric>('weight');
  const [chartStyle, setChartStyle] = useState<ChartStyle>('line');
  const [range, setRange] = useState<TimeRange>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState(getTodayLocalDate());
  const [showTrend, setShowTrend] = useState(true);

  // Period Summary State
  const [summaryGranularity, setSummaryGranularity] = useState<'month' | 'quarter'>('month');

  const stats = useMemo(
    () => computeStatistics(measurements, settings),
    [measurements, settings]
  );

  const filteredMeasurements = useMemo(
    () => filterMeasurementsByRange(measurements, range, customStart, customEnd),
    [measurements, range, customStart, customEnd]
  );

  const periodWeightComparison = useMemo(
    () => computePeriodComparison(filteredMeasurements, 'weight'),
    [filteredMeasurements]
  );
  const periodWaistComparison = useMemo(
    () => computePeriodComparison(filteredMeasurements, 'waist'),
    [filteredMeasurements]
  );

  const periodSummaries = useMemo(
    () => computePeriodSummaries(measurements, summaryGranularity),
    [measurements, summaryGranularity]
  );

  const bmiHistory = useMemo(() => {
    const raw = computeBmiHistory(measurements, settings.heightCm);
    const spanCrossYear =
      raw.length >= 2 &&
      raw[0].date.slice(0, 4) !== raw[raw.length - 1].date.slice(0, 4);
    return raw.map((pt) => ({
      ...pt,
      label: formatShortDateBR(pt.date, spanCrossYear)
    }));
  }, [measurements, settings.heightCm]);

  const whtrHistory = useMemo(() => {
    const raw = computeWhtrHistory(measurements, settings.heightCm);
    const spanCrossYear =
      raw.length >= 2 &&
      raw[0].date.slice(0, 4) !== raw[raw.length - 1].date.slice(0, 4);
    return raw.map((pt) => ({
      ...pt,
      label: formatShortDateBR(pt.date, spanCrossYear)
    }));
  }, [measurements, settings.heightCm]);

  const ascWeights = useMemo(
    () => sortMeasurementsAsc(measurements).filter((m) => m.weightKg !== null),
    [measurements]
  );

  return (
    <div className="form-stack">
      <div className="segmented" role="tablist" aria-label="Seções de evolução">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'charts'}
          className={`segmented-item ${subTab === 'charts' ? 'active' : ''}`}
          onClick={() => setSubTab('charts')}
        >
          Gráficos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'stats'}
          className={`segmented-item ${subTab === 'stats' ? 'active' : ''}`}
          onClick={() => setSubTab('stats')}
        >
          Estatísticas & IMC
        </button>
      </div>

      {/* ABA GRÁFICOS */}
      {subTab === 'charts' && (
        <div className="form-stack">
          <section className="card">
            <div className="field" style={{ gap: 8 }}>
              <span className="section-title">Indicador</span>
              <div className="chip-row">
                {CHART_METRICS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`chip ${metric === m.id ? 'active' : ''}`}
                    onClick={() => setMetric(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field" style={{ gap: 8 }}>
              <span className="section-title">Visualização</span>
              <div className="chip-row">
                {CHART_STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`chip ${chartStyle === s.id ? 'active' : ''}`}
                    onClick={() => setChartStyle(s.id)}
                  >
                    {s.label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={showTrend}
                  className={`chip ${showTrend ? 'active' : ''}`}
                  onClick={() => setShowTrend((prev) => !prev)}
                >
                  Linha de tendência (média móvel)
                </button>
              </div>
            </div>

            <div className="field" style={{ gap: 8 }}>
              <span className="section-title">Período</span>
              <div className="chip-row">
                {TIME_RANGES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`chip ${range === r.id ? 'active' : ''}`}
                    onClick={() => setRange(r.id)}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {range === 'custom' && (
              <div className="grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="custom-start">
                    Data inicial
                  </label>
                  <input
                    id="custom-start"
                    type="date"
                    className="input tabular-nums"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="custom-end">
                    Data final
                  </label>
                  <input
                    id="custom-end"
                    type="date"
                    className="input tabular-nums"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                  />
                </div>
              </div>
            )}

            {metric === 'both' && (
              <p className="metric-helper">
                Peso (eixo esquerdo, em kg) e circunferência abdominal (eixo direito, em cm) utilizam escalas independentes para evitar distorções visuais.
              </p>
            )}

            <WeightChart
              measurements={filteredMeasurements}
              metric={metric}
              style={chartStyle}
              targetWeightKg={settings.targetWeightKg}
              targetWaistCm={settings.targetWaistCm ?? null}
              showTrend={showTrend}
              height={280}
              enableZoom={true}
            />
          </section>

          <section className="card">
            <span className="section-title">Comparações</span>
            <div className="grid-2">
              <div className="stat-tile">
                <span className="metric-label">Peso: inicial vs atual</span>
                <span className="metric-value tabular-nums" style={{ fontSize: '1.05rem' }}>
                  {stats.initialWeight !== null && stats.currentWeight !== null
                    ? `${formatKg(stats.initialWeight)} → ${formatKg(stats.currentWeight)}`
                    : '—'}
                </span>
                <span className="metric-helper tabular-nums">
                  {stats.totalWeightLost !== null
                    ? stats.totalWeightLost >= 0
                      ? `${formatNumberBR(stats.totalWeightLost, 1, 2)} kg eliminados`
                      : `+${formatNumberBR(Math.abs(stats.totalWeightLost), 1, 2)} kg`
                    : ascWeights.length === 0
                      ? 'Sem registros de peso'
                      : 'Aguardando peso atual'}
                </span>
              </div>

              <div className="stat-tile">
                <span className="metric-label">Abdômen: inicial vs atual</span>
                <span className="metric-value tabular-nums" style={{ fontSize: '1.05rem' }}>
                  {stats.initialWaist !== null && stats.currentWaist !== null
                    ? `${formatCm(stats.initialWaist)} → ${formatCm(stats.currentWaist)}`
                    : '—'}
                </span>
                <span className="metric-helper tabular-nums">
                  {stats.waistTotalDiff !== null
                    ? formatSignedCm(stats.waistTotalDiff)
                    : 'Requer 2+ medições'}
                </span>
              </div>

              <div className="stat-tile">
                <span className="metric-label">Peso atual vs meta</span>
                <span className="metric-value tabular-nums" style={{ fontSize: '1.05rem' }}>
                  {stats.currentWeight !== null && settings.targetWeightKg !== null
                    ? `${formatKg(stats.currentWeight)} → ${formatKg(settings.targetWeightKg)}`
                    : '—'}
                </span>
                <span className="metric-helper tabular-nums">
                  {stats.goalProgress.goalReached
                    ? 'Meta atingida'
                    : stats.goalProgress.remainingKg !== null
                      ? `Faltam ${formatKg(stats.goalProgress.remainingKg)}`
                      : 'Defina sua meta nas configurações'}
                </span>
              </div>

              <div className="stat-tile">
                <span className="metric-label">Variação no período</span>
                <span className="metric-value tabular-nums" style={{ fontSize: '1.05rem' }}>
                  {periodWeightComparison && periodWeightComparison.count >= 2
                    ? formatSignedKg(periodWeightComparison.delta)
                    : '—'}
                </span>
                <span className="metric-helper tabular-nums">
                  {periodWaistComparison && periodWaistComparison.count >= 2
                    ? `Abdômen: ${formatSignedCm(periodWaistComparison.delta)}`
                    : 'Selecione um intervalo com 2+ registros'}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ABA ESTATÍSTICAS & IMC */}
      {subTab === 'stats' && (
        <div className="form-stack">
          <section className="card">
            <div className="field" style={{ gap: 4 }}>
              <span className="section-title">Estatísticas calculadas por datas reais</span>
              <p className="metric-helper">
                Os cálculos consideram exatamente os intervalos entre as datas registradas, sem assumir pesagens diárias.
              </p>
            </div>

            <div className="grid-2">
              <div className="stat-tile">
                <span className="metric-label">Variação entre últimas pesagens</span>
                <span
                  className={`metric-value tabular-nums ${
                    stats.lastWeighInVariation && stats.lastWeighInVariation.deltaKg < 0
                      ? 'tone-positive'
                      : stats.lastWeighInVariation && stats.lastWeighInVariation.deltaKg > 0
                        ? 'tone-attention'
                        : ''
                  }`}
                >
                  {stats.lastWeighInVariation
                    ? formatSignedKg(stats.lastWeighInVariation.deltaKg)
                    : '—'}
                </span>
                <span className="metric-helper">
                  {stats.lastWeighInVariation
                    ? `${formatDateBR(stats.lastWeighInVariation.fromDate)} → ${formatDateBR(stats.lastWeighInVariation.toDate)} (${stats.lastWeighInVariation.days} d)`
                    : 'Ainda não há duas pesagens para comparar.'}
                </span>
              </div>

              <div className="stat-tile">
                <span className="metric-label">Perda total desde o início</span>
                <span
                  className={`metric-value tabular-nums ${
                    stats.totalWeightLost !== null && stats.totalWeightLost > 0
                      ? 'tone-positive'
                      : ''
                  }`}
                >
                  {stats.totalWeightLost !== null
                    ? stats.totalWeightLost >= 0
                      ? `${formatNumberBR(stats.totalWeightLost, 1, 2)} kg`
                      : `+${formatNumberBR(Math.abs(stats.totalWeightLost), 1, 2)} kg`
                    : '—'}
                </span>
                <span className="metric-helper">
                  {stats.initialWeight !== null
                    ? `Referência inicial: ${formatKg(stats.initialWeight)}`
                    : 'Sem referência de peso inicial.'}
                </span>
              </div>

              <div className="stat-tile">
                <span className="metric-label">Média semanal de perda</span>
                <span className="metric-value tabular-nums">
                  {stats.weeklyAverageLoss !== null
                    ? `${formatNumberBR(stats.weeklyAverageLoss, 2, 2)} kg/sem`
                    : '—'}
                </span>
                <span className="metric-helper">
                  {stats.weeklyInsufficientReason ?? 'Ritmo médio real por semana.'}
                </span>
              </div>

              <div className="stat-tile">
                <span className="metric-label">Média mensal de perda</span>
                <span className="metric-value tabular-nums">
                  {stats.monthlyAverageLoss !== null
                    ? `${formatNumberBR(stats.monthlyAverageLoss, 2, 2)} kg/mês`
                    : '—'}
                </span>
                <span className="metric-helper">
                  {stats.monthlyInsufficientReason ?? 'Ritmo médio real por mês.'}
                </span>
              </div>

              <div className="stat-tile">
                <span className="metric-label">Média por pesagem</span>
                <span className="metric-value tabular-nums">
                  {stats.averageLossPerWeighIn !== null
                    ? `${formatNumberBR(stats.averageLossPerWeighIn, 2, 2)} kg/reg`
                    : '—'}
                </span>
                <span className="metric-helper">
                  {stats.weightRecordsCount >= 2
                    ? `Baseado em ${stats.weightRecordsCount} pesagens`
                    : 'Requer ao menos 2 registros de peso.'}
                </span>
              </div>

              <div className="stat-tile">
                <span className="metric-label">Maior redução em intervalo</span>
                <span className="metric-value tabular-nums tone-positive">
                  {stats.largestIntervalReduction
                    ? `${formatNumberBR(stats.largestIntervalReduction.amountKg, 1, 2)} kg`
                    : '—'}
                </span>
                <span className="metric-helper">
                  {stats.largestIntervalReduction
                    ? `${formatDateBR(stats.largestIntervalReduction.fromDate)} → ${formatDateBR(stats.largestIntervalReduction.toDate)}`
                    : 'Sem redução registrada entre pesagens consecutivas.'}
                </span>
              </div>
            </div>

            <div className="stat-tile">
              <span className="metric-label">Evolução total da circunferência abdominal</span>
              <div className="section-header" style={{ marginTop: 4 }}>
                <span
                  className={`metric-value tabular-nums ${
                    stats.waistTotalDiff !== null && stats.waistTotalDiff < 0
                      ? 'tone-positive'
                      : ''
                  }`}
                >
                  {formatSignedCm(stats.waistTotalDiff)}
                </span>
                <span className="metric-helper tabular-nums">
                  {stats.initialWaist !== null &&
                  stats.currentWaist !== null &&
                  stats.waistTotalDiff !== null
                    ? `${formatCm(stats.initialWaist)} → ${formatCm(stats.currentWaist)}`
                    : `${stats.waistRecordsCount} medição(ões) registrada(s)`}
                </span>
              </div>
            </div>
          </section>

          {/* Resumo Consolidado Mensal / Trimestral */}
          <section className="card">
            <div className="section-header" style={{ flexWrap: 'wrap' }}>
              <span className="section-title">Resumo por período</span>
              <div className="chip-row" role="tablist" aria-label="Granularidade do resumo">
                <button
                  type="button"
                  role="tab"
                  aria-selected={summaryGranularity === 'month'}
                  className={`chip ${summaryGranularity === 'month' ? 'active' : ''}`}
                  onClick={() => setSummaryGranularity('month')}
                >
                  Mensal
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={summaryGranularity === 'quarter'}
                  className={`chip ${summaryGranularity === 'quarter' ? 'active' : ''}`}
                  onClick={() => setSummaryGranularity('quarter')}
                >
                  Trimestral
                </button>
              </div>
            </div>

            {periodSummaries.length === 0 ? (
              <p className="page-subtitle">
                Registre medições para acompanhar o consolidado mensal e trimestral.
              </p>
            ) : (
              <div className="history-list">
                {periodSummaries.map((row) => (
                  <div key={row.key} className="stat-tile" style={{ gap: 6 }}>
                    <div className="section-header">
                      <span className="history-date tabular-nums">{row.label}</span>
                      <span className="metric-helper tabular-nums">
                        {row.recordCount} {row.recordCount === 1 ? 'registro' : 'registros'}
                      </span>
                    </div>

                    <div className="grid-2 tabular-nums" style={{ fontSize: '0.88rem' }}>
                      <div>
                        <span className="metric-label">Peso final: </span>
                        <strong>{formatKg(row.endWeightKg)}</strong>
                        {row.weightDeltaKg !== null && (
                          <span
                            className={`metric-helper ${
                              row.weightDeltaKg < 0
                                ? 'tone-positive'
                                : row.weightDeltaKg > 0
                                  ? 'tone-attention'
                                  : ''
                            }`}
                            style={{ marginLeft: 6 }}
                          >
                            ({formatSignedKg(row.weightDeltaKg)})
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="metric-label">Abdômen: </span>
                        <strong>{formatCm(row.endWaistCm)}</strong>
                        {row.waistDeltaCm !== null && (
                          <span
                            className={`metric-helper ${
                              row.waistDeltaCm < 0
                                ? 'tone-positive'
                                : row.waistDeltaCm > 0
                                  ? 'tone-attention'
                                  : ''
                            }`}
                            style={{ marginLeft: 6 }}
                          >
                            ({formatSignedCm(row.waistDeltaCm)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Relação Cintura / Altura (RCE) */}
          <section className="card">
            <span className="section-title">Relação Cintura / Altura (RCE)</span>

            {settings.heightCm === null ? (
              <p className="page-subtitle">
                Informe sua altura nas configurações para calcular automaticamente a relação cintura/altura.
              </p>
            ) : stats.currentWhtr === null ? (
              <p className="page-subtitle">
                Registre uma circunferência abdominal para calcular a RCE com sua altura configurada ({formatCm(settings.heightCm)}).
              </p>
            ) : (
              <>
                <div className="section-header" style={{ flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                    <span className="metric-hero tabular-nums">
                      {formatNumberBR(stats.currentWhtr.value, 2, 2)}
                    </span>
                    <span className="metric-helper">Referência saudável: &lt; 0,50</span>
                  </div>
                  <span className={`badge ${toneBadgeClass(stats.currentWhtr.tone)}`}>
                    {stats.currentWhtr.classification}
                  </span>
                </div>

                {whtrHistory.length >= 2 && (
                  <div style={{ width: '100%', height: 200 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={whtrHistory}
                        margin={{ top: 10, right: 10, left: -16, bottom: 4 }}
                      >
                        <CartesianGrid stroke="#252A32" strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="label"
                          stroke="#6B7280"
                          tick={{ fill: '#9CA3AF', fontSize: 11 }}
                          tickLine={false}
                          minTickGap={22}
                        />
                        <YAxis
                          stroke="#9CA3AF"
                          tick={{ fill: '#9CA3AF', fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          width={44}
                          domain={['auto', 'auto']}
                          tickFormatter={(v: number) => formatNumberBR(v, 2, 2)}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#101317',
                            border: '1px solid #323944',
                            borderRadius: '10px',
                            fontSize: '12px'
                          }}
                          formatter={(value: number) => [formatNumberBR(value, 2, 2), 'RCE']}
                          labelFormatter={(_, payload) => {
                            const pt = payload?.[0]?.payload as { date?: string } | undefined;
                            return pt?.date ? formatDateBR(pt.date) : '';
                          }}
                        />
                        <ReferenceLine
                          y={0.5}
                          stroke="#34D399"
                          strokeOpacity={0.5}
                          strokeDasharray="4 4"
                        />
                        <Line
                          type="monotone"
                          dataKey="rce"
                          stroke="#60A5FA"
                          strokeWidth={2}
                          dot={{ r: 3, fill: '#60A5FA', strokeWidth: 0 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <div className="callout">
                  A Relação Cintura/Altura (abdômen ÷ altura) ajuda a acompanhar a redução da gordura abdominal central; valores abaixo de 0,50 indicam menor risco metabólico.
                </div>
              </>
            )}
          </section>

          {/* IMC Complementar */}
          <section className="card">
            <span className="section-title">Índice de Massa Corporal (IMC)</span>

            {settings.heightCm === null ? (
              <p className="page-subtitle">
                Informe sua altura nas configurações para calcular automaticamente o IMC e acompanhar sua evolução.
              </p>
            ) : stats.currentBmi === null ? (
              <p className="page-subtitle">
                Registre um peso corporal para calcular o IMC com sua altura configurada ({formatCm(settings.heightCm)}).
              </p>
            ) : (
              <>
                <div className="section-header" style={{ flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                    <span className="metric-hero tabular-nums">
                      {formatNumberBR(stats.currentBmi.value, 1, 1)}
                    </span>
                    <span className="metric-helper">
                      Altura: {formatCm(settings.heightCm)}
                    </span>
                  </div>
                  <span className={`badge ${toneBadgeClass(stats.currentBmi.tone)}`}>
                    {stats.currentBmi.classification}
                  </span>
                </div>

                {bmiHistory.length >= 2 && (
                  <div style={{ width: '100%', height: 200 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={bmiHistory}
                        margin={{ top: 10, right: 10, left: -16, bottom: 4 }}
                      >
                        <CartesianGrid stroke="#252A32" strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="label"
                          stroke="#6B7280"
                          tick={{ fill: '#9CA3AF', fontSize: 11 }}
                          tickLine={false}
                          minTickGap={22}
                        />
                        <YAxis
                          stroke="#9CA3AF"
                          tick={{ fill: '#9CA3AF', fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          width={44}
                          domain={['auto', 'auto']}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#101317',
                            border: '1px solid #323944',
                            borderRadius: '10px',
                            fontSize: '12px'
                          }}
                          formatter={(value: number) => [formatNumberBR(value, 1, 2), 'IMC']}
                          labelFormatter={(_, payload) => {
                            const pt = payload?.[0]?.payload as { date?: string } | undefined;
                            return pt?.date ? formatDateBR(pt.date) : '';
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="bmi"
                          stroke="#34D399"
                          strokeWidth={2}
                          dot={{ r: 3, fill: '#34D399', strokeWidth: 0 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <div className="callout">
                  O IMC é uma medida complementar de triagem e não representa isoladamente a composição corporal ou a saúde individual.
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
