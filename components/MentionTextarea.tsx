'use client';

import { useRef, useCallback } from 'react';

type Props = {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  required?: boolean;
  className?: string;
  style?: React.CSSProperties;
  excludeIds?: string[];
  disabled?: boolean;
};

export default function MentionTextarea({
  value,
  onChange,
  onKeyDown,
  placeholder,
  rows = 3,
  maxLength,
  required,
  className,
  style,
  disabled,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e);
  }, [onKeyDown]);

  return (
    <div className="relative">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={rows}
        maxLength={maxLength}
        required={required}
        disabled={disabled}
        className={className}
        style={style}
      />
    </div>
  );
}
