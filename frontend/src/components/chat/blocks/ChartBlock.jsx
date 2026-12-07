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
    <div className="my-3 rounded-xl overflow-hidden border border-white/20 bg-black/35 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.6),inset_0_1px_0_0_rgba(255,255,255,0.25)] p-4 transition-all">
      {/* Title */}
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/[0.1]">
        <div className="flex items-center gap-2">
          {chart_type === 'pie' ? (
            <PieIcon className="w-4 h-4 text-zinc-300" />
          ) : (
            <BarChart3 className="w-4 h-4 text-zinc-300" />
          )}
          <span className="text-xs font-semibold text-white tracking-tight">
            {title || 'Metrics & Distribution'}
          </span>
        </div>
        <span className="text-[10px] font-mono text-zinc-400 bg-white/[0.06] px-1.5 py-0.5 rounded border border-white/10">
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
              <div className="flex items-center justify-between text-xs text-zinc-300">
                <span className="font-medium truncate">{item.label}</span>
                <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
                  <span>{item.value}</span>
                  <span className="text-zinc-500">({percentage}%)</span>
                </div>
              </div>

              {/* Progress bar with silver gradient */}
              <div className="h-2 w-full rounded-full bg-white/[0.06] overflow-hidden p-0.5 border border-white/10">
                <div 
                  className="h-full rounded-full bg-gradient-to-r from-zinc-400 via-zinc-200 to-white shadow-[0_0_8px_rgba(255,255,255,0.5)] transition-all duration-500"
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
