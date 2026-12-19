'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { fetchForViewer } from '@/lib/read-api-client';

type DownloadItem = {
  id: number;
  file_name: string;
  file_url: string;
  created_at: string;
  privacy_type: string | null;
  uploaded_by: string;
};

export default function DownloadWorksDetailPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = createClient();
  const [item, setItem] = useState<DownloadItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchItem = async () => {
      try {
        const res = await fetchForViewer(`/api/works/download/${encodeURIComponent(String(params.id))}`);
        if (!res.ok) {
          router.push('/profile/works');
          return;
        }
        const data = (await res.json()) as { download?: DownloadItem };
        if (!data.download) {
          router.push('/profile/works');
          return;
        }
        if (!cancelled) setItem(data.download);
      } catch (error) {
        console.error('作品加载失败:', error);
        if (!cancelled) router.push('/profile/works');
      }
    };
    fetchItem();
    return () => { cancelled = true; };
  }, [params.id, supabase, router]);

  if (!item) return null;

  return (
    <div className="page-shell">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] font-normal tracking-[-0.02em] leading-[1.15] mb-2" style={{ color: 'var(--color-ink)' }}>
        {item.file_name}
      </h1>
      <p className="text-[20px] mb-8" style={{ color: 'var(--color-muted)' }}>
        {new Date(item.created_at).toLocaleString('zh-CN')} · {item.privacy_type === 'public' || !item.privacy_type ? '公开' : item.privacy_type === 'self_only' ? '私有' : item.privacy_type === 'key_protected' ? '密钥' : '受限'}
      </p>
      <div className="rounded-xl p-8 text-center" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <span className="text-5xl mb-4 block">📄</span>
        <p className="font-[family-name:var(--font-body)] text-[20px] leading-relaxed mb-4 break-all overflow-hidden" style={{ color: 'var(--color-muted)' }}>文件路径：{item.file_url}</p>
        <a
          href={item.file_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center h-10 px-5 rounded-lg text-[20px] font-medium text-white transition-colors duration-200"
          style={{ background: 'var(--color-accent)' }}
        >
          下载文件
        </a>
      </div>
    </div>
  );
}
