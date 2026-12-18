import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { Measurement } from '../types/models';
import {
  addMeasurement,
  getMeasurementsByDate,
  mergeMeasurementIntoExisting,
  updateMeasurement
} from '../db/repository';
import { formatDateBR, getTodayLocalDate, isValidYmd } from '../utils/dates';
import {
  formatCm,
  formatKg,
  parseDecimalInput,
  validateWaist,
  validateWeight
} from '../utils/format';

interface MeasurementFormProps {
  mode: 'create' | 'edit';
  initialMeasurement?: Measurement;
  onSaved: (message: string) => void;
  onCancel?: () => void;
}

export function MeasurementForm({
  mode,
  initialMeasurement,
  onSaved,
  onCancel
}: MeasurementFormProps) {
  const [weightRaw, setWeightRaw] = useState(
    initialMeasurement?.weightKg !== null && initialMeasurement?.weightKg !== undefined
      ? String(initialMeasurement.weightKg).replace('.', ',')
      : ''
  );
  const [waistRaw, setWaistRaw] = useState(
    initialMeasurement?.waistCm !== null && initialMeasurement?.waistCm !== undefined
      ? String(initialMeasurement.waistCm).replace('.', ',')
      : ''
  );
  const [date, setDate] = useState(initialMeasurement?.date ?? getTodayLocalDate());
  const [notes, setNotes] = useState(initialMeasurement?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [sameDateRecords, setSameDateRecords] = useState<Measurement[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (!isValidYmd(date)) {
      setSameDateRecords([]);
      return;
    }

    void getMeasurementsByDate(date).then((rows) => {
      if (cancelled) return;
      const filtered =
        mode === 'edit' && initialMeasurement
          ? rows.filter((r) => r.id !== initialMeasurement.id)
          : rows;
      setSameDateRecords(filtered);
    });

    return () => {
      cancelled = true;
    };
  }, [date, mode, initialMeasurement]);

  const primaryConflict = sameDateRecords[0] ?? null;

  const canCompleteExisting = useMemo(() => {
    if (!primaryConflict || mode !== 'create') return false;
    const hasWeightInput = weightRaw.trim().length > 0;
    const hasWaistInput = waistRaw.trim().length > 0;
    const weightMissingInExisting = primaryConflict.weightKg === null && hasWeightInput;
    const waistMissingInExisting = primaryConflict.waistCm === null && hasWaistInput;
    return weightMissingInExisting || waistMissingInExisting;
  }, [primaryConflict, mode, weightRaw, waistRaw]);

  function validateInputs(): {
    weightKg: number | null;
    waistCm: number | null;
    date: string;
    notes: string;
  } | null {
    setError(null);

    if (!isValidYmd(date)) {
      setError('Selecione uma data válida.');
      return null;
    }

    let weightKg: number | null = null;
    if (weightRaw.trim() !== '') {
      const parsedWeight = parseDecimalInput(weightRaw);
      if (parsedWeight === null) {
        setError('Peso inválido. Use apenas números (ex.: 138,50).');
        return null;
      }
      const weightMsg = validateWeight(parsedWeight);
      if (weightMsg) {
        setError(weightMsg);
        return null;
      }
      weightKg = parsedWeight;
    }

    let waistCm: number | null = null;
    if (waistRaw.trim() !== '') {
      const parsedWaist = parseDecimalInput(waistRaw);
      if (parsedWaist === null) {
        setError('Circunferência abdominal inválida. Use apenas números (ex.: 112,5).');
        return null;
      }
      const waistMsg = validateWaist(parsedWaist);
      if (waistMsg) {
        setError(waistMsg);
        return null;
      }
      waistCm = parsedWaist;
    }

    if (weightKg === null && waistCm === null) {
      setError('Preencha ao menos o peso corporal ou a circunferência abdominal.');
      return null;
    }

    return {
      weightKg,
      waistCm,
      date,
      notes: notes.trim()
    };
  }

  function resetAfterCreate() {
    setWeightRaw('');
    setWaistRaw('');
    setNotes('');
  }

  async function handleSaveNew(e?: FormEvent) {
    if (e) e.preventDefault();
    const valid = validateInputs();
    if (!valid) return;

    setSaving(true);
    try {
      if (mode === 'edit' && initialMeasurement) {
        await updateMeasurement(initialMeasurement.id, valid);
        onSaved('Registro atualizado.');
      } else {
        await addMeasurement(valid);
        resetAfterCreate();
        onSaved('Medição registrada.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar registro.');
    } finally {
      setSaving(false);
    }
  }

  async function handleMergeExisting(overwriteExistingMetrics: boolean) {
    if (!primaryConflict) return;
    const valid = validateInputs();
    if (!valid) return;

    setSaving(true);
    try {
      await mergeMeasurementIntoExisting(
        primaryConflict.id,
        valid,
        overwriteExistingMetrics
      );
      resetAfterCreate();
      onSaved(
        overwriteExistingMetrics
          ? 'Registro existente atualizado.'
          : 'Registro existente completado.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar registro.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={handleSaveNew} noValidate>
      <div className="field">
        <label className="field-label" htmlFor={`weight-input-${mode}`}>
          <span>Peso corporal</span>
          <span className="field-unit">kg (opcional se informar abdômen)</span>
        </label>
        <input
          id={`weight-input-${mode}`}
          type="text"
          inputMode="decimal"
          className="input tabular-nums"
          placeholder="Ex.: 138,50"
          value={weightRaw}
          onChange={(e) => setWeightRaw(e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`waist-input-${mode}`}>
          <span>Circunferência abdominal</span>
          <span className="field-unit">cm (opcional se informar peso)</span>
        </label>
        <input
          id={`waist-input-${mode}`}
          type="text"
          inputMode="decimal"
          className="input tabular-nums"
          placeholder="Ex.: 118,0"
          value={waistRaw}
          onChange={(e) => setWaistRaw(e.target.value)}
        />
        <span className="field-hint">
          Meça sempre na altura do umbigo para manter comparabilidade entre registros.
        </span>
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`date-input-${mode}`}>
          <span>Data do registro</span>
          <span className="field-unit">Passada, atual ou futura</span>
        </label>
        <input
          id={`date-input-${mode}`}
          type="date"
          className="input tabular-nums"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>

      {primaryConflict && (
        <div className="callout callout-attention" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            <AlertTriangle size={16} />
            <span>
              Já existe um registro em {formatDateBR(date)}
            </span>
          </div>
          <div>
            Atual nesta data:{' '}
            <strong>
              Peso {formatKg(primaryConflict.weightKg)} · Abdômen{' '}
              {formatCm(primaryConflict.waistCm)}
            </strong>
            {sameDateRecords.length > 1
              ? ` (+${sameDateRecords.length - 1} outro registro nesta data)`
              : ''}
          </div>
          {mode === 'create' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {canCompleteExisting && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={saving}
                  onClick={() => void handleMergeExisting(false)}
                >
                  Completar registro existente
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={saving}
                onClick={() => void handleMergeExisting(true)}
              >
                Atualizar registro existente
              </button>
            </div>
          )}
        </div>
      )}

      <div className="field">
        <label className="field-label" htmlFor={`notes-input-${mode}`}>
          <span>Observações</span>
          <span className="field-unit">Opcional</span>
        </label>
        <textarea
          id={`notes-input-${mode}`}
          className="textarea"
          placeholder="Ex.: Pesagem pela manhã em jejum..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      {error && (
        <div className="callout callout-danger" role="alert">
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10 }}>
        {onCancel && (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flex: 1 }}
            onClick={onCancel}
            disabled={saving}
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          className={primaryConflict && mode === 'create' ? 'btn btn-secondary' : 'btn btn-primary'}
          style={{ flex: 2 }}
          disabled={saving}
        >
          {saving
            ? 'Salvando...'
            : mode === 'edit'
              ? 'Salvar alterações'
              : primaryConflict
                ? 'Salvar como registro separado'
                : 'Salvar registro'}
        </button>
      </div>
    </form>
  );
}
