import React, { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { AppData } from '../types';
import { generateBatteryReport } from '../utils/reportGenerator';

interface DownloadReportButtonProps {
  data: AppData | null;
  variant?: 'topbar' | 'dashboard';
}

export function DownloadReportButton({ data, variant = 'topbar' }: DownloadReportButtonProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isDashboard = variant === 'dashboard';

  const handleDownload = async () => {
    setError(null);

    if (!data) {
      setError('Upload or load battery data before downloading a report.');
      return;
    }

    setIsGenerating(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      generateBatteryReport(data);
    } catch (error) {
      setError('Could not generate report. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className={`flex flex-col ${isDashboard ? 'items-start gap-2' : 'items-end gap-1'}`}>
      <button
        type="button"
        onClick={handleDownload}
        disabled={isGenerating}
        className={`
          inline-flex items-center justify-center gap-2 rounded-lg border font-semibold transition-colors
          disabled:cursor-wait disabled:opacity-70
          ${isDashboard
            ? 'px-5 py-2.5 bg-blue-500/15 hover:bg-blue-500/25 border-blue-500/30 text-blue-100 text-sm'
            : 'px-3 py-1.5 bg-white/5 hover:bg-white/10 border-white/10 text-slate-100 text-xs'}
        `}
      >
        {isGenerating ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <FileDown className="w-4 h-4" />
        )}
        <span>{isGenerating ? 'Generating report...' : 'Download Report'}</span>
      </button>

      {error && (
        <span className={`${isDashboard ? 'text-xs' : 'text-[10px]'} text-red-300`}>
          {error}
        </span>
      )}
    </div>
  );
}
