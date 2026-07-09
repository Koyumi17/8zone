'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type SearchResult = { id: string; type: 'post' | 'download' | 'user'; title: string; description: string; url: string; created_at: string; author?: string; avatar_url?: string; };

export default function GlobalSearch() {
  const [query, setQuery] = useState(''); const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false); const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null); const router = useRouter();

  useEffect(() => { const h = (e: MouseEvent) => { if (searchRef.current && !searchRef.current.contains(e.target as Node)) setShowResults(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);

  useEffect(() => { if (query.length < 2) { setResults([]); return; } const t = setTimeout(async () => { setLoading(true); try { const res = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) }); const data = await res.json(); setResults(data.results || []); setShowResults(true); } catch (e) { console.error('搜索出错:', e); } finally { setLoading(false); } }, 300); return () => clearTimeout(t); }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); if (query.trim()) { router.push(`/search?q=${encodeURIComponent(query)}`); setShowResults(false); } } };

  const getTypeLabel = (t: string) => { switch (t) { case 'post': return '帖子'; case 'download': return '下载'; case 'user': return '用户'; default: return ''; } };

  return (
    <div ref={searchRef} className="relative flex-1 max-w-md mx-4">
      <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={handleKeyDown} onFocus={() => query.length >= 2 && setShowResults(true)}
        placeholder="搜索帖子、文件、用户..." className="w-full px-4 py-2 text-[20px] transition-all duration-200"
        style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} />
      {showResults && query.length >= 2 && (
        <div className="absolute top-full left-0 right-0 mt-2 rounded-lg shadow-md border max-h-96 overflow-y-auto z-50" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
          {loading ? <div className="p-4 text-center text-[20px]" style={{ color: 'var(--color-muted)' }}>搜索中...</div>
          : results.length === 0 ? <div className="p-4 text-center text-[20px]" style={{ color: 'var(--color-muted)' }}>未找到相关内容</div>
          : (<>
            {results.map(r => (
              <Link key={r.id} href={r.url} onClick={() => setShowResults(false)} className="block p-3 transition-colors duration-200 hover:opacity-80 border-b last:border-0" style={{ borderColor: 'var(--color-hairline)' }}>
                <div className="flex items-center justify-between"><span className="font-medium" style={{ color: 'var(--color-ink)' }}>{r.title}</span><span className="text-[20px] px-2 py-1 rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-muted)' }}>{getTypeLabel(r.type)}</span></div>
                <p className="text-[20px] mt-1 line-clamp-2" style={{ color: 'var(--color-body)' }}>{r.description}</p>
                {r.author && <p className="text-[20px] mt-1" style={{ color: 'var(--color-muted)' }}>作者: {r.author}</p>}
              </Link>
            ))}
            <div className="p-2 border-t" style={{ borderColor: 'var(--color-hairline)' }}>
              <Link href={`/search?q=${encodeURIComponent(query)}`} onClick={() => setShowResults(false)} className="block w-full text-center text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>查看全部结果</Link>
            </div>
          </>)}
        </div>
      )}
    </div>
  );
}
