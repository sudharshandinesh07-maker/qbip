import { useEffect, useState } from 'react';
import { AppData, BatteryTrajectoryPoint, BenchmarkResults, DatasetId, HorizonEvaluation, ModelData, ModelMetric } from '../types';

const fallbackCapacityData = Array.from({ length: 25 }, (_, i) => {
  const cycle = i * 50;
  const baseCapacity = 100 - (9 * (cycle / 1200));
  const noise = Math.sin(i * 0.8) * 0.35;
  return {
    cycle,
    capacity: Number((baseCapacity + noise).toFixed(1)),
  };
});

const fallbackRecentCyclesData = Array.from({ length: 20 }, (_, i) => {
  const cycle = 1180 + i;
  return {
    cycle,
    voltage: Number((3.8 - (i % 5) * 0.01).toFixed(2)),
    temperature: Number((28 + (i * 0.1) + (i % 4) * 0.2).toFixed(1)),
  };
});

const fallbackFeatureImportance = [
  { name: 'Current Load', value: 0.32 },
  { name: 'Charge Efficiency', value: 0.27 },
  { name: 'Peak Temperature', value: 0.19 },
  { name: 'Temp Differential', value: 0.14 },
  { name: 'Discharge Duration', value: 0.08 },
];

const fallbackBatteryTrajectories: BatteryTrajectoryPoint[] = ['NASA Battery B15', 'NASA Battery B16', 'NASA Battery B18'].flatMap((batteryLabel, batteryIndex) => (
  Array.from({ length: 29 }, (_, i) => {
    const cycle = i * 10 + 1;
    const soh = 100 - (cycle / 289) * (17 + batteryIndex * 2) + Math.sin(i * 0.7 + batteryIndex) * 0.8;
    return {
      batteryLabel,
      cycle,
      capacity: Number((2 * soh / 100).toFixed(3)),
      soh: Number(soh.toFixed(2)),
      rul: Math.max(0, 289 - cycle),
    };
  })
));

export const fallbackBenchmarkResults: BenchmarkResults = {
  'EV-204': {
    label: 'Battery Pack EV-204',
    profile: 'Normal usage profile',
    classical: {
      method: 'RFE',
      features: ['Voltage', 'Temperature', 'Internal_Resistance', 'Charge_Time'],
      accuracy: 97.1,
      runtime: 0.32,
    },
    quantum: {
      method: 'QAOA',
      features: ['Current', 'Internal_Resistance', 'Charge_Time', 'Ambient_Temperature'],
      accuracy: 96.9,
      runtime: 31.4,
    },
  },
  'EV-311': {
    label: 'Battery Pack EV-311',
    profile: 'High-stress fast-charging profile',
    classical: {
      method: 'RFE',
      features: ['Voltage', 'Internal_Resistance', 'Charge_Time', 'Discharge_Time'],
      accuracy: 97.4,
      runtime: 0.29,
    },
    quantum: {
      method: 'QAOA',
      features: ['Voltage', 'Current', 'Discharge_Time', 'Ambient_Temperature'],
      accuracy: 91.5,
      runtime: 32.9,
    },
  },
};

const fallbackDashboard: AppData = {
  soh: 82.9,
  rul: 14.6,
  healthScore: 82.9,
  riskLevel: 'Low',
  capacityData: fallbackCapacityData,
  batteryTrajectories: fallbackBatteryTrajectories,
  featureImportance: fallbackFeatureImportance,
  recentCyclesData: fallbackRecentCyclesData,
  topFactor: fallbackFeatureImportance[0].name,
  totalCycles: 1374,
  batteryCount: 10,
};

const fallbackModelData: ModelData = {
  dashboard: fallbackDashboard,
  modelMetrics: [],
  horizonEvaluation: [],
  benchmarkResults: fallbackBenchmarkResults,
};

const numberOrValue = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && value.trim() !== '' ? parsed : value;
};

const parseCsv = (csvText: string) => {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const [headerLine, ...rows] = lines;
  if (!headerLine) return [];

  const headers = headerLine.split(',').map((header) => header.trim());
  return rows.map((line) => {
    const values = line.split(',').map((value) => value.trim());
    return Object.fromEntries(headers.map((header, index) => [header, numberOrValue(values[index] ?? '')]));
  });
};

