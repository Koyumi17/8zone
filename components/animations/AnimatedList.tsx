'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

type AnimatedListProps = {
  children: ReactNode[];
  className?: string;
  staggerDelay?: number;
  duration?: number;
  threshold?: number;
};

export default function AnimatedList({
  children,
  className = '',
  staggerDelay = 0.08,
  duration = 0.4,
  threshold = 0.15,
}: AnimatedListProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting);
      },
      { threshold, rootMargin: '0px 0px -60px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  return (
    <div ref={ref} className={className}>
      {children.map((child, i) => (
        <div
          key={i}
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(20px)',
            transition: `opacity ${duration}s ease-out ${i * staggerDelay}s, transform ${duration}s ease-out ${i * staggerDelay}s`,
          }}
        >
          {child}
        </div>
      ))}
    </div>
  );
}
