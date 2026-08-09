'use client';

import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/components/ToastProvider';

type Announcement = {
  id: number; title: string; content: string; author_id: string;
  author_username?: string; created_at: string; updated_at: string;
};
type Comment = {
  id: number; content: string; created_at: string; author_id: string;
  author_username?: string;
};

export default function AnnouncementDetailPage() {
  const params = useParams(); const router = useRouter();
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [isTouch] = useState(() => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
  const submittingRef = useRef(false);
  const supabase = createClient();
  const { user, profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const id = params.id as string;
  const { toast } = useToast();

  useEffect(() => {
    if (!id) return;
    const fetchData = async () => {
      const { data: a } = await supabase.from('site_announcements').select('*').eq('id', id).single();
      if (!a) { router.push('/dungeon?pinned=true'); return; }
      const { data: profileData } = await supabase.from('profiles').select('username').eq('id', a.author_id).single();
      setAnnouncement({ ...a, author_username: profileData?.username || '未知用户' });
      fetchComments();
      setLoading(false);
    };
    const fetchComments = async () => {
      const { data } = await supabase.from('announcement_comments').select('*').eq('announcement_id', id).order('created_at', { ascending: true });
      if (!data || data.length === 0) { setComments([]); return; }
      const authorIds = [...new Set(data.map(c => c.author_id))];
      const { data: profiles } = await supabase.from('profiles').select('id, username').in('id', authorIds);
      const um = new Map<string, string>();
      profiles?.forEach((p: { id: string; username: string }) => um.set(p.id, p.username));
      setComments(data.map(c => ({ ...c, author_username: um.get(c.author_id) || '未知用户' })));
    };
    fetchData();
  }, [id, supabase, router]);

  const handleComment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submittingRef.current) return;
    const trimmed = newComment.trim();
    if (!trimmed || trimmed.length > 2000) return;
    if (!user) { router.push('/auth'); return; }
    submittingRef.current = true; setSubmitting(true);
    const { error } = await supabase.from('announcement_comments').insert({
      announcement_id: Number(id), author_id: user.id, content: trimmed,
    });
    if (error) { toast(error.message, 'error'); setSubmitting(false); submittingRef.current = false; return; }
    setNewComment('');
    // Refresh comments
    const { data } = await supabase.from('announcement_comments').select('*').eq('announcement_id', id).order('created_at', { ascending: true });
    if (data) {
      const authorIds = [...new Set(data.map(c => c.author_id))];
      const { data: profiles } = await supabase.from('profiles').select('id, username').in('id', authorIds);
      const um = new Map<string, string>();
      profiles?.forEach((p: { id: string; username: string }) => um.set(p.id, p.username));
      setComments(data.map(c => ({ ...c, author_username: um.get(c.author_id) || '未知用户' })));
    }
    setSubmitting(false); submittingRef.current = false;
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!window.confirm('确定删除此评论吗？')) return;
    await supabase.from('announcement_comments').delete().eq('id', commentId);
    setComments(prev => prev.filter(c => c.id !== commentId));
  };

  const handleDeleteAnnouncement = async () => {
    if (!window.confirm('确定删除此公告吗？所有评论也会被删除。')) return;
    await supabase.from('site_announcements').delete().eq('id', id);
    router.push('/dungeon?pinned=true');
  };

  if (loading) return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <div className="animate-pulse space-y-4">
        <div className="h-4 w-16" style={{ background: 'var(--color-hairline)' }} />
        <div className="p-4 sm:p-8 space-y-4" style={{ background: 'var(--color-surface)' }}>
          <div className="h-8 w-2/3" style={{ background: 'var(--color-hairline)' }} />
          <div className="h-4 w-48" style={{ background: 'var(--color-canvas)' }} />
          <div className="space-y-2 pt-4" style={{ borderTop: '1px solid var(--color-hairline)' }}>
            <div className="h-4 w-full" style={{ background: 'var(--color-canvas)' }} />
            <div className="h-4 w-3/4" style={{ background: 'var(--color-canvas)' }} />
          </div>
        </div>
      </div>
    </div>
  );

  if (!announcement) return null;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <Link href="/dungeon?pinned=true" className="font-[family-name:var(--font-heading)] text-[16px] sm:text-[20px] inline-block mb-6 sm:mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回公示置顶</Link>

      <article className="p-4 sm:p-8 mb-6 sm:mb-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <div className="flex items-center gap-2 mb-4 sm:mb-6">
          <span className="text-[16px] sm:text-[20px]" style={{ color: 'var(--color-accent)' }}>📢</span>
          <h1 className="font-[family-name:var(--font-heading)] text-[24px] sm:text-[28px] md:text-[36px] font-normal tracking-[-0.02em] leading-[1.15]" style={{ color: 'var(--color-ink)' }}>{announcement.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[14px] sm:text-[20px] mb-6 sm:mb-8 pb-6 sm:pb-8" style={{ color: 'var(--color-muted)', borderBottom: '1px solid var(--color-hairline)' }}>
          <button onClick={() => router.push(`/profile/${announcement.author_id}`)} className="font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-body)' }}>{announcement.author_username}</button>
          <span>·</span>
          <span>{new Date(announcement.created_at).toLocaleString('zh-CN')}</span>
          <span>·</span>
          <span className="px-2 py-0.5 text-[14px] sm:text-[20px] font-medium" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }}>全站公告</span>
          {isAdmin && <><span>·</span><button onClick={handleDeleteAnnouncement} className="font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-error)' }}>删除</button></>}
        </div>
        <div className="font-[family-name:var(--font-body)] text-[16px] sm:text-[20px] leading-relaxed whitespace-pre-wrap break-words" style={{ color: 'var(--color-ink)' }}>
          {announcement.content}
        </div>
      </article>

      {/* Comments */}
      <section className="p-4 sm:p-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <h2 className="font-[family-name:var(--font-heading)] text-[18px] sm:text-[20px] font-medium mb-4 sm:mb-6" style={{ color: 'var(--color-ink)' }}>评论 ({comments.length})</h2>
        {user ? (
          <form onSubmit={handleComment} className="mb-6 sm:mb-8">
            <textarea value={newComment} onChange={(e) => setNewComment(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { if (e.altKey || e.shiftKey) { e.preventDefault(); const t = e.currentTarget; const s = t.selectionStart; const v = newComment; const nv = v.slice(0, s) + '\n' + v.slice(t.selectionEnd); setNewComment(nv); setTimeout(() => { t.selectionStart = t.selectionEnd = s + 1; }, 0); } else if (!isTouch) { e.preventDefault(); handleComment(); } } }} className="w-full px-3 sm:px-4 py-2.5 sm:py-3 text-[16px] sm:text-[20px] resize-none transition-all duration-200 mb-1" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder={isTouch ? "写下你的评论..." : "写下你的评论...（Enter 发送 · Shift+Enter 换行）"} rows={3} maxLength={2000} required />
            <div className="flex justify-between items-center mb-2">
              <span className="text-[14px] sm:text-[20px]" style={{ color: newComment.length > 1800 ? 'var(--color-error)' : 'var(--color-muted)' }}>{newComment.length}/2000</span>
              <button type="submit" disabled={submitting || newComment.length > 2000} className="inline-flex items-center justify-center h-8 sm:h-10 px-4 sm:px-5 text-[14px] sm:text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>{submitting ? '发表中...' : '发表评论'}</button>
            </div>
          </form>
        ) : (
          <div className="mb-6 sm:mb-8 text-center text-[16px] sm:text-[20px] py-4 sm:py-6" style={{ background: 'var(--color-surface)', color: 'var(--color-muted)' }}>
            <Link href="/auth" className="font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>登录</Link> 后即可发表评论
          </div>
        )}
        {comments.length === 0 ? (
          <p className="text-center text-[16px] sm:text-[20px] py-6 sm:py-8" style={{ color: 'var(--color-muted)' }}>暂无评论</p>
        ) : (
          <div className="space-y-4 sm:space-y-5">
            {comments.map(c => (
              <div key={c.id} className="pb-4 sm:pb-5" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] sm:text-[20px] font-medium" style={{ color: 'var(--color-ink)' }}>{c.author_username}</span>
                    <span className="text-[12px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(c.created_at).toLocaleString('zh-CN')}</span>
                  </div>
                  {(isAdmin || user?.id === c.author_id) && (
                    <button onClick={() => handleDeleteComment(c.id)} className="text-[14px] sm:text-[20px] text-red-500 hover:text-red-600 transition-colors duration-200">删除</button>
                  )}
                </div>
                <p className="font-[family-name:var(--font-body)] text-[16px] sm:text-[20px] leading-relaxed whitespace-pre-wrap break-words" style={{ color: 'var(--color-body)' }}>{c.content}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
