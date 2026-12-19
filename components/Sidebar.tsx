'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';
import { fetchForViewer } from '@/lib/read-api-client';
import GlobalSearch from './GlobalSearch';

const ICONS: Record<string, ReactNode> = {
  home: (
    <>
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </>
  ),
  book: (
    <>
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </>
  ),
  download: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </>
  ),
  fileText: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </>
  ),
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  pin: (
    <>
      <line x1="12" y1="17" x2="12" y2="22" />
      <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24z" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </>
  ),
  user: (
    <>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </>
  ),
  folder: <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />,
  checkSquare: (
    <>
      <polyline points="9 11 12 14 22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </>
  ),
  sliders: (
    <>
      <line x1="4" y1="21" x2="4" y2="14" />
      <line x1="4" y1="10" x2="4" y2="3" />
      <line x1="12" y1="21" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12" y2="3" />
      <line x1="20" y1="21" x2="20" y2="16" />
      <line x1="20" y1="12" x2="20" y2="3" />
      <line x1="1" y1="14" x2="7" y2="14" />
      <line x1="9" y1="8" x2="15" y2="8" />
      <line x1="17" y1="16" x2="23" y2="16" />
    </>
  ),
  users: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  flag: (
    <>
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <line x1="4" y1="22" x2="4" y2="15" />
    </>
  ),
  alertTriangle: (
    <>
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </>
  ),
  megaphone: (
    <>
      <path d="M3 11l18-5v12L3 14v-3z" />
      <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
    </>
  ),
  key: (
    <>
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
    </>
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </>
  ),
  close: (
    <>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </>
  ),
};

