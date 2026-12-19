'use client';

import { Suspense, useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import AnimatedList from '@/components/animations/AnimatedList';
import UserAvatar from '@/components/UserAvatar';

type Post = {
  id: number;
  title: string;
  content: string;
  created_at: string;
  author_id: string;
  author_username?: string;
  author_avatar?: string | null;
  status?: string;
  privacy_type?: string;
  board_id?: number | null;
  is_pinned?: boolean;
  tags?: { id: number; name: string; is_admin_only: boolean }[];
};

const PAGE_SIZE = 10;

function ForumContent() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [allTags, setAllTags] = useState<{ id: number; name: string; is_admin_only: boolean }[]>([]);
  const [boards, setBoards] = useState<{ id: number; name: string; slug: string }[]>([]);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTag = searchParams.get('tag');
  const activeBoard = searchParams.get('board') || '';
  const supabase = createClient();
  const { user } = useAuth();
  const activeBoardId = boards.find((board) => board.slug === activeBoard)?.id ?? null;
  const waitingForBoard = Boolean(activeBoard) && boards.length === 0;

  useEffect(() => {
    const fetchBoards = async () => {
      const { data } = await supabase
        .from('forum_boards')
        .select('id, name, slug')
        .order('display_order');
      if (data) setBoards(data);
    };
    fetchBoards();
  }, [supabase]);

  const fetchPosts = useCallback(async (currentPage: number) => {
    if (activeBoard && activeBoardId === null) return { data: [], hasMore: false };
    const from = currentPage * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    let query = supabase
      .from('forum_posts')
      .select('id, title, content, created_at, author_id, status, privacy_type, board_id, is_pinned, author:profiles!forum_posts_author_id_fkey(username, avatar_url), post_tags(tags(id, name, is_admin_only))')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to);
    if (user?.id) query = query.or(`status.eq.approved,and(author_id.eq.${user.id},status.neq.rejected)`);
    else query = query.eq('status', 'approved');
    if (user?.id) query = query.or(`privacy_type.is.null,privacy_type.eq.public,privacy_type.eq.key_protected,and(author_id.eq.${user.id},privacy_type.neq.public)`);
    else query = query.or('privacy_type.eq.public,privacy_type.eq.key_protected');
    if (activeBoardId !== null) query = query.eq('board_id', activeBoardId);
    const { data: postsData, error: postsError } = await query;
    if (postsError) { console.error('获取帖子失败:', postsError.message); return { data: [], hasMore: false }; }
    const hasMoreData = postsData.length === PAGE_SIZE;
    if (!postsData || postsData.length === 0) return { data: [], hasMore: false };
    let result: Post[] = postsData.map((post: any) => ({
      ...post,
      author_username: post.author?.username || '未知用户',
      author_avatar: post.author?.avatar_url || null,
      tags: post.post_tags?.map((row: { tags?: { id: number; name: string; is_admin_only: boolean } }) => row.tags).filter(Boolean) || [],
    }));
    if (activeTag) result = result.filter(p => p.tags?.some((t: { name: string }) => t.name === activeTag));
    return { data: result, hasMore: hasMoreData };
  }, [supabase, user?.id, activeTag, activeBoard, activeBoardId]);

  useEffect(() => {
    if (waitingForBoard) return;
    const loadInitial = async () => { setLoading(true); const { data, hasMore } = await fetchPosts(0); setPosts(data); setHasMore(hasMore); setPage(0); setLoading(false); };
    loadInitial();
  }, [fetchPosts, waitingForBoard]);

  const loadMore = useCallback(async () => { if (loadingMore || !hasMore) return; setLoadingMore(true); const nextPage = page + 1; const { data, hasMore: more } = await fetchPosts(nextPage); setPosts(prev => [...prev, ...data]); setHasMore(more); setPage(nextPage); setLoadingMore(false); }, [loadingMore, hasMore, page, fetchPosts]);

  useEffect(() => {
    const channel = supabase.channel('forum-posts-delete').on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'forum_posts' }, (payload) => { setPosts((prev) => prev.filter((p) => p.id !== (payload.old as { id: number }).id)); }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supabase]);

  useEffect(() => { if (loading) return; const observer = new IntersectionObserver((entries) => { if (entries[0].isIntersecting && hasMore && !loadingMore) loadMore(); }, { threshold: 0.1 }); observerRef.current = observer; return () => observer.disconnect(); }, [loading, hasMore, loadingMore, loadMore]);

  useEffect(() => { if (loadMoreRef.current && observerRef.current) observerRef.current.observe(loadMoreRef.current); return () => { if (loadMoreRef.current && observerRef.current) observerRef.current.unobserve(loadMoreRef.current); }; }, [posts]);

  if (loading) {
    return (
      <div className="page-shell page-shell--wide">
        <div className="space-y-4">
          {Array.from({ length: PAGE_SIZE }).map((_, i) => (
            <div key={i} className="animate-pulse p-4 sm:p-6" style={{ background: 'var(--color-surface)' }}>
              <div className="h-6 w-2/3 mb-3" style={{ background: 'var(--color-hairline)' }} />
              <div className="space-y-2"><div className="h-4 w-full" style={{ background: 'var(--color-canvas)' }} /><div className="h-4 w-1/2" style={{ background: 'var(--color-canvas)' }} /></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell page-shell--wide">
      <div className="forum-layout">
        <div className="forum-main">
      <a href="/" className="font-[family-name:var(--font-heading)] text-[16px] sm:text-[20px] inline-block mb-6 sm:mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回首页</a>

      {/* 板块标签栏 */}
      {boards.length > 0 && (
        <div className="xl:hidden flex overflow-x-auto gap-1.5 mb-6 sm:mb-8 pb-1 -mx-1 px-1 [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
          <button
            onClick={() => {
              const params = new URLSearchParams(searchParams.toString());
              params.delete('board');
              params.delete('tag');
              router.push(`/forum?${params.toString()}`);
            }}
            className="flex-shrink-0 px-3 sm:px-4 py-1.5 sm:py-2 text-[16px] sm:text-[20px] font-medium rounded-full transition-all duration-200"
            style={{
              background: activeBoard === '' ? 'var(--color-accent)' : 'var(--color-surface)',
              color: activeBoard === '' ? 'white' : 'var(--color-body)',
              border: activeBoard === '' ? '1px solid var(--color-accent)' : '1px solid var(--color-hairline)',
            }}
          >
            全部
          </button>
          {boards.map(board => (
            <button
              key={board.id}
              onClick={() => {
                const params = new URLSearchParams(searchParams.toString());
                params.delete('tag');
                params.set('board', board.slug);
                router.push(`/forum?${params.toString()}`);
              }}
              className="flex-shrink-0 px-3 sm:px-4 py-1.5 sm:py-2 text-[16px] sm:text-[20px] font-medium rounded-full transition-all duration-200"
              style={{
                background: activeBoard === board.slug ? 'var(--color-accent)' : 'var(--color-surface)',
                color: activeBoard === board.slug ? 'white' : 'var(--color-body)',
                border: activeBoard === board.slug ? '1px solid var(--color-accent)' : '1px solid var(--color-hairline)',
              }}
            >
              {board.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between mb-8 sm:mb-12">
        <div>
          <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] md:text-[48px] font-normal tracking-[-0.02em] leading-[1.1]" style={{ color: 'var(--color-ink)' }}>论坛</h1>
          <p className="font-[family-name:var(--font-body)] text-[16px] sm:text-[20px] mt-2" style={{ color: 'var(--color-muted)' }}>
            帖子、讨论与创作
            {activeBoard && (
              <span className="ml-2">
                · {boards.find(b => b.slug === activeBoard)?.name || activeBoard}
                <Link href="/forum" className="hover:opacity-70 ml-1" style={{ color: 'var(--color-accent)' }}>✕</Link>
              </span>
            )}
            {activeTag && <span className="ml-2">· #{activeTag} <Link href="/forum" className="hover:opacity-70" style={{ color: 'var(--color-accent)' }}>✕</Link></span>}
          </p>
        </div>
        {user && (
          <Link href="/forum/new" className="xl:hidden inline-flex items-center justify-center h-8 sm:h-10 px-3 sm:px-5 rounded-lg text-[16px] sm:text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>发帖</Link>
        )}
      </div>

      {posts.length === 0 ? (
        <div className="text-center py-16 sm:py-24"><p className="text-[16px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无帖子</p><p className="mt-1 text-[16px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>快来发布第一个帖子吧</p></div>
      ) : (
        <AnimatedList className="space-y-3 card-list">
          {posts.map((post) => (
            <div key={post.id} onClick={() => router.push(`/forum/${post.id}`)} className="block p-4 sm:p-6 card-lift cursor-pointer" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
              <h2 className="font-[family-name:var(--font-heading)] text-[20px] sm:text-[24px] font-bold tracking-[-0.01em] leading-[1.25] mb-2 flex flex-wrap items-center gap-2" style={{ color: 'var(--color-ink)', pointerEvents: 'none' }}>
                {post.is_pinned && <span className="text-[14px] sm:text-[18px] px-1.5 py-0.5 font-medium flex-shrink-0" style={{ color: 'white', background: 'var(--color-accent)' }}>置顶</span>}
                <span>{post.title}</span>
                {post.privacy_type === 'key_protected' && <span className="text-[14px] sm:text-[16px] px-1.5 py-0.5 font-medium flex-shrink-0" style={{ color: 'var(--color-muted)', background: 'var(--color-surface)' }}>密钥</span>}
                {post.privacy_type === 'self_only' && <span className="text-[14px] sm:text-[16px] px-1.5 py-0.5 font-medium flex-shrink-0" style={{ color: 'var(--color-muted)', background: 'var(--color-surface)' }}>私有</span>}
                {post.privacy_type === 'restricted' && <span className="text-[14px] sm:text-[16px] px-1.5 py-0.5 font-medium flex-shrink-0" style={{ color: 'var(--color-muted)', background: 'var(--color-surface)' }}>受限</span>}
              </h2>
              <div className="font-[family-name:var(--font-body)] text-[16px] sm:text-[20px] leading-relaxed line-clamp-2 mb-3 sm:mb-4 break-words" style={{ color: post.privacy_type === 'key_protected' ? '#D97757' : 'var(--color-body)', pointerEvents: 'none' }}>{post.privacy_type === 'key_protected' ? '输入密钥方可阅读' : post.content}</div>
              <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1 text-[14px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>
                <span className="inline-flex items-center gap-1" style={{ pointerEvents: 'auto' }}><UserAvatar userId={post.author_id} username={post.author_username || '?'} avatarUrl={post.author_avatar} size={20} /><span onClick={(e) => { e.stopPropagation(); router.push(`/profile/${post.author_id}`); }} className="font-medium cursor-pointer transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-body)' }}>{post.author_username}</span></span>
                <span>{new Date(post.created_at).toLocaleDateString('zh-CN')}</span>
                {post.status === 'pending' && <span className="px-2 py-0.5 text-[14px] sm:text-[20px] font-medium" style={{ background: 'var(--color-surface)' }}>审核中</span>}
                {post.board_id && (
                  <span onClick={(e) => { e.stopPropagation(); const board = boards.find(b => b.id === post.board_id); if (board) router.push(`/forum?board=${board.slug}`); }}
                    className="px-1.5 py-0.5 text-[14px] sm:text-[16px] cursor-pointer transition-colors duration-200 hover:opacity-70"
                    style={{ color: 'var(--color-accent)', background: 'var(--color-surface)', pointerEvents: 'auto' }}
                  >{boards.find(b => b.id === post.board_id)?.name}</span>
                )}
                {post.tags && post.tags.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {post.tags.map(t => (
                      <span key={t.id} onClick={(e) => { e.stopPropagation(); router.push(`/forum?tag=${encodeURIComponent(t.name)}`); }}
                        className="px-1.5 py-0.5 text-[14px] sm:text-[16px] cursor-pointer transition-colors duration-200 hover:opacity-70"
                        style={{ color: t.is_admin_only ? 'var(--color-error)' : 'var(--color-muted)', background: 'var(--color-surface)', pointerEvents: 'auto' }}
                      >#{t.name}</span>
                    ))}
                  </span>
                )}
              </div>
            </div>
          ))}
        </AnimatedList>
      )}

      <div ref={loadMoreRef} className="py-12 sm:py-16 text-center">
        {loadingMore && <p className="text-[16px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>}
        {!hasMore && posts.length > 0 && <p className="text-[16px] sm:text-[20px]" style={{ color: 'var(--color-hairline)' }}>没有更多了</p>}
      </div>
        </div>

        <aside className="forum-rail" aria-label="论坛侧栏">
          <section className="forum-rail-card">
            <p className="wiki-eyebrow">Forum</p>
            <h2 className="forum-rail-title">关于论坛</h2>
            <p className="forum-rail-text">写作、讨论与分享的地方。登录后可以发帖、回复和评分。</p>
            <Link
              href={user ? '/forum/new' : '/auth?relogin=1'}
              className="wiki-btn wiki-btn--primary forum-rail-cta"
            >
              {user ? '发一个新帖 →' : '登录后发帖 →'}
            </Link>
          </section>

          <section className="forum-rail-card">
            <p className="wiki-eyebrow">版块</p>
            <ul className="forum-rail-list">
              <li>
                <Link href="/forum" aria-current={activeBoard === '' ? 'page' : undefined}>全部帖子</Link>
              </li>
              {boards.map((board) => (
                <li key={board.id}>
                  <Link
                    href={`/forum?board=${encodeURIComponent(board.slug)}`}
                    aria-current={activeBoard === board.slug ? 'page' : undefined}
                  >
                    {board.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="forum-rail-note">
            <p className="wiki-eyebrow">提示</p>
            <p>点击帖子上的标签可以筛选同类内容；请尽量在对应的版块发帖。</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

export default function ForumPage() {
  return (
    <Suspense fallback={<div className="page-shell"><div className="space-y-4">{Array.from({ length: 10 }).map((_, i) => <div key={i} className="animate-pulse p-4 sm:p-6" style={{ background: 'var(--color-surface)' }}><div className="h-6 w-2/3 mb-3" style={{ background: 'var(--color-hairline)' }} /><div className="space-y-2"><div className="h-4 w-full" style={{ background: 'var(--color-canvas)' }} /><div className="h-4 w-1/2" style={{ background: 'var(--color-canvas)' }} /></div></div>)}</div></div>}>
      <ForumContent />
    </Suspense>
  );
}
