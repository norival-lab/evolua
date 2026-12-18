import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, FileSpreadsheet, ShieldCheck, Upload } from 'lucide-react';
import type {
  BackupValidationResult,
  Measurement,
  UserSettings
} from '../types/models';
import { ConfirmModal } from '../components/ConfirmModal';
import { getStorageEstimate, updateSettings } from '../db/repository';
import {
  createFullBackupZip,
  restoreValidatedBackup,
  validateBackupZip
} from '../utils/backup';
import { downloadBlob, generateMeasurementsCsv } from '../utils/csv';
import {
  formatDateTimeBR,
  getTodayLocalDate,
  isValidYmd
} from '../utils/dates';
import {
  formatBytes,
  parseDecimalInput,
  validateHeight,
  validateWaist,
  validateWeight
} from '../utils/format';

interface SettingsPageProps {
  settings: UserSettings;
  measurements: Measurement[];
  onNotify: (text: string, tone?: 'positive' | 'danger' | 'neutral') => void;
}

export function SettingsPage({
  settings,
  measurements,
  onNotify
}: SettingsPageProps) {
  const [appName, setAppName] = useState(settings.appName);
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
  const [startDate, setStartDate] = useState(settings.startDate ?? '');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [exportingZip, setExportingZip] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<
    Extract<BackupValidationResult, { valid: true }> | null
  >(null);
  const [restoring, setRestoring] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const [storageInfo, setStorageInfo] = useState<{
    usageBytes: number | null;
    quotaBytes: number | null;
  }>({ usageBytes: null, quotaBytes: null });

  useEffect(() => {
    setAppName(settings.appName);
    setHeightRaw(
      settings.heightCm !== null ? String(settings.heightCm).replace('.', ',') : ''
    );
    setInitialWeightRaw(
      settings.initialWeightKg !== null
        ? String(settings.initialWeightKg).replace('.', ',')
        : ''
    );
    setTargetWeightRaw(
      settings.targetWeightKg !== null
        ? String(settings.targetWeightKg).replace('.', ',')
        : ''
    );
    setInitialWaistRaw(
      settings.initialWaistCm !== null && settings.initialWaistCm !== undefined
        ? String(settings.initialWaistCm).replace('.', ',')
        : ''
    );
    setTargetWaistRaw(
      settings.targetWaistCm !== null && settings.targetWaistCm !== undefined
        ? String(settings.targetWaistCm).replace('.', ',')
        : ''
    );
    setStartDate(settings.startDate ?? '');
  }, [settings]);

  useEffect(() => {
    void getStorageEstimate().then(setStorageInfo);
  }, [measurements.length]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileError(null);

    let heightCm: number | null = null;
    if (heightRaw.trim() !== '') {
      const parsed = parseDecimalInput(heightRaw);
      if (parsed === null) {
        setProfileError('Altura inválida. Informe em centímetros (ex.: 175).');
        return;
      }
      const msg = validateHeight(parsed);
      if (msg) {
        setProfileError(msg);
        return;
      }
      heightCm = parsed;
    }

    let initialWeightKg: number | null = null;
    if (initialWeightRaw.trim() !== '') {
      const parsed = parseDecimalInput(initialWeightRaw);
      if (parsed === null) {
        setProfileError('Peso inicial inválido.');
        return;
      }
      const msg = validateWeight(parsed);
      if (msg) {
        setProfileError(msg);
        return;
      }
      initialWeightKg = parsed;
    }

    let targetWeightKg: number | null = null;
    if (targetWeightRaw.trim() !== '') {
      const parsed = parseDecimalInput(targetWeightRaw);
      if (parsed === null) {
        setProfileError('Meta de peso inválida.');
        return;
      }
      const msg = validateWeight(parsed);
      if (msg) {
        setProfileError(msg);
        return;
      }
      targetWeightKg = parsed;
    }

    if (
      initialWeightKg !== null &&
      targetWeightKg !== null &&
      targetWeightKg >= initialWeightKg
    ) {
      setProfileError('A meta de peso deve ser menor que o peso inicial.');
      return;
    }

    let initialWaistCm: number | null = null;
    if (initialWaistRaw.trim() !== '') {
      const parsed = parseDecimalInput(initialWaistRaw);
      if (parsed === null) {
        setProfileError('Circunferência abdominal inicial inválida.');
        return;
      }
      const msg = validateWaist(parsed);
      if (msg) {
        setProfileError(msg);
        return;
      }
      initialWaistCm = parsed;
    }

    let targetWaistCm: number | null = null;
    if (targetWaistRaw.trim() !== '') {
      const parsed = parseDecimalInput(targetWaistRaw);
      if (parsed === null) {
        setProfileError('Meta de circunferência abdominal inválida.');
        return;
      }
      const msg = validateWaist(parsed);
      if (msg) {
        setProfileError(msg);
        return;
      }
      targetWaistCm = parsed;
    }

    if (
      initialWaistCm !== null &&
      targetWaistCm !== null &&
      targetWaistCm >= initialWaistCm
    ) {
      setProfileError('A meta de abdômen deve ser menor que a medida inicial.');
      return;
    }

    if (startDate.trim() !== '' && !isValidYmd(startDate)) {
      setProfileError('Data de início inválida.');
      return;
    }

    setSavingProfile(true);
    try {
      await updateSettings({
        appName: appName.trim() || 'EVOLUA',
        heightCm,
        initialWeightKg,
        targetWeightKg,
        initialWaistCm,
        targetWaistCm,
        startDate: startDate.trim() || null
      });
      onNotify('Configurações atualizadas.', 'positive');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Erro ao salvar configurações.'
      );
    } finally {
      setSavingProfile(false);
    }
  }

  function handleExportCsv() {
    if (measurements.length === 0) {
      onNotify('Não há registros para exportar em CSV.', 'neutral');
      return;
    }
    const csvContent = generateMeasurementsCsv(measurements);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    downloadBlob(blob, `evolua-registros-${getTodayLocalDate()}.csv`);
    onNotify('Arquivo CSV exportado.', 'positive');
  }

  async function handleExportBackup() {
    setExportingZip(true);
    try {
      const zipBlob = await createFullBackupZip(settings, measurements);
      const nowIso = new Date().toISOString();
      await updateSettings({ lastBackupAt: nowIso });
      downloadBlob(zipBlob, `evolua-backup-${getTodayLocalDate()}.zip`);
      onNotify('Backup completo gerado com sucesso.', 'positive');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Não foi possível gerar o backup.',
        'danger'
      );
    } finally {
      setExportingZip(false);
    }
  }

  async function handleSelectRestoreFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreError(null);
    const result = await validateBackupZip(file);
    if (!result.valid) {
      setRestoreError(result.error);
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
      onNotify('Backup restaurado com sucesso.', 'positive');
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Erro ao restaurar backup.'
      );
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="form-stack">
      <div className="field" style={{ gap: 2 }}>
        <h1 className="page-title">Configurações e backups</h1>
        <p className="page-subtitle">
          Ajuste seus parâmetros pessoais, exporte seus dados ou restaure um backup completo.
        </p>
      </div>

      {/* Perfil e Meta */}
      <form className="card form-stack" onSubmit={handleSaveProfile} noValidate>
        <span className="section-title">Perfil e meta</span>

        <div className="field">
          <label className="field-label" htmlFor="cfg-name">
            Nome exibido no aplicativo
          </label>
          <input
            id="cfg-name"
            type="text"
            className="input"
            maxLength={32}
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
          />
        </div>

        <div className="grid-2">
          <div className="field">
            <label className="field-label" htmlFor="cfg-height">
              Altura (cm)
            </label>
            <input
              id="cfg-height"
              type="text"
              inputMode="decimal"
              className="input tabular-nums"
              placeholder="Ex.: 175"
              value={heightRaw}
              onChange={(e) => setHeightRaw(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="cfg-start">
              Data de início
            </label>
            <input
              id="cfg-start"
              type="date"
              className="input tabular-nums"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label className="field-label" htmlFor="cfg-initial">
              Peso inicial (kg)
            </label>
            <input
              id="cfg-initial"
              type="text"
              inputMode="decimal"
              className="input tabular-nums"
              placeholder="Ex.: 150,0"
              value={initialWeightRaw}
              onChange={(e) => setInitialWeightRaw(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="cfg-target">
              Meta de peso (kg)
            </label>
            <input
              id="cfg-target"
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
            <label className="field-label" htmlFor="cfg-initial-waist">
              Abdômen inicial (cm)
            </label>
            <input
              id="cfg-initial-waist"
              type="text"
              inputMode="decimal"
              className="input tabular-nums"
              placeholder="Ex.: 124,0"
              value={initialWaistRaw}
              onChange={(e) => setInitialWaistRaw(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="cfg-target-waist">
              Meta de abdômen (cm)
            </label>
            <input
              id="cfg-target-waist"
              type="text"
              inputMode="decimal"
              className="input tabular-nums"
              placeholder="Ex.: 98,0"
              value={targetWaistRaw}
              onChange={(e) => setTargetWaistRaw(e.target.value)}
            />
          </div>
        </div>

        {profileError && (
          <div className="callout callout-danger" role="alert">
            {profileError}
          </div>
        )}

        <button type="submit" className="btn btn-primary" disabled={savingProfile}>
          {savingProfile ? 'Salvando...' : 'Salvar configurações'}
        </button>
      </form>

      {/* Exportação e Backup */}
      <section className="card form-stack">
        <div className="field" style={{ gap: 4 }}>
          <span className="section-title">Backup e exportação</span>
          <p className="page-subtitle">
            Seus dados ficam salvos apenas no navegador deste dispositivo. Gere backups completos com frequência e guarde uma cópia fora do aparelho.
          </p>
        </div>

        {settings.lastBackupAt && (
          <div className="metric-helper tabular-nums">
            Último backup gerado: <strong>{formatDateTimeBR(settings.lastBackupAt)}</strong>
          </div>
        )}

        <div className="form-stack" style={{ gap: 10 }}>
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={exportingZip}
            onClick={() => void handleExportBackup()}
          >
            <Download size={18} />
            <span>
              {exportingZip
                ? 'Gerando pacote ZIP...'
                : 'Exportar backup completo (.zip)'}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={handleExportCsv}
          >
            <FileSpreadsheet size={18} />
            <span>Exportar registros em CSV (Excel)</span>
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".zip,application/zip"
            className="visually-hidden"
            onChange={(e) => void handleSelectRestoreFile(e)}
          />
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={() => restoreInputRef.current?.click()}
          >
            <Upload size={18} />
            <span>Restaurar backup (.zip)</span>
          </button>
        </div>

        {restoreError && (
          <div className="callout callout-danger" role="alert">
            {restoreError}
          </div>
        )}
      </section>

      {/* Armazenamento e Privacidade */}
      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={18} className="tone-positive" />
          <span className="section-title">Privacidade e armazenamento local</span>
        </div>

        <div className="stat-tile">
          <span className="metric-label">Registros salvos</span>
          <span className="metric-value tabular-nums">{measurements.length}</span>
        </div>

        {storageInfo.usageBytes !== null && (
          <p className="metric-helper tabular-nums">
            Espaço utilizado no dispositivo: {formatBytes(storageInfo.usageBytes)}
            {storageInfo.quotaBytes !== null
              ? ` de ${formatBytes(storageInfo.quotaBytes)}`
              : ''}
          </p>
        )}

        <p className="metric-helper">
          O EVOLUA funciona 100% offline, sem contas, sem rastreamento e sem envio de medições para servidores externos.
        </p>
      </section>

      <ConfirmModal
        open={pendingRestore !== null}
        title="Confirmar restauração de backup"
        description="Esta ação substituirá os registros e configurações atuais pelos dados do backup selecionado."
        confirmLabel="Substituir e restaurar"
        danger={true}
        busy={restoring}
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => setPendingRestore(null)}
      >
        {pendingRestore && (
          <div className="card-subtle form-stack" style={{ gap: 8, fontSize: '0.88rem' }}>
            <div>
              <strong>Versão do backup:</strong> v{pendingRestore.summary.schemaVersion}
            </div>
            <div>
              <strong>Exportado em:</strong>{' '}
              {formatDateTimeBR(pendingRestore.summary.exportedAt)}
            </div>
            <div>
              <strong>Medições:</strong> {pendingRestore.summary.measurementCount}
            </div>
            <div className="tone-positive">
              Integridade verificada (assinatura SHA-256 válida).
            </div>
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}