function Icon({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

type NavItemProps = {
  href: string;
  icon: string;
  label: string;
  active: boolean;
  onClick: () => void;
  badge?: number;
};

function NavItem({ href, icon, label, active, onClick, badge }: NavItemProps) {
  return (
    <Link href={href} onClick={onClick} aria-current={active ? 'page' : undefined} className="wiki-nav-link">
      <Icon name={icon} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge ? (
        <span
          className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10.5px] font-bold leading-none text-white"
          style={{ background: 'var(--color-accent)' }}
          aria-label={`${badge} 条未读`}
        >
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
    </Link>
  );
}

export default function Sidebar({ mobileOpen, onClose, pinnedView }: { mobileOpen: boolean; onClose: () => void; pinnedView: boolean }) {
  const { user, profile } = useAuth();
  const isReviewer = profile?.role === 'admin' || profile?.role === 'moderator';
  const isAdmin = profile?.role === 'admin';
  const { webmasterUsername } = useSiteConfig();
  const isWebmaster = isAdmin && profile?.username === webmasterUsername;
  const [unreadCount, setUnreadCount] = useState(0);
  const pathname = usePathname() || '/';
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    if (!user?.id) {
      setUnreadCount(0);
      return;
    }
    const fetchUnread = async () => {
      try {
        const response = await fetchForViewer('/api/messages/unread-count');
        if (!response.ok) return;
        const data = (await response.json()) as { count?: number };
        setUnreadCount(data.count ?? 0);
      } catch (error) {
        console.error('未读消息数加载失败:', error);
      }
    };
    fetchUnread();
    const channel = supabase
      .channel('notifications-unread')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${user.id}` }, () => { setUnreadCount(c => c + 1); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${user.id}` }, () => { fetchUnread(); })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${user.id}` }, () => { fetchUnread(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, supabase]);

  /* "/forum" also covers "/forum/123"; "/" only covers the homepage. */
  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    const path = href.split('?')[0];
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  const close = onClose;

  return (
    <aside
      id="site-sidebar"
      aria-label="站点导航"
      className={`site-sidebar fixed inset-y-0 left-0 z-50 flex w-[272px] max-w-[84vw] flex-col lg:visible lg:translate-x-0 ${mobileOpen ? 'visible translate-x-0 shadow-2xl' : 'invisible -translate-x-full'}`}
    >
      {/* Brand */}
      <div className="flex items-center justify-between gap-2 px-5 pb-4 pt-5" style={{ borderBottom: '1px solid var(--color-sidebar-line)' }}>
        <Link href="/" onClick={close} className="brand-link flex min-w-0 items-center gap-3">
          <span className="brand-mark" aria-hidden="true">
            <img src="/icon.svg" alt="" className="brand-mark-icon h-6 w-6" width={24} height={24} />
          </span>
          <span
            className="brand-wordmark block font-[family-name:var(--font-heading)] text-[22px] leading-none tracking-[-0.01em]"
            style={{ color: 'var(--color-sidebar-text)' }}
          >
            8zone.art
          </span>
        </Link>
        <button
          type="button"
          onClick={close}
          aria-label="关闭导航菜单"
          className="-mr-1 -mt-1 rounded p-1.5 transition-colors hover:bg-white/10 lg:hidden"
          style={{ color: 'var(--color-sidebar-text)' }}
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pb-3 pt-4">
        <GlobalSearch />
      </div>

      {/* Navigation */}
      <nav aria-label="全站导航" className="wiki-sidebar-scroll flex-1 overflow-y-auto px-3 pb-4">
        <div className="mb-5">
          <p className="wiki-nav-label">站点</p>
          <div className="space-y-0.5">
            <NavItem href="/" icon="home" label="首页" active={pathname === '/'} onClick={close} />
            <NavItem href="/forum" icon="book" label="论坛" active={isActive('/forum')} onClick={close} />
            <NavItem href="/downloads" icon="download" label="下载中心" active={isActive('/downloads')} onClick={close} />
          </div>
        </div>

        <div className="mb-5">
          <p className="wiki-nav-label">公告</p>
          <div className="space-y-0.5">
            <NavItem href="/dungeon?pinned=true" icon="fileText" label="全站公告" active={isActive('/dungeon') && pinnedView} onClick={close} />
            <NavItem href="/dungeon" icon="shield" label="地牢公示" active={isActive('/dungeon') && !pinnedView} onClick={close} />
            <NavItem href="/notice" icon="flag" label="IP 黑名单" active={isActive('/notice')} onClick={close} />
          </div>
        </div>

        {user && (
          <div className="mb-5">
            <p className="wiki-nav-label">我的</p>
            <div className="space-y-0.5">
              <NavItem
                href="/messages"
                icon="bell"
                label="站内消息"
                active={isActive('/messages')}
                badge={unreadCount}
                onClick={() => { setUnreadCount(0); close(); }}
              />
              <NavItem href="/profile" icon="user" label="个人主页" active={pathname === '/profile'} onClick={close} />
              <NavItem href="/profile/works" icon="folder" label="我的作品" active={isActive('/profile/works')} onClick={close} />
            </div>
          </div>
        )}

        {isReviewer && (
          <div className="mb-5">
            <p className="wiki-nav-label">审核</p>
            <div className="space-y-0.5">
              <NavItem href="/admin/review" icon="checkSquare" label="帖子审核" active={isActive('/admin/review')} onClick={close} />
              <NavItem href="/admin/downloads" icon="checkSquare" label="文件审核" active={isActive('/admin/downloads')} onClick={close} />
            </div>
          </div>
        )}

        {isAdmin && (
          <div>
            <p className="wiki-nav-label">站务</p>
            <div className="space-y-0.5">
              <NavItem href="/admin/roles" icon="users" label="成员" active={isActive('/admin/roles')} onClick={close} />
              <NavItem href="/admin/penalties" icon="alertTriangle" label="处罚管理" active={isActive('/admin/penalties')} onClick={close} />
              <NavItem href="/admin/reports" icon="flag" label="举报管理" active={isActive('/admin/reports')} onClick={close} />
              <NavItem href="/admin/announcements" icon="megaphone" label="全站公告" active={isActive('/admin/announcements')} onClick={close} />
              {isWebmaster && (
                <NavItem href="/admin/keys" icon="key" label="密钥" active={isActive('/admin/keys')} onClick={close} />
              )}
            </div>
          </div>
        )}
      </nav>

    </aside>
  );
}
