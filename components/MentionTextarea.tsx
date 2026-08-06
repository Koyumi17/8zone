'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase';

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
  const [client] = useState(() => createClient());

  useEffect(() => {
    client.from('profiles').select('id, username').order('username').then(({ data }) => {
      // Just test fetch — don't use data
      if (data) console.log('MentionTextarea: fetched', data.length, 'users');
    });
  }, [client]);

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
