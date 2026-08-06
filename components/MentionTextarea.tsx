'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase';

type MentionUser = { id: string; username: string; student_id: string | null };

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
  value, onChange, onKeyDown, placeholder,
  rows = 3, maxLength, required, className, style,
  excludeIds = [], disabled,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [client] = useState(() => createClient());
  const [allUsers, setAllUsers] = useState<MentionUser[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState(0);
  const [suggestions, setSuggestions] = useState<MentionUser[]>([]);

  useEffect(() => {
    client.from('profiles').select('id, username, student_id').order('username').then(({ data }) => {
      if (data) setAllUsers(data);
    });
  }, [client]);

  const closeMention = useCallback(() => {
    setMentionQuery(null);
    setSuggestions([]);
  }, []);

  const insertMention = useCallback((user: MentionUser) => {
    const before = value.slice(0, mentionStart);
    const after = value.slice(textareaRef.current?.selectionStart || mentionStart);
    onChange(`${before}@${user.username} ${after}`);
    closeMention();
    setTimeout(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        ta.setSelectionRange(mentionStart + user.username.length + 2, mentionStart + user.username.length + 2);
      }
    }, 0);
  }, [value, mentionStart, onChange, closeMention]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    onChange(newValue);
    const cursor = e.target.selectionStart;
    const atMatch = /(?:^|[\s])@([^\s@]{0,30})$/.exec(newValue.slice(0, cursor));
    if (atMatch) {
      setMentionQuery(atMatch[1]);
      setMentionStart(cursor - atMatch[1].length - 1);
    } else {
      closeMention();
    }
  };

  // Filter suggestions when query or user list changes
  const filtered = mentionQuery !== null
    ? allUsers.filter(u =>
        u.username.toLowerCase().includes(mentionQuery.toLowerCase()) &&
        !excludeIds.includes(u.id)
      ).slice(0, 5)
    : [];

  // Sync suggestions state (only when it actually changes)
  useEffect(() => {
    setSuggestions(filtered);
  }, [filtered]);

  return (
    <div className="relative">
      <textarea ref={textareaRef} value={value} onChange={handleChange}
        onKeyDown={onKeyDown}
        placeholder={placeholder} rows={rows} maxLength={maxLength}
        required={required} disabled={disabled} className={className} style={style} />
      {filtered.length > 0 && (
        <div className="absolute left-0 right-0 z-50 rounded-lg shadow-lg border py-1 max-h-48 overflow-y-auto"
          style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)', bottom: '100%', marginBottom: '4px' }}>
          {filtered.map((u) => (
            <button key={u.id} type="button"
              onMouseDown={(e) => { e.preventDefault(); insertMention(u); }}
              className="w-full text-left px-3 py-2 text-[16px] sm:text-[20px] hover:opacity-70 transition-colors duration-100"
              style={{ color: 'var(--color-ink)' }}>
              @{u.username}{u.student_id && <span className="ml-1" style={{ color: 'var(--color-muted)' }}>({u.student_id})</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