async function fetchJson<T>(path: string, fallback: T): Promise<T> {
  try {
    const response = await fetch(path);
    if (!response.ok) return fallback;
    return await response.json();
  } catch {
    return fallback;
  }
}

async function fetchCsv(path: string, fallback: Record<string, string | number>[]) {
  try {
    const response = await fetch(path);
    if (!response.ok) return fallback;
    const text = await response.text();
    return parseCsv(text);
  } catch {
    return fallback;
  }
}

const firstArray = (payload: unknown): unknown[] => {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    const arrays = Object.values(payload).filter(Array.isArray);
    return arrays[0] ?? [];
  }
  return [];
};

const toNumber = (value: unknown, fallback: number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const featureLabels: Record<string, string> = {
  current_load: 'Current Load',
  charge_efficiency: 'Charge Efficiency',
  temperature_max: 'Peak Temperature',
  temp_differential: 'Temp Differential',
  discharge_duration: 'Discharge Duration',
  voltage: 'Voltage',
  cycle_normalized: 'Cycle Progress',
  resistance_proxy: 'Resistance Proxy',
};

const toFeatureLabel = (feature: unknown) => {
  const key = String(feature ?? '').trim();
  return featureLabels[key] ?? key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const normalizeBatteryTrajectories = (rows: Record<string, string | number>[]): BatteryTrajectoryPoint[] => {
  return rows.map((row) => {
    const batteryLabel = String(row.battery_label ?? row.battery_id ?? row.label ?? 'Battery');
    const cycle = toNumber(row.cycle_seq ?? row.cycle_index ?? row.cycle, 0);
    const soh = toNumber(row.SoH ?? row.soh, fallbackDashboard.soh);
    return {
      batteryLabel,
      cycle,
      capacity: toNumber(row.capacity, 0),
      soh,
      rul: toNumber(row.RUL ?? row.rul, 0),
    };
  }).filter((row) => row.batteryLabel && row.cycle > 0);
};

const normalizeFeatureImportance = (rows: Record<string, string | number>[]): { name: string; value: number }[] => {
  const normalized = rows.map((row) => ({
    name: toFeatureLabel(row.feature ?? row.name),
    value: toNumber(row.importance ?? row.value, 0),
  })).filter((row) => row.name && row.value > 0);

  return (normalized.length ? normalized : fallbackFeatureImportance)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
};

const normalizeDashboard = (
  payload: unknown,
  trajectoryRows: Record<string, string | number>[],
  featureRows: Record<string, string | number>[],
): AppData => {
  const kpis = payload && typeof payload === 'object' && 'kpis' in payload
    ? (payload as { kpis?: Record<string, unknown> }).kpis ?? {}
    : {};

  const soh = toNumber(kpis.mean_latest_soh, fallbackDashboard.soh);
  const rul = toNumber(kpis.mean_latest_rul, fallbackDashboard.rul);
  const healthScore = toNumber(kpis.xgb_soh_r2_pct, soh);
  const riskLevel: AppData['riskLevel'] = healthScore >= 80 ? 'Low' : healthScore >= 60 ? 'Medium' : 'High';
  const batteryTrajectories = normalizeBatteryTrajectories(trajectoryRows);

  const capacityData = batteryTrajectories.length
    ? batteryTrajectories.map((row) => ({
        cycle: row.cycle,
        capacity: Number(row.soh.toFixed(2)),
      }))
    : fallbackDashboard.capacityData;

  const totalCycles = Math.round(toNumber(kpis.total_cycles, fallbackDashboard.totalCycles ?? 1374));
  const batteryCount = Math.round(toNumber(kpis.battery_count, fallbackDashboard.batteryCount ?? 10));
  const maxCycle = Math.max(...(batteryTrajectories.length ? batteryTrajectories.map((row) => row.cycle) : [289]));
  const firstBattery = batteryTrajectories[0]?.batteryLabel ?? 'NASA Battery B15';
  const displayBattery = firstBattery.toLowerCase().includes('nasa') ? firstBattery : `NASA Battery ${firstBattery}`;
  const hasRealDashboardData = Object.keys(kpis).length > 0 || trajectoryRows.length > 0;
  const featureImportance = normalizeFeatureImportance(featureRows);

  return {
    ...fallbackDashboard,
    soh,
    rul,
    healthScore,
    riskLevel,
    capacityData,
    batteryTrajectories: batteryTrajectories.length ? batteryTrajectories : fallbackDashboard.batteryTrajectories,
    featureImportance,
    topFactor: featureImportance[0]?.name ?? fallbackDashboard.topFactor,
    analysisLabel: hasRealDashboardData ? `${displayBattery} — ${maxCycle} Cycles` : undefined,
    totalCycles,
    batteryCount,
  };
};

const datasetIds: DatasetId[] = ['EV-204', 'EV-311'];

const findDatasetId = (row: Record<string, unknown>, index: number): DatasetId => {
  const profile = String(row.battery_profile ?? row.profile ?? row.battery_id ?? row.dataset_id ?? row.dataset ?? '');
  return datasetIds.find((id) => profile.includes(id)) ?? datasetIds[index % datasetIds.length];
};

const isQuantumMethod = (method: string) => /qaoa|quantum/i.test(method);

const normalizeBenchmark = (payload: unknown): BenchmarkResults => {
  const rows = firstArray(payload);
  if (!rows.length) return fallbackBenchmarkResults;

  const normalized: BenchmarkResults = structuredClone(fallbackBenchmarkResults);
  rows.forEach((item, index) => {
    const row = item as Record<string, unknown>;
    const datasetId = findDatasetId(row, index);
    const rawMethod = String(row.method ?? row.approach ?? '');
    const group = isQuantumMethod(rawMethod) ? 'quantum' : 'classical';
    const existing = normalized[datasetId][group];

    normalized[datasetId][group] = {
      ...existing,
      method: rawMethod || existing.method,
      accuracy: toNumber(row.r2_accuracy_pct ?? row.accuracy ?? row.r2, existing.accuracy),
      runtime: toNumber(row.runtime_sec ?? row.runtime ?? row.time_sec, existing.runtime),
    };

    if (row.battery_profile || row.profile) {
      normalized[datasetId].profile = String(row.battery_profile ?? row.profile);
    }
  });

  return normalized;
};

const normalizeModelMetrics = (payload: unknown): ModelMetric[] => {
  return firstArray(payload).map((item) => {
    const row = item as Record<string, unknown>;
    return {
      model: String(row.model ?? row.model_name ?? row.name ?? ''),
      soh_r2: toNumber(row.soh_r2, 0),
      soh_rmse: toNumber(row.soh_rmse, 0),
      rul_r2: toNumber(row.rul_r2, 0),
      rul_rmse: toNumber(row.rul_rmse, 0),
      train_time_sec: toNumber(row.train_time_sec, 0),
    };
  }).filter((row) => row.model);
};

const normalizeHorizonEvaluation = (rows: Record<string, string | number>[]): HorizonEvaluation[] => {
  return rows.map((row) => ({
    horizon: toNumber(row.horizon, 0),
    soh_rmse: toNumber(row.soh_rmse, 0),
    rul_rmse: toNumber(row.rul_rmse, 0),
    status: String(row.status ?? ''),
  })).filter((row) => row.horizon > 0);
};

export function useModelData() {
  const [modelData, setModelData] = useState<ModelData>(fallbackModelData);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadModelData() {
      const [
        dashboardPayload,
        metricsPayload,
        featurePayload,
        benchmarkPayload,
        trajectories,
        horizonEvaluation,
      ] = await Promise.all([
        fetchJson('/data/dashboard_data.json', {}),
        fetchJson('/data/metrics.json', { model_metrics: [] }),
        fetchCsv('/data/feature_importance.csv', []),
        fetchJson('/data/qaoa_benchmark.json', []),
        fetchCsv('/data/battery_trajectories.csv', []),
        fetchCsv('/data/horizon_evaluation.csv', []),
      ]);

      if (!isMounted) return;

      setModelData({
        dashboard: normalizeDashboard(dashboardPayload, trajectories, featurePayload),
        modelMetrics: normalizeModelMetrics(metricsPayload),
        horizonEvaluation: normalizeHorizonEvaluation(horizonEvaluation),
        benchmarkResults: normalizeBenchmark(benchmarkPayload),
      });
      setIsLoading(false);
    }

    loadModelData();

    return () => {
      isMounted = false;
    };
  }, []);

  return { modelData, isLoading };
}
