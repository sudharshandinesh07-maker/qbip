import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ZapOff, BatteryMedium, Thermometer, Wrench, AlertTriangle, ArrowRight, Loader2, Database } from 'lucide-react';
import { AppData } from '../types';

export interface Recommendation {
  id: string;
  icon: React.ElementType;
  title: string;
  shortExplanation: string;
  impact: string;
  priority: 'High' | 'Medium' | 'Low';
}

export const recommendations: Recommendation[] = [
  {
    id: 'rec-1',
    icon: ZapOff,
    title: 'Avoid Fast Charging',
    shortExplanation: 'Fast charging frequency is the #1 contributor to capacity fade for this battery.',
    impact: '+14% Life Gain',
    priority: 'High'
  },
  {
    id: 'rec-2',
    icon: BatteryMedium,
    title: 'Charge Only Between 20%–80%',
    shortExplanation: 'Reduces electrochemical stress on cells during deep charge cycles.',
    impact: '+8% Life Gain',
    priority: 'Medium'
  },
  {
    id: 'rec-3',
    icon: Thermometer,
    title: 'Reduce Average Operating Temperature',
    shortExplanation: 'Current average temperature is elevated; cooling extends SoH stability.',
    impact: '-5°C achievable',
    priority: 'Medium'
  },
  {
    id: 'rec-4',
    icon: Wrench,
    title: 'Plan for Replacement Around Cycle 420',
    shortExplanation: 'Based on current RUL trend, proactive scheduling minimizes fleet downtime.',
    impact: 'Battery Replacement',
    priority: 'Low'
  }
];

const priorityColors = {
  High: 'text-red-400 bg-red-400/10 border-red-400/20',
  Medium: 'text-amber-400 bg-amber-400/10 border-amber-400/20',
  Low: 'text-teal-400 bg-teal-400/10 border-teal-400/20'
};

const iconColors = {
  High: 'text-red-400',
  Medium: 'text-amber-400',
  Low: 'text-teal-400'
};

function RecommendationCard({ rec, index, data }: { rec: Recommendation; index: number, key?: string | number, data: AppData }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleExpand = async () => {
    setIsExpanded(!isExpanded);
    
    if (!isExpanded && !explanation) {
      setIsLoading(true);
      try {
        const response = await fetch('/api/recommendation-explanation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recommendation: rec.title,
            impact: rec.impact,
            context: {
              soh: data.soh,
              rul: data.rul,
              healthScore: data.healthScore,
              topFactor: data.topFactor
            }
          })
        });
        
        if (!response.ok) throw new Error('Failed to fetch explanation');
        
        const responseData = await response.json();
        setExplanation(responseData.explanation);
      } catch (error) {
        setExplanation("This recommendation targets the specific degradation patterns observed in this battery pack. Adhering to this guidance directly mitigates the primary factors driving capacity fade and extends operational lifespan.");
      } finally {
        setIsLoading(false);
      }
    }
  };

  const Icon = rec.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.1, ease: 'easeOut' }}
    >
      <motion.div
        whileHover={{ y: -4, scale: 1.01 }}
        transition={{ type: "spring", stiffness: 400, damping: 25 }}
        className="glass-card rounded-2xl overflow-hidden cursor-pointer shadow-[0_4px_20px_rgba(0,0,0,0.2)] hover:shadow-[0_8px_30px_rgba(59,130,246,0.15)] transition-shadow duration-300"
        onClick={handleExpand}
      >
        <div className="p-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${priorityColors[rec.priority].replace('text', 'bg').replace('/10', '/5')}`}>
                <Icon className={`w-6 h-6 ${iconColors[rec.priority]}`} />
              </div>
              
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h3 className="text-xl font-bold text-white group-hover:glow-blue transition-all">
                    {rec.title}
                  </h3>
                  <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider border ${priorityColors[rec.priority]}`}>
                    {rec.priority}
                  </span>
                </div>
                <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
                  {rec.shortExplanation}
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center justify-start md:justify-end">
              <div className="relative group/chip">
                <div className="absolute inset-0 bg-blue-500/20 blur-md rounded-full animate-pulse pointer-events-none" />
                <div className="relative bg-white/[0.03] border border-blue-500/30 px-4 py-2 rounded-full flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-blue-400 shadow-[0_0_8px_#3B82F6]" />
                  <span className="text-sm font-bold text-blue-300 whitespace-nowrap">
                    {rec.impact}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <AnimatePresence>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
              className="border-t border-white/5 bg-black/20 overflow-hidden"
            >
              <div className="p-6 pl-22">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 text-blue-400">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Why this matters</h4>
                    {isLoading ? (
                      <div className="space-y-2 max-w-2xl">
                        <div className="h-4 bg-white/5 rounded w-full animate-pulse" />
                        <div className="h-4 bg-white/5 rounded w-5/6 animate-pulse" />
                        <div className="h-4 bg-white/5 rounded w-4/6 animate-pulse" />
                      </div>
                    ) : (
                      <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
                        {explanation}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

export function Recommendations({ data }: { data: AppData | null }) {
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
          Upload battery telemetry data or use the sample dataset to generate insights, run quantum simulations, and view your recommendations.
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div
      key="recommendations"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="flex-1 flex flex-col w-full h-full max-w-5xl mx-auto pb-8"
    >
      <div className="mb-8">
        <h2 className="text-3xl font-light tracking-tight mb-2">
          Actionable <span className="font-bold glow-blue">Insights</span>
        </h2>
        <p className="text-slate-400 text-sm">
          AI-generated strategies to extend battery life and optimize fleet operations.
        </p>
      </div>

      <div className="flex flex-col gap-5">
        {recommendations.map((rec, index) => (
          <RecommendationCard key={rec.id} rec={rec} index={index} data={data} />
        ))}
      </div>
    </motion.div>
  );
}
