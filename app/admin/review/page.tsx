'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { sendNotification } from '@/lib/notifications';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';

type PendingPost = { id: number; title: string; content: string; created_at: string; author_id: string; author_username?: string; reviewer_id?: string; reviewer_username?: string; privacy_type?: string; access_key?: string; board_id?: number | null; board_name?: string; tags?: { id: number; name: string; is_admin_only: boolean }[]; };
type TagRequest = { id: number; name: string; requested_by: string; requester_username?: string; status: string; created_at: string };

export default function ReviewPage() {
  const [posts, setPosts] = useState<PendingPost[]>([]); const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [overflowIds, setOverflowIds] = useState<Set<number>>(new Set());
  const contentRefs = useRef<Map<number, HTMLParagraphElement>>(new Map());
  const toggleExpand = (id: number) => setExpandedIds(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  const { user, profile } = useAuth(); const isReviewer = profile?.role === 'admin' || profile?.role === 'moderator';
  const isAdmin = profile?.role === 'admin';
  const { webmasterUsername } = useSiteConfig(); const isWebmaster = profile?.role === 'admin' && profile?.username === webmasterUsername;
  const [reviewType, setReviewType] = useState<'posts' | 'tags'>('posts');
  const [tagRequests, setTagRequests] = useState<TagRequest[]>([]);
  const [tagsLoading, setTagsLoading] = useState(false);
  const [keyInputs, setKeyInputs] = useState<Record<number, string>>({});
  const [verifiedKeys, setVerifiedKeys] = useState<Set<number>>(new Set());
  const [keyErrors, setKeyErrors] = useState<Record<number, string>>({});
  const router = useRouter(); const supabase = createClient();

  useEffect(() => { const cr = async () => { if (!user) { router.push('/auth'); return; } if (!profile || (profile.role !== 'admin' && profile.role !== 'moderator')) { router.push('/'); return; } const { data, error } = await supabase.from('forum_posts').select('id, title, content, created_at, author_id, reviewer_id, privacy_type, access_key, board_id').eq('status', 'pending').order('created_at', { ascending: false }); if (error) { console.error('获取待审核帖子失败:', error.message); return; } const allData = data || []; const filtered = allData.filter(p => { if (!p.reviewer_id) return true; if (p.reviewer_id === user.id) return true; return false; }); const allUserIds = [...new Set([...filtered.map(p => p.author_id), ...filtered.map(p => p.reviewer_id).filter(Boolean)])]; const [profilesRes, boardsRes, tagsRes] = await Promise.all([ allUserIds.length > 0 ? supabase.from('profiles').select('id, username').in('id', allUserIds as string[]) : Promise.resolve({ data: [] }), supabase.from('forum_boards').select('id, name, slug'), supabase.from('post_tags').select('post_id, tag_id, tags!inner(id, name, is_admin_only)').in('post_id', filtered.map(p => p.id)), ]); const usernameMap = new Map<string, string>(); profilesRes.data?.forEach((p: { id: string; username: string }) => usernameMap.set(p.id, p.username)); const boardMap = new Map<number, string>(); boardsRes.data?.forEach((b: { id: number; name: string }) => boardMap.set(b.id, b.name)); const tagMap = new Map<number, { id: number; name: string; is_admin_only: boolean }[]>(); tagsRes.data?.forEach((r: any) => { if (!tagMap.has(r.post_id)) tagMap.set(r.post_id, []); tagMap.get(r.post_id)!.push(r.tags); }); setPosts(filtered.map(p => ({ ...p, author_username: usernameMap.get(p.author_id) || '未知用户', reviewer_username: p.reviewer_id ? (usernameMap.get(p.reviewer_id) || '未知') : undefined, board_name: p.board_id ? boardMap.get(p.board_id) : undefined, tags: tagMap.get(p.id) || [], }))); setLoading(false); }; cr(); }, [supabase, router, user, profile, webmasterUsername]);

  const canReview = (post: PendingPost) => {
    if (!profile) return false;
    if (post.author_id === user?.id && !isWebmaster) return false; // 只有站长能审自己的
    if (isWebmaster) return true; // 站长能审所有
    if (!post.reviewer_id) return true; // 随机分配，所有审核员可审
    return post.reviewer_id === user?.id; // 指定审核员，只有该审核员可审
  };

  const handleReview = async (postId: number, status: 'approved' | 'rejected') => {
    const post = posts.find(p => p.id === postId);
    if (post && !canReview(post)) return;
    const label = status === 'approved' ? '通过' : '拒绝';
    if (!window.confirm(`确定${label}该帖子吗？`)) return;
    // 审核时记录审核人
    await supabase.from('forum_posts').update({ status, reviewer_id: user!.id }).eq('id', postId);
    if (post) {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || '';
      const reviewerName = profile?.username || '管理员';
      await sendNotification({ recipient_id: post.author_id, sender_name: reviewerName, type: status === 'approved' ? 'post_approved' : 'post_rejected', title: status === 'approved' ? '帖子审核通过' : '帖子未通过审核', content: status === 'approved' ? `${reviewerName} 通过了你的帖子《${post.title}》` : `${reviewerName} 拒绝了你的帖子《${post.title}》，请修改后重试`, link: status === 'approved' ? `/forum/${postId}` : undefined }, token);
    }
    setPosts(posts.filter(p => p.id !== postId));
  };

  const fetchTagRequests = async () => {
    setTagsLoading(true);
    const { data } = await supabase.from('tag_requests').select('*').eq('status', 'pending').order('created_at', { ascending: false });
    const reqs = (data || []) as TagRequest[];
    if (reqs.length > 0) {
      const userIds = [...new Set(reqs.map(r => r.requested_by))];
      const { data: profiles } = await supabase.from('profiles').select('id, username').in('id', userIds);
      const um = new Map(); profiles?.forEach((p: any) => um.set(p.id, p.username));
      setTagRequests(reqs.map(r => ({ ...r, requester_username: um.get(r.requested_by) || '未知' })));
    } else setTagRequests([]);
    setTagsLoading(false);
  };

  useEffect(() => { if (reviewType === 'tags' && isAdmin) { fetchTagRequests(); } }, [reviewType, isAdmin]);

  const handleTagRequest = async (reqId: number, status: 'approved' | 'rejected') => {
    if (!window.confirm(`确定${status === 'approved' ? '通过' : '拒绝'}此标签请求吗？`)) return;
    const req = tagRequests.find(r => r.id === reqId);
    if (!req) return;
    await supabase.from('tag_requests').update({ status }).eq('id', reqId);
    if (status === 'approved') {
      await supabase.from('tags').insert({ name: req.name, is_admin_only: false });
    }
    setTagRequests(prev => prev.filter(r => r.id !== reqId));
  };

  // Detect content overflows for expand button
  useEffect(() => {
    const overflows = new Set<number>();
    contentRefs.current.forEach((el, id) => {
      if (!expandedIds.has(id) && el.scrollHeight > el.clientHeight) {
        overflows.add(id);
      }
    });
    setOverflowIds(overflows);
  }, [posts, expandedIds]);

  if (loading) return <p className="text-center py-8" style={{ color: 'var(--color-muted)' }}>验证权限中...</p>;
  if (!isReviewer) return null;

  return (
    <div className="max-w-4xl mx-auto px-6 py-24">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[36px] font-normal tracking-[-0.02em] leading-[1.1] mb-6" style={{ color: 'var(--color-ink)' }}>内容审核</h1>

      {/* 审核类型下拉菜单 */}
      <div className="mb-8">
        <select
          value={reviewType}
          onChange={(e) => setReviewType(e.target.value as 'posts' | 'tags')}
          className="px-4 py-2 text-[20px] appearance-none cursor-pointer"
          style={{
            background: 'var(--color-canvas)',
            border: '1px solid var(--color-hairline)',
            color: 'var(--color-ink)',
            fontFamily: 'var(--font-body)',
            backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M6 8L1 3h10z' fill='%23666'/%3E%3C/svg%3E")`,
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'right 12px center',
            paddingRight: '36px',
            borderRadius: '8px',
          }}
        >
          <option value="posts">📄 帖子审核 ({posts.length})</option>
          {isAdmin && <option value="tags">🏷️ 标签审核</option>}
        </select>
      </div>

      {reviewType === 'posts' && (
      <>
      {posts.length === 0 ? <p className="text-center py-16 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无待审核帖子</p> : (
        <div className="space-y-4">
          {posts.map((post) => (
            <div key={post.id} className="rounded-xl p-6" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
              <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-3" style={{ color: 'var(--color-ink)' }}>{post.title}</h2>
              {post.privacy_type === 'key_protected' && !post.reviewer_id && !verifiedKeys.has(post.id) ? (
                <div className="mb-4">
                  <p className="text-[20px] mb-3 font-medium" style={{ color: '#D97757' }}>需输入密钥方可审核</p>
                  <div className="flex gap-2 mb-2">
                    <input type="text" value={keyInputs[post.id] || ''} onChange={(e) => setKeyInputs(prev => ({ ...prev, [post.id]: e.target.value }))}
                      className="flex-1 px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="输入密钥" />
                    <button onClick={() => {
                      if (keyInputs[post.id]?.trim() === post.access_key) {
                        setVerifiedKeys(prev => new Set(prev).add(post.id));
                        setKeyErrors(prev => { const n = {...prev}; delete n[post.id]; return n; });
                      } else {
                        setKeyErrors(prev => ({ ...prev, [post.id]: '密钥错误' }));
                      }
                    }} className="px-4 py-2 text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>验证</button>
                  </div>
                  {keyErrors[post.id] && <p className="text-[20px] text-red-500">{keyErrors[post.id]}</p>}
                </div>
              ) : (
              <div className="relative">
                <p
                  ref={(el) => { if (el) contentRefs.current.set(post.id, el); else contentRefs.current.delete(post.id); }}
                  className={`text-[20px] leading-relaxed mb-1 whitespace-pre-wrap break-words ${expandedIds.has(post.id) ? '' : 'line-clamp-5'}`}
                  style={{ color: 'var(--color-body)' }}
                >
                  {post.content}
                </p>
                {overflowIds.has(post.id) && (
                <button
                  onClick={() => toggleExpand(post.id)}
                  className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70 mb-4"
                  style={{ color: 'var(--color-accent)' }}
                >
                  {expandedIds.has(post.id) ? '收起' : '展开全文'}
                </button>
                )}
              </div>
              )}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 flex-wrap">
                {post.board_name && <span className="text-[20px] px-1.5 py-0.5" style={{ color: 'var(--color-accent)', background: 'var(--color-surface)' }}>{post.board_name}</span>}
                {post.tags && post.tags.length > 0 && post.tags.map(t => (
                  <span key={t.id} className="text-[20px] px-1.5 py-0.5" style={{ color: t.is_admin_only ? 'var(--color-error)' : 'var(--color-muted)', background: 'var(--color-surface)' }}>#{t.name}</span>
                ))}
                <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>
                  作者: {post.author_id === user?.id ? post.author_username : '***'}
                </span>
                {post.reviewer_id && <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>指定审核: {post.reviewer_username}</span>}
                <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(post.created_at).toLocaleString('zh-CN')}</span>
              </div>
                <div className="flex gap-2">
                  {canReview(post) ? (<>
                  <button onClick={() => handleReview(post.id, 'approved')} className="px-5 py-1.5 text-[20px] font-medium text-white rounded-lg transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>通过</button>
                  <button onClick={() => handleReview(post.id, 'rejected')} className="px-5 py-1.5 text-[20px] font-medium text-white rounded-lg transition-colors duration-200" style={{ background: 'var(--color-error)' }}>拒绝</button>
                  </>) : post.reviewer_id ? (
                  <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>等待 {post.reviewer_username} 审核</span>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      </>
      )}

      {reviewType === 'tags' && isAdmin && (
      <>
        {tagsLoading ? (
          <p className="text-center py-8 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>
        ) : tagRequests.length === 0 ? (
          <p className="text-center py-16 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无待审核标签请求</p>
        ) : (
          <div className="space-y-2">
            {tagRequests.map(req => (
              <div key={req.id} className="flex items-center justify-between p-4 rounded-xl" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="text-[20px] font-medium" style={{ color: 'var(--color-ink)' }}>#{req.name}</span>
                  <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>请求人: {req.requester_username}</span>
                  <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(req.created_at).toLocaleDateString('zh-CN')}</span>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleTagRequest(req.id, 'approved')} className="px-4 py-1.5 text-[20px] font-medium text-white rounded-lg transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>通过</button>
                  <button onClick={() => handleTagRequest(req.id, 'rejected')} className="px-4 py-1.5 text-[20px] font-medium text-white rounded-lg transition-colors duration-200" style={{ background: 'var(--color-error)' }}>拒绝</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </>
      )}
    </div>
  );
}
