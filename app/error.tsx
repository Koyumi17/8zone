'use client';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-6" style={{ background: 'var(--color-canvas)' }}>
      <div className="max-w-md w-full rounded-xl p-10 text-center" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
        <h1 className="font-[family-name:var(--font-heading)] text-[28px] font-normal tracking-[-0.02em] mb-4" style={{ color: 'var(--color-ink)' }}>出了点问题</h1>
        <p className="font-[family-name:var(--font-body)] text-[20px] leading-relaxed mb-8" style={{ color: 'var(--color-muted)' }}>应用遇到了一个意外错误。请尝试刷新页面。</p>
        <button onClick={() => reset()} className="inline-flex items-center justify-center h-10 px-6 rounded-lg text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>重试</button>
      </div>
    </div>
  );
}
