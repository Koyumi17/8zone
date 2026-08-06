'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';

type Props = {
  text: string;
  userMap?: Map<string, string>;
};

/**
 * Renders text with @username as clickable profile links.
 * Uses inline <span> to avoid button-in-paragraph hydration issues.
 */
export default function MentionRenderer({ text, userMap }: Props) {
  const router = useRouter();

  const segments = useMemo(() => {
    const parts: { type: 'text' | 'mention'; value: string; userId?: string }[] = [];
    const regex = /@([\w一-鿿]{1,30})/g;
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIdx) {
        parts.push({ type: 'text', value: text.slice(lastIdx, match.index) });
      }
      const username = match[1];
      parts.push({
        type: 'mention',
        value: `@${username}`,
        userId: userMap?.get(username),
      });
      lastIdx = match.index + match[0].length;
    }
    if (lastIdx < text.length) {
      parts.push({ type: 'text', value: text.slice(lastIdx) });
    }
    return parts;
  }, [text, userMap]);

  return (
    <>
      {segments.map((seg, i) =>
        seg.type === 'mention' && seg.userId ? (
          <span
            key={i}
            onClick={(e) => {
              e.stopPropagation();
              router.push(`/profile/${seg.userId}`);
            }}
            className="font-medium cursor-pointer transition-colors duration-200 hover:opacity-70"
            style={{ color: 'var(--color-accent)' }}
            role="link"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter') router.push(`/profile/${seg.userId}`); }}
          >
            {seg.value}
          </span>
        ) : (
          <span key={i}>{seg.value}</span>
        ),
      )}
    </>
  );
}
