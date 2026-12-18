import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload } from 'lucide-react';
import type { BackupValidationResult, UserSettings } from '../types/models';
import { ConfirmModal } from '../components/ConfirmModal';
import { updateSettings } from '../db/repository';
import { restoreValidatedBackup, validateBackupZip } from '../utils/backup';
import { formatDateTimeBR, getTodayLocalDate, isValidYmd } from '../utils/dates';
import {
  parseDecimalInput,
  validateHeight,
  validateWaist,
  validateWeight
} from '../utils/format';

interface OnboardingPageProps {
  settings: UserSettings;
  onCompleted: (message: string) => void;
}

export function OnboardingPage({ settings, onCompleted }: OnboardingPageProps) {
  const [appName, setAppName] = useState(settings.appName || 'EVOLUA');
  const [heightRaw, setHeightRaw] = useState(
    settings.heightCm !== null ? String(settings.heightCm).replace('.', ',') : ''
  );
  const [initialWeightRaw, setInitialWeightRaw] = useState(
    settings.initialWeightKg !== null
      ? String(settings.initialWeightKg).replace('.', ',')
      : ''
  );
  const [targetWeightRaw, setTargetWeightRaw] = useState(
    settings.targetWeightKg !== null
      ? String(settings.targetWeightKg).replace('.', ',')
      : ''
  );
  const [initialWaistRaw, setInitialWaistRaw] = useState(
    settings.initialWaistCm !== null && settings.initialWaistCm !== undefined
      ? String(settings.initialWaistCm).replace('.', ',')
      : ''
  );
  const [targetWaistRaw, setTargetWaistRaw] = useState(
    settings.targetWaistCm !== null && settings.targetWaistCm !== undefined
      ? String(settings.targetWaistCm).replace('.', ',')
      : ''
  );
  const [startDate, setStartDate] = useState(settings.startDate ?? getTodayLocalDate());

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = useState<
    Extract<BackupValidationResult, { valid: true }> | null
  >(null);
  const [restoring, setRestoring] = useState(false);

  async function handleStart(e: FormEvent) {
    e.preventDefault();
    setError(null);

    let heightCm: number | null = null;
    if (heightRaw.trim() !== '') {
      const parsed = parseDecimalInput(heightRaw);
      if (parsed === null) {
        setError('Altura inválida. Informe em centímetros (ex.: 175).');
        return;
      }
      const msg = validateHeight(parsed);
      if (msg) {
        setError(msg);
        return;
      }
      heightCm = parsed;
    }

    let initialWeightKg: number | null = null;
    if (initialWeightRaw.trim() !== '') {
      const parsed = parseDecimalInput(initialWeightRaw);
      if (parsed === null) {
        setError('Peso inicial inválido (ex.: 138,5).');
        return;
      }
      const msg = validateWeight(parsed);
      if (msg) {
        setError(msg);
        return;
      }
      initialWeightKg = parsed;
    }

    let targetWeightKg: number | null = null;
    if (targetWeightRaw.trim() !== '') {
      const parsed = parseDecimalInput(targetWeightRaw);
      if (parsed === null) {
        setError('Meta de peso inválida (ex.: 110,0).');
        return;
      }
      const msg = validateWeight(parsed);
      if (msg) {
        setError(msg);
        return;
      }
      targetWeightKg = parsed;
    }

    if (
      initialWeightKg !== null &&
      targetWeightKg !== null &&
      targetWeightKg >= initialWeightKg
    ) {
      setError('A meta de peso deve ser menor que o peso inicial.');
      return;
    }

    let initialWaistCm: number | null = null;
    if (initialWaistRaw.trim() !== '') {
      const parsed = parseDecimalInput(initialWaistRaw);
      if (parsed === null) {
        setError('Abdômen inicial inválido (ex.: 124,0).');
        return;
      }
      const msg = validateWaist(parsed);
      if (msg) {
        setError(msg);
        return;
      }
      initialWaistCm = parsed;
    }

    let targetWaistCm: number | null = null;
    if (targetWaistRaw.trim() !== '') {
      const parsed = parseDecimalInput(targetWaistRaw);
      if (parsed === null) {
        setError('Meta de abdômen inválida (ex.: 98,0).');
        return;
      }
      const msg = validateWaist(parsed);
      if (msg) {
        setError(msg);
        return;
      }
      targetWaistCm = parsed;
    }

    if (
      initialWaistCm !== null &&
      targetWaistCm !== null &&
      targetWaistCm >= initialWaistCm
    ) {
      setError('A meta de abdômen deve ser menor que a medida inicial.');
      return;
    }

    if (startDate && !isValidYmd(startDate)) {
      setError('Informe uma data de início válida.');
      return;
    }

    setSaving(true);
    try {
      await updateSettings({
        appName: appName.trim() || 'EVOLUA',
        heightCm,
        initialWeightKg,
        targetWeightKg,
        initialWaistCm,
        targetWaistCm,
        startDate: startDate || getTodayLocalDate(),
        onboardingCompleted: true
      });
      onCompleted('Configuração inicial salva.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configuração.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSkip() {
    setSaving(true);
    try {
      await updateSettings({
        appName: appName.trim() || 'EVOLUA',
        onboardingCompleted: true
      });
      onCompleted('Você pode configurar sua meta e altura quando quiser.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao continuar.');
    } finally {
      setSaving(false);
    }
  }

  async function handleBackupSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    const result = await validateBackupZip(file);
    if (!result.valid) {
      setError(result.error);
      return;
    }
    setPendingRestore(result);
  }

  async function handleConfirmRestore() {
    if (!pendingRestore) return;
    setRestoring(true);
    try {
      await restoreValidatedBackup(pendingRestore.payload);
      setPendingRestore(null);
      onCompleted('Backup restaurado com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao restaurar backup.');
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="onboarding-shell">
      <div className="field">
        <div className="app-brand">
          <span className="app-brand-dot" aria-hidden="true" />
          <span>EVOLUA</span>
        </div>
        <h1 className="page-title" style={{ fontSize: '1.5rem', marginTop: 8 }}>
          Acompanhamento pessoal
        </h1>
        <p className="page-subtitle">
          Configure os dados iniciais para calcular seu progresso e IMC. Todos os campos são opcionais e ficam salvos apenas neste aparelho.
        </p>
      </div>

      <form className="card form-stack" onSubmit={handleStart} noValidate>
        <div className="field">
          <label className="field-label" htmlFor="onb-name">
            <span>Nome do aplicativo</span>
            <span className="field-unit">Opcional</span>
          </label>
          <input
            id="onb-name"
            type="text"
            className="input"
            placeholder="EVOLUA"
            maxLength={32}
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
          />
        </div>

        <div className="grid-2">
          <div className="field">
            <label className="field-label" htmlFor="onb-height">
              <span>Altura (cm)</span>
            </label>
            <input
              id="onb-height"
              type="text"
              inputMode="decimal"
              className="input tabular-nums"
              placeholder="Ex.: 175"
              value={heightRaw}
              onChange={(e) => setHeightRaw(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="onb-start">
              <span>Data de início</span>
            </label>
            <input
              id="onb-start"
              type="date"
              className="input tabular-nums"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label className="field-label" htmlFor="onb-initial">
              <span>Peso inicial (kg)</span>
            </label>
            <input
              id="onb-initial"
              type="text"
              inputMode="decimal"
              className="input tabular-nums"
              placeholder="Ex.: 150,0"
              value={initialWeightRaw}
              onChange={(e) => setInitialWeightRaw(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="onb-target">
              <span>Meta de peso (kg)</span>
            </label>
            <input
              id="onb-target"
              type="text"
              inputMode="decimal"
              className="input tabular-nums"
              placeholder="Ex.: 110,0"
              value={targetWeightRaw}
              onChange={(e) => setTargetWeightRaw(e.target.value)}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label className="field-label" htmlFor="onb-initial-waist">
              <span>Abdômen inicial (cm)</span>
            </label>
            <input
              id="onb-initial-waist"
              type="text"
              inputMode="decimal"
              className="input tabular-nums"
              placeholder="Opcional"
              value={initialWaistRaw}
              onChange={(e) => setInitialWaistRaw(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="onb-target-waist">
              <span>Meta abdômen (cm)</span>
            </label>
            <input
              id="onb-target-waist"
              type="text"
              inputMode="decimal"
              className="input tabular-nums"
              placeholder="Opcional"
              value={targetWaistRaw}
              onChange={(e) => setTargetWaistRaw(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <div className="callout callout-danger" role="alert">
            {error}
          </div>
        )}

        <div className="form-stack" style={{ gap: 10 }}>
          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? 'Salvando...' : 'Começar'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={() => void handleSkip()}
            disabled={saving}
          >
            Pular por enquanto
          </button>
        </div>
      </form>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".zip,application/zip"
          className="visually-hidden"
          onChange={(e) => void handleBackupSelected(e)}
        />
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={16} />
          <span>Restaurar um backup existente</span>
        </button>
      </div>

      <ConfirmModal
        open={pendingRestore !== null}
        title="Restaurar backup"
        description="Confira os dados encontrados no pacote antes de confirmar."
        confirmLabel="Restaurar dados"
        busy={restoring}
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => setPendingRestore(null)}
      >
        {pendingRestore && (
          <div className="card-subtle form-stack" style={{ gap: 8, fontSize: '0.88rem' }}>
            <div>
              <strong>Exportado em:</strong>{' '}
              {formatDateTimeBR(pendingRestore.summary.exportedAt)}
            </div>
            <div>
              <strong>Registros de medição:</strong>{' '}
              {pendingRestore.summary.measurementCount}
            </div>
            <div>
              <strong>Configurações e meta:</strong> Incluídas
            </div>
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}
