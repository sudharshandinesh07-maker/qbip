import React from 'react';
import { 
  LayoutDashboard, 
  UploadCloud, 
  Lightbulb, 
  Cpu, 
  Atom,
  Menu
} from 'lucide-react';
import { NavItem } from '../types';

interface SidebarProps {
  activeTab: NavItem;
  setActiveTab: (tab: NavItem) => void;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  quantumStatus: 'ready' | 'operational' | 'unavailable';
}

const NAV_ITEMS: { id: NavItem; icon: React.ElementType; label: string }[] = [
  { id: 'Dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { id: 'Upload Data', icon: UploadCloud, label: 'Upload Data' },
  { id: 'Recommendations', icon: Lightbulb, label: 'Recommendations' },
  { id: 'Digital Twin', icon: Cpu, label: 'Digital Twin' },
  { id: 'Quantum vs Classical', icon: Atom, label: 'Quantum vs Classical' },
];

export function Sidebar({ activeTab, setActiveTab, isOpen, setIsOpen, quantumStatus }: SidebarProps) {
  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-50
        w-64 bg-[#0D121E]/80 backdrop-blur-md border-r border-white/5
        transform transition-transform duration-300 ease-in-out
        ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        flex flex-col
      `}>
        {/* Header */}
        <div className="p-8 flex items-center gap-3 border-b border-transparent">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-500 via-purple-500 to-cyan-400 rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Atom className="w-6 h-6 text-white" />
          </div>
          <span className="font-display font-bold text-xl tracking-tighter text-white glow-blue">QBIP</span>
          <button 
            onClick={() => setIsOpen(false)}
            className="lg:hidden ml-auto text-gray-400 hover:text-white"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-4 space-y-2 mt-4">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setIsOpen(false);
                }}
                className={`
                  w-full flex items-center gap-3 px-4 py-3 rounded-lg
                  transition-all duration-200 group relative
                  ${isActive 
                    ? 'active-nav text-blue-400' 
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'}
                `}
              >
                <Icon className={`w-5 h-5 transition-colors ${isActive ? 'text-blue-400' : 'text-slate-400 group-hover:text-slate-300'}`} />
                <span className="font-medium text-sm">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Footer info (optional) */}
        <div className="p-6 mt-auto">
          <div className="glass-card p-4 rounded-xl">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">System Status</span>
              <div className={`w-2 h-2 rounded-full ${
                quantumStatus === 'unavailable'
                  ? 'bg-red-500 shadow-[0_0_8px_#ef4444]'
                  : 'bg-emerald-500 shadow-[0_0_8px_#10b981]'
              }`}></div>
            </div>
            <p className="text-xs text-slate-300">
              {quantumStatus === 'unavailable' 
                ? 'Quantum Lattice: Unavailable' 
                : quantumStatus === 'ready' 
                ? 'Quantum Lattice: Ready' 
                : 'Quantum Lattice: Operational'}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
