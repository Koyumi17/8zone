'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

type AnimatedListProps = {
  children: ReactNode[];
  className?: string;
  staggerDelay?: number;
  duration?: number;
  threshold?: number;
};

/** Detect touch devices — skip staggered animations for snappier feel */
function useIsTouch(): boolean {
  const [isTouch, setIsTouch] = useState(false);
  useEffect(() => {
    setIsTouch(
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0)
    );
  }, []);
  return isTouch;
}

export default function AnimatedList({
  children,
  className = '',
  staggerDelay = 0.08,
  duration = 0.4,
  threshold = 0.15,
}: AnimatedListProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const isTouch = useIsTouch();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // On touch devices, use a lower threshold to show content sooner
    const t = isTouch ? 0 : threshold;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting);
      },
      { threshold: t, rootMargin: isTouch ? '200px 0px 200px 0px' : '0px 0px -60px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold, isTouch]);

  // Touch devices: instant render, no staggered animation
  if (isTouch) {
    return <div ref={ref} className={className}>{children}</div>;
  }

  return (
    <div ref={ref} className={className}>
      {children.map((child, i) => (
        <div
          key={i}
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(20px)',
            transition: `opacity ${duration}s ease-out ${i * staggerDelay}s, transform ${duration}s ease-out ${i * staggerDelay}s`,
            willChange: visible ? 'auto' : 'opacity, transform',
          }}
        >
          {child}
        </div>
      ))}
    </div>
  );
}
