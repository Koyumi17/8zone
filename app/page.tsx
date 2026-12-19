'use client';

import RecommendationSection from '@/components/RecommendationSection';

export default function Home() {
  return (
    <>
      <div className="page-shell page-shell--wide page-shell--home">
        {/* Masthead */}
        <section className="wiki-masthead" aria-labelledby="home-title">
          <h1 id="home-title" className="wiki-title">
            <span className="wiki-title-line">8zone Creative</span>{' '}
            <span className="wiki-title-line">Platform</span>
          </h1>
          <p className="wiki-motto">Create. Exchange. Record.</p>
        </section>

        <RecommendationSection />
      </div>

      {/* Footer */}
      <footer className="wiki-footer">
        <div className="wiki-footer-inner">
          <p>&copy; 2026 8zone 创作交流平台</p>
          <p>
            本站内容除特别声明外，均采用
            <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.zh" target="_blank" rel="noopener noreferrer" className="mx-1">
              CC BY-SA 4.0 国际许可协议
            </a>
            授权。
          </p>
          <p>使用者可自由转载、改编、商用，但必须署名原作者，衍生作品须以相同方式共享。</p>
        </div>
      </footer>
    </>
  );
}
