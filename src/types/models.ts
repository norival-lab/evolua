export type TimeRange = '7d' | '30d' | '90d' | '6m' | '1y' | 'all' | 'custom';
export type ChartStyle = 'line' | 'area' | 'bar' | 'points';
export type ChartMetric = 'weight' | 'waist' | 'both';

export interface UserSettings {
  id: 'profile';
  appName: string;
  heightCm: number | null;
  initialWeightKg: number | null;
  targetWeightKg: number | null;
  startDate: string | null;
  onboardingCompleted: boolean;
  lastBackupAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Measurement {
  id: string;
  date: string; // YYYY-MM-DD (local calendar date)
  weightKg: number | null;
  waistCm: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProgressPhoto {
  id: string;
  date: string; // YYYY-MM-DD (local calendar date)
  notes: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  imageBlob: Blob;
  thumbnailBlob: Blob;
  createdAt: string;
  updatedAt: string;
}

export interface GoalProgress {
  initialWeight: number | null;
  targetWeight: number | null;
  currentWeight: number | null;
  eliminatedKg: number | null;
  remainingKg: number | null;
  exceededByKg: number | null;
  progressPercent: number | null;
  goalReached: boolean;
  isValidGoal: boolean;
}

export type BmiTone = 'neutral' | 'positive' | 'attention' | 'alert';

export interface BmiResult {
  value: number;
  classification: string;
  tone: BmiTone;
}

export interface BmiHistoryPoint {
  date: string;
  weightKg: number;
  bmi: number;
}

export interface WeightInterval {
  amountKg: number;
  fromDate: string;
  toDate: string;
  days: number;
}

export interface WeighInVariation {
  deltaKg: number;
  fromDate: string;
  toDate: string;
  days: number;
}

export interface AppStatistics {
  currentWeight: number | null;
  currentWeightDate: string | null;
  initialWeight: number | null;
  initialWeightDate: string | null;
  totalWeightLost: number | null;
  lastWeighInVariation: WeighInVariation | null;
  currentWaist: number | null;
  currentWaistDate: string | null;
  initialWaist: number | null;
  initialWaistDate: string | null;
  waistTotalDiff: number | null;
  averageLossPerWeighIn: number | null;
  weeklyAverageLoss: number | null;
  weeklyInsufficientReason: string | null;
  monthlyAverageLoss: number | null;
  monthlyInsufficientReason: string | null;
  largestIntervalReduction: WeightInterval | null;
  goalProgress: GoalProgress;
  currentBmi: BmiResult | null;
  weightRecordsCount: number;
  waistRecordsCount: number;
}

export interface BackupPhotoMetadata {
  id: string;
  date: string;
  notes: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  fileName: string;
  sha256: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackupDataPayload {
  settings: UserSettings;
  measurements: Measurement[];
  photos: BackupPhotoMetadata[];
}

export interface BackupManifest {
  app: 'EVOLUA';
  schemaVersion: number;
  exportedAt: string;
  dataHash: string;
  data: BackupDataPayload;
}

export interface RestorableBackupPayload {
  manifest: BackupManifest;
  photoBlobs: Record<string, Blob>;
}

export type BackupValidationResult =
  | {
      valid: false;
      error: string;
    }
  | {
      valid: true;
      summary: {
        exportedAt: string;
        schemaVersion: number;
        measurementCount: number;
        photoCount: number;
        hasSettings: boolean;
      };
      payload: RestorableBackupPayload;
    };
