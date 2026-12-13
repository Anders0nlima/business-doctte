import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export default function SelectDropdown({
  id,
  value,
  onChange,
  options = [],
  placeholder = 'Selecione...',
  disabled = false,
  ariaLabel,
  className = '',
  style,
  size = 'md',
}) {
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [menuPos, setMenuPos] = useState({
    top: 0,
    left: 0,
    width: 180,
    maxHeight: 260,
    ready: false,
  });

  const normalizedOptions = useMemo(
    () =>
      (options || []).map((opt) => ({
        value: opt?.value ?? '',
        label: opt?.label ?? String(opt?.value ?? ''),
        disabled: Boolean(opt?.disabled),
      })),
    [options]
  );

  const selectedOption = useMemo(
    () => normalizedOptions.find((opt) => String(opt.value) === String(value ?? '')),
    [normalizedOptions, value]
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      setOpen(false);
      return;
    }

    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const desiredWidth = Math.max(rect.width, 180);
    const maxAllowedWidth = Math.min(desiredWidth, viewportW - 16);
    const left = Math.max(8, Math.min(rect.left, viewportW - maxAllowedWidth - 8));

    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const estimatedHeight = Math.min(260, normalizedOptions.length * 36 + 12);
    const openUp = spaceBelow < Math.min(180, estimatedHeight) && spaceAbove > spaceBelow;

    if (openUp) {
      const maxHeight = Math.max(120, Math.min(260, spaceAbove));
      const actualHeight = Math.min(estimatedHeight, maxHeight);
      setMenuPos({
        top: Math.max(8, rect.top - actualHeight - 6),
        left,
        width: maxAllowedWidth,
        maxHeight,
        ready: true,
      });
    } else {
      const maxHeight = Math.max(120, Math.min(260, spaceBelow));
      setMenuPos({
        top: rect.bottom + 6,
        left,
        width: maxAllowedWidth,
        maxHeight,
        ready: true,
      });
    }
  }, [normalizedOptions.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const selectedIdx = normalizedOptions.findIndex(
      (opt) => !opt.disabled && String(opt.value) === String(value ?? '')
    );
    setHighlightedIdx(selectedIdx >= 0 ? selectedIdx : normalizedOptions.findIndex((o) => !o.disabled));
  }, [open, updatePosition, normalizedOptions, value]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;

    const handlePointerDown = (event) => {
      if (triggerRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }

      const enabledIndices = normalizedOptions
        .map((opt, i) => (opt.disabled ? -1 : i))
        .filter((i) => i >= 0);
      if (enabledIndices.length === 0) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const curPos = enabledIndices.indexOf(highlightedIdx);
        const nextPos = curPos >= 0 ? (curPos + 1) % enabledIndices.length : 0;
        setHighlightedIdx(enabledIndices[nextPos]);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const curPos = enabledIndices.indexOf(highlightedIdx);
        const prevPos =
          curPos >= 0 ? (curPos - 1 + enabledIndices.length) % enabledIndices.length : enabledIndices.length - 1;
        setHighlightedIdx(enabledIndices[prevPos]);
      } else if (event.key === 'Enter') {
        if (highlightedIdx >= 0 && normalizedOptions[highlightedIdx] && !normalizedOptions[highlightedIdx].disabled) {
          event.preventDefault();
          onChange?.(normalizedOptions[highlightedIdx].value);
          setOpen(false);
          triggerRef.current?.focus();
        }
      }
    };

    const handleViewportChange = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [open, normalizedOptions, highlightedIdx, onChange, updatePosition]);

  const handleSelectOption = (opt) => {
    if (opt.disabled) return;
    onChange?.(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const sizeClass =
    size === 'sm' ? 'select-sm' : size === 'toolbar' ? 'select-toolbar' : '';

  const menuNode =
    open && menuPos.ready && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            className="select-dropdown-menu dropdown-enter"
            role="listbox"
            aria-label={ariaLabel || placeholder}
            style={{
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              maxHeight: `${menuPos.maxHeight}px`,
            }}
          >
            {normalizedOptions.map((opt, idx) => {
              const isSelected = String(opt.value) === String(value ?? '');
              const isHighlighted = idx === highlightedIdx;
              return (
                <button
                  key={`${String(opt.value)}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => !opt.disabled && setHighlightedIdx(idx)}
                  onClick={() => handleSelectOption(opt)}
                  className={[
                    'select-dropdown-option',
                    isSelected ? 'is-selected' : '',
                    isHighlighted ? 'is-highlighted' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check size={14} className="select-dropdown-check" />}
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <div className={`select-dropdown ${className}`.trim()} style={style}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`select-dropdown-trigger ${sizeClass} ${open ? 'is-open' : ''}`.trim()}
      >
        <span className={`truncate ${!selectedOption ? 'text-muted' : ''}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown size={14} className="select-dropdown-chevron" />
      </button>
      {menuNode}
    </div>
  );
}
