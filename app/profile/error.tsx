'use client'; import Link from 'next/link';

export default function ProfileError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="page-shell page-shell--narrow text-center">
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] font-normal tracking-[-0.02em] mb-2" style={{ color: 'var(--color-ink)' }}>个人页面加载失败</h1>
      <p className="font-[family-name:var(--font-body)] text-[20px] mb-8" style={{ color: 'var(--color-muted)' }}>加载用户数据时出现错误，请稍后重试。</p>
      <div className="flex items-center justify-center gap-3">
        <button onClick={() => reset()} className="inline-flex items-center justify-center h-10 px-5 rounded-lg text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>重试</button>
        <Link href="/" className="inline-flex items-center justify-center h-10 px-5 rounded-lg text-[20px] font-medium transition-colors duration-200" style={{ color: 'var(--color-ink)', border: '1px solid var(--color-hairline)' }}>返回首页</Link>
      </div>
    </div>
  );
}
