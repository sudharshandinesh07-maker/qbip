import React from 'react';
import { motion } from 'motion/react';

interface ViewPlaceholderProps {
  key?: string | number;
  title: string;
  description: string;
  icon: React.ReactNode;
}

export function ViewPlaceholder({ title, description, icon }: ViewPlaceholderProps) {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="flex-1 flex flex-col items-center justify-center p-8 text-center"
    >
      <div className="w-20 h-20 mb-6 rounded-2xl glass-panel flex items-center justify-center text-qbip-blue-light/50 border-qbip-blue/20 shadow-[0_0_30px_rgba(59,130,246,0.1)]">
        {icon}
      </div>
      <h1 className="font-display text-3xl font-bold text-white mb-3 tracking-tight">
        {title}
      </h1>
      <p className="text-gray-400 max-w-md text-sm md:text-base leading-relaxed">
        {description}
      </p>
    </motion.div>
  );
}
