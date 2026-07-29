import React from 'react';
import { Menu } from 'lucide-react';
import { AppData } from '../types';
import { DownloadReportButton } from './DownloadReportButton';

interface TopbarProps {
  onMenuClick: () => void;
  data: AppData | null;
}

export function Topbar({ onMenuClick, data }: TopbarProps) {
  const analysisLabel = data?.analysisLabel ?? 'Battery Pack #EV-204';

  return (
    <header className="h-16 border-b border-white/5 flex items-center justify-between px-4 lg:px-8 bg-[#0D121E]/40 backdrop-blur-md z-30 relative sticky top-0">
      <div className="flex items-center gap-4">
        <button 
          onClick={onMenuClick}
          className="lg:hidden text-gray-400 hover:text-white transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
        
        <div className="flex items-center gap-3">
          <span className="text-slate-400 text-sm font-medium hidden sm:inline">Active Analysis:</span>
          <h2 className="text-blue-400 font-semibold text-sm sm:text-base">{analysisLabel}</h2>
          <div className="hidden md:block">
            <DownloadReportButton data={data} />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-6">
        <div className="md:hidden">
          <DownloadReportButton data={data} />
        </div>

        <div className="flex items-center gap-2 px-3 py-1 bg-cyan-500/10 border border-cyan-500/20 rounded-full">
          <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse"></div>
          <span className="text-[10px] text-cyan-400 font-bold uppercase tracking-widest">Demo Mode</span>
        </div>
        
        <div className="hidden sm:flex w-8 h-8 rounded-full bg-slate-800 border border-white/10 items-center justify-center text-xs font-bold text-white">
          JD
        </div>
      </div>
    </header>
  );
}
