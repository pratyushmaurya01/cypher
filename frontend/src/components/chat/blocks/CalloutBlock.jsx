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
      border: 'border-[color-mix(in_srgb,var(--warning)_35%,transparent)]',
      bg: 'bg-[color-mix(in_srgb,var(--warning)_14%,transparent)]',
      text: 'text-[var(--warning)]',
      iconColor: 'text-[var(--warning)]',
      defaultTitle: 'Warning',
    },
    tip: {
      icon: Sparkles,
      border: 'border-[color-mix(in_srgb,var(--success)_35%,transparent)]',
      bg: 'bg-[color-mix(in_srgb,var(--success)_14%,transparent)]',
      text: 'text-[var(--success)]',
      iconColor: 'text-[var(--success)]',
      defaultTitle: 'Pro Tip',
    },
    note: {
      icon: Lightbulb,
      border: 'border-[color-mix(in_srgb,var(--info)_35%,transparent)]',
      bg: 'bg-[color-mix(in_srgb,var(--info)_14%,transparent)]',
      text: 'text-[var(--text)]',
      iconColor: 'text-[var(--info)]',
      defaultTitle: 'Note',
    },
    info: {
      icon: Info,
      border: 'border-[var(--border-strong)]',
      bg: 'bg-[var(--glass-inset)]',
      text: 'text-[var(--text)]',
      iconColor: 'text-[var(--text)]',
      defaultTitle: 'Important',
    },
  }[variant] || {
    icon: Info,
    border: 'border-[var(--border-strong)]',
    bg: 'bg-[var(--glass-inset)]',
    text: 'text-[var(--text)]',
    iconColor: 'text-[var(--text)]',
    defaultTitle: 'Important',
  };

  const Icon = config.icon;

  return (
    <div className={`my-3 p-3.5 rounded-xl border ${config.border} ${config.bg} backdrop-blur-md  flex items-start gap-3 transition-all`}>
      <div className={`p-1 rounded-lg bg-[var(--glass-inset)] ${config.iconColor} shrink-0 mt-0.5`}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="space-y-1 flex-1 min-w-0">
        <div className="text-xs font-semibold text-[var(--text)] tracking-tight">
          {title || config.defaultTitle}
        </div>
        <div className={`text-xs sm:text-[13px] ${config.text} leading-relaxed`}>
          {content}
        </div>
      </div>
    </div>
  );
};
