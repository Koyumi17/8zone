'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/components/ToastProvider';

type Report = {
  id: number; target_type: string; target_id: string; reporter_id: string;
  reason: string; status: string; created_at: string;
  reporter_username?: string; target_username?: string; target_link?: string;
};

export default function AdminReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter(); const supabase = createClient();
  const { user, profile } = useAuth();
  const isReviewer = profile?.role === 'admin' || profile?.role === 'moderator';
  const { toast } = useToast();

  useEffect(() => {
    if (!user) { router.push('/auth'); return; }
    if (!isReviewer) { router.push('/'); return; }
    fetchReports();
  }, [user, profile]);

  const fetchReports = async () => {
    const { data } = await supabase.from('reports').select('*').order('created_at', { ascending: false });
    const reps = data || [];
    if (reps.length > 0) {
      const allUserIds = new Set<string>();
      reps.forEach(r => { allUserIds.add(r.reporter_id); if (r.target_type === 'user') allUserIds.add(r.target_id); });
      // 获取帖子/评论的作者
      const postIds = reps.filter(r => r.target_type === 'post').map(r => r.target_id);
      const commentIds = reps.filter(r => r.target_type === 'comment').map(r => r.target_id);
      if (postIds.length > 0) {
        const { data: posts } = await supabase.from('forum_posts').select('id, author_id').in('id', postIds);
        posts?.forEach(p => allUserIds.add(p.author_id));
      }
      if (commentIds.length > 0) {
        const { data: comments } = await supabase.from('post_comments').select('id, author_id').in('id', commentIds);
        comments?.forEach(c => allUserIds.add(c.author_id));
      }
      const { data: profiles } = await supabase.from('profiles').select('id, username').in('id', [...allUserIds]);
      const um = new Map(); profiles?.forEach((p: any) => um.set(p.id, p.username));

      // 构建 target_link
      const postAuthorMap = new Map<string, string>(); // postId → authorId
      const commentAuthorMap = new Map<string, string>(); // commentId → authorId
      if (postIds.length > 0) {
        const { data: posts } = await supabase.from('forum_posts').select('id, author_id').in('id', postIds);
        posts?.forEach(p => postAuthorMap.set(String(p.id), p.author_id));
      }
      if (commentIds.length > 0) {
        const { data: comments } = await supabase.from('post_comments').select('id, author_id').in('id', commentIds);
        comments?.forEach(c => commentAuthorMap.set(String(c.id), c.author_id));
      }

      setReports(reps.map(r => {
        let targetUsername = '';
        let targetLink = '';
        if (r.target_type === 'user') { targetUsername = um.get(r.target_id) || '未知'; targetLink = `/profile/${r.target_id}`; }
        else if (r.target_type === 'post') { const aid = postAuthorMap.get(r.target_id); targetUsername = aid ? (um.get(aid) || '未知') + ' 的帖子' : '帖子'; targetLink = `/forum/${r.target_id}`; }
        else if (r.target_type === 'comment') { const aid = commentAuthorMap.get(r.target_id); targetUsername = aid ? (um.get(aid) || '未知') + ' 的评论' : '评论'; targetLink = `/forum/${r.target_id.split('-')[0] || ''}`; }
        return { ...r, reporter_username: um.get(r.reporter_id) || '未知', target_username: targetUsername, target_link: targetLink };
      }));
    } else setReports([]);
    setLoading(false);
  };

  const updateStatus = async (id: number, status: string) => {
    if (!window.confirm(`确定标记为${status === 'resolved' ? '已处理' : '已驳回'}吗？`)) return;
    await supabase.from('reports').update({ status }).eq('id', id);
    setReports(prev => prev.map(r => r.id === id ? { ...r, status } : r));
    toast(status === 'resolved' ? '已处理' : '已驳回', 'success');
  };

  const TARGET_LABELS: Record<string, string> = { user: '用户', post: '帖子', comment: '评论' };

  if (!user || !isReviewer) return null;
  if (loading) return <p className="text-center py-24 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  return (
    <div className="max-w-3xl mx-auto px-6 py-24">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[36px] font-normal tracking-[-0.02em] leading-[1.1] mb-2" style={{ color: 'var(--color-ink)' }}>举报管理</h1>
      <p className="text-[20px] mb-10" style={{ color: 'var(--color-muted)' }}>待处理: {reports.filter(r => r.status === 'pending').length}</p>

      {reports.length === 0 ? (
        <p className="text-center py-16 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无举报</p>
      ) : (
        <div className="space-y-3">
          {reports.map(r => (
            <div key={r.id} className="p-5" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', opacity: r.status !== 'pending' ? 0.5 : 1 }}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-[20px] flex-wrap">
                  <span className="px-2 py-0.5 font-medium" style={{ background: 'var(--color-surface)', color: 'var(--color-body)' }}>{TARGET_LABELS[r.target_type] || r.target_type}</span>
                  {r.target_link ? (
                    <a href={r.target_link} target="_blank" rel="noopener noreferrer" className="font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>{r.target_username}</a>
                  ) : (
                    <span style={{ color: 'var(--color-muted)' }}>{r.target_username}</span>
                  )}
                  <span style={{ color: r.status === 'pending' ? 'var(--color-warning)' : r.status === 'resolved' ? 'var(--color-accent)' : 'var(--color-muted)' }}>
                    {r.status === 'pending' ? '待处理' : r.status === 'resolved' ? '已处理' : '已驳回'}
                  </span>
                </div>
                <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(r.created_at).toLocaleString('zh-CN')}</span>
              </div>
              <p className="text-[20px] mb-2" style={{ color: 'var(--color-body)' }}>{r.reason}</p>
              <div className="flex items-center justify-between">
                <a href={`/profile/${r.reporter_id}`} target="_blank" rel="noopener noreferrer" className="text-[20px] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>举报人: {r.reporter_username}</a>
                {r.status === 'pending' && (
                  <div className="flex gap-2">
                    <button onClick={() => updateStatus(r.id, 'resolved')} className="px-3 py-1 text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>已处理</button>
                    <button onClick={() => updateStatus(r.id, 'dismissed')} className="px-3 py-1 text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-muted)' }}>驳回</button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
