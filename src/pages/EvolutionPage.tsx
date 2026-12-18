import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Camera, Columns2, Grid, Trash2, X } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import type {
  ChartMetric,
  ChartStyle,
  Measurement,
  ProgressPhoto,
  TimeRange,
  UserSettings
} from '../types/models';
import { ConfirmModal } from '../components/ConfirmModal';
import { WeightChart } from '../components/WeightChart';
import { addPhoto, deletePhoto } from '../db/repository';
import { useBlobUrl } from '../hooks/useBlobUrl';
import {
  computeBmiHistory,
  computePeriodComparison,
  computeStatistics,
  filterMeasurementsByRange,
  sortMeasurementsAsc
} from '../utils/calculations';
import {
  daysBetween,
  formatDateBR,
  formatShortDateBR,
  getTodayLocalDate,
  isValidYmd
} from '../utils/dates';
import {
  formatBytes,
  formatCm,
  formatKg,
  formatNumberBR,
  formatSignedCm,
  formatSignedKg
} from '../utils/format';
import { processProgressPhoto } from '../utils/image';

export type EvolutionSubTab = 'charts' | 'stats' | 'photos';

interface EvolutionPageProps {
  settings: UserSettings;
  measurements: Measurement[];
  photos: ProgressPhoto[];
  initialSubTab?: EvolutionSubTab;
  onNotify: (text: string, tone?: 'positive' | 'danger' | 'neutral') => void;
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

function PhotoThumbCard({
  photo,
  onSelect
}: {
  photo: ProgressPhoto;
  onSelect: (photo: ProgressPhoto) => void;
}) {
  const thumbUrl = useBlobUrl(photo.thumbnailBlob);
  return (
    <button
      type="button"
      className="photo-card"
      onClick={() => onSelect(photo)}
    >
      <div className="photo-thumb-wrap">
        {thumbUrl && (
          <img
            src={thumbUrl}
            alt={`Evolução em ${formatDateBR(photo.date)}`}
            className="photo-thumb"
            loading="lazy"
          />
        )}
      </div>
      <div className="photo-meta">
        <span className="history-date tabular-nums" style={{ fontSize: '0.8rem' }}>
          {formatDateBR(photo.date)}
        </span>
        {photo.notes && (
          <span
            className="metric-helper"
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {photo.notes}
          </span>
        )}
      </div>
    </button>
  );
}

function findMatchingOrNearestMeasurement(
  measurements: Measurement[],
  targetDate: string
): Measurement | null {
  if (measurements.length === 0) return null;
  const exact = measurements.find((m) => m.date === targetDate);
  if (exact) return exact;

  let closest: Measurement | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const m of measurements) {
    const diff = Math.abs(daysBetween(m.date, targetDate));
    if (diff <= 7 && diff < bestDiff) {
      bestDiff = diff;
      closest = m;
    }
  }
  return closest;
}

