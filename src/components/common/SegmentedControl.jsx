import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export default function SegmentedControl({
  options = [],
  value,
  onChange,
  ariaLabel = 'Filtros',
}) {
  const containerRef = useRef(null);
  const buttonRefs = useRef(new Map());
  const hasMeasuredRef = useRef(false);
  const [thumb, setThumb] = useState({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    visible: false,
    animate: false,
  });

  const measureThumb = useCallback(() => {
    const container = containerRef.current;
    const activeButton = buttonRefs.current.get(value);
    if (!container || !activeButton) {
      setThumb((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const left = activeButton.offsetLeft;
    const top = activeButton.offsetTop;
    const width = activeButton.offsetWidth;
    const height = activeButton.offsetHeight;
    if (width <= 0 || height <= 0) return;

    const firstMeasure = !hasMeasuredRef.current;
    if (firstMeasure) {
      hasMeasuredRef.current = true;
    }

    setThumb((prev) => {
      const changed =
        prev.left !== left ||
        prev.top !== top ||
        prev.width !== width ||
        prev.height !== height ||
        !prev.visible;
      if (!changed) return prev;
      return {
        left,
        top,
        width,
        height,
        visible: true,
        animate: firstMeasure ? false : true,
      };
    });

    if (firstMeasure) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setThumb((prev) => (prev.visible && !prev.animate ? { ...prev, animate: true } : prev));
        });
      });
    }
  }, [value]);

  useLayoutEffect(() => {
    measureThumb();
  }, [measureThumb, options]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === 'undefined') return undefined;

    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measureThumb());
      observer.observe(container);
      const activeButton = buttonRefs.current.get(value);
      if (activeButton) observer.observe(activeButton);
    }

    window.addEventListener('resize', measureThumb);
    let cancelled = false;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measureThumb();
      });
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener('resize', measureThumb);
    };
  }, [measureThumb, value, options]);

  return (
    <div
      ref={containerRef}
      className={`segmented-tabs ${thumb.visible ? 'segmented-tabs-ready' : ''}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {thumb.visible && (
        <span
          aria-hidden="true"
          className={`segmented-thumb ${thumb.animate ? 'segmented-thumb-animated' : ''}`}
          style={{
            width: `${thumb.width}px`,
            height: `${thumb.height}px`,
            transform: `translate3d(${thumb.left}px, ${thumb.top}px, 0)`,
          }}
        />
      )}
      {options.map((opt) => {
        const isActive = value === opt.id;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              if (el) buttonRefs.current.set(opt.id, el);
              else buttonRefs.current.delete(opt.id);
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`segmented-tab-btn ${isActive ? 'active' : ''}`}
            onClick={() => onChange?.(opt.id)}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && opt.count !== null && (
              <span className="segmented-tab-count">{opt.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
