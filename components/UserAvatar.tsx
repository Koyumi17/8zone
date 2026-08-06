'use client';

import { useRouter } from 'next/navigation';

type Props = {
  userId: string;
  username: string;
  avatarUrl?: string | null;
  /** Size in px, default 20 */
  size?: number;
  /** If true, clicking the avatar navigates to the user's profile */
  linkable?: boolean;
  className?: string;
};

/**
 * 20×20px inline avatar, lazy-loaded via Next.js Image.
 * Falls back to first-character avatar when no image.
 */
export default function UserAvatar({
  userId,
  username,
  avatarUrl,
  size = 20,
  linkable = true,
  className = '',
}: Props) {
  const router = useRouter();
  const initial = username?.charAt(0) || '?';

  const img = avatarUrl ? (
    <img
      src={avatarUrl}
      alt={username}
      width={size}
      height={size}
      loading="lazy"
      sizes={`${size}px`}
      className={`inline-block align-middle rounded-full object-cover flex-shrink-0 ${className}`}
      style={{ width: size, height: size }}
      onError={(e) => {
        // On load failure, replace with fallback
        const el = e.currentTarget;
        el.style.display = 'none';
        const fallback = el.nextElementSibling as HTMLElement | null;
        if (fallback) fallback.style.display = 'inline-flex';
      }}
    />
  ) : null;

  const fallback = (
    <span
      className={`inline-flex items-center justify-center align-middle rounded-full flex-shrink-0 text-white font-medium ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(size * 0.55, 10),
        background: 'var(--color-accent)',
        display: avatarUrl ? 'none' : 'inline-flex',
        lineHeight: 1,
      }}
    >
      {initial}
    </span>
  );

  if (!linkable) {
    return (
      <span className="inline-flex items-center" style={{ verticalAlign: 'middle' }}>
        {img}
        {fallback}
      </span>
    );
  }

  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        router.push(`/profile/${userId}`);
      }}
      className="inline-flex items-center transition-opacity duration-200 hover:opacity-70"
      style={{ verticalAlign: 'middle' }}
      title={username}
    >
      {img}
      {fallback}
    </button>
  );
}
