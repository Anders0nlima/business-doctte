import React from 'react';
import './MetricCard.css';

export default function MetricCard({
  title,
  value,
  subvalue,
  badgeText,
  badgeType = 'neutral', // 'positive' | 'negative' | 'neutral' | 'brand' | 'warning' | 'purple'
  icon: Icon,
  helperText,
}) {
  const getBadgeClass = () => {
    switch (badgeType) {
      case 'positive':
        return 'badge-green';
      case 'negative':
        return 'badge-red';
      case 'warning':
        return 'badge-orange';
      case 'purple':
        return 'badge-purple';
      case 'brand':
        return 'badge-blue';
      default:
        return 'badge-neutral';
    }
  };

  const getVariantClass = () => {
    switch (badgeType) {
      case 'positive':
        return 'variant-positive';
      case 'negative':
        return 'variant-negative';
      case 'warning':
        return 'variant-warning';
      case 'purple':
        return 'variant-purple';
      case 'brand':
        return 'variant-brand';
      default:
        return 'variant-neutral';
    }
  };

  return (
    <div className={`metric-card ${getVariantClass()}`}>
      <div className="metric-card-header">
        <span className="metric-card-title">{title}</span>
        {Icon && (
          <div className="metric-card-icon-box">
            <Icon style={{ width: 16, height: 16 }} strokeWidth={1.5} />
          </div>
        )}
      </div>

      <div className="metric-card-value-row">
        <span className="metric-card-value">{value}</span>
        {badgeText && (
          <span className={`badge ${getBadgeClass()}`}>
            {badgeText}
          </span>
        )}
      </div>

      {(subvalue || helperText) && (
        <div className="metric-card-footer">
          {subvalue && <span className="metric-card-sub">{subvalue}</span>}
          {helperText && <span className="metric-card-helper">{helperText}</span>}
        </div>
      )}
    </div>
  );
}
