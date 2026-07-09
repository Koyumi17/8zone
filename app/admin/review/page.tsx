'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { sendNotification } from '@/lib/notifications';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';

type PendingPost = { id: number; title: string; content: string; created_at: string; author_id: string; author_username?: string; reviewer_id?: string; reviewer_username?: string; privacy_type?: string; };

export default function ReviewPage() {
  const [posts, setPosts] = useState<PendingPost[]>([]); const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const toggleExpand = (id: number) => setExpandedIds(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  const { user, profile } = useAuth(); const isReviewer = profile?.role === 'admin' || profile?.role === 'moderator';
  const { webmasterUsername } = useSiteConfig(); const isWebmaster = profile?.role === 'admin' && profile?.username === webmasterUsername;
  const router = useRouter(); const supabase = createClient();

  useEffect(() => { const cr = async () => { if (!user) { router.push('/auth'); return; } if (!profile || (profile.role !== 'admin' && profile.role !== 'moderator')) { router.push('/'); return; } const { data, error } = await supabase.from('forum_posts').select('id, title, content, created_at, author_id, reviewer_id, privacy_type').eq('status', 'pending').order('created_at', { ascending: false }); if (error) { console.error('获取待审核帖子失败:', error.message); return; } const postsData = data || []; const allUserIds = [...new Set([...postsData.map(p => p.author_id), ...postsData.map(p => p.reviewer_id).filter(Boolean)])]; const { data: profiles } = allUserIds.length > 0 ? await supabase.from('profiles').select('id, username').in('id', allUserIds as string[]) : { data: [] }; const usernameMap = new Map<string, string>(); profiles?.forEach((p: { id: string; username: string }) => usernameMap.set(p.id, p.username)); setPosts(postsData.map(p => ({ ...p, author_username: usernameMap.get(p.author_id) || '未知用户', reviewer_username: p.reviewer_id ? (usernameMap.get(p.reviewer_id) || '未知') : '未指定' }))); setLoading(false); }; cr(); }, [supabase, router, user, profile]);

  const canReview = (post: PendingPost) => {
    if (!profile) return false;
    if (post.author_id === user?.id && !isWebmaster) return false; // 只有站长能审自己的
    if (profile.role === 'admin') return true;
    if (!post.reviewer_id) return true;
    return post.reviewer_id === user?.id;
  };

  const handleReview = async (postId: number, status: 'approved' | 'rejected') => {
    const post = posts.find(p => p.id === postId);
    if (post && !canReview(post)) return;
    const label = status === 'approved' ? '通过' : '拒绝';
    if (!window.confirm(`确定${label}该帖子吗？`)) return;
    const { error } = await supabase.from('forum_posts').update({ status }).eq('id', postId);
    if (error) return;
    if (post) {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || '';
      await sendNotification({ recipient_id: post.author_id, type: status === 'approved' ? 'post_approved' : 'post_rejected', title: status === 'approved' ? '帖子审核通过' : '帖子未通过审核', content: status === 'approved' ? `您的帖子《${post.title}》已通过审核` : `您的帖子《${post.title}》未通过审核，请修改后重试`, link: status === 'approved' ? `/forum/${postId}` : undefined }, token);
    }
    setPosts(posts.filter(p => p.id !== postId));
  };

  if (loading) return <p className="text-center py-8" style={{ color: 'var(--color-muted)' }}>验证权限中...</p>;
  if (!isReviewer) return null;

  return (
    <div className="max-w-4xl mx-auto px-6 py-24">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[36px] font-normal tracking-[-0.02em] leading-[1.1] mb-10" style={{ color: 'var(--color-ink)' }}>帖子审核</h1>
      {posts.length === 0 ? <p className="text-center py-16 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无待审核帖子</p> : (
        <div className="space-y-4">
          {posts.map((post) => (
            <div key={post.id} className="rounded-xl p-6" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
              <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-3" style={{ color: 'var(--color-ink)' }}>{post.title}</h2>
              <div className="relative">
                <p
                  className={`text-[20px] leading-relaxed mb-1 whitespace-pre-wrap break-words ${expandedIds.has(post.id) ? '' : 'line-clamp-5'}`}
                  style={{ color: 'var(--color-body)' }}
                >
                  {post.content}
                </p>
                <button
                  onClick={() => toggleExpand(post.id)}
                  className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70 mb-4"
                  style={{ color: 'var(--color-accent)' }}
                >
                  {expandedIds.has(post.id) ? '收起' : '展开全文'}
                </button>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4 flex-wrap">
                <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>作者: {post.author_username}</span>
                <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>审核员: {post.reviewer_username}</span>
                <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(post.created_at).toLocaleString('zh-CN')}</span>
                {post.privacy_type && post.privacy_type !== 'public' && <span className="text-[18px]">{post.privacy_type === 'key_protected' ? '🔒' : post.privacy_type === 'self_only' ? '👁️' : '👥'}</span>}
              </div>
                <div className="flex gap-2">
                  {canReview(post) ? (<>
                  <button onClick={() => handleReview(post.id, 'approved')} className="px-5 py-1.5 text-[20px] font-medium text-white rounded-lg transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>通过</button>
                  <button onClick={() => handleReview(post.id, 'rejected')} className="px-5 py-1.5 text-[20px] font-medium text-white rounded-lg transition-colors duration-200" style={{ background: 'var(--color-error)' }}>拒绝</button>
                  </>) : (
                  <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>等待 {post.reviewer_username} 审核</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
