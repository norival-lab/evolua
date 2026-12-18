import { useMemo } from 'react';
import type { Measurement } from '../types/models';
import { MeasurementForm } from '../components/MeasurementForm';
import { sortMeasurementsDesc } from '../utils/calculations';
import { formatDateBR } from '../utils/dates';
import { formatCm, formatKg } from '../utils/format';

interface RegisterPageProps {
  measurements: Measurement[];
  onSaved: (message: string) => void;
}

export function RegisterPage({ measurements, onSaved }: RegisterPageProps) {
  const latest = useMemo(() => sortMeasurementsDesc(measurements)[0] ?? null, [measurements]);

  return (
    <div className="form-stack">
      <div className="field" style={{ gap: 4 }}>
        <h1 className="page-title">Registrar medição</h1>
        <p className="page-subtitle">
          Informe peso corporal, circunferência abdominal ou ambos. Os campos são independentes.
        </p>
      </div>

      <section className="card">
        <MeasurementForm mode="create" onSaved={onSaved} />
      </section>

      {latest && (
        <section className="card-subtle">
          <div className="section-header">
            <span className="metric-label">Último registro salvo</span>
            <span className="metric-helper tabular-nums">{formatDateBR(latest.date)}</span>
          </div>
          <div className="history-metrics tabular-nums" style={{ marginTop: 6 }}>
            <span>
              Peso: <strong>{formatKg(latest.weightKg)}</strong>
            </span>
            <span>
              Abdômen: <strong>{formatCm(latest.waistCm)}</strong>
            </span>
          </div>
          {latest.notes && (
            <p className="history-notes" style={{ marginTop: 6 }}>
              {latest.notes}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
