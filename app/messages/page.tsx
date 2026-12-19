'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { fetchForViewer } from '@/lib/read-api-client';

type Notification = { id: number; sender_name: string; sender_avatar: string | null; type: string; title: string; content: string; link: string | null; is_read: boolean; created_at: string; };

export default function MessagesPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]); const [loading, setLoading] = useState(true);
  const router = useRouter(); const supabase = createClient(); const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    let cancelled = false;
    const fn = async () => {
      if (authLoading) return;
      if (!user) { router.push('/auth'); return; }
      try {
        const res = await fetchForViewer('/api/messages');
        if (res.status === 401) { router.push('/auth'); return; }
        if (!res.ok) throw new Error(`消息接口返回 ${res.status}`);
        const data = (await res.json()) as { notifications?: Notification[] };
        if (!cancelled) setNotifications(data.notifications || []);
      } catch (error) {
        console.error('消息加载失败:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fn();
    return () => { cancelled = true; };
  }, [user, authLoading, router]);

  const markAsRead = async (id: number) => { await supabase.from('notifications').update({ is_read: true }).eq('id', id); setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n)); };
  const markAllAsRead = async () => { const unreadIds = notifications.filter(n => !n.is_read).map(n => n.id); if (!unreadIds.length) return; await supabase.from('notifications').update({ is_read: true }).in('id', unreadIds); setNotifications(prev => prev.map(n => ({ ...n, is_read: true }))); };
  const deleteAll = async () => { if (!notifications.length) return; if (!window.confirm('确定删除所有通知？此操作不可撤销。')) return; await supabase.from('notifications').delete().eq('recipient_id', user!.id); setNotifications([]); };

  if (loading) return <p className="text-center py-24 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  return (
    <div className="page-shell">
      <a href="/" className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回首页</a>
      <div className="flex items-center justify-between mb-10">
        <h1 className="font-[family-name:var(--font-heading)] text-[36px] sm:text-[48px] font-normal tracking-[-0.02em] leading-[1.1]" style={{ color: 'var(--color-ink)' }}>消息中心</h1>
        <div className="flex items-center gap-4">
          <button onClick={markAllAsRead} className="font-[family-name:var(--font-heading)] text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>全部已读</button>
          <button onClick={deleteAll} className="font-[family-name:var(--font-heading)] text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-error)' }}>删除所有</button>
        </div>
      </div>
      {notifications.length === 0 ? (
        <p className="text-center py-16 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无消息</p>
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => (
            <div key={item.id} className="rounded-xl p-5 transition-shadow duration-200 hover:shadow-sm" style={{ background: item.is_read ? 'var(--color-canvas)' : 'var(--color-surface)', border: `1px solid ${item.is_read ? 'var(--color-hairline)' : 'var(--color-accent)'}` }}>
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0">{item.sender_avatar ? <Image src={item.sender_avatar} alt="" width={40} height={40} className="rounded-full object-cover" /> : <div className="w-10 h-10 rounded-full flex items-center justify-center text-[20px] font-medium" style={{ background: 'var(--color-hairline)', color: 'var(--color-muted)' }}>{item.sender_name.charAt(0).toUpperCase()}</div>}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between"><p className="text-[16px] sm:text-[20px] font-medium" style={{ color: 'var(--color-ink)' }}>{item.sender_name}</p><span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(item.created_at).toLocaleString('zh-CN')}</span></div>
                  <p className="text-[16px] sm:text-[20px] font-medium mt-1" style={{ color: 'var(--color-ink)' }}>{item.title}</p>
                  <p className="text-[20px] mt-1 leading-relaxed" style={{ color: 'var(--color-body)' }}>{item.content}</p>
                  {item.link && <Link href={item.link} onClick={() => markAsRead(item.id)} className="inline-block mt-2 text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>查看详情</Link>}
                </div>
                {!item.is_read && <button onClick={() => markAsRead(item.id)} className="text-[20px] flex-shrink-0 font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>标记已读</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
