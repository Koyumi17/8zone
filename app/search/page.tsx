'use client';

import { useEffect, useState, useCallback, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';

type SearchResult = { id: string; type: 'post' | 'download' | 'user'; title: string; description: string; url: string; created_at: string; author?: string; avatar_url?: string; };

const PAGE_SIZE = 20;

function SearchContent() {
  const searchParams = useSearchParams(); const router = useRouter(); const query = searchParams.get('q') || '';
  const [results, setResults] = useState<SearchResult[]>([]);
  const [filteredResults, setFilteredResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'all' | 'post' | 'download' | 'user'>('all');
  const [displayCount, setDisplayCount] = useState(PAGE_SIZE); const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!query) { setLoading(false); setResults([]); return; } const fr = async () => { setLoading(true); setError(null); try { const res = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) }); const data = await res.json(); if (res.ok) setResults(data.results || []); else setError(data.error || '搜索失败'); } catch { setError('网络错误，请稍后重试'); } finally { setLoading(false); } }; fr(); }, [query]);

  useEffect(() => { setFilteredResults(filterType === 'all' ? results : results.filter(r => r.type === filterType)); setDisplayCount(PAGE_SIZE); }, [results, filterType]);

  const loadMore = useCallback(() => { if (displayCount < filteredResults.length) setDisplayCount(prev => Math.min(prev + PAGE_SIZE, filteredResults.length)); }, [displayCount, filteredResults.length]);

  useEffect(() => { const observer = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) loadMore(); }, { threshold: 0.1 }); if (loadMoreRef.current) observer.observe(loadMoreRef.current); return () => observer.disconnect(); }, [loadMore]);

  const getTypeLabel = (type: string) => { switch (type) { case 'post': return '帖子'; case 'download': return '下载'; case 'user': return '用户'; default: return ''; } };
  const tabs = ['all', 'post', 'download', 'user'] as const;

  if (!query) return <div className="max-w-3xl mx-auto px-6 py-24 text-center text-[20px]" style={{ color: 'var(--color-muted)' }}>请输入搜索关键词</div>;

  return (
    <div className="max-w-3xl mx-auto px-6 py-24">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-6 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] font-normal tracking-[-0.02em] mb-1" style={{ color: 'var(--color-ink)' }}>搜索 &ldquo;{query}&rdquo;</h1>
      <p className="text-[20px] mb-8" style={{ color: 'var(--color-muted)' }}>共 {filteredResults.length} 条结果</p>

      <div className="flex gap-6 mb-8" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
        {tabs.map(type => (
          <button key={type} onClick={() => setFilterType(type)} className={`pb-3 text-[20px] font-medium transition-colors duration-200`}
            style={filterType === type ? { color: 'var(--color-accent)', borderBottom: '2px solid var(--color-accent)' } : { color: 'var(--color-muted)' }}>
            {type === 'all' ? '全部' : getTypeLabel(type)}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-16 text-[20px]" style={{ color: 'var(--color-muted)' }}>搜索中...</div>}
      {error && <div className="text-center py-16 text-[20px] text-red-500">{error}</div>}

      {!loading && !error && (filteredResults.length === 0 ? (
        <div className="text-center py-16 text-[20px]" style={{ color: 'var(--color-muted)' }}>未找到相关内容</div>
      ) : (
        <div className="space-y-3">
          {filteredResults.slice(0, displayCount).map(result => (
            <Link key={result.id} href={result.url} className="block rounded-xl p-5 transition-shadow duration-200 hover:shadow-sm" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
              <div className="flex items-center justify-between mb-2"><h2 className="font-[family-name:var(--font-heading)] text-[20px] font-normal" style={{ color: 'var(--color-ink)' }}>{result.title}</h2><span className="text-[20px] px-2 py-0.5 rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-muted)' }}>{getTypeLabel(result.type)}</span></div>
              <p className="text-[20px] leading-relaxed line-clamp-2 mb-3" style={{ color: 'var(--color-body)' }}>{result.description}</p>
              <div className="flex items-center text-[20px]" style={{ color: 'var(--color-muted)' }}>{result.author && <span>{result.author}</span>}{result.author && <span className="mx-2">·</span>}<span>{new Date(result.created_at).toLocaleDateString('zh-CN')}</span></div>
            </Link>
          ))}
        </div>
      ))}
      {displayCount < filteredResults.length && <div ref={loadMoreRef} className="py-10 text-center text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</div>}
    </div>
  );
}

export default function SearchPage() {
  return <Suspense fallback={<div className="max-w-3xl mx-auto px-6 py-24 text-center text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</div>}><SearchContent /></Suspense>;
}
