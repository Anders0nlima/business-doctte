import React, { useEffect, useRef } from 'react';
import { Search } from 'lucide-react';
import SegmentedControl from './SegmentedControl';

export default function DataPanel({
  title,
  count,
  subtitle,
  actions,
  filterOptions,
  activeFilter,
  onFilterChange,
  filterAriaLabel = 'Filtros da lista',
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Buscar...',
  enableSlashShortcut = false,
  toolbarExtra,
  children,
}) {
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!enableSlashShortcut || typeof window === 'undefined') return undefined;

    const handleKeyDown = (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      searchInputRef.current?.focus();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enableSlashShortcut]);

  const showHeader = Boolean(title || subtitle || actions);
  const showToolbar = Boolean(
    (filterOptions && filterOptions.length > 0) || onSearchChange || toolbarExtra
  );

  return (
    <section className="list-panel">
      {showHeader && (
        <div className="list-panel-header">
          <div>
            <div className="list-panel-heading">
              {title && <h3 className="list-panel-title">{title}</h3>}
              {count !== undefined && count !== null && (
                <span className="list-panel-count">{count}</span>
              )}
            </div>
            {subtitle && <p className="list-panel-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
        </div>
      )}

      {showToolbar && (
        <div className="list-toolbar">
          <div className="flex items-center gap-2 flex-wrap">
            {filterOptions && filterOptions.length > 0 && (
              <SegmentedControl
                options={filterOptions}
                value={activeFilter}
                onChange={onFilterChange}
                ariaLabel={filterAriaLabel}
              />
            )}
            {toolbarExtra}
          </div>

          {onSearchChange && (
            <div className="search-input-wrap">
              <Search size={14} className="search-input-icon" />
              <input
                ref={searchInputRef}
                type="search"
                className="search-input-field"
                placeholder={searchPlaceholder}
                value={searchValue ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                aria-label={searchPlaceholder}
              />
              {enableSlashShortcut && !searchValue && (
                <span className="search-input-kbd" aria-hidden="true">/</span>
              )}
            </div>
          )}
        </div>
      )}

      {children}
    </section>
  );
}
