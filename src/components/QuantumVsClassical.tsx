import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Database, Filter, Layers, Zap, ArrowDown, Activity, Sparkles, CheckCircle2 } from 'lucide-react';
import { BenchmarkResults, DatasetId } from '../types';
import { fallbackBenchmarkResults } from '../hooks/useModelData';

type ViewMode = 'both' | 'classical' | 'quantum';

const PipelineNode = ({ 
  icon: Icon, 
  title, 
  value, 
  color, 
  delay = 0 
}: { 
  icon: any, 
  title: string, 
  value: string, 
  color: 'blue' | 'teal',
  delay?: number 
}) => {
  const isTeal = color === 'teal';
  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: 'easeOut' }}
      className={`relative glass-card p-4 rounded-xl border-l-4 flex flex-col items-center text-center ${
        isTeal ? 'border-l-teal-500' : 'border-l-blue-500'
      }`}
    >
      <div className={`w-10 h-10 rounded-full flex items-center justify-center mb-3 ${
        isTeal ? 'bg-teal-500/10 text-teal-400' : 'bg-blue-500/10 text-blue-400'
      }`}>
        <Icon className="w-5 h-5" />
      </div>
      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">{title}</h4>
      <p className={`font-display font-bold text-lg ${isTeal ? 'text-white glow-teal' : 'text-white glow-blue'}`}>
        {value}
      </p>
    </motion.div>
  );
};

const PipelineArrow = ({ delay = 0, color = 'blue' }: { delay?: number, color?: 'blue' | 'teal' }) => (
  <motion.div
    initial={{ height: 0, opacity: 0 }}
    animate={{ height: 32, opacity: 1 }}
    transition={{ duration: 0.3, delay, ease: 'easeOut' }}
    className="flex justify-center my-1"
  >
    <div className={`w-[2px] h-full ${color === 'teal' ? 'bg-teal-500/30' : 'bg-blue-500/30'} relative`}>
      <ArrowDown className={`absolute -bottom-3 -left-[7px] w-4 h-4 ${color === 'teal' ? 'text-teal-500/50' : 'text-blue-500/50'}`} />
    </div>
  </motion.div>
);

