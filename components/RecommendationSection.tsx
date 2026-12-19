'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';

type FeedItem = {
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

type Tag = { id: number; name: string; is_admin_only: boolean };

type PostRow = {
  id: number;
  title: string | null;
  content: string | null;
  created_at: string;
  privacy_type?: string | null;
  author?: { username?: string | null } | null;
  post_tags?: { tags?: Tag | null }[] | null;
  post_votes?: { vote_value: number }[] | null;
};

type DownloadRow = {
  id: number;
  file_name: string | null;
  file_url: string | null;
  created_at: string;
  download_tags?: { tags?: Tag | null }[] | null;
};

function tagsOf(rows: { tags?: Tag | null }[] | null | undefined): Tag[] {
  return (rows ?? []).map((row) => row.tags).filter((tag): tag is Tag => Boolean(tag));
}

function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
}

function FeedRow({ item }: { item: FeedItem }) {
  const isPost = item.type === 'post';
  const title = isPost ? item.title || '无标题' : item.file_name || '未命名文件';
  const locked = isPost && item.privacy_type === 'key_protected';
  const raw = isPost && !locked ? (item.content ?? '').replace(/\s+/g, ' ').trim() : '';
  const excerpt = locked ? '输入密钥方可阅读' : raw.length > 110 ? `${raw.slice(0, 110)}…` : raw;

  const body = (
    <>
      <div className="feed-meta">
        <span
          className="feed-kind"
          style={{ color: isPost ? 'var(--color-accent-hover)' : 'var(--color-info-text)' }}
        >
          {isPost ? '帖子' : '下载'}
        </span>
        <span>{formatDate(item.created_at)}</span>
        {isPost && item.author_username && <span>· {item.author_username}</span>}
      </div>
      <h3 className="feed-title">{title}</h3>
      {excerpt && (
        <p className="feed-excerpt" style={locked ? { color: 'var(--color-accent-hover)' } : undefined}>
          {excerpt}
        </p>
      )}
      {item.tags && item.tags.length > 0 && (
        <div className="feed-tags">
          {item.tags.map((t) => (
            <span key={t.id} style={{ color: t.is_admin_only ? 'var(--color-error)' : 'var(--color-muted)' }}>
              #{t.name}
            </span>
          ))}
        </div>
      )}
    </>
  );

  if (isPost) {
    return (
      <li className="feed-item">
        <Link href={`/forum/${item.id}`} className="feed-link">{body}</Link>
      </li>
    );
  }

  if (!item.file_url) return null;

  return (
    <li className="feed-item">
      <a href={item.file_url} target="_blank" rel="noopener noreferrer" className="feed-link">{body}</a>
    </li>
  );
}

function FeedSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="animate-pulse border-b px-1 py-5" style={{ borderColor: 'var(--color-hairline)' }}>
          <div className="h-2.5 w-24 rounded-sm" style={{ background: 'var(--color-hairline)' }} />
          <div className="mt-3 h-5 w-2/3 rounded-sm" style={{ background: 'var(--color-surface)' }} />
          <div className="mt-3 h-3 w-full rounded-sm" style={{ background: 'var(--color-surface)' }} />
        </div>
      ))}
    </div>
  );
}

function HotSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex animate-pulse items-baseline gap-3 border-b py-4" style={{ borderColor: 'var(--color-hairline)' }}>
          <div className="h-5 w-6 rounded-sm" style={{ background: 'var(--color-hairline)' }} />
          <div className="flex-1">
            <div className="h-4 w-4/5 rounded-sm" style={{ background: 'var(--color-surface)' }} />
            <div className="mt-2 h-2.5 w-24 rounded-sm" style={{ background: 'var(--color-hairline)' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function RecommendationSection() {
  const [recentItems, setRecentItems] = useState<FeedItem[]>([]);
  const [hotItems, setHotItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    let cancelled = false;

    const fetchAll = async () => {
      try {
        // 帖子、作者、标签、票数一次从 Supabase 取回，避免 4 轮串行请求。
        const [postsRes, downloadsRes] = await Promise.all([
          supabase
            .from('forum_posts')
            .select('id, title, content, created_at, privacy_type, author:profiles!forum_posts_author_id_fkey(username), post_tags(tags(id, name, is_admin_only)), post_votes(vote_value)')
            .eq('status', 'approved')
            .in('privacy_type', ['public', 'key_protected'])
            .order('created_at', { ascending: false })
            .limit(100),
          supabase
            .from('downloads')
            .select('id, file_name, file_url, created_at, download_tags(tags(id, name, is_admin_only))')
            .order('created_at', { ascending: false })
            .limit(6),
        ]);
        if (postsRes.error) throw postsRes.error;
        if (downloadsRes.error) throw downloadsRes.error;
        if (cancelled) return;

        const posts = (postsRes.data ?? []) as unknown as PostRow[];
        const downloads = (downloadsRes.data ?? []) as unknown as DownloadRow[];

        const allPosts: FeedItem[] = posts.map((p) => ({
          type: 'post' as const,
          id: p.id,
          title: p.title ?? undefined,
          content: p.content ?? undefined,
          created_at: p.created_at,
          author_username: p.author?.username ?? '未知用户',
          privacy_type: p.privacy_type ?? undefined,
          tags: tagsOf(p.post_tags),
          score: (p.post_votes ?? []).reduce((sum, vote) => sum + vote.vote_value, 0),
        }));
        const recentDownloads: FeedItem[] = downloads.map((d) => ({
          type: 'download' as const,
          id: d.id,
          file_name: d.file_name ?? undefined,
          file_url: d.file_url ?? undefined,
          created_at: d.created_at,
          tags: tagsOf(d.download_tags),
        }));

        const recentItems = [...allPosts, ...recentDownloads]
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          .slice(0, 6);
        const hotItems = [...allPosts]
          .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
          .slice(0, 3);

        setRecentItems(recentItems);
        setHotItems(hotItems);
      } catch (err) {
        console.error('推荐模块加载失败:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchAll();
    return () => { cancelled = true; };
  }, [supabase]);

  return (
    <section className="wiki-recommend" aria-label="内容推荐">
      {/* 最新内容（主列） */}
      <div className="wiki-recommend-main min-w-0">
        <div className="wiki-section-head">
          <div>
            <p className="wiki-eyebrow">Latest</p>
            <h2 className="wiki-section-title">最新内容</h2>
          </div>
          <Link href="/forum" className="wiki-more">全部帖子 →</Link>
        </div>
        {loading ? (
          <FeedSkeleton rows={5} />
        ) : recentItems.length === 0 ? (
          <p className="feed-empty">还没有内容，敬请期待。</p>
        ) : (
          <ul className="feed-list">
            {recentItems.map((item) => (
              <FeedRow key={`${item.type}-${item.id}`} item={item} />
            ))}
          </ul>
        )}
      </div>

      {/* 热门推荐（侧列） */}
      <aside className="wiki-recommend-side min-w-0" aria-label="热门推荐">
        <div className="wiki-section-head">
          <div>
            <p className="wiki-eyebrow">Popular</p>
            <h2 className="wiki-section-title">热门推荐</h2>
          </div>
        </div>
        {loading ? (
          <HotSkeleton rows={3} />
        ) : hotItems.length === 0 ? (
          <p className="feed-empty">还没有热门帖子。</p>
        ) : (
          <ol className="hot-list">
            {hotItems.map((item, index) => (
              <li key={`hot-${item.id}`} className="hot-item">
                <Link href={`/forum/${item.id}`} className="hot-link">
                  <span className="hot-rank" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1">
                    <span className="hot-title">{item.title || '无标题'}</span>
                    <span className="hot-meta">
                      {item.author_username ?? '未知用户'}
                      {item.score ? ` · +${item.score}` : ''}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}

        <div className="wiki-note">
          <p className="wiki-eyebrow">About</p>
          <p>
            这里是 8zone 的公开创作档案。要参与讨论，请<Link href="/forum">进入论坛</Link>；想看最新通知，请前往<Link href="/dungeon?pinned=true">全站公告</Link>。
          </p>
        </div>
      </aside>
    </section>
  );
}