function ComparePhotoSlot({
  label,
  photos,
  selectedId,
  onChangeId,
  measurements
}: {
  label: string;
  photos: ProgressPhoto[];
  selectedId: string;
  onChangeId: (id: string) => void;
  measurements: Measurement[];
}) {
  const selectedPhoto = photos.find((p) => p.id === selectedId) ?? null;
  const imgUrl = useBlobUrl(selectedPhoto?.imageBlob);
  const contextMeasurement = selectedPhoto
    ? findMatchingOrNearestMeasurement(measurements, selectedPhoto.date)
    : null;

  return (
    <div className="compare-slot">
      <div style={{ padding: 8, borderBottom: '1px solid var(--border-subtle)' }}>
        <label className="metric-label" style={{ display: 'block', marginBottom: 4 }}>
          {label}
        </label>
        <select
          className="input tabular-nums"
          style={{ minHeight: 38, padding: '6px 8px', fontSize: '0.82rem' }}
          value={selectedId}
          onChange={(e) => onChangeId(e.target.value)}
        >
          {photos.map((p) => (
            <option key={p.id} value={p.id}>
              {formatDateBR(p.date)}
              {p.notes ? ` — ${p.notes.slice(0, 18)}` : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="compare-img-wrap">
        {imgUrl ? (
          <img
            src={imgUrl}
            alt={selectedPhoto ? `Foto de ${formatDateBR(selectedPhoto.date)}` : label}
            className="compare-img"
          />
        ) : (
          <div className="empty-state">Selecione uma data</div>
        )}
      </div>

      {selectedPhoto && (
        <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span className="history-date tabular-nums" style={{ fontSize: '0.82rem' }}>
            {formatDateBR(selectedPhoto.date)}
          </span>
          {contextMeasurement && (
            <span className="metric-helper tabular-nums">
              {contextMeasurement.date === selectedPhoto.date
                ? ''
                : `Próx. (${formatShortDateBR(contextMeasurement.date)}): `}
              {contextMeasurement.weightKg !== null
                ? formatKg(contextMeasurement.weightKg)
                : ''}
              {contextMeasurement.weightKg !== null && contextMeasurement.waistCm !== null
                ? ' · '
                : ''}
              {contextMeasurement.waistCm !== null
                ? formatCm(contextMeasurement.waistCm)
                : ''}
            </span>
          )}
          {selectedPhoto.notes && (
            <span className="metric-helper">{selectedPhoto.notes}</span>
          )}
        </div>
      )}
    </div>
  );
}

function PhotoLightbox({
  photo,
  onClose,
  onRequestDelete
}: {
  photo: ProgressPhoto | null;
  onClose: () => void;
  onRequestDelete: (photo: ProgressPhoto) => void;
}) {
  const fullUrl = useBlobUrl(photo?.imageBlob);
  if (!photo) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Visualizar fotografia"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel" style={{ maxWidth: 540 }}>
        <div className="section-header">
          <span className="history-date tabular-nums">{formatDateBR(photo.date)}</span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Fechar visualização"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <div
          style={{
            background: '#0b0d0f',
            borderRadius: 'var(--radius-md)',
            overflow: 'hidden',
            maxHeight: '60dvh',
            display: 'flex',
            justifyContent: 'center'
          }}
        >
          {fullUrl && (
            <img
              src={fullUrl}
              alt={`Registro corporal de ${formatDateBR(photo.date)}`}
              style={{ maxHeight: '60dvh', width: 'auto', objectFit: 'contain' }}
            />
          )}
        </div>

        {photo.notes && <p className="history-notes">{photo.notes}</p>}

        <div className="section-header">
          <span className="metric-helper tabular-nums">
            {photo.width}×{photo.height} px · {formatBytes(photo.sizeBytes)}
          </span>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => onRequestDelete(photo)}
          >
            <Trash2 size={15} />
            <span>Excluir</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function EvolutionPage({
  settings,
  measurements,
  photos,
  initialSubTab = 'charts',
  onNotify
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

  // Photos State
  const [photoMode, setPhotoMode] = useState<'gallery' | 'compare'>('gallery');
  const [photoDate, setPhotoDate] = useState(getTodayLocalDate());
  const [photoNotes, setPhotoNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<ProgressPhoto | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<ProgressPhoto | null>(null);
  const [deletingPhoto, setDeletingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [compareA, setCompareA] = useState<string>('');
  const [compareB, setCompareB] = useState<string>('');

  useEffect(() => {
    if (photos.length === 0) {
      setCompareA('');
      setCompareB('');
      return;
    }
    if (!photos.some((p) => p.id === compareA)) {
      setCompareA(photos[0].id);
    }
    if (!photos.some((p) => p.id === compareB)) {
      setCompareB(photos[photos.length - 1].id);
    }
  }, [photos, compareA, compareB]);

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

  const photoCompareSpanDays = useMemo(() => {
    const pA = photos.find((p) => p.id === compareA);
    const pB = photos.find((p) => p.id === compareB);
    if (!pA || !pB) return null;
    return Math.abs(daysBetween(pA.date, pB.date));
  }, [photos, compareA, compareB]);

  function handleSelectPhotoFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
  }

  async function handleSavePhoto() {
    if (!selectedFile) {
      onNotify('Escolha uma fotografia da galeria antes de salvar.', 'danger');
      return;
    }
    if (!isValidYmd(photoDate)) {
      onNotify('Informe uma data válida para a fotografia.', 'danger');
      return;
    }

    setUploadingPhoto(true);
    try {
      const processed = await processProgressPhoto(selectedFile);
      await addPhoto({
        date: photoDate,
        notes: photoNotes.trim(),
        ...processed
      });
      setSelectedFile(null);
      setPhotoNotes('');
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
      onNotify('Fotografia salva localmente.', 'positive');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Erro ao processar fotografia.',
        'danger'
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleConfirmDeletePhoto() {
    if (!photoToDelete) return;
    setDeletingPhoto(true);
    try {
      await deletePhoto(photoToDelete.id);
      if (lightboxPhoto?.id === photoToDelete.id) {
        setLightboxPhoto(null);
      }
      setPhotoToDelete(null);
      onNotify('Fotografia excluída.', 'neutral');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Erro ao excluir fotografia.',
        'danger'
      );
    } finally {
      setDeletingPhoto(false);
    }
  }

  // Earliest weight recorded for strict initial-vs-current reference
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
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'photos'}
          className={`segmented-item ${subTab === 'photos' ? 'active' : ''}`}
          onClick={() => setSubTab('photos')}
        >
          Fotos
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
                  {stats.initialWaist !== null && stats.currentWaist !== null && stats.waistRecordsCount >= 2
                    ? `${formatCm(stats.initialWaist)} → ${formatCm(stats.currentWaist)}`
                    : `${stats.waistRecordsCount} medição(ões) registrada(s)`}
                </span>
              </div>
            </div>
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
                  <span
                    className={`badge ${
                      stats.currentBmi.tone === 'positive'
                        ? 'badge-positive'
                        : stats.currentBmi.tone === 'attention'
                          ? 'badge-attention'
                          : stats.currentBmi.tone === 'alert'
                            ? 'badge-alert'
                            : ''
                    }`}
                  >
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

      {/* ABA FOTOS */}
      {subTab === 'photos' && (
        <div className="form-stack">
          <section className="card">
            <div className="section-header">
              <span className="section-title">Adicionar fotografia</span>
              <span className="metric-helper">Armazenada apenas no aparelho</span>
            </div>

            <div className="grid-2">
              <div className="field">
                <label className="field-label" htmlFor="photo-date-input">
                  Data da foto
                </label>
                <input
                  id="photo-date-input"
                  type="date"
                  className="input tabular-nums"
                  value={photoDate}
                  onChange={(e) => setPhotoDate(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="photo-file-input">
                  Imagem da galeria
                </label>
                <input
                  ref={photoInputRef}
                  id="photo-file-input"
                  type="file"
                  accept="image/*"
                  className="visually-hidden"
                  onChange={handleSelectPhotoFile}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: 46 }}
                  onClick={() => photoInputRef.current?.click()}
                >
                  <Camera size={17} />
                  <span>{selectedFile ? 'Trocar imagem' : 'Escolher imagem'}</span>
                </button>
              </div>
            </div>

            {selectedFile && (
              <div className="metric-helper">
                Selecionada: <strong>{selectedFile.name}</strong> ({formatBytes(selectedFile.size)})
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="photo-notes-input">
                <span>Observações</span>
                <span className="field-unit">Opcional</span>
              </label>
              <input
                id="photo-notes-input"
                type="text"
                className="input"
                placeholder="Ex.: Frente, perfil, iluminação natural..."
                value={photoNotes}
                onChange={(e) => setPhotoNotes(e.target.value)}
              />
            </div>

            <button
              type="button"
              className="btn btn-primary"
              disabled={!selectedFile || uploadingPhoto}
              onClick={() => void handleSavePhoto()}
            >
              {uploadingPhoto ? 'Otimizando e salvando...' : 'Salvar fotografia'}
            </button>
          </section>

          <section className="card">
            <div className="section-header">
              <span className="section-title">
                Registros fotográficos ({photos.length})
              </span>
              <div className="chip-row">
                <button
                  type="button"
                  className={`chip ${photoMode === 'gallery' ? 'active' : ''}`}
                  onClick={() => setPhotoMode('gallery')}
                >
                  <Grid size={13} style={{ marginRight: 4, verticalAlign: '-2px' }} />
                  Galeria
                </button>
                <button
                  type="button"
                  className={`chip ${photoMode === 'compare' ? 'active' : ''}`}
                  onClick={() => setPhotoMode('compare')}
                >
                  <Columns2 size={13} style={{ marginRight: 4, verticalAlign: '-2px' }} />
                  Comparar
                </button>
              </div>
            </div>

            {photos.length === 0 ? (
              <div className="empty-state">
                <p className="page-subtitle">
                  Nenhuma fotografia registrada ainda. Adicione fotos ao longo do acompanhamento para comparar sua evolução visual.
                </p>
              </div>
            ) : photoMode === 'gallery' ? (
              <div className="photo-grid">
                {photos.map((photo) => (
                  <PhotoThumbCard
                    key={photo.id}
                    photo={photo}
                    onSelect={setLightboxPhoto}
                  />
                ))}
              </div>
            ) : photos.length < 2 ? (
              <div className="empty-state">
                <p className="page-subtitle">
                  Adicione pelo menos 2 fotografias para comparar lado a lado.
                </p>
              </div>
            ) : (
              <div className="form-stack" style={{ gap: 12 }}>
                {photoCompareSpanDays !== null && (
                  <div className="metric-helper tabular-nums">
                    Diferença entre as datas selecionadas:{' '}
                    <strong>{photoCompareSpanDays} dia(s)</strong>
                  </div>
                )}
                <div className="compare-grid">
                  <ComparePhotoSlot
                    label="Primeira data"
                    photos={photos}
                    selectedId={compareA}
                    onChangeId={setCompareA}
                    measurements={measurements}
                  />
                  <ComparePhotoSlot
                    label="Segunda data"
                    photos={photos}
                    selectedId={compareB}
                    onChangeId={setCompareB}
                    measurements={measurements}
                  />
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      <PhotoLightbox
        photo={lightboxPhoto}
        onClose={() => setLightboxPhoto(null)}
        onRequestDelete={(photo) => setPhotoToDelete(photo)}
      />

      <ConfirmModal
        open={photoToDelete !== null}
        title="Excluir fotografia"
        description={
          photoToDelete
            ? `Tem certeza que deseja excluir a fotografia de ${formatDateBR(photoToDelete.date)}? Esta ação não pode ser desfeita.`
            : undefined
        }
        confirmLabel="Excluir fotografia"
        danger={true}
        busy={deletingPhoto}
        onConfirm={() => void handleConfirmDeletePhoto()}
        onCancel={() => setPhotoToDelete(null)}
      />
    </div>
  );
}
