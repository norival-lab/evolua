import { useMemo, useState } from 'react';
import { ArrowUpDown, Pencil, Trash2, X } from 'lucide-react';
import type { Measurement } from '../types/models';
import { ConfirmModal } from '../components/ConfirmModal';
import { MeasurementForm } from '../components/MeasurementForm';
import { deleteMeasurement } from '../db/repository';
import { sortMeasurementsAsc, sortMeasurementsDesc } from '../utils/calculations';
import { formatDateBR } from '../utils/dates';
import { formatCm, formatKg } from '../utils/format';

interface HistoryPageProps {
  measurements: Measurement[];
  onNotify: (text: string, tone?: 'positive' | 'danger' | 'neutral') => void;
}

type HistoryFilter = 'all' | 'weight' | 'waist';

export function HistoryPage({ measurements, onNotify }: HistoryPageProps) {
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [editingItem, setEditingItem] = useState<Measurement | null>(null);
  const [deletingItem, setDeletingItem] = useState<Measurement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const visibleMeasurements = useMemo(() => {
    const ordered =
      sortOrder === 'desc'
        ? sortMeasurementsDesc(measurements)
        : sortMeasurementsAsc(measurements);

    if (filter === 'weight') {
      return ordered.filter((m) => m.weightKg !== null);
    }
    if (filter === 'waist') {
      return ordered.filter((m) => m.waistCm !== null);
    }
    return ordered;
  }, [measurements, sortOrder, filter]);

  async function handleConfirmDelete() {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await deleteMeasurement(deletingItem.id);
      setDeletingItem(null);
      onNotify('Registro excluído.', 'neutral');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Erro ao excluir registro.',
        'danger'
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="form-stack">
      <div className="section-header" style={{ flexWrap: 'wrap' }}>
        <div className="field" style={{ gap: 2 }}>
          <h1 className="page-title">Histórico</h1>
          <span className="metric-helper tabular-nums">
            {visibleMeasurements.length} de {measurements.length} registro(s)
          </span>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
        >
          <ArrowUpDown size={15} />
          <span>{sortOrder === 'desc' ? 'Mais recentes' : 'Mais antigos'}</span>
        </button>
      </div>

      <div className="chip-row">
        <button
          type="button"
          className={`chip ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          Todos
        </button>
        <button
          type="button"
          className={`chip ${filter === 'weight' ? 'active' : ''}`}
          onClick={() => setFilter('weight')}
        >
          Com peso
        </button>
        <button
          type="button"
          className={`chip ${filter === 'waist' ? 'active' : ''}`}
          onClick={() => setFilter('waist')}
        >
          Com abdômen
        </button>
      </div>

      {visibleMeasurements.length === 0 ? (
        <section className="card empty-state">
          <p className="page-subtitle">
            {measurements.length === 0
              ? 'Nenhum registro encontrado ainda. Utilize a aba Registrar para começar.'
              : 'Nenhum registro corresponde ao filtro selecionado.'}
          </p>
        </section>
      ) : (
        <div className="history-list">
          {visibleMeasurements.map((item) => (
            <article key={item.id} className="history-row">
              <div className="history-row-top">
                <span className="history-date tabular-nums">
                  {formatDateBR(item.date)}
                </span>

                <div className="row-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 34, height: 34 }}
                    aria-label={`Editar registro de ${formatDateBR(item.date)}`}
                    onClick={() => setEditingItem(item)}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 34, height: 34, color: 'var(--accent-red)' }}
                    aria-label={`Excluir registro de ${formatDateBR(item.date)}`}
                    onClick={() => setDeletingItem(item)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              <div className="history-metrics tabular-nums">
                <span>
                  <span className="metric-label">Peso: </span>
                  <strong>{formatKg(item.weightKg)}</strong>
                </span>
                <span>
                  <span className="metric-label">Abdômen: </span>
                  <strong>{formatCm(item.waistCm)}</strong>
                </span>
              </div>

              {item.notes && <p className="history-notes">{item.notes}</p>}
            </article>
          ))}
        </div>
      )}

      {/* Modal de Edição */}
      {editingItem && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Editar registro"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingItem(null);
          }}
        >
          <div className="modal-panel">
            <div className="section-header">
              <h2 className="page-title" style={{ fontSize: '1.1rem' }}>
                Editar registro
              </h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Fechar edição"
                onClick={() => setEditingItem(null)}
              >
                <X size={20} />
              </button>
            </div>

            <MeasurementForm
              mode="edit"
              initialMeasurement={editingItem}
              onSaved={(msg) => {
                setEditingItem(null);
                onNotify(msg, 'positive');
              }}
              onCancel={() => setEditingItem(null)}
            />
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão */}
      <ConfirmModal
        open={deletingItem !== null}
        title="Excluir registro"
        description={
          deletingItem
            ? `Deseja realmente excluir o registro de ${formatDateBR(deletingItem.date)} (Peso: ${formatKg(deletingItem.weightKg)}, Abdômen: ${formatCm(deletingItem.waistCm)})?`
            : undefined
        }
        confirmLabel="Excluir"
        danger={true}
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeletingItem(null)}
      />
    </div>
  );
}
