import React, { useState, useRef } from 'react';
import { FileDown, Loader2, Mail, Check, AlertTriangle } from 'lucide-react';
import { AppData } from '../types';
import { generateBatteryReport } from '../utils/reportGenerator';

type ButtonState = 'idle' | 'loading' | 'success' | 'error';

interface DownloadReportButtonProps {
  data: AppData | null;
  variant?: 'topbar' | 'dashboard';
}

export function DownloadReportButton({ data, variant = 'topbar' }: DownloadReportButtonProps) {
  const [state, setState] = useState<ButtonState>('idle');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDashboard = variant === 'dashboard';

  const showToast = (message: string, duration = 3500) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastMessage(message);
    toastTimer.current = setTimeout(() => setToastMessage(null), duration);
  };

  const handleClick = async () => {
    if (!data) {
      showToast('Upload or load battery data first.');
      return;
    }

    setState('loading');
    const batteryName = data.analysisLabel?.replace(/^Uploaded\s*—\s*/, 'Battery Pack #') || 'Battery Pack #EV-204';

    try {
      // Generate the PDF — this triggers the browser download AND returns base64
      await new Promise((resolve) => window.setTimeout(resolve, 150));
      const pdfBase64 = generateBatteryReport(data, batteryName);

      // Fire-and-forget email send (don't block the success flow)
      fetch('/api/send-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          battery_id: batteryName,
          pdf_base64: pdfBase64,
        }),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error('Email API returned an error');
          setState('success');
          showToast('✓ Report downloaded & emailed');
        })
        .catch(() => {
          setState('error');
          showToast('Downloaded — email failed to send');
        })
        .finally(() => {
          setTimeout(() => setState('idle'), 3500);
        });

    } catch {
      setState('idle');
      showToast('Could not generate report. Please try again.');
    }
  };

  const label = (() => {
    switch (state) {
      case 'loading': return 'Sending…';
      case 'success': return 'Sent!';
      case 'error': return 'Download Report';
      default: return 'Download Report';
    }
  })();

  return (
    <div className={`relative flex flex-col ${isDashboard ? 'items-start gap-2' : 'items-end gap-1'}`}>
      <button
        type="button"
        onClick={handleClick}
        disabled={state === 'loading'}
        className={`
          inline-flex items-center justify-center gap-2 rounded-lg border font-semibold transition-all duration-200
          disabled:cursor-wait disabled:opacity-70
          ${isDashboard
            ? 'px-5 py-2.5 bg-blue-500/15 hover:bg-blue-500/25 border-blue-500/30 text-blue-100 text-sm'
            : 'px-3 py-1.5 bg-white/5 hover:bg-white/10 border-white/10 text-slate-100 text-xs'}
          ${state === 'success' ? 'border-emerald-500/40 bg-emerald-500/10' : ''}
        `}
      >
        {state === 'loading' && <Loader2 className="w-4 h-4 animate-spin" />}
        {state === 'success' && <Check className="w-4 h-4 text-emerald-400" />}
        {state === 'error' && <AlertTriangle className="w-4 h-4 text-amber-400" />}
        {state === 'idle' && (
          <>
            <FileDown className="w-4 h-4" />
            <Mail className="w-3.5 h-3.5 opacity-60" />
          </>
        )}
        <span>{label}</span>
      </button>

      {/* Toast notification */}
      {toastMessage && (
        <div
          className={`
            absolute top-full mt-2 right-0 z-50 whitespace-nowrap
            px-4 py-2 rounded-lg text-xs font-medium shadow-xl
            border backdrop-blur-md
            animate-[fadeInUp_0.2s_ease-out]
            ${state === 'error'
              ? 'bg-amber-500/10 border-amber-500/20 text-amber-300'
              : state === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
              : 'bg-slate-800/90 border-white/10 text-slate-300'}
          `}
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
