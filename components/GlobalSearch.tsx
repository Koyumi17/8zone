'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type SearchResult = { id: string; type: 'post' | 'download' | 'user'; title: string; description: string; url: string; created_at: string; author?: string; avatar_url?: string; };

export default function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const trimmed = query.trim();

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setShowResults(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  useEffect(() => {
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: trimmed }),
        });
        const data = await res.json();
        if (!alive) return;
        setResults(data.results || []);
        setShowResults(true);
      } catch (e) {
        if (alive) setResults([]);
        console.error('搜索出错:', e);
      } finally {
        if (alive) setLoading(false);
      }
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [trimmed]);

  const goToSearchPage = () => {
    if (!trimmed) return;
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
    setShowResults(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      goToSearchPage();
    } else if (e.key === 'Escape') {
      setShowResults(false);
    }
  };

  const getTypeLabel = (t: string) => {
    switch (t) {
      case 'post': return '帖子';
      case 'download': return '下载';
      case 'user': return '用户';
      default: return '';
    }
  };

  return (
    <div ref={searchRef} className="relative w-full">
      <span
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
        style={{ color: 'var(--color-sidebar-muted)' }}
        aria-hidden="true"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      </span>
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => trimmed.length >= 2 && setShowResults(true)}
        placeholder="搜索帖子、文件、用户…"
        aria-label="站内搜索"
        aria-expanded={showResults && trimmed.length >= 2}
        aria-controls="global-search-results"
        className="wiki-search-input h-9 w-full rounded-[3px] py-2 pl-9 pr-3 text-[13px]"
      />
      {showResults && trimmed.length >= 2 && (
        <div
          id="global-search-results"
          className="animate-dropdown origin-top-left absolute left-0 top-full z-50 mt-2 overflow-hidden rounded-md border shadow-xl"
          style={{
            width: 'min(22rem, calc(100vw - 3rem))',
            background: 'var(--color-canvas)',
            borderColor: 'var(--color-hairline)',
            boxShadow: '0 18px 40px rgba(20, 20, 19, 0.2)',
          }}
        >
          {loading ? (
            <div className="p-3 text-center text-[12.5px]" style={{ color: 'var(--color-muted)' }}>搜索中…</div>
          ) : results.length === 0 ? (
            <div className="p-3 text-center text-[12.5px]" style={{ color: 'var(--color-muted)' }}>未找到相关内容</div>
          ) : (
            <>
              {results.map((r) => (
                <Link
                  key={`${r.type}-${r.id}`}
                  href={r.url}
                  onClick={() => setShowResults(false)}
                  className="block border-b px-3 py-2.5 transition-colors duration-150 last:border-b-0 hover:bg-[var(--color-surface)]"
                  style={{ borderColor: 'var(--color-hairline)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 flex-1 text-[13.5px] font-semibold leading-snug" style={{ color: 'var(--color-ink)' }}>
                      {r.title}
                    </span>
                    <span
                      className="flex-shrink-0 rounded-[2px] border px-1.5 py-0.5 text-[10.5px] leading-none"
                      style={{ background: 'var(--color-surface)', color: 'var(--color-muted)', borderColor: 'var(--color-hairline)' }}
                    >
                      {getTypeLabel(r.type)}
                    </span>
                  </div>
                  {r.description && (
                    <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed" style={{ color: 'var(--color-body)' }}>
                      {r.description}
                    </p>
                  )}
                  {r.author && (
                    <p className="mt-1 text-[11.5px]" style={{ color: 'var(--color-muted)' }}>作者：{r.author}</p>
                  )}
                </Link>
              ))}
              <div className="border-t" style={{ borderColor: 'var(--color-hairline)' }}>
                <button
                  type="button"
                  onClick={goToSearchPage}
                  className="block w-full px-3 py-2 text-center text-[12.5px] font-semibold transition-opacity duration-150 hover:opacity-70"
                  style={{ color: 'var(--color-accent-hover)' }}
                >
                  查看全部结果 →
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
