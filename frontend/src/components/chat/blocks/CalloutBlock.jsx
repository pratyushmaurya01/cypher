import React from 'react';
import { Info, AlertTriangle, Lightbulb, Sparkles } from 'lucide-react';

export const CalloutBlock = ({ 
  variant = 'info', 
  title = '', 
  content = '' 
}) => {
  if (!content) return null;

  const config = {
    warning: {
      icon: AlertTriangle,
      border: 'border-amber-500/40',
      bg: 'bg-amber-950/20',
      text: 'text-amber-200',
      iconColor: 'text-amber-400',
      defaultTitle: 'Warning',
    },
    tip: {
      icon: Sparkles,
      border: 'border-emerald-500/40',
      bg: 'bg-emerald-950/20',
      text: 'text-emerald-200',
      iconColor: 'text-emerald-400',
      defaultTitle: 'Pro Tip',
    },
    note: {
      icon: Lightbulb,
      border: 'border-indigo-500/40',
      bg: 'bg-indigo-950/20',
      text: 'text-indigo-200',
      iconColor: 'text-indigo-400',
      defaultTitle: 'Note',
    },
    info: {
      icon: Info,
      border: 'border-white/30',
      bg: 'bg-white/[0.04]',
      text: 'text-zinc-200',
      iconColor: 'text-zinc-100',
      defaultTitle: 'Important',
    },
  }[variant] || {
    icon: Info,
    border: 'border-white/30',
    bg: 'bg-white/[0.04]',
    text: 'text-zinc-200',
    iconColor: 'text-zinc-100',
    defaultTitle: 'Important',
  };

  const Icon = config.icon;

  return (
    <div className={`my-3 p-3.5 rounded-xl border ${config.border} ${config.bg} backdrop-blur-md shadow-[0_4px_20px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.2)] flex items-start gap-3 transition-all`}>
      <div className={`p-1 rounded-lg bg-white/[0.08] ${config.iconColor} shrink-0 mt-0.5`}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="space-y-1 flex-1 min-w-0">
        <div className="text-xs font-semibold text-white tracking-tight">
          {title || config.defaultTitle}
        </div>
        <div className={`text-xs sm:text-[13px] ${config.text} leading-relaxed`}>
          {content}
        </div>
      </div>
    </div>
  );
};
