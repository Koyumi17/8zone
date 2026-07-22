'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

export type CardItem = {
  type: 'post' | 'download';
  id: number;
  title?: string;
  content?: string;
  file_name?: string;
  file_url?: string;
  created_at: string;
  author_id?: string;
  author_username?: string;
  score?: number;
  privacy_type?: string;
  tags?: { id: number; name: string; is_admin_only: boolean }[];
};

export default function ContentCard({ item }: { item: CardItem }) {
  const router = useRouter();
  const isPost = item.type === 'post';
  const title = isPost ? item.title! : item.file_name!;
  const excerpt = isPost
    ? (item.content?.slice(0, 100) ?? '') + ((item.content?.length ?? 0) > 100 ? '…' : '')
    : null;
  const date = new Date(item.created_at).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
  const href = isPost ? `/forum/${item.id}` : item.file_url!;

  return (
    <div
      onClick={() => isPost && router.push(href)}
      className={`group relative rounded-xl p-8 flex flex-col h-full transition-shadow duration-200 hover:shadow-md card-lift ${isPost ? 'cursor-pointer' : ''}`}
      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}
    >
      {/* Accent top bar */}
      <div className="absolute top-0 left-0 right-0 h-[3px] rounded-t-xl"
        style={{ background: isPost ? 'var(--color-accent)' : 'var(--color-accent-blue)' }}
      />

      {/* Type label */}
      <span
        className="font-[family-name:var(--font-heading)] text-[20px] font-medium tracking-[0.12em] uppercase mb-5"
        style={{ color: isPost ? 'var(--color-accent)' : 'var(--color-accent-blue)' }}
      >
        {isPost ? '论坛帖子' : '下载文件'}
      </span>

      {/* Title */}
      <style>{`.card-title { color: var(--color-ink); transition: color 0.2s; } .group:hover .card-title { color: var(--color-accent); }`}</style>
      {isPost ? (
        <Link href={href} className="card-title font-[family-name:var(--font-heading)] text-[24px] font-normal tracking-[-0.01em] leading-[1.25] mb-3 line-clamp-2">
          {title}
        </Link>
      ) : (
        <a href={href} target="_blank" rel="noopener noreferrer" className="card-title font-[family-name:var(--font-heading)] text-[24px] font-normal tracking-[-0.01em] leading-[1.25] mb-3 line-clamp-2">
          {title}
        </a>
      )}

      {/* Excerpt */}
      {isPost && item.privacy_type === 'key_protected' ? (
        <p className="font-[family-name:var(--font-body)] text-[20px] leading-relaxed mb-6 flex-1" style={{ color: '#D97757' }}>输入密钥方可阅读</p>
      ) : excerpt ? (
        <p className="font-[family-name:var(--font-body)] text-[20px] leading-relaxed line-clamp-2 mb-6 flex-1" style={{ color: 'var(--color-body)' }}>
          {excerpt}
        </p>
      ) : null}

      {/* Meta */}
      <div className="flex items-center justify-between pt-4 flex-wrap gap-y-1" style={{ borderTop: '1px solid var(--color-hairline)', color: 'var(--color-muted)' }}>
        <div className="flex items-center gap-3 min-w-0 flex-wrap">
          {item.author_username && (
            <button onClick={(e) => { e.stopPropagation(); if (item.author_id) router.push(`/profile/${item.author_id}`); }} className="font-medium truncate transition-colors duration-200 hover:opacity-70 text-[20px]" style={{ color: 'var(--color-body)' }}>{item.author_username}</button>
          )}
          <span className={item.tags && item.tags.length > 0 ? 'text-[16px]' : 'text-[20px]'}>{date}</span>
          {item.tags && item.tags.length > 0 && item.tags.map(t => (
            <span key={t.id} className="px-1.5 py-0.5 text-[16px]" style={{ color: t.is_admin_only ? 'var(--color-error)' : 'var(--color-muted)', background: 'var(--color-canvas)' }}>#{t.name}</span>
          ))}
        </div>
        {isPost && item.score !== undefined && item.score !== 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[20px] font-medium flex-shrink-0" style={{ background: 'var(--color-canvas)', color: 'var(--color-accent)' }}>
            +{item.score}
          </span>
        )}
      </div>
    </div>
  );
}
