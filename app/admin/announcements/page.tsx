'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { fetchForViewer } from '@/lib/read-api-client';
import { useToast } from '@/components/ToastProvider';

type Announcement = {
  id: number;
  title: string;
  content: string;
  author_id: string;
  created_at: string;
  updated_at: string;
};

export default function AdminAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const router = useRouter();
  const supabase = createClient();
  const { user, profile, loading: authLoading } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const { toast } = useToast();

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push('/auth'); return; }
    if (!isAdmin) { router.push('/'); return; }
    fetchAnnouncements();
  }, [user, profile, authLoading]);

  const fetchAnnouncements = async () => {
    try {
      const res = await fetchForViewer('/api/admin/announcements');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setAnnouncements(data.announcements || []);
    } catch (error) {
      console.error('加载公告失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) { toast('标题和内容不能为空', 'warning'); return; }
    setSubmitting(true);

    if (editingId) {
      const { error } = await supabase.from('site_announcements')
        .update({ title: title.trim(), content: content.trim(), updated_at: new Date().toISOString() })
        .eq('id', editingId);
      if (error) { toast(error.message, 'error'); setSubmitting(false); return; }
      toast('公告已更新', 'success');
      setEditingId(null);
    } else {
      const { error } = await supabase.from('site_announcements')
        .insert({ title: title.trim(), content: content.trim(), author_id: user!.id });
      if (error) { toast(error.message, 'error'); setSubmitting(false); return; }
      toast('公告已发布', 'success');
    }

    setTitle('');
    setContent('');
    setSubmitting(false);
    fetchAnnouncements();
  };

  const handleEdit = (a: Announcement) => {
    setEditingId(a.id);
    setTitle(a.title);
    setContent(a.content);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('确定删除此公告？相关评论也会被删除。')) return;
    await supabase.from('site_announcements').delete().eq('id', id);
    setAnnouncements(prev => prev.filter(a => a.id !== id));
    toast('公告已删除', 'success');
  };

  if (!user || !isAdmin) return null;
  if (loading) return <p className="text-center py-24 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  return (
    <div className="page-shell">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[16px] sm:text-[20px] inline-block mb-6 sm:mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] md:text-[48px] font-normal tracking-[-0.02em] leading-[1.1] mb-8 sm:mb-10" style={{ color: 'var(--color-ink)' }}>全站公告</h1>

      {/* Form */}
      <form onSubmit={handleSubmit} className="p-4 sm:p-6 mb-8 sm:mb-10 space-y-4" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <h2 className="font-[family-name:var(--font-heading)] text-[20px] sm:text-[24px] font-normal" style={{ color: 'var(--color-ink)' }}>
          {editingId ? '编辑公告' : '发布新公告'}
        </h2>
        <div>
          <label className="block text-[16px] sm:text-[20px] font-medium mb-1.5" style={{ color: 'var(--color-ink)' }}>标题</label>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-[16px] sm:text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="公告标题" required />
        </div>
        <div>
          <label className="block text-[16px] sm:text-[20px] font-medium mb-1.5" style={{ color: 'var(--color-ink)' }}>内容</label>
          <textarea value={content} onChange={(e) => setContent(e.target.value)} className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-[16px] sm:text-[20px] resize-none" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} rows={6} placeholder="公告内容..." required />
        </div>
        <div className="flex gap-3">
          <button type="submit" disabled={submitting} className="px-4 sm:px-6 py-2 text-[16px] sm:text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: editingId ? 'var(--color-accent-blue)' : 'var(--color-accent)' }}>
            {submitting ? '提交中...' : editingId ? '更新公告' : '发布公告'}
          </button>
          {editingId && (
            <button type="button" onClick={() => { setEditingId(null); setTitle(''); setContent(''); }} className="px-4 sm:px-6 py-2 text-[16px] sm:text-[20px] font-medium transition-colors duration-200" style={{ color: 'var(--color-muted)', border: '1px solid var(--color-hairline)' }}>取消编辑</button>
          )}
        </div>
      </form>

      {/* List */}
      <h2 className="font-[family-name:var(--font-heading)] text-[20px] sm:text-[24px] font-normal mb-4" style={{ color: 'var(--color-ink)' }}>已发布公告 ({announcements.length})</h2>
      {announcements.length === 0 ? (
        <p className="text-center py-8 text-[16px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无公告</p>
      ) : (
        <div className="space-y-2">
          {announcements.map(a => (
            <div key={a.id} className="flex items-center justify-between p-3 sm:p-4" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
              <div>
                <span className="font-[family-name:var(--font-heading)] text-[16px] sm:text-[20px]" style={{ color: 'var(--color-ink)' }}>{a.title}</span>
                <span className="text-[14px] sm:text-[20px] ml-2 sm:ml-3" style={{ color: 'var(--color-muted)' }}>{new Date(a.created_at).toLocaleDateString('zh-CN')}</span>
              </div>
              <div className="flex items-center gap-2 sm:gap-3">
                <Link href={`/announcements/${a.id}`} className="text-[14px] sm:text-[20px] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>查看</Link>
                <button onClick={() => handleEdit(a)} className="text-[14px] sm:text-[20px] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-body)' }}>编辑</button>
                <button onClick={() => handleDelete(a.id)} className="text-[14px] sm:text-[20px] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-error)' }}>删除</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
