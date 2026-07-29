import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  YAxis as BarYAxis,
} from 'recharts';
import { Database, ShieldCheck, TrendingDown } from 'lucide-react';
import { AppData, HorizonEvaluation, ModelMetric } from '../types';
import { DownloadReportButton } from './DownloadReportButton';

const defaultHorizonEvaluation: HorizonEvaluation[] = [
  { horizon: 10, soh_rmse: 0.8, rul_rmse: 12, status: 'short' },
  { horizon: 25, soh_rmse: 1.1, rul_rmse: 19, status: 'short' },
  { horizon: 50, soh_rmse: 1.7, rul_rmse: 31, status: 'medium' },
  { horizon: 100, soh_rmse: 2.6, rul_rmse: 48, status: 'long' },
];

const defaultModelMetrics: ModelMetric[] = [
  { model: 'Random Forest', soh_r2: 0.78, soh_rmse: 2.1, rul_r2: 0.62, rul_rmse: 18 },
  { model: 'XGBoost', soh_r2: 0.829, soh_rmse: 1.533, rul_r2: 0.698, rul_rmse: 14.6 },
];

const COLORS = ['#3B82F6', '#8B5CF6', '#22D3EE', '#F59E0B', '#EF4444', '#10B981', '#EC4899', '#A3E635'];

const r2ToPercent = (value: number) => Number((value > 1 ? value : value * 100).toFixed(1));

function AnimatedNumber({
  end,
  duration = 1500,
  decimals = 0,
  suffix = '',
}: {
  end: number;
  duration?: number;
  decimals?: number;
  suffix?: string;
}) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let startTimestamp: number | null = null;
    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 4);
      setCount(ease * end);
      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    };
    window.requestAnimationFrame(step);
  }, [end, duration]);

  return <>{count.toFixed(decimals)}{suffix}</>;
}

function CircularProgress({
  value,
  size = 116,
  strokeWidth = 8,
  color = '#3B82F6',
  decimals = 1,
  suffix = '%',
}: {
  value: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  decimals?: number;
  suffix?: string;
}) {
  const [progress, setProgress] = useState(0);
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (Math.min(progress, 100) / 100) * circumference;

  useEffect(() => {
    const timer = setTimeout(() => setProgress(value), 200);
    return () => clearTimeout(timer);
  }, [value]);

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(255, 255, 255, 0.05)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-[1500ms] ease-out"
          style={{ filter: `drop-shadow(0 0 6px ${color}80)` }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-white">
        <span className="text-2xl font-display font-bold glow-blue">
          <AnimatedNumber end={value} decimals={decimals} suffix={suffix} />
        </span>
      </div>
    </div>
  );
}

