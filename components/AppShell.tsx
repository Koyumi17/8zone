'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import AccountMenu from './AccountMenu';
import Sidebar from './Sidebar';

/** Login / entry pages are standalone screens without the wiki frame. */
const BARE_PREFIXES = ['/auth', '/enter'];

const SECTION_LABELS: Record<string, string> = {
  forum: '论坛',
  downloads: '下载中心',
  notice: 'IP 黑名单',
  dungeon: '地牢公示',
  messages: '站内消息',
  profile: '个人中心',
  search: '站内搜索',
  admin: '站务管理',
  announcements: '全站公告',
};

function isBarePath(pathname: string) {
  return BARE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Keeps the "全站公告" vs "地牢公示" state in sync when only the query string changes. */
function PinnedViewProbe({ onChange }: { onChange: (pinned: boolean) => void }) {
  const searchParams = useSearchParams();
  const pinned = searchParams.get('pinned') === 'true';
  useEffect(() => {
    onChange(pinned);
  }, [pinned, onChange]);
  return null;
}

/*
 * Every hidden glyph starts on its stem and travels right to its resting slot.
 * `travel` is that distance (measured at the top bar's 11px type size).
 * Keep the same choreography as the stems: 600ms, cubic-bezier(.77, 0, .175, 1).
 */
const CP_CREATIVE_TAIL = [
  { char: 'r', travel: '9.884px' },
  { char: 'e', travel: '18.584px' },
  { char: 'a', travel: '26.767px' },
  { char: 't', travel: '36.334px' },
  { char: 'i', travel: '44.667px' },
  { char: 'v', travel: '49.434px' },
  { char: 'e', travel: '58.984px' },
] as const;

const CP_PLATFORM_TAIL = [
  { char: 'l', travel: '8.517px' },
  { char: 'a', travel: '16.434px' },
  { char: 't', travel: '26.000px' },
  { char: 'f', travel: '34.334px' },
  { char: 'o', travel: '42.217px' },
  { char: 'r', travel: '52.600px' },
  { char: 'm', travel: '61.300px' },
] as const;

function CpTail({ letters }: { letters: readonly { char: string; travel: string }[] }) {
  return (
    <span className="home-cp-rest">
      <span className="home-cp-rest-inner">
        {letters.map(({ char, travel }, i) => (
          <span key={i} className="home-cp-letter" style={{ '--d': travel } as React.CSSProperties}>
            {char}
          </span>
        ))}
      </span>
    </span>
  );
}

/** Homepage top-bar shorthand. Hover / keyboard focus unfolds C → Creative, P → Platform. */
function HomepageMark() {
  const [scrolledPastMasthead, setScrolledPastMasthead] = useState(false);

  useEffect(() => {
    const masthead = document.querySelector('.wiki-masthead');
    if (!masthead) return;
    const observer = new IntersectionObserver(
      ([entry]) => setScrolledPastMasthead(!entry.isIntersecting),
      // The sticky top bar covers the first 44px of the viewport.
      { threshold: 0, rootMargin: '-44px 0px 0px 0px' },
    );
    observer.observe(masthead);
    return () => observer.disconnect();
  }, []);

  return (
    <Link
      href="/"
      className="home-cp"
      aria-label="8zone Creative Platform"
      data-scrolled-past-masthead={scrolledPastMasthead ? 'true' : undefined}
    >
      <span className="home-cp-eight" aria-hidden="true">
        8
      </span>
      <span className="home-cp-zone" aria-hidden="true">
        <span className="home-cp-zone-inner">ZONE</span>
      </span>
      <span className="home-cp-word home-cp-word--creative" aria-hidden="true">
        <span className="home-cp-stem">C</span>
        <CpTail letters={CP_CREATIVE_TAIL} />
      </span>
      <span className="home-cp-word home-cp-word--platform" aria-hidden="true">
        <span className="home-cp-stem">P</span>
        <CpTail letters={CP_PLATFORM_TAIL} />
      </span>
    </Link>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pinnedView, setPinnedView] = useState(false);
  const bare = isBarePath(pathname);

  // Close the drawer after every route change.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Lock body scroll and close on Escape while the mobile drawer is open.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  if (bare) {
    return <main className="min-h-screen">{children}</main>;
  }

  const sectionLabel = (pathname === '/dungeon' && pinnedView ? '全站公告' : SECTION_LABELS[pathname.split('/')[1] || '']) ?? '';
  const isHome = pathname === '/';

  return (
    <div className="site-frame min-h-screen">
      <Suspense fallback={null}>
        <PinnedViewProbe onChange={setPinnedView} />
      </Suspense>
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} pinnedView={pinnedView} />

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="flex min-h-screen flex-col lg:pl-[272px]">
        {/* Mobile top bar */}
        <header
          className="sticky top-0 z-30 flex h-14 items-center gap-1.5 border-b px-3 lg:hidden"
          style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="打开导航菜单"
            aria-controls="site-sidebar"
            aria-expanded={mobileOpen}
            className="flex h-10 w-10 items-center justify-center rounded transition-colors hover:bg-[var(--color-surface)]"
            style={{ color: 'var(--color-ink)' }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <Link
            href="/"
            className="brand-link inline-flex items-center gap-2 font-[family-name:var(--font-heading)] text-[20px] leading-none"
            style={{ color: 'var(--color-ink)' }}
          >
            <span className="brand-mark" aria-hidden="true">
              <img src="/icon.svg" alt="" className="brand-mark-icon h-6 w-6" width={24} height={24} />
            </span>
            <span className="brand-wordmark">8zone.art</span>
          </Link>
          <div className="ml-auto flex items-center">
            <AccountMenu />
          </div>
        </header>

        {/* Desktop breadcrumb bar */}
        <header
          className="sticky top-0 z-30 hidden h-11 items-center gap-2 border-b px-8 text-[12px] lg:flex"
          style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)', color: 'var(--color-muted)' }}
        >
          <nav aria-label="面包屑" className="flex min-w-0 items-center gap-2">
            <Link href="/" className="transition-colors hover:text-[var(--color-ink)]">
              首页
            </Link>
            {sectionLabel && (
              <>
                <span aria-hidden="true" style={{ opacity: 0.45 }}>/</span>
                <span className="truncate" style={{ color: 'var(--color-ink)' }}>
                  {sectionLabel}
                </span>
              </>
            )}
          </nav>
          {isHome && <HomepageMark />}
          <div className="ml-auto flex items-center pl-4">
            <AccountMenu />
          </div>
        </header>

        <main className="min-h-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
