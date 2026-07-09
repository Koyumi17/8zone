'use client';

import RecommendationSection from '@/components/RecommendationSection';

export default function Home() {
  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden px-6 py-24 sm:py-32 md:py-40" style={{ background: 'var(--color-canvas)' }}>
        {/* Subtle dot-grid texture */}
        <div
          className="absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage: 'radial-gradient(circle, var(--color-accent) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />

        {/* Decorative top-left accent */}
        <div className="absolute top-0 left-0 w-64 h-64 opacity-[0.04]" style={{ background: 'radial-gradient(circle at 0 0, var(--color-accent), transparent 70%)' }} />
        <div className="absolute bottom-0 right-0 w-96 h-96 opacity-[0.03]" style={{ background: 'radial-gradient(circle at 100% 100%, var(--color-accent-blue), transparent 70%)' }} />

        <div className="relative max-w-4xl mx-auto text-center">
          <p className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[45px] font-medium tracking-[0.02em] uppercase mb-6 animate-fadeInUp" style={{ color: 'var(--color-accent)' }}>
            Class 8 · Grade 3
          </p>
          <h1 className="font-[family-name:var(--font-heading)] text-4xl sm:text-5xl md:text-[64px] font-normal tracking-[-0.025em] leading-[1.05] mb-6" style={{ color: 'var(--color-ink)' }}>
            8ight-writing Creative Platform
          </h1>
          <p className="font-[family-name:var(--font-body)] text-[16px] sm:text-[20px] leading-relaxed max-w-lg mx-auto mb-10" style={{ color: 'var(--color-muted)' }}>
            文学、论坛、创作
          </p>
          <div className="flex items-center justify-center">
            <a
              href="/forum"
              className="inline-flex items-center justify-center h-16 px-10 rounded-lg text-[20px] sm:text-[28px] font-medium text-white transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl btn-press"
              style={{
                background: 'var(--color-accent)',
                boxShadow: '0 4px 20px rgba(217,119,87,0.35)',
              }}
            >
              进入论坛
            </a>
          </div>
        </div>

        {/* Decorative divider */}
        <div className="relative max-w-2xl mx-auto mt-20 sm:mt-28 flex items-center gap-4">
          <div className="flex-1 h-px" style={{ background: 'var(--color-hairline)' }} />
          <div className="w-2 h-2 rounded-full" style={{ background: 'var(--color-accent)' }} />
          <div className="flex-1 h-px" style={{ background: 'var(--color-hairline)' }} />
        </div>
      </section>

      <RecommendationSection />

      {/* Footer */}
      <footer className="py-16 px-6" style={{ background: 'var(--color-dark)', color: 'var(--color-canvas)' }}>
        <div className="max-w-5xl mx-auto text-center space-y-3">
          <p className="font-[family-name:var(--font-body)] text-[20px] leading-relaxed" style={{ color: 'var(--color-muted)' }}>
            &copy; 2026 8ight-writing 创作交流平台
          </p>
          <p className="font-[family-name:var(--font-body)] text-[20px] leading-relaxed" style={{ color: 'var(--color-muted)' }}>
            本站内容除特别声明外，均采用
            <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.zh" target="_blank" rel="noopener noreferrer" className="hover:underline mx-1" style={{ color: 'var(--color-accent)' }}>
              CC BY-SA 4.0 国际许可协议
            </a>
            授权。
          </p>
          <p className="font-[family-name:var(--font-body)] text-[20px] leading-relaxed" style={{ color: 'var(--color-muted)' }}>
            使用者可自由转载、改编、商用，但必须署名原作者，衍生作品须以相同方式共享。
          </p>
        </div>
      </footer>
    </main>
  );
}
