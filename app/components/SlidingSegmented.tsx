import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: ReactNode;
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

interface SlidingSegmentedProps<T extends string | number> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'md' | 'sm';
  equalWidth?: boolean;
  className?: string;
}

export default function SlidingSegmented<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  equalWidth = false,
  className = '',
}: SlidingSegmentedProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasMeasuredRef = useRef(false);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);
  const [animate, setAnimate] = useState(false);

  const activeIndex = options.findIndex((option) => option.value === value);

  const measure = useCallback(() => {
    const container = containerRef.current;
    const activeEl = activeIndex >= 0 ? itemRefs.current[activeIndex] : null;
    if (!container || !activeEl) {
      setIndicator(null);
      return;
    }

    const next = {
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
    };

    setIndicator((prev) =>
      prev && prev.left === next.left && prev.width === next.width ? prev : next
    );

    if (!hasMeasuredRef.current) {
      hasMeasuredRef.current = true;
      requestAnimationFrame(() => setAnimate(true));
    }
  }, [activeIndex]);

  useLayoutEffect(() => {
    measure();
  }, [measure, options.length, size, equalWidth]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(() => measure());
    observer.observe(container);
    itemRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [measure, options.length]);

  const isSm = size === 'sm';

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label={ariaLabel}
      className={`seg relative ${isSm ? 'seg-sm' : ''} ${
        equalWidth ? '!inline-grid grid-flow-col auto-cols-fr' : ''
      } ${className}`}
    >
      {indicator ? (
        <span
          aria-hidden="true"
          className={`seg-thumb ${animate ? 'seg-thumb-animated' : ''}`}
          style={{
            width: `${indicator.width}px`,
            transform: `translate3d(${indicator.left}px, 0, 0)`,
          }}
        />
      ) : null}

      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            ref={(el) => {
              itemRefs.current[index] = el;
            }}
            type="button"
            disabled={option.disabled}
            onClick={() => {
              if (!active) {
                onChange(option.value);
              }
            }}
            title={option.title}
            aria-label={option.ariaLabel}
            aria-pressed={active}
            className={`seg-btn relative z-10 ${isSm ? 'seg-btn-sm' : ''} ${
              active ? 'is-active' : ''
            } ${active && !indicator ? 'is-fallback' : ''}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
