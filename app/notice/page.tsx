'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type BlacklistEntry = {
  id: number;
  ip: string;
  reason: string | null;
  created_at: string;
};

export default function NoticePage() {
  const [blacklist, setBlacklist] = useState<BlacklistEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/api/notice');
        if (!res.ok) throw new Error(`IP 黑名单接口返回 ${res.status}`);
        const data = (await res.json()) as { blacklist?: BlacklistEntry[] };
        if (!cancelled) setBlacklist(data.blacklist || []);
      } catch (error) {
        console.error('IP 黑名单加载失败:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <div className="page-shell space-y-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="animate-pulse p-4" style={{ background: 'var(--color-surface)' }}>
            <div className="h-5 w-1/3 mb-2" style={{ background: 'var(--color-hairline)' }} />
            <div className="h-4 w-1/2" style={{ background: 'var(--color-canvas)' }} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="page-shell">
      <Link href="/" className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回首页</Link>

      <h1 className="font-[family-name:var(--font-heading)] text-[36px] sm:text-[48px] font-normal tracking-[-0.02em] leading-[1.1] mb-12" style={{ color: 'var(--color-ink)' }}>IP 黑名单</h1>

      {blacklist.length === 0 ? (
        <div className="text-center py-24">
          <p className="text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无封禁 IP</p>
        </div>
      ) : (
        <div className="space-y-1">
          {blacklist.map((b) => (
            <div key={b.id} className="flex items-center justify-between py-3 px-4" style={{ background: 'var(--color-surface)' }}>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[20px] font-medium" style={{ color: 'var(--color-error)' }}>{b.ip}</span>
                {b.reason && <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>{b.reason}</span>}
              </div>
              <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(b.created_at).toLocaleDateString('zh-CN')}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
