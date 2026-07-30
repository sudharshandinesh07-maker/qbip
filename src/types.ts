export type NavItem = 
  | 'Dashboard'
  | 'Upload Data'
  | 'Recommendations'
  | 'Digital Twin'
  | 'Quantum vs Classical';

export interface AppData {
  soh: number;
  rul: number;
  healthScore: number;
  riskLevel: 'Low' | 'Medium' | 'High';
  capacityData: { cycle: number; capacity: number }[];
  batteryTrajectories: BatteryTrajectoryPoint[];
  featureImportance: { name: string; value: number }[];
  recentCyclesData: { cycle: number; voltage: number; temperature: number }[];
  topFactor: string;
  analysisLabel?: string;
  totalCycles?: number;
  batteryCount?: number;
}

export interface BatteryTrajectoryPoint {
  batteryLabel: string;
  cycle: number;
  capacity: number;
  soh: number;
  rul: number;
}

export type DatasetId = 'EV-204' | 'EV-311';

export type BenchmarkResults = Record<DatasetId, {
  label: string;
  profile: string;
  classical: { method: string; features: string[]; accuracy: number; runtime: number };
  quantum: { method: string; features: string[]; accuracy: number; runtime: number };
}>;

export interface ModelMetric {
  model: string;
  soh_r2: number;
  soh_rmse: number;
  rul_r2: number;
  rul_rmse: number;
  train_time_sec?: number;
}

export interface HorizonEvaluation {
  horizon: number;
  soh_rmse: number;
  rul_rmse: number;
  status: string;
}

export interface ModelData {
  dashboard: AppData;
  modelMetrics: ModelMetric[];
  horizonEvaluation: HorizonEvaluation[];
  benchmarkResults: BenchmarkResults;
}

export interface UploadResult {
  success: boolean;
  appData: AppData;
  filename?: string;
  classical_prediction?: number | null;
  quantum_prediction?: number | null;
  model_used?: string;
  quantum_specs?: { n_qubits: number; n_layers: number };
}
