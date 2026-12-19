'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function ForumError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Forum Error Boundary caught:', error);
  }, [error]);

  return (
    <div className="page-shell page-shell--narrow text-center">
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] font-normal tracking-[-0.02em] mb-2" style={{ color: 'var(--color-ink)' }}>加载失败</h1>
      <p className="font-[family-name:var(--font-body)] text-[20px] mb-4" style={{ color: 'var(--color-muted)' }}>加载论坛数据时出现错误，请稍后重试。</p>
      <details className="text-left mb-8 mx-auto max-w-md">
        <summary className="text-[16px] cursor-pointer" style={{ color: 'var(--color-muted)' }}>错误详情</summary>
        <pre className="mt-2 p-3 rounded text-[14px] overflow-auto whitespace-pre-wrap break-all" style={{ background: 'var(--color-surface)', color: 'var(--color-error)', border: '1px solid var(--color-hairline)' }}>
          {error.message}
          {error.stack && `\n\n${error.stack}`}
          {error.digest && `\n\nDigest: ${error.digest}`}
        </pre>
      </details>
      <div className="flex items-center justify-center gap-3">
        <button onClick={() => reset()} className="inline-flex items-center justify-center h-10 px-5 text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>重试</button>
        <Link href="/" className="inline-flex items-center justify-center h-10 px-5 text-[20px] font-medium transition-colors duration-200" style={{ color: 'var(--color-ink)', border: '1px solid var(--color-hairline)' }}>返回首页</Link>
      </div>
    </div>
  );
}
