import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Atom, CheckCircle2, Loader2 } from 'lucide-react';
import { NavItem, AppData, UploadResult } from './types';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { Background } from './components/Background';
import { UploadData } from './components/UploadData';
import { useModelData } from './hooks/useModelData';
import { analyzeUploadedCsv } from './utils/analyzeCsv';

import { Dashboard } from './components/Dashboard';
import { Recommendations } from './components/Recommendations';
import { DigitalTwin } from './components/DigitalTwin';
import { QuantumVsClassical } from './components/QuantumVsClassical';

function SplashScreen() {
  return (
    <motion.div 
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6, ease: 'easeInOut' }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-qbip-bg"
    >
      <motion.div
        animate={{ scale: [1, 1.05, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
        className="relative"
      >
        <div className="absolute inset-0 bg-blue-500/20 blur-[50px] rounded-full pointer-events-none" />
        <div className="w-24 h-24 bg-gradient-to-br from-blue-500 via-purple-500 to-cyan-400 rounded-2xl flex items-center justify-center shadow-[0_0_40px_rgba(59,130,246,0.3)] relative z-10 border border-white/20">
          <Atom className="w-12 h-12 text-white" />
        </div>
      </motion.div>
      <motion.h1 
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.5, ease: 'easeOut' }}
        className="mt-8 text-3xl font-display font-bold tracking-[0.2em] text-white glow-blue"
      >
        QBIP
      </motion.h1>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.5 }}
        className="mt-3 text-sm text-cyan-400 font-mono uppercase tracking-widest"
      >
        Initializing Quantum Core...
      </motion.p>
    </motion.div>
  );
}

function DataLoadingSpinner() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex-1 flex items-center justify-center"
    >
      <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
    </motion.div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavItem>('Dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isAppLoaded, setIsAppLoaded] = useState(false);
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null);
  const { modelData, isLoading: isModelDataLoading } = useModelData();
  const currentData = uploadResult?.appData ?? modelData.dashboard;

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsAppLoaded(true);
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const renderContent = () => {
    if (isModelDataLoading) {
      return <DataLoadingSpinner />;
    }

    switch (activeTab) {
      case 'Dashboard':
        return (
          <Dashboard
            data={currentData}
            classicalPrediction={uploadResult?.classical_prediction}
            quantumPrediction={uploadResult?.quantum_prediction}
            modelUsed={uploadResult?.model_used}
            quantumSpecs={uploadResult?.quantum_specs}
          />
        );
      case 'Upload Data':
        return (
          <UploadData 
            onComplete={(result) => {
              setUploadResult(result);
              setActiveTab('Dashboard');
              showToast(`Analysis complete for ${result.filename ?? 'uploaded data'}.`);
            }} 
          />
        );
      case 'Recommendations':
        return <Recommendations data={currentData} />;
      case 'Digital Twin':
        return <DigitalTwin data={currentData} />;
      case 'Quantum vs Classical':
        return <QuantumVsClassical benchmarkResults={modelData.benchmarkResults} />;
      default:
        return null;
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-qbip-bg text-gray-100 font-sans selection:bg-qbip-blue/30">
      <AnimatePresence>
        {!isAppLoaded && <SplashScreen />}
      </AnimatePresence>
      <Background />
      
      <Sidebar 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        isOpen={isSidebarOpen} 
        setIsOpen={setIsSidebarOpen} 
        quantumStatus={uploadResult ? (uploadResult.quantum_prediction !== null ? 'operational' : 'unavailable') : 'ready'}
      />

      <div className="flex-1 flex flex-col relative z-10 overflow-hidden">
        <Topbar onMenuClick={() => setIsSidebarOpen(true)} data={isModelDataLoading ? null : currentData} />
        
        <main className="flex-1 overflow-y-auto p-4 lg:p-8 flex flex-col relative">
          <AnimatePresence mode="wait">
            {isAppLoaded && renderContent()}
          </AnimatePresence>
        </main>

        <AnimatePresence>
          {toastMessage && (
            <motion.div 
              initial={{ opacity: 0, y: 50, x: '-50%' }}
              animate={{ opacity: 1, y: 0, x: '-50%' }}
              exit={{ opacity: 0, y: 20, x: '-50%' }}
              className="absolute bottom-8 left-1/2 z-50 flex items-center gap-3 px-6 py-4 glass-card rounded-2xl border-l-4 border-l-emerald-500 bg-[#0D121E]/90 shadow-2xl"
            >
              <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              </div>
              <span className="text-sm font-medium text-white">{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
