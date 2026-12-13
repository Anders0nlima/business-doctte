import React from 'react';

export default function ToggleSwitch({
  checked = false,
  onChange,
  disabled = false,
  size = 'md',
  ariaLabel,
  id,
  name,
}) {
  return (
    <span
      className={[
        'toggle-switch',
        size === 'sm' ? 'toggle-switch-sm' : '',
        checked ? 'is-checked' : '',
        disabled ? 'is-disabled' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <input
        id={id}
        name={name}
        type="checkbox"
        role="switch"
        aria-checked={Boolean(checked)}
        aria-label={ariaLabel}
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={onChange}
        className="toggle-switch-input"
      />
      <span className="toggle-switch-track" aria-hidden="true">
        <span className="toggle-switch-thumb" />
      </span>
    </span>
  );
}
