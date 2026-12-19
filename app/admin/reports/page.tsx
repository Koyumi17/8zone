'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { fetchForViewer } from '@/lib/read-api-client';
import { useToast } from '@/components/ToastProvider';
import { useConfirmModal } from '@/components/ConfirmModal';
import { sendNotification } from '@/lib/notifications';

type Report = {
  id: number; target_type: string; target_id: string; reporter_id: string;
  reason: string; status: string; created_at: string; resolution_note?: string;
  reporter_username?: string; target_username?: string; target_link?: string;
  target_owner_id?: string; // 被举报内容的作者ID（用于判断是否本人）
};

export default function AdminReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter(); const supabase = createClient();
  const { user, profile, loading: authLoading } = useAuth();
  const isReviewer = profile?.role === 'admin' || profile?.role === 'moderator';
  const { toast } = useToast();
  const { prompt } = useConfirmModal();

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push('/auth'); return; }
    if (!isReviewer) { router.push('/'); return; }
    fetchReports();
  }, [user, profile, authLoading]);

  const fetchReports = async () => {
    try {
      const res = await fetchForViewer('/api/admin/reports');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setReports(data.reports || []);
    } catch (error) {
      console.error('加载举报失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleResolve = async (report: Report) => {
    const note = await prompt('请填写处理方式（将通知举报人）：', '处理举报', { inputType: 'textarea', placeholder: '处理方式...' });
    if (note === null) return;
    if (!note.trim()) { toast('请填写处理方式', 'error'); return; }

    await supabase.from('reports').update({ status: 'resolved', resolution_note: note.trim() }).eq('id', report.id);
    setReports(prev => prev.map(r => r.id === report.id ? { ...r, status: 'resolved' } : r));

    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token || '';
    const handlerName = profile?.username || '管理员';
    await sendNotification({
      recipient_id: report.reporter_id,
      sender_name: handlerName,
      type: 'report_resolved',
      title: '你的举报已被处理',
      content: `${handlerName} 处理了你对「${report.target_username}」的举报。\n处理方式：${note.trim()}\n原举报理由：${report.reason}`,
      link: report.target_link,
    }, token);

    toast('已处理并通知举报人', 'success');
  };

  const handleDismiss = async (report: Report) => {
    const note = await prompt('请填写驳回理由（将通知举报人）：', '驳回举报', { inputType: 'textarea', placeholder: '驳回理由...' });
    if (note === null) return;
    if (!note.trim()) { toast('请填写驳回理由', 'error'); return; }

    await supabase.from('reports').update({ status: 'dismissed', resolution_note: note.trim() }).eq('id', report.id);
    setReports(prev => prev.map(r => r.id === report.id ? { ...r, status: 'dismissed' } : r));

    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token || '';
    const handlerName = profile?.username || '管理员';
    await sendNotification({
      recipient_id: report.reporter_id,
      sender_name: handlerName,
      type: 'report_dismissed',
      title: '你的举报已被驳回',
      content: `${handlerName} 驳回了你对「${report.target_username}」的举报。\n驳回理由：${note.trim()}\n原举报理由：${report.reason}`,
      link: report.target_link,
    }, token);

    toast('已驳回并通知举报人', 'success');
  };

  const TARGET_LABELS: Record<string, string> = { user: '用户', post: '帖子', comment: '评论' };

  if (!user || !isReviewer) return null;
  if (loading) return <p className="text-center py-24 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  return (
    <div className="page-shell">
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
                    <a href={r.target_link} target="_blank" rel="noopener noreferrer" className="font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>
                      {r.target_owner_id === user?.id ? r.target_username : '***'}
                    </a>
                  ) : (
                    <span style={{ color: 'var(--color-muted)' }}>{r.target_owner_id === user?.id ? r.target_username : '***'}</span>
                  )}
                  <span style={{ color: r.status === 'pending' ? 'var(--color-warning)' : r.status === 'resolved' ? 'var(--color-accent)' : 'var(--color-muted)' }}>
                    {r.status === 'pending' ? '待处理' : r.status === 'resolved' ? '已处理' : '已驳回'}
                  </span>
                </div>
                <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(r.created_at).toLocaleString('zh-CN')}</span>
              </div>
              <p className="text-[20px] mb-2" style={{ color: 'var(--color-body)' }}>{r.reason}</p>
              {r.resolution_note && r.status !== 'pending' && (
                <p className="text-[20px] mb-2 font-medium" style={{ color: r.status === 'resolved' ? 'var(--color-accent)' : 'var(--color-muted)' }}>
                  {r.status === 'resolved' ? '处理方式' : '驳回理由'}：{r.resolution_note}
                </p>
              )}
              <div className="flex items-center justify-between">
                <a href={`/profile/${r.reporter_id}`} target="_blank" rel="noopener noreferrer" className="text-[20px] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>
                  举报人: {r.reporter_id === user?.id ? r.reporter_username : '***'}
                </a>
                {r.status === 'pending' && (
                  <div className="flex gap-2">
                    <button onClick={() => handleResolve(r)} className="px-3 py-1 text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>已处理</button>
                    <button onClick={() => handleDismiss(r)} className="px-3 py-1 text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-muted)' }}>驳回</button>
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
