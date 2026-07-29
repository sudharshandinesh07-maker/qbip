import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, animate } from 'motion/react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { RotateCcw, Activity, Zap, Thermometer, BatteryMedium, Clock, ArrowUpRight, ArrowDownRight, Database } from 'lucide-react';
import { AppData } from '../types';

const BASELINE = {
  fastCharging: true,
  temp: 32,
  dod: 90,
  freq: 3 // High
};

function AnimatedNumber({ value, suffix = '', decimals = 0 }: { value: number; suffix?: string; decimals?: number }) {
  const nodeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = nodeRef.current;
    if (node) {
      const startValue = parseFloat(node.textContent?.replace(suffix, '') || '0');
      const controls = animate(startValue, value, {
        duration: 0.4,
        ease: 'easeOut',
        onUpdate(v) {
          node.textContent = `${v.toFixed(decimals)}${suffix}`;
        }
      });
      return () => controls.stop();
    }
  }, [value, decimals, suffix]);

  return <span ref={nodeRef}>{value.toFixed(decimals)}{suffix}</span>;
}

function DiffBadge({ value, suffix = '', isInteger = false }: { value: number; suffix?: string; isInteger?: boolean }) {
  if (Math.abs(value) < 0.1) return null;
  const isPositive = value > 0;

  return (
    <div className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-md border pb-1.5 ${
      isPositive ? 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20' : 'text-red-400 bg-red-400/10 border-red-400/20'
    }`}>
      {isPositive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
      {Math.abs(value).toFixed(isInteger ? 0 : 1)}{suffix}
    </div>
  );
}

export function DigitalTwin({ data }: { data: AppData | null }) {
  const [fastCharging, setFastCharging] = useState(BASELINE.fastCharging);
  const [temp, setTemp] = useState(BASELINE.temp);
  const [dod, setDod] = useState(BASELINE.dod);
  const [freq, setFreq] = useState(BASELINE.freq);

  const [highlightKey, setHighlightKey] = useState(0);
  const prevValues = useRef({ fastCharging, temp, dod, freq });

  useEffect(() => {
    if (
      prevValues.current.fastCharging !== fastCharging ||
      prevValues.current.temp !== temp ||
      prevValues.current.dod !== dod ||
      prevValues.current.freq !== freq
    ) {
      setHighlightKey(k => k + 1);
      prevValues.current = { fastCharging, temp, dod, freq };
    }
  }, [fastCharging, temp, dod, freq]);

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
          Upload battery telemetry data or use the sample dataset to generate insights, run quantum simulations, and use the Digital Twin simulator.
        </p>
      </motion.div>
    );
  }

  const BASELINE_SOH = data.soh;
  const BASELINE_RUL = data.rul;

  const { soh, rul } = useMemo(() => {
    let deltaSoH = 0;
    let deltaRUL = 0;

    if (!fastCharging) { deltaSoH += 2.1; deltaRUL += 45; }
    deltaSoH += (BASELINE.temp - temp) * 0.15;
    deltaRUL += (BASELINE.temp - temp) * 4.2;
    deltaSoH += (BASELINE.dod - dod) * 0.08;
    deltaRUL += (BASELINE.dod - dod) * 1.8;
    deltaSoH += (BASELINE.freq - freq) * 1.2;
    deltaRUL += (BASELINE.freq - freq) * 18;

    return {
      soh: Math.min(100, Math.max(0, BASELINE_SOH + deltaSoH)),
      rul: Math.max(0, BASELINE_RUL + deltaRUL)
    };
  }, [fastCharging, temp, dod, freq]);

  const handleReset = () => {
    setFastCharging(BASELINE.fastCharging);
    setTemp(BASELINE.temp);
    setDod(BASELINE.dod);
    setFreq(BASELINE.freq);
  };

  const chartData = useMemo(() => {
    const data = [];
    const maxCycles = Math.max(BASELINE_RUL, rul) + 50;
    for (let i = 0; i <= maxCycles; i += 20) {
      const baselineY = i <= BASELINE_RUL ? BASELINE_SOH - ((BASELINE_SOH - 70) * (i / BASELINE_RUL)) : null;
      const scenarioY = i <= rul ? soh - ((soh - 70) * (i / rul)) : null;

      data.push({
        cycle: i,
        baseline: baselineY ? Number(baselineY.toFixed(1)) : null,
        scenario: scenarioY ? Number(scenarioY.toFixed(1)) : null
      });
    }
    return data;
  }, [soh, rul]);

  const diffSoH = soh - BASELINE_SOH;
  const diffRUL = rul - BASELINE_RUL;

  const summary = useMemo(() => {
    if (Math.abs(diffSoH) < 0.1 && Math.abs(diffRUL) < 1) return "Current settings match the baseline scenario.";
    const actions = [];
    if (!fastCharging) actions.push("disabling fast charging");
    if (temp < BASELINE.temp) actions.push(`lowering temperature by ${BASELINE.temp - temp}°C`);
    if (temp > BASELINE.temp) actions.push(`increasing temperature by ${temp - BASELINE.temp}°C`);
    if (dod < BASELINE.dod) actions.push("reducing depth of discharge");
    if (dod > BASELINE.dod) actions.push("increasing depth of discharge");
    if (freq < BASELINE.freq) actions.push("charging less frequently");
    if (freq > BASELINE.freq) actions.push("charging more frequently");

    let actionText = actions.length > 0 ? actions.slice(0, 2).join(" and ") : "These changes";
    actionText = actionText.charAt(0).toUpperCase() + actionText.slice(1);

    const lifeChange = diffRUL >= 0 ? "extend" : "reduce";
    const lifePct = Math.round(Math.abs(diffRUL / BASELINE_RUL) * 100);
    const sohChange = diffSoH >= 0 ? "improve" : "decrease";
    const sohVal = Math.abs(diffSoH).toFixed(1);

    return `${actionText} could ${lifeChange} battery life by approximately ${lifePct}% and ${sohChange} SoH by ${sohVal}%.`;
  }, [fastCharging, temp, dod, freq, diffSoH, diffRUL]);

  return (
    <motion.div
      key="digital-twin"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="flex-1 flex flex-col w-full h-full max-w-7xl mx-auto pb-8 gap-6"
    >
      <div className="mb-2">
        <h2 className="text-3xl font-light tracking-tight mb-2">
          Digital <span className="font-bold glow-blue">Twin</span> Simulator
        </h2>
        <p className="text-slate-400 text-sm">
          Adjust operational parameters in real-time to predict long-term electrochemical outcomes.
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 h-full">
        {/* Controls panel */}
        <div className="lg:w-1/3 flex flex-col gap-6">
          <div className="glass-card rounded-2xl p-6 flex flex-col gap-6 h-full border-t-4 border-t-purple-500 relative overflow-hidden">
            <div className="absolute inset-0 bg-purple-500/5 pointer-events-none" />
            <div className="flex items-center justify-between mb-2 relative z-10">
              <h3 className="font-semibold text-white">Simulation Controls</h3>
              <button onClick={handleReset} className="text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 transition-colors border border-white/5">
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>

            <div className="flex flex-col gap-8 relative z-10">
              {/* Fast Charging Toggle */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-slate-200">Fast Charging</div>
                    <div className="text-[10px] text-slate-500 uppercase tracking-wide">Level 3 DCFC</div>
                  </div>
                </div>
                <button
                  onClick={() => setFastCharging(!fastCharging)}
                  className={`w-12 h-6 rounded-full p-1 transition-colors relative ${fastCharging ? 'bg-blue-500' : 'bg-white/10 border border-white/10'}`}
                >
                  <div className={`w-4 h-4 rounded-full bg-white transition-transform ${fastCharging ? 'translate-x-6' : 'translate-x-0'}`} />
                </button>
              </div>

              {/* Temperature Slider */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-red-500/10 text-red-400 flex items-center justify-center">
                      <Thermometer className="w-4 h-4" />
                    </div>
                    <div className="text-sm font-medium text-slate-200">Avg. Operating Temp</div>
                  </div>
                  <span className="text-sm font-mono font-bold text-white">{temp}°C</span>
                </div>
                <input type="range" min="15" max="50" step="1" value={temp} onChange={e => setTemp(Number(e.target.value))} className="w-full h-1 bg-white/10 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-red-400 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:shadow-[0_0_10px_rgba(248,113,113,0.8)]" />
                <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                  <span>15°C</span><span>50°C</span>
                </div>
              </div>

              {/* DoD Slider */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-teal-500/10 text-teal-400 flex items-center justify-center">
                      <BatteryMedium className="w-4 h-4" />
                    </div>
                    <div className="text-sm font-medium text-slate-200">Depth of Discharge</div>
                  </div>
                  <span className="text-sm font-mono font-bold text-white">{dod}%</span>
                </div>
                <input type="range" min="20" max="100" step="5" value={dod} onChange={e => setDod(Number(e.target.value))} className="w-full h-1 bg-white/10 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-teal-400 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:shadow-[0_0_10px_rgba(45,212,191,0.8)]" />
                <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                  <span>20%</span><span>100%</span>
                </div>
              </div>

              {/* Charging Frequency Slider */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="text-sm font-medium text-slate-200">Charging Frequency</div>
                  </div>
                  <span className="text-sm font-mono font-bold text-white">{freq === 1 ? 'Low' : freq === 2 ? 'Medium' : 'High'}</span>
                </div>
                <input type="range" min="1" max="3" step="1" value={freq} onChange={e => setFreq(Number(e.target.value))} className="w-full h-1 bg-white/10 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-purple-400 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:shadow-[0_0_10px_rgba(192,132,252,0.8)]" />
                <div className="flex justify-between text-[10px] text-slate-500 uppercase tracking-widest">
                  <span>Low</span><span>Med</span><span>High</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Results panel */}
        <div className="lg:w-2/3 flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-6">
            <motion.div
              key={`soh-${highlightKey}`}
              initial={{ backgroundColor: 'rgba(59, 130, 246, 0.15)' }}
              animate={{ backgroundColor: 'rgba(255, 255, 255, 0.03)' }}
              transition={{ duration: 0.8 }}
              className="glass-card rounded-2xl p-6 border-l-4 border-l-blue-500 flex flex-col justify-between relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/10 blur-[30px] rounded-full pointer-events-none" />
              <h3 className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-2 relative z-10">Predicted SoH</h3>
              <div className="flex items-end gap-3 mt-4 relative z-10">
                <span className="text-4xl md:text-5xl font-display font-bold text-white glow-blue">
                  <AnimatedNumber value={soh} decimals={1} suffix="%" />
                </span>
                <DiffBadge value={diffSoH} suffix="%" />
              </div>
            </motion.div>

            <motion.div
              key={`rul-${highlightKey}`}
              initial={{ backgroundColor: 'rgba(34, 211, 238, 0.15)' }}
              animate={{ backgroundColor: 'rgba(255, 255, 255, 0.03)' }}
              transition={{ duration: 0.8 }}
              className="glass-card rounded-2xl p-6 border-l-4 border-l-cyan-500 flex flex-col justify-between relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/10 blur-[30px] rounded-full pointer-events-none" />
              <h3 className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-2 relative z-10">Predicted RUL</h3>
              <div className="flex items-end gap-3 mt-4 relative z-10">
                <span className="text-4xl md:text-5xl font-display font-bold text-white glow-teal">
                  <AnimatedNumber value={rul} decimals={0} />
                </span>
                <DiffBadge value={diffRUL} isInteger />
              </div>
              <span className="text-sm text-slate-400 mt-1 relative z-10">cycles</span>
            </motion.div>
          </div>

          <div className="flex-1 glass-card rounded-2xl p-6 min-h-[300px] flex flex-col">
            <h3 className="text-white font-semibold mb-4">Projected Capacity Fade</h3>
            <div className="flex-1 w-full min-h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis
                    dataKey="cycle"
                    stroke="rgba(255,255,255,0.2)"
                    tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }}
                    tickMargin={10}
                  />
                  <YAxis
                    domain={[70, 100]}
                    stroke="rgba(255,255,255,0.2)"
                    tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }}
                    tickFormatter={(val) => `${val}%`}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', color: '#fff' }}
                    labelStyle={{ color: '#94A3B8', marginBottom: '4px' }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                  <Line
                    name="Baseline"
                    type="monotone"
                    dataKey="baseline"
                    stroke="rgba(255,255,255,0.2)"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={false}
                    activeDot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    name="Current Scenario"
                    type="monotone"
                    dataKey="scenario"
                    stroke="#22D3EE"
                    strokeWidth={3}
                    dot={false}
                    activeDot={{ r: 6, fill: '#60A5FA', stroke: '#0B0F19', strokeWidth: 2 }}
                    animationDuration={600}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <motion.div
            key={`summary-${highlightKey}`}
            initial={{ opacity: 0.5, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-2xl p-4 border border-white/5 bg-blue-500/5 text-sm text-slate-300 flex items-start gap-3"
          >
            <Activity className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{summary}</p>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
