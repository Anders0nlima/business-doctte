import React from 'react';
import './MetricCard.css';

export default function MetricCard({
  title,
  value,
  subvalue,
  badgeText,
  badgeType = 'neutral', // 'positive' | 'negative' | 'neutral' | 'brand' | 'warning' | 'purple'
  helperText,
  progress,
}) {
  const inlineContext = badgeText || (!subvalue ? helperText : null);
  const dotToneClass = `dot-${badgeType}`;
  const inlineToneClass = `inline-${badgeType}`;
  const hasProgress = typeof progress === 'number' && Number.isFinite(progress);
  const clampedProgress = hasProgress ? Math.max(0, Math.min(100, progress)) : 0;

  return (
    <div className="metric-card">
      <div className="metric-card-title">{title}</div>

      <div className="metric-card-value-row">
        <span className="metric-card-value">{value}</span>
        {inlineContext && (
          <span className={`metric-card-inline ${inlineToneClass}`}>
            <span className={`metric-card-dot ${dotToneClass}`} aria-hidden="true" />
            <span>{inlineContext}</span>
          </span>
        )}
      </div>

      {hasProgress && (
        <div className="metric-card-progress-track" aria-hidden="true">
          <div
            className={`metric-card-progress-fill fill-${badgeType}`}
            style={{ width: `${clampedProgress}%` }}
          />
        </div>
      )}

      {subvalue && (
        <div className="metric-card-sub">{subvalue}</div>
      )}
    </div>
  );
}
