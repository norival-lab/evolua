import { useMemo } from 'react';
import {
  Area,
  Bar,
  Brush,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import type { ChartMetric, ChartStyle, Measurement } from '../types/models';
import { computeMovingAverage, sortMeasurementsAsc } from '../utils/calculations';
import { formatDateBR, formatShortDateBR } from '../utils/dates';
import { formatCm, formatKg } from '../utils/format';

interface ChartDatum {
  date: string;
  label: string;
  weightKg: number | null;
  waistCm: number | null;
  weightTrend: number | null;
  waistTrend: number | null;
}

interface WeightChartProps {
  measurements: Measurement[];
  metric: ChartMetric;
  style: ChartStyle;
  targetWeightKg?: number | null;
  targetWaistCm?: number | null;
  showTrend?: boolean;
  height?: number;
  enableZoom?: boolean;
}

function computePaddedDomain(values: number[]): [number, number] {
  if (values.length === 0) {
    return [0, 100];
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) {
    return [Math.max(0, Math.floor(min - 2)), Math.ceil(max + 2)];
  }
  const pad = Math.max(1, Math.round((max - min) * 0.12));
  return [Math.max(0, Math.floor(min - pad)), Math.ceil(max + pad)];
}

interface TooltipPayloadItem {
  dataKey?: string;
  value?: number | null;
  payload?: ChartDatum;
}

function CustomTooltip({
  active,
  payload,
  showTrend
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  showTrend?: boolean;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const datum = payload[0]?.payload;
  if (!datum) {
    return null;
  }

  return (
    <div className="chart-tooltip tabular-nums">
      <div style={{ color: '#9CA3AF', fontWeight: 600 }}>{formatDateBR(datum.date)}</div>
      {datum.weightKg !== null && (
        <div style={{ color: '#34D399' }}>Peso: {formatKg(datum.weightKg)}</div>
      )}
      {showTrend && datum.weightTrend !== null && (
        <div style={{ color: '#A7F3D0', fontSize: '0.75rem' }}>
          Tendência peso: {formatKg(datum.weightTrend)}
        </div>
      )}
      {datum.waistCm !== null && (
        <div style={{ color: '#60A5FA' }}>Abdômen: {formatCm(datum.waistCm)}</div>
      )}
      {showTrend && datum.waistTrend !== null && (
        <div style={{ color: '#93C5FD', fontSize: '0.75rem' }}>
          Tendência abdômen: {formatCm(datum.waistTrend)}
        </div>
      )}
    </div>
  );
}

export function WeightChart({
  measurements,
  metric,
  style,
  targetWeightKg = null,
  targetWaistCm = null,
  showTrend = false,
  height = 260,
  enableZoom = false
}: WeightChartProps) {
  const { data, hasWeight, hasWaist, hasWeightTrend, hasWaistTrend, weightDomain, waistDomain } =
    useMemo(() => {
      const asc = sortMeasurementsAsc(measurements);

      const relevant = asc.filter((item) => {
        if (metric === 'weight') return item.weightKg !== null;
        if (metric === 'waist') return item.waistCm !== null;
        return item.weightKg !== null || item.waistCm !== null;
      });

      const spanCrossYear =
        relevant.length >= 2 &&
        relevant[0].date.slice(0, 4) !== relevant[relevant.length - 1].date.slice(0, 4);

      const byDate = new Map<
        string,
        { date: string; label: string; weightKg: number | null; waistCm: number | null }
      >();
      for (const item of relevant) {
        const existing = byDate.get(item.date);
        if (existing) {
          if (item.weightKg !== null) existing.weightKg = item.weightKg;
          if (item.waistCm !== null) existing.waistCm = item.waistCm;
        } else {
          byDate.set(item.date, {
            date: item.date,
            label: formatShortDateBR(item.date, spanCrossYear),
            weightKg: item.weightKg,
            waistCm: item.waistCm
          });
        }
      }

      const rawRows = Array.from(byDate.values());
      const weightTrends = computeMovingAverage(
        rawRows.map((r) => r.weightKg),
        4
      );
      const waistTrends = computeMovingAverage(
        rawRows.map((r) => r.waistCm),
        4
      );

      const chartData: ChartDatum[] = rawRows.map((row, idx) => ({
        ...row,
        weightTrend: weightTrends[idx],
        waistTrend: waistTrends[idx]
      }));

      const weights = chartData
        .map((d) => d.weightKg)
        .filter((v): v is number => v !== null);
      const waists = chartData
        .map((d) => d.waistCm)
        .filter((v): v is number => v !== null);

      const wValues =
        targetWeightKg !== null && metric !== 'waist' && weights.length > 0
          ? [...weights, targetWeightKg]
          : weights;
      const waValues =
        targetWaistCm !== null && metric !== 'weight' && waists.length > 0
          ? [...waists, targetWaistCm]
          : waists;

      return {
        data: chartData,
        hasWeight: weights.length > 0,
        hasWaist: waists.length > 0,
        hasWeightTrend: weightTrends.some((v) => v !== null),
        hasWaistTrend: waistTrends.some((v) => v !== null),
        weightDomain: computePaddedDomain(wValues),
        waistDomain: computePaddedDomain(waValues)
      };
    }, [measurements, metric, targetWeightKg, targetWaistCm]);

  const showWeight = (metric === 'weight' || metric === 'both') && hasWeight;
  const showWaist = (metric === 'waist' || metric === 'both') && hasWaist;

  if (data.length === 0 || (!showWeight && !showWaist)) {
    return (
      <div className="empty-state" style={{ padding: '28px 12px' }}>
        <p className="page-subtitle">
          Ainda não há registros suficientes para exibir este gráfico no período selecionado.
        </p>
      </div>
    );
  }

  const showPointsOnly = style === 'points';
  const strokeWidth = showPointsOnly ? 0 : 2.2;
  const dotRadius = showPointsOnly ? 5 : data.length <= 24 ? 3.5 : 2.5;
  const showLegend =
    metric === 'both' ||
    (showWeight && showWaist) ||
    (showTrend && ((showWeight && hasWeightTrend) || (showWaist && hasWaistTrend)));

  return (
    <div style={{ width: '100%', height: enableZoom && data.length >= 6 ? height + 28 : height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{
            top: 10,
            right: metric === 'both' && showWaist ? 6 : 10,
            left: -14,
            bottom: 4
          }}
        >
          <defs>
            <linearGradient id="evoluaWeightFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#34D399" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#34D399" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="evoluaWaistFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#60A5FA" stopOpacity={0.26} />
              <stop offset="95%" stopColor="#60A5FA" stopOpacity={0.02} />
            </linearGradient>
          </defs>

          <CartesianGrid stroke="#252A32" strokeDasharray="3 3" vertical={false} />

          <XAxis
            dataKey="label"
            stroke="#6B7280"
            tick={{ fill: '#9CA3AF', fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: '#252A32' }}
            minTickGap={22}
          />

          {showWeight && (
            <YAxis
              yAxisId="weight"
              orientation="left"
              domain={weightDomain}
              stroke="#34D399"
              tick={{ fill: '#9CA3AF', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={48}
              tickFormatter={(v: number) => `${v}`}
            />
          )}

          {showWaist && (
            <YAxis
              yAxisId="waist"
              orientation={metric === 'both' && showWeight ? 'right' : 'left'}
              domain={waistDomain}
              stroke="#60A5FA"
              tick={{ fill: '#9CA3AF', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={(v: number) => `${v}`}
            />
          )}

          <Tooltip content={<CustomTooltip showTrend={showTrend} />} />

          {showLegend && (
            <Legend
              wrapperStyle={{ fontSize: '12px', color: '#9CA3AF', paddingTop: '6px' }}
            />
          )}

          {showWeight && targetWeightKg !== null && (
            <ReferenceLine
              yAxisId="weight"
              y={targetWeightKg}
              stroke="#34D399"
              strokeOpacity={0.5}
              strokeDasharray="4 4"
            />
          )}

          {showWaist && targetWaistCm !== null && (
            <ReferenceLine
              yAxisId="waist"
              y={targetWaistCm}
              stroke="#60A5FA"
              strokeOpacity={0.5}
              strokeDasharray="4 4"
            />
          )}

          {showWeight && style === 'area' && (
            <Area
              yAxisId="weight"
              type="monotone"
              dataKey="weightKg"
              name="Peso (kg)"
              stroke="#34D399"
              strokeWidth={2.2}
              fill="url(#evoluaWeightFill)"
              connectNulls={false}
              dot={{ r: dotRadius, fill: '#34D399', strokeWidth: 0 }}
              activeDot={{ r: 6, fill: '#34D399' }}
            />
          )}

          {showWeight && style === 'bar' && (
            <Bar
              yAxisId="weight"
              dataKey="weightKg"
              name="Peso (kg)"
              fill="#34D399"
              fillOpacity={0.85}
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
          )}

          {showWeight && (style === 'line' || style === 'points') && (
            <Line
              yAxisId="weight"
              type="monotone"
              dataKey="weightKg"
              name="Peso (kg)"
              stroke="#34D399"
              strokeWidth={strokeWidth}
              connectNulls={false}
              dot={{ r: dotRadius, fill: '#34D399', strokeWidth: 0 }}
              activeDot={{ r: 6, fill: '#34D399' }}
            />
          )}

          {showWaist && style === 'area' && (
            <Area
              yAxisId="waist"
              type="monotone"
              dataKey="waistCm"
              name="Abdômen (cm)"
              stroke="#60A5FA"
              strokeWidth={2.2}
              fill="url(#evoluaWaistFill)"
              connectNulls={false}
              dot={{ r: dotRadius, fill: '#60A5FA', strokeWidth: 0 }}
              activeDot={{ r: 6, fill: '#60A5FA' }}
            />
          )}

          {showWaist && style === 'bar' && (
            <Bar
              yAxisId="waist"
              dataKey="waistCm"
              name="Abdômen (cm)"
              fill="#60A5FA"
              fillOpacity={0.82}
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
          )}

          {showWaist && (style === 'line' || style === 'points') && (
            <Line
              yAxisId="waist"
              type="monotone"
              dataKey="waistCm"
              name="Abdômen (cm)"
              stroke="#60A5FA"
              strokeWidth={strokeWidth}
              connectNulls={false}
              dot={{ r: dotRadius, fill: '#60A5FA', strokeWidth: 0 }}
              activeDot={{ r: 6, fill: '#60A5FA' }}
            />
          )}

          {showTrend && showWeight && hasWeightTrend && (
            <Line
              yAxisId="weight"
              type="monotone"
              dataKey="weightTrend"
              name="Tendência peso"
              stroke="#A7F3D0"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              connectNulls={false}
              dot={false}
              activeDot={{ r: 4, fill: '#A7F3D0' }}
            />
          )}

          {showTrend && showWaist && hasWaistTrend && (
            <Line
              yAxisId="waist"
              type="monotone"
              dataKey="waistTrend"
              name="Tendência abdômen"
              stroke="#93C5FD"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              connectNulls={false}
              dot={false}
              activeDot={{ r: 4, fill: '#93C5FD' }}
            />
          )}

          {enableZoom && data.length >= 6 && (
            <Brush
              dataKey="label"
              height={22}
              stroke="#323944"
              fill="#14171B"
              travellerWidth={10}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