export function Dashboard({
  data,
  horizonEvaluation = defaultHorizonEvaluation,
  modelMetrics = defaultModelMetrics,
}: {
  data: AppData | null;
  horizonEvaluation?: HorizonEvaluation[];
  modelMetrics?: ModelMetric[];
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [selectedBattery, setSelectedBattery] = useState('All');

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  const batteryLabels = useMemo(() => {
    if (!data?.batteryTrajectories?.length) return [];
    return Array.from(new Set(data.batteryTrajectories.map((point) => point.batteryLabel)));
  }, [data?.batteryTrajectories]);

  useEffect(() => {
    if (selectedBattery !== 'All' && !batteryLabels.includes(selectedBattery)) {
      setSelectedBattery('All');
    }
  }, [batteryLabels, selectedBattery]);

  const trajectoryChart = useMemo(() => {
    const trajectories = data?.batteryTrajectories ?? [];
    const visibleLabels = selectedBattery === 'All' ? batteryLabels : batteryLabels.filter((label) => label === selectedBattery);
    const keyByLabel = Object.fromEntries(batteryLabels.map((label, index) => [label, `battery_${index}`]));
    const rows = new Map<number, Record<string, number>>();

    trajectories.forEach((point) => {
      if (!visibleLabels.includes(point.batteryLabel)) return;
      const row = rows.get(point.cycle) ?? { cycle: point.cycle };
      row[keyByLabel[point.batteryLabel]] = point.soh;
      rows.set(point.cycle, row);
    });

    return {
      lines: visibleLabels.map((label) => ({ label, key: keyByLabel[label] })),
      rows: Array.from(rows.values()).sort((a, b) => a.cycle - b.cycle),
    };
  }, [batteryLabels, data?.batteryTrajectories, selectedBattery]);

  if (!data) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -15 }}
        className="flex-1 flex flex-col items-center justify-center text-center p-8 h-full"
      >
        <div className="w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center mb-6 text-blue-400">
          <Database className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">No Analysis Yet</h2>
        <p className="text-slate-400 max-w-md">
          Upload battery telemetry data or use the sample dataset to generate insights, run quantum simulations, and view your dashboard.
        </p>
      </motion.div>
    );
  }

  const { soh, rul, healthScore, riskLevel, featureImportance, recentCyclesData } = data;
  const horizonChartData = horizonEvaluation.length ? horizonEvaluation : defaultHorizonEvaluation;
  const modelPerformanceData = (modelMetrics.length ? modelMetrics : defaultModelMetrics).map((metric) => ({
    ...metric,
    soh_r2_pct: r2ToPercent(metric.soh_r2),
    rul_r2_pct: r2ToPercent(metric.rul_r2),
  }));
  const totalCycles = data.totalCycles ?? 1374;
  const batteryCount = data.batteryCount ?? 10;

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="flex-1 flex flex-col w-full h-full gap-6 pb-8"
    >
      <div className="mb-2">
        <h2 className="text-3xl font-light tracking-tight mb-2">
          System <span className="font-bold glow-blue">Overview</span>
        </h2>
        <p className="text-slate-400 text-sm">
          Simulating real-time electrochemical performance with 256-qubit inference.
        </p>
      </div>

      <div className="flex">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-300 text-[11px] font-bold uppercase tracking-widest">
          <div className="w-1.5 h-1.5 rounded-full bg-teal-300 shadow-[0_0_8px_rgba(45,212,191,0.8)]" />
          Trained on NASA data &middot; XGBoost &middot; {totalCycles.toLocaleString()} cycles
        </div>
      </div>

      {/* Row 1: KPI cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <motion.div whileHover={{ y: -4 }} className="glass-card rounded-2xl p-6 border-l-4 border-l-blue-500 flex items-center justify-between shadow-[0_4px_20px_rgba(59,130,246,0.1)] transition-transform">
          <div className="min-w-0 pr-4">
            <h3 className="text-slate-300 text-xs font-bold uppercase tracking-wider mb-3">State of Health</h3>
            <div className="text-slate-400 text-sm leading-relaxed">
              Mean latest SoH across the NASA battery cohort.
            </div>
          </div>
          <CircularProgress value={soh} color="#3B82F6" decimals={1} suffix="%" />
        </motion.div>

        <motion.div whileHover={{ y: -4 }} className="glass-card rounded-2xl p-6 border-l-4 border-l-purple-500 flex items-center justify-between shadow-[0_4px_20px_rgba(139,92,246,0.1)] transition-transform">
          <div className="min-w-0 pr-4">
            <h3 className="text-slate-300 text-xs font-bold uppercase tracking-wider mb-3">Remaining Useful Life</h3>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-display font-bold text-white glow-blue">
                <AnimatedNumber end={rul} decimals={1} />
              </span>
              <span className="text-sm text-slate-300">cycles</span>
            </div>
            <div className="mt-4 flex items-center gap-2 text-emerald-400 text-sm font-medium bg-emerald-400/10 w-fit px-3 py-1.5 rounded-lg border border-emerald-400/20">
              <TrendingDown className="w-4 h-4" />
              <span>Model-derived RUL</span>
            </div>
          </div>
          <CircularProgress value={Math.min((rul / 500) * 100, 100)} color="#8B5CF6" decimals={1} suffix="" />
        </motion.div>

        <motion.div whileHover={{ y: -4 }} className="glass-card rounded-2xl p-6 border-l-4 border-l-cyan-500 flex items-center justify-between shadow-[0_4px_20px_rgba(34,211,238,0.1)] transition-transform">
          <div className="min-w-0 pr-4">
            <div className="flex items-start gap-3 mb-3">
              <h3 className="text-slate-300 text-xs font-bold uppercase tracking-wider">Health Score</h3>
              <div className={`flex items-center gap-1.5 px-2.5 py-1 ${riskLevel === 'Low' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : riskLevel === 'Medium' ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' : 'bg-red-500/10 border-red-500/20 text-red-400'} border rounded-md text-xs font-bold uppercase tracking-wide`}>
                <ShieldCheck className="w-3.5 h-3.5" />
                Risk: {riskLevel}
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-display font-bold text-white glow-teal">
                <AnimatedNumber end={healthScore} decimals={1} />
              </span>
              <span className="text-lg text-slate-400">/100</span>
            </div>
            <div className="mt-4 flex items-center gap-2 text-blue-400 text-sm font-bold uppercase tracking-wider">
              <div className="w-2 h-2 rounded-full bg-blue-400 shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
              {healthScore > 80 ? 'Good Condition' : healthScore > 60 ? 'Fair Condition' : 'Needs Attention'}
            </div>
          </div>
          <CircularProgress value={healthScore} color="#22D3EE" decimals={1} suffix="" />
        </motion.div>
      </div>

      {/* Row 2: capacity and feature importance */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] gap-6">
        <div className="glass-card rounded-2xl p-6 flex flex-col min-h-[420px]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="text-white font-semibold">Capacity Fade Over Time</h3>
              <p className="text-xs text-slate-500 font-mono mt-1">SoH by cycle sequence</p>
            </div>
            <select
              value={selectedBattery}
              onChange={(event) => setSelectedBattery(event.target.value)}
              className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs font-bold text-slate-200 outline-none focus:border-blue-500/50"
            >
              <option value="All" className="bg-[#0D121E]">All Batteries</option>
              {batteryLabels.map((label) => (
                <option key={label} value={label} className="bg-[#0D121E]">{label}</option>
              ))}
            </select>
          </div>
          <div className="flex-1 w-full min-h-[320px] relative">
            {isLoading ? (
              <div className="absolute inset-0 flex items-end gap-2 pb-4 px-4 overflow-hidden">
                {Array.from({ length: 15 }).map((_, i) => (
                  <div key={i} className="flex-1 bg-white/5 rounded-t-sm animate-pulse" style={{ height: `${Math.random() * 60 + 20}%`, animationDelay: `${i * 50}ms` }} />
                ))}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trajectoryChart.rows} margin={{ top: 8, right: 18, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis
                    dataKey="cycle"
                    stroke="rgba(255,255,255,0.2)"
                    tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 12 }}
                    tickMargin={10}
                  />
                  <YAxis
                    domain={[60, 105]}
                    stroke="rgba(255,255,255,0.2)"
                    tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }}
                    tickFormatter={(val) => `${val}%`}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', color: '#fff' }}
                    labelStyle={{ color: '#94A3B8', marginBottom: '4px' }}
                    labelFormatter={(label) => `Cycle ${label}`}
                    formatter={(value: number) => [`${Number(value).toFixed(2)}%`, 'SoH']}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} iconType="circle" />
                  {trajectoryChart.lines.map((line, index) => (
                    <Line
                      key={line.key}
                      name={line.label}
                      type="monotone"
                      dataKey={line.key}
                      stroke={COLORS[index % COLORS.length]}
                      strokeWidth={2.5}
                      dot={false}
                      connectNulls
                      activeDot={{ r: 5, stroke: '#0B0F19', strokeWidth: 2 }}
                      animationDuration={1500}
                      animationBegin={index * 80}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6 flex flex-col relative overflow-hidden min-h-[420px]">
          <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/10 blur-[50px] rounded-full pointer-events-none" />
          <h3 className="text-white font-semibold mb-1 relative z-10">Feature Importance</h3>
          <p className="text-xs text-slate-400 mb-6 relative z-10">Top model drivers for predicted battery health.</p>
          <div className="flex-1 w-full min-h-[320px] relative z-10">
            {isLoading ? (
              <div className="absolute inset-0 flex flex-col justify-between py-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex gap-4 items-center">
                    <div className="w-24 h-3 bg-white/5 rounded animate-pulse" />
                    <div className="flex-1 h-5 bg-white/5 rounded animate-pulse" style={{ width: `${100 - i * 15}%`, animationDelay: `${i * 100}ms` }} />
                  </div>
                ))}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={featureImportance} layout="vertical" margin={{ top: 0, right: 24, left: 0, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <BarYAxis
                    dataKey="name"
                    type="category"
                    axisLine={false}
                    tickLine={false}
                    width={132}
                    tick={{ fill: 'rgba(255,255,255,0.72)', fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.02)' }}
                    contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px' }}
                    itemStyle={{ color: '#fff' }}
                    formatter={(value: number) => [Number(value).toFixed(4), 'Importance']}
                  />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={22} animationDuration={1500}>
                    {featureImportance.map((entry, index) => (
                      <Cell key={`feature-${entry.name}`} fill={COLORS[index % COLORS.length]} opacity={0.85} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: forecast horizon accuracy */}
      <div className="glass-card rounded-2xl p-6 h-80 flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-semibold">Prediction Accuracy by Forecast Horizon</h3>
          <span className="text-xs text-slate-500 font-mono">RMSE by cycles ahead</span>
        </div>
        <div className="flex-1 w-full relative">
          {isLoading ? (
            <div className="absolute inset-0 bg-white/5 rounded animate-pulse" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={horizonChartData} margin={{ top: 8, right: 24, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="horizon" stroke="rgba(255,255,255,0.2)" tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 12 }} tickMargin={8} />
                <YAxis stroke="rgba(255,255,255,0.2)" tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', color: '#fff' }}
                  labelStyle={{ color: '#94A3B8', marginBottom: '4px' }}
                  labelFormatter={(label) => `${label} cycles`}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} iconType="circle" />
                <Line name="SoH RMSE" type="monotone" dataKey="soh_rmse" stroke="#22D3EE" strokeWidth={3} dot={{ r: 3, fill: '#22D3EE' }} activeDot={{ r: 5 }} animationDuration={1500} />
                <Line name="RUL RMSE" type="monotone" dataKey="rul_rmse" stroke="#8B5CF6" strokeWidth={3} dot={{ r: 3, fill: '#8B5CF6' }} activeDot={{ r: 5 }} animationDuration={1500} animationBegin={200} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Row 4: model performance */}
      <div className="glass-card rounded-2xl p-6 h-80 flex flex-col relative overflow-hidden">
        <div className="absolute top-0 right-0 w-36 h-36 bg-cyan-500/10 blur-[55px] rounded-full pointer-events-none" />
        <h3 className="text-white font-semibold mb-1 relative z-10">
          {modelPerformanceData[0]?.model === 'Formula Model' ? (
            `Rule-based estimation (${batteryCount} Batteries, ${totalCycles.toLocaleString()} Cycles)`
          ) : (
            `Model Performance (Trained on NASA Battery Aging Dataset — ${batteryCount} Batteries, ${totalCycles.toLocaleString()} Cycles)`
          )}
        </h3>
        <p className="text-xs text-slate-400 mb-4 relative z-10">Grouped comparison of SoH and RUL predictive strength.</p>
        <div className="flex-1 w-full relative z-10">
          {isLoading ? (
            <div className="absolute inset-0 flex items-end justify-around pb-6">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex gap-2 items-end h-full">
                  <div className="w-8 bg-blue-500/20 rounded-t-sm animate-pulse" style={{ height: `${55 + i * 8}%`, animationDelay: `${i * 100}ms` }} />
                  <div className="w-8 bg-teal-500/20 rounded-t-sm animate-pulse" style={{ height: `${50 + i * 7}%`, animationDelay: `${i * 100 + 150}ms` }} />
                </div>
              ))}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelPerformanceData} margin={{ top: 8, right: 24, left: -10, bottom: 0 }} barGap={8}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="model" stroke="rgba(255,255,255,0.2)" tick={{ fill: 'rgba(255,255,255,0.55)', fontSize: 12 }} tickMargin={8} />
                <YAxis domain={[0, 100]} stroke="rgba(255,255,255,0.2)" tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} tickFormatter={(value) => `${value}%`} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.02)' }}
                  contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px' }}
                  itemStyle={{ color: '#fff' }}
                  formatter={(value: number, name: string) => [`${value}%`, name === 'soh_r2_pct' ? 'SoH R²' : 'RUL R²']}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                <Bar name="SoH R²" dataKey="soh_r2_pct" fill="#3B82F6" radius={[4, 4, 0, 0]} barSize={34} animationDuration={1500} />
                <Bar name="RUL R²" dataKey="rul_r2_pct" fill="#22D3EE" radius={[4, 4, 0, 0]} barSize={34} animationDuration={1500} animationBegin={200} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Row 5: existing recent voltage and temperature chart */}
      <div className="glass-card rounded-2xl p-6 h-64">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-semibold text-sm">Recent Voltage & Temp Volatility</h3>
          <div className="flex gap-4">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-cyan-400" />
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Voltage (V)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-purple-400" />
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Temp (°C)</span>
            </div>
          </div>
        </div>
        <div className="w-full h-40 relative">
          {isLoading ? (
            <div className="absolute inset-0 bg-white/5 rounded animate-pulse" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={recentCyclesData} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorVoltage" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#22D3EE" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorTemp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="cycle" hide />
                <YAxis yAxisId="left" domain={[3.0, 4.2]} stroke="rgba(255,255,255,0.2)" tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" domain={[25, 35]} stroke="rgba(255,255,255,0.2)" tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px' }}
                />
                <Area yAxisId="left" type="monotone" dataKey="voltage" stroke="#22D3EE" fillOpacity={1} fill="url(#colorVoltage)" animationDuration={1500} />
                <Area yAxisId="right" type="monotone" dataKey="temperature" stroke="#8B5CF6" fillOpacity={1} fill="url(#colorTemp)" animationDuration={1500} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="flex justify-start">
        <DownloadReportButton data={data} variant="dashboard" />
      </div>
    </motion.div>
  );
}
