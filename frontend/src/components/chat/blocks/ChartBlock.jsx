import React from 'react';
import { BarChart3, PieChart as PieIcon } from 'lucide-react';

export const ChartBlock = ({ 
  chart_type = 'bar', 
  title = '', 
  data = [] 
}) => {
  if (!data || data.length === 0) return null;

  const maxValue = Math.max(...data.map(d => d.value || 0), 1);
  const totalValue = data.reduce((acc, d) => acc + (d.value || 0), 0);

  return (
    <div className="my-3 rounded-xl overflow-hidden glass p-4 transition-all">
      {/* Title */}
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-2">
          {chart_type === 'pie' ? (
            <PieIcon className="w-4 h-4 text-[var(--text-2)]" />
          ) : (
            <BarChart3 className="w-4 h-4 text-[var(--text-2)]" />
          )}
          <span className="text-xs font-semibold text-[var(--text)] tracking-tight">
            {title || 'Metrics & Distribution'}
          </span>
        </div>
        <span className="text-[10px] font-mono text-[var(--text-3)] bg-[var(--glass-inset)] px-1.5 py-0.5 rounded border border-[var(--border)]">
          Total: {totalValue}
        </span>
      </div>

      {/* Bar Chart Representation */}
      <div className="space-y-2.5 pt-1">
        {data.map((item, idx) => {
          const percentage = totalValue > 0 ? Math.round((item.value / totalValue) * 100) : 0;
          const barWidthPercent = Math.max(Math.round((item.value / maxValue) * 100), 4);

          return (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--text-2)]">
                <span className="font-medium truncate">{item.label}</span>
                <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--text-3)]">
                  <span>{item.value}</span>
                  <span className="text-[var(--text-4)]">({percentage}%)</span>
                </div>
              </div>

              {/* Progress bar with silver gradient */}
              <div className="h-2 w-full rounded-full bg-[var(--glass-inset)] overflow-hidden p-0.5 border border-[var(--border)]">
                <div 
                  className="h-full rounded-full metal-fill transition-all duration-500"
                  style={{ width: `${barWidthPercent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
