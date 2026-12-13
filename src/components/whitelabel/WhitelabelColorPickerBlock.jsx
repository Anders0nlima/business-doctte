import React, { useId, useMemo } from 'react';
import {
  CORPORATE_COLOR_PRESETS,
  evaluateBrandColorAccessibility,
  normalizeHexColor,
} from '../../utils/brandingThemeHelpers';

/**
 * Seletor reutilizável de cor corporativa (swatch, HEX, presets e auditoria WCAG 2.1).
 */
export default function WhitelabelColorPickerBlock({
  label,
  value,
  fallbackHex = '#0071e3',
  wcagTitle = 'Contraste WCAG 2.1',
  wcagApprovedText = 'Contraste aprovado para botões, links e cabeçalho.',
  contrastTargetLabel = 'Texto em botões',
  onChange,
}) {
  const inputId = useId();
  const wcag = useMemo(
    () => evaluateBrandColorAccessibility(value, fallbackHex),
    [value, fallbackHex]
  );

  const effectiveContrast = wcag.recommendedTextColor === '#ffffff'
    ? wcag.contrastWithWhiteText
    : wcag.contrastWithDarkText;

  const handleHexBlur = () => {
    onChange(normalizeHexColor(value, fallbackHex));
  };

  return (
    <div className="wl-color-block">
      <div className="form-group" style={{ margin: 0 }}>
        <label htmlFor={inputId}>{label}</label>
        <div className="wl-color-picker-row">
          <input
            type="color"
            aria-label={label}
            className="wl-color-swatch-input"
            value={normalizeHexColor(value, fallbackHex)}
            onChange={(e) => onChange(e.target.value)}
          />
          <input
            id={inputId}
            type="text"
            maxLength={7}
            style={{ width: 120, fontFamily: 'monospace', textTransform: 'uppercase' }}
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            onBlur={handleHexBlur}
          />
          <span className="text-xs text-muted">
            {contrastTargetLabel}:{' '}
            <strong>{wcag.recommendedTextColor === '#ffffff' ? 'Branco (#FFFFFF)' : 'Slate Escuro (#0F172A)'}</strong>
          </span>
        </div>
      </div>

      <div className="wl-presets-grid">
        {CORPORATE_COLOR_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`wl-preset-btn ${normalizeHexColor(value, fallbackHex) === preset.hex ? 'active' : ''}`}
            onClick={() => onChange(preset.hex)}
          >
            <span className="wl-preset-dot" style={{ backgroundColor: preset.hex }} />
            <span className="truncate">{preset.label}</span>
          </button>
        ))}
      </div>

      <div className="wl-wcag-row">
        <div className="text-xs text-muted">
          <strong className="text-secondary">{wcagTitle}:</strong>{' '}
          {wcag.warnings.length > 0 ? wcag.warnings[0] : wcagApprovedText}
        </div>
        <span className={`badge ${wcag.level === 'WARN' ? 'badge-orange' : 'badge-green'}`}>
          {wcag.level} ({effectiveContrast}:1)
        </span>
      </div>
    </div>
  );
}