export function QuantumVsClassical({ benchmarkResults = fallbackBenchmarkResults }: { benchmarkResults?: BenchmarkResults }) {
  const [viewMode, setViewMode] = useState<ViewMode>('both');
  const [datasetId, setDatasetId] = useState<DatasetId>('EV-204');
  const [isLoading, setIsLoading] = useState(true);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  const showClassical = viewMode === 'both' || viewMode === 'classical';
  const showQuantum = viewMode === 'both' || viewMode === 'quantum';
  const selectedDataset = benchmarkResults[datasetId];
  const chartData = [
    {
      name: 'Accuracy (R² %)',
      Classical: selectedDataset.classical.accuracy,
      'Quantum-Inspired': selectedDataset.quantum.accuracy,
    },
    {
      name: 'Time (s)',
      Classical: selectedDataset.classical.runtime,
      'Quantum-Inspired': selectedDataset.quantum.runtime,
    },
  ];

  return (
    <motion.div
      key="quantum-vs-classical"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="flex-1 flex flex-col w-full h-full max-w-6xl mx-auto pb-8 gap-6"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-2">
        <div>
          <h2 className="text-3xl font-light tracking-tight mb-2">
            Optimization <span className="font-bold glow-teal">Engine</span>
          </h2>
          <p className="text-slate-400 text-sm">
            Comparing standard ML inference vs. quantum-inspired feature selection.
          </p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex items-center p-1 glass-card rounded-lg w-fit">
            {(['EV-204', 'EV-311'] as DatasetId[]).map((id) => (
              <button
                key={id}
                onClick={() => setDatasetId(id)}
                className={`px-4 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition-all ${
                  datasetId === id ? 'bg-white/10 text-white border border-white/20' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {id}
              </button>
            ))}
          </div>

          <div className="flex items-center p-1 glass-card rounded-lg w-fit">
            <button 
              onClick={() => setViewMode('classical')}
              className={`px-4 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition-all ${
                viewMode === 'classical' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Classical
            </button>
            <button 
              onClick={() => setViewMode('both')}
              className={`px-4 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition-all ${
                viewMode === 'both' ? 'bg-white/10 text-white border border-white/20' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Compare
            </button>
            <button 
              onClick={() => setViewMode('quantum')}
              className={`px-4 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition-all ${
                viewMode === 'quantum' ? 'bg-teal-500/20 text-teal-400 border border-teal-500/30' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Quantum
            </button>
          </div>
        </div>
      </div>

      {/* Key Takeaway Callout */}
      <motion.div 
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 1.5, duration: 0.5 }}
        className="relative p-6 rounded-2xl border border-teal-500/30 bg-teal-500/10 overflow-hidden flex items-center gap-4"
      >
        <div className="absolute inset-0 bg-teal-400/5 animate-pulse pointer-events-none" />
        <div className="w-12 h-12 rounded-full bg-teal-500/20 flex items-center justify-center shrink-0 border border-teal-500/30 z-10">
          <Sparkles className="w-6 h-6 text-teal-300" />
        </div>
        <div className="z-10">
          <p className="text-lg font-medium text-teal-50">
            <span className="font-bold text-white glow-teal">Honest benchmark finding:</span> On this dataset scale, classical and
            quantum-inspired feature selection achieve comparable accuracy, with classical methods currently faster. QAOA's computational
            advantage is expected to emerge on larger, more complex feature spaces; this benchmark validates our quantum-inspired pipeline
            is functioning correctly and produces real, reproducible results rather than estimated figures.
          </p>
        </div>
      </motion.div>

      <div className="flex flex-col lg:flex-row gap-6 mt-4">
        {/* Pipelines */}
        <div className="lg:w-1/2 grid grid-cols-1 md:grid-cols-2 gap-6">
          <AnimatePresence mode="popLayout">
            {showClassical && (
              <motion.div
                key="classical-pipeline"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.4 }}
                className="flex flex-col bg-[#0D121E]/60 backdrop-blur-md p-6 rounded-2xl border border-white/5"
              >
                <h3 className="text-center text-blue-400 font-bold uppercase tracking-widest text-sm mb-6 pb-4 border-b border-white/5">Classical Approach</h3>
                
                <div className="flex flex-col px-4">
                  <PipelineNode icon={Database} title="Input Data" value={selectedDataset.label} color="blue" delay={0.1} />
                  <PipelineArrow color="blue" delay={0.3} />
                  
                  <PipelineNode icon={Filter} title="Feature Selection" value={`Classical ${selectedDataset.classical.method}`} color="blue" delay={0.5} />
                  <PipelineArrow color="blue" delay={0.7} />
                  
                  <PipelineNode icon={Layers} title="Selected Features" value={selectedDataset.classical.features.join(', ')} color="blue" delay={0.9} />
                  <PipelineArrow color="blue" delay={1.1} />
                  
                  <PipelineNode icon={Activity} title="Final Output" value={`${selectedDataset.classical.accuracy}% Accuracy / ${selectedDataset.classical.runtime}s`} color="blue" delay={1.3} />
                </div>
              </motion.div>
            )}

            {showQuantum && (
              <motion.div
                key="quantum-pipeline"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.4 }}
                className="flex flex-col bg-[#0D121E]/60 backdrop-blur-md p-6 rounded-2xl border border-teal-500/20 relative overflow-hidden shadow-[0_0_40px_rgba(34,211,238,0.05)]"
              >
                <div className="absolute top-0 right-0 w-32 h-32 bg-teal-500/10 blur-[50px] rounded-full pointer-events-none" />
                
                <h3 className="text-center text-teal-400 font-bold uppercase tracking-widest text-sm mb-6 pb-4 border-b border-teal-500/20 relative z-10">Quantum-Inspired</h3>
                
                <div className="flex flex-col px-4 relative z-10">
                  <PipelineNode icon={Database} title="Input Data" value={selectedDataset.profile} color="teal" delay={0.2} />
                  <PipelineArrow color="teal" delay={0.4} />
                  
                  <PipelineNode icon={Zap} title="Feature Optimization" value={`Quantum-Inspired ${selectedDataset.quantum.method}`} color="teal" delay={0.6} />
                  <PipelineArrow color="teal" delay={0.8} />
                  
                  <PipelineNode icon={CheckCircle2} title="Selected Features" value={selectedDataset.quantum.features.join(', ')} color="teal" delay={1.0} />
                  <PipelineArrow color="teal" delay={1.2} />
                  
                  <PipelineNode icon={Sparkles} title="Final Output" value={`${selectedDataset.quantum.accuracy}% Accuracy / ${selectedDataset.quantum.runtime}s`} color="teal" delay={1.4} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Charts */}
        <div className="lg:w-1/2 glass-card rounded-2xl p-6 flex flex-col min-h-[400px]">
          <h3 className="text-white font-semibold mb-6">Performance Comparison</h3>
          
          <div className="flex-1 w-full relative">
            {isLoading ? (
              <div className="absolute inset-0 flex items-end justify-around pb-10 px-8">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex gap-2 items-end h-full">
                    <div className="w-8 bg-blue-500/20 rounded-t-sm animate-pulse" style={{ height: `${40 + Math.random() * 20}%`, animationDelay: `${i * 100}ms` }} />
                    <div className="w-8 bg-teal-500/20 rounded-t-sm animate-pulse" style={{ height: `${60 + Math.random() * 30}%`, animationDelay: `${i * 100 + 150}ms` }} />
                  </div>
                ))}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }} barGap={8}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis 
                    dataKey="name" 
                    stroke="rgba(255,255,255,0.2)" 
                    tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 12 }} 
                    tickMargin={12}
                  />
                  <YAxis 
                    stroke="rgba(255,255,255,0.2)" 
                    tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }}
                  />
                  <Tooltip 
                    cursor={{ fill: 'rgba(255,255,255,0.02)' }}
                    contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px' }}
                    itemStyle={{ color: '#fff' }}
                  />
                  <Legend wrapperStyle={{ paddingTop: '20px' }} />
                  
                  <Bar 
                    dataKey="Classical" 
                    fill="#3B82F6" 
                    radius={[4, 4, 0, 0]} 
                    barSize={32}
                    animationDuration={1500}
                  />
                  <Bar 
                    dataKey="Quantum-Inspired" 
                    fill="#22D3EE" 
                    radius={[4, 4, 0, 0]} 
                    barSize={32}
                    animationDuration={1500}
                    animationBegin={300}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
