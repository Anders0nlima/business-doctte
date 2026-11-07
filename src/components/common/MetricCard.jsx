import React from 'react';

export default function MetricCard({
  title,
  value,
  subvalue,
  badgeText,
  badgeType = 'neutral', // 'positive' | 'negative' | 'neutral' | 'brand'
  icon: Icon,
  helperText,
}) {
  const getBadgeStyle = () => {
    switch (badgeType) {
      case 'positive':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'negative':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'brand':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-none">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
          {title}
        </span>
        {Icon && (
          <div className="w-7 h-7 flex items-center justify-center rounded bg-slate-100 text-slate-600">
            <Icon className="w-4 h-4" strokeWidth={1.5} />
          </div>
        )}
      </div>

      <div className="flex items-baseline gap-2 mb-1">
        <span className="text-2xl font-bold tracking-tight text-slate-900">
          {value}
        </span>
        {badgeText && (
          <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border ${getBadgeStyle()}`}>
            {badgeText}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500">
        {subvalue && <span className="font-medium text-slate-700">{subvalue}</span>}
        {helperText && <span className="text-slate-400">{helperText}</span>}
      </div>
    </div>
  );
}
