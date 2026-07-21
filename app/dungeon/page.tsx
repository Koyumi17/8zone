'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase';

type Punishment = {
  id: number;
  username: string;
  student_id: string | null;
  reason: string;
  punishment_type: string;
  punishment_duration: string | null;
  punishment_result: string;
  admin_admonition: string | null;
  issued_by: string;
  created_at: string;
  is_pinned?: boolean;
};

type Announcement = {
  id: number;
  title: string;
  content: string;
  author_id: string;
  created_at: string;
  updated_at: string;
  _type: 'announcement';
};

const TYPE_LABELS: Record<string, string> = {
  permanent_ban: '死刑',
  timed_ban: '有期徒刑',
  mute: '禁言',
};

const TYPE_COLORS: Record<string, string> = {
  permanent_ban: 'var(--color-error)',
  timed_ban: 'var(--color-warning)',
  mute: 'var(--color-accent-blue)',
};

function DungeonContent() {
  const [punishments, setPunishments] = useState<Punishment[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();
  const searchParams = useSearchParams();
  const pinnedOnly = searchParams.get('pinned') === 'true';

  useEffect(() => {
    const fetch = async () => {
      let query = supabase.from('dungeon_punishments').select('*');
      if (pinnedOnly) query = query.eq('is_pinned', true);
      query = query.order('is_pinned', { ascending: false }).order('created_at', { ascending: false });
      const [pRes, aRes] = await Promise.all([
        query,
        pinnedOnly ? supabase.from('site_announcements').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
      ]);
      setPunishments(pRes.data || []);
      setAnnouncements((aRes.data || []).map(a => ({ ...a, _type: 'announcement' as const })));
      setLoading(false);
    };
    fetch();
  }, [supabase, pinnedOnly]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-24">
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="animate-pulse p-6" style={{ background: 'var(--color-surface)' }}>
              <div className="h-6 w-1/3 mb-3" style={{ background: 'var(--color-hairline)' }} />
              <div className="h-4 w-1/2" style={{ background: 'var(--color-canvas)' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-24">
      <Link href="/" className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回首页</Link>

      <div className="mb-12">
        <h1 className="font-[family-name:var(--font-heading)] text-[36px] sm:text-[48px] font-normal tracking-[-0.02em] leading-[1.1]" style={{ color: 'var(--color-ink)' }}>
          {pinnedOnly ? '公示置顶' : '地牢'}
        </h1>
        <p className="font-[family-name:var(--font-body)] text-[20px] mt-2" style={{ color: 'var(--color-muted)' }}>
          {pinnedOnly ? '全站公告 · 置顶公示' : '封禁与处罚公示'}
        </p>
      </div>

      {/* 全站公告（仅 pinnedOnly 模式显示） */}
      {pinnedOnly && announcements.map(a => (
        <Link key={`a-${a.id}`} href={`/announcements/${a.id}`} className="block p-6 mb-4 card-lift" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-accent)' }}>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[20px]">📢</span>
            <span className="font-[family-name:var(--font-heading)] text-[24px] font-normal" style={{ color: 'var(--color-ink)' }}>{a.title}</span>
            <span className="px-2 py-0.5 text-[16px] font-medium ml-auto" style={{ background: 'var(--color-accent)', color: 'white' }}>全站公告</span>
          </div>
          <p className="font-[family-name:var(--font-body)] text-[20px] leading-relaxed line-clamp-3 mb-3" style={{ color: 'var(--color-body)' }}>{a.content}</p>
          <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(a.created_at).toLocaleDateString('zh-CN')}</span>
        </Link>
      ))}

      {pinnedOnly && announcements.length === 0 && punishments.length === 0 ? (
        <div className="text-center py-24">
          <p className="text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无公告或置顶公示</p>
        </div>
      ) : !pinnedOnly && punishments.length === 0 ? (
        <div className="text-center py-24">
          <p className="text-[20px]" style={{ color: 'var(--color-muted)' }}>地牢空空如也</p>
          <p className="mt-1 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无受处罚人员</p>
        </div>
      ) : (
        <div className="space-y-4">
          {punishments.map((p) => (
            <div key={p.id} className="p-6" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
              {/* Header */}
              <div className="flex items-center justify-between mb-4 pb-4" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
                <div className="flex items-center gap-3">
                  {p.is_pinned && (
                    <span className="text-[20px]" style={{ color: 'var(--color-accent)' }}>📌</span>
                  )}
                  <span className="font-[family-name:var(--font-heading)] text-[24px] font-normal" style={{ color: 'var(--color-ink)' }}>
                    {p.username}
                  </span>
                  {p.student_id && (
                    <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>({p.student_id})</span>
                  )}
                </div>
                <span
                  className="px-3 py-1 text-[20px] font-medium"
                  style={{
                    color: TYPE_COLORS[p.punishment_type] || 'var(--color-muted)',
                    background: 'var(--color-surface)',
                  }}
                >
                  {TYPE_LABELS[p.punishment_type] || p.punishment_type}
                </span>
              </div>

              {/* Details */}
              <div className="space-y-3 text-[20px]">
                <div className="flex">
                  <span className="flex-shrink-0 font-medium" style={{ color: 'var(--color-muted)', width: '7em' }}>受处罚原因</span>
                  <span style={{ color: 'var(--color-ink)' }}>{p.reason}</span>
                </div>
                <div className="flex">
                  <span className="flex-shrink-0 font-medium" style={{ color: 'var(--color-muted)', width: '7em' }}>处罚结果</span>
                  <span style={{ color: TYPE_COLORS[p.punishment_type] || 'var(--color-body)', fontWeight: 550 }}>{p.punishment_result}</span>
                </div>
                {p.admin_admonition && (
                  <div className="flex">
                    <span className="flex-shrink-0 font-medium" style={{ color: 'var(--color-muted)', width: '7em' }}>管理员告诫</span>
                    <span style={{ color: 'var(--color-body)' }}>{p.admin_admonition}</span>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between mt-4 pt-4" style={{ borderTop: '1px solid var(--color-hairline)' }}>
                <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>
                  签发：{p.issued_by}
                </span>
                <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>
                  {new Date(p.created_at).toLocaleDateString('zh-CN')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DungeonPage() {
  return (
    <Suspense fallback={<div className="max-w-3xl mx-auto px-6 py-24"><p className="text-center text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p></div>}>
      <DungeonContent />
    </Suspense>
  );
}
