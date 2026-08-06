'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';

type Props = {
  text: string;
  /** Map of username → user ID for resolving links */
  userMap?: Map<string, string>;
  className?: string;
  style?: React.CSSProperties;
};

/**
 * Renders text with @username as clickable profile links.
 * Use with whitespace-pre-wrap + break-words for post/comment content.
 */
export default function MentionRenderer({ text, userMap, className, style }: Props) {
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

  if (!className && !style) {
    return (
      <span style={style} className={className}>
        {segments.map((seg, i) =>
          seg.type === 'mention' && seg.userId ? (
            <button
              key={i}
              onClick={(e) => {
                e.stopPropagation();
                router.push(`/profile/${seg.userId}`);
              }}
              className="font-medium transition-colors duration-200 hover:opacity-70"
              style={{ color: 'var(--color-accent)' }}
            >
              {seg.value}
            </button>
          ) : (
            <span key={i}>{seg.value}</span>
          ),
        )}
      </span>
    );
  }

  // When className/style is provided, render as a paragraph-friendly block
  return (
    <p className={className} style={style}>
      {segments.map((seg, i) =>
        seg.type === 'mention' && seg.userId ? (
          <button
            key={i}
            onClick={(e) => {
              e.stopPropagation();
              router.push(`/profile/${seg.userId}`);
            }}
            className="font-medium transition-colors duration-200 hover:opacity-70"
            style={{ color: 'var(--color-accent)' }}
          >
            {seg.value}
          </button>
        ) : (
          <span key={i}>{seg.value}</span>
        ),
      )}
    </p>
  );
}
