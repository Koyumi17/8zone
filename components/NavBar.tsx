'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';
import { verifySecurityAction } from '@/lib/verifySecurity';
import GlobalSearch from './GlobalSearch';
import Cookies from 'js-cookie';

export default function NavBar() {
  const { user, profile } = useAuth();
  const username = profile?.username || null;
  const avatarUrl = profile?.avatar_url || null;
  const isReviewer = profile?.role === 'admin' || profile?.role === 'moderator';
  const isAdmin = profile?.role === 'admin';
  const { webmasterUsername } = useSiteConfig();
  const isWebmaster = isAdmin && profile?.username === webmasterUsername;
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [stationOpen, setStationOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const stationRef = useRef<HTMLDivElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const menuTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleMenuEnter = () => { if (menuTimerRef.current) { clearTimeout(menuTimerRef.current); menuTimerRef.current = null; } setMenuOpen(true); };
  const handleMenuLeave = () => { menuTimerRef.current = setTimeout(() => setMenuOpen(false), 250); };
  const handleStationEnter = () => { if (stationTimerRef.current) { clearTimeout(stationTimerRef.current); stationTimerRef.current = null; } setStationOpen(true); };
  const handleStationLeave = () => { stationTimerRef.current = setTimeout(() => setStationOpen(false), 250); };
  const handleReviewEnter = () => { if (reviewTimerRef.current) { clearTimeout(reviewTimerRef.current); reviewTimerRef.current = null; } setReviewOpen(true); };
  const handleReviewLeave = () => { reviewTimerRef.current = setTimeout(() => setReviewOpen(false), 250); };
  const handleNoticeEnter = () => { if (noticeTimerRef.current) { clearTimeout(noticeTimerRef.current); noticeTimerRef.current = null; } setNoticeOpen(true); };
  const handleNoticeLeave = () => { noticeTimerRef.current = setTimeout(() => setNoticeOpen(false), 250); };
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    if (!user?.id) return;
    const fetchUnread = async () => {
      const { count } = await supabase.from('notifications').select('*', { count: 'exact', head: true }).eq('recipient_id', user.id).eq('is_read', false);
      setUnreadCount(count ?? 0);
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

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) setMenuOpen(false);
      if (stationRef.current && !stationRef.current.contains(event.target as Node)) setStationOpen(false);
      if (reviewRef.current && !reviewRef.current.contains(event.target as Node)) setReviewOpen(false);
      if (noticeRef.current && !noticeRef.current.contains(event.target as Node)) setNoticeOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    if (!user || !await verifySecurityAction(user.id)) return;
    await supabase.auth.signOut();
    document.cookie = 'site_access=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; secure; samesite=strict';
    document.cookie = 'site_access=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    Cookies.remove('site_access', { secure: true, sameSite: 'strict' });
    Cookies.remove('site_access');
    window.location.href = '/auth';
  };

  const navLinks = (
    <>
      <Link href="/" className="block px-4 py-2 text-[18px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => { setMenuOpen(false); setMobileOpen(false); }}>返回主页</Link>
      <Link href="/downloads" className="block px-4 py-2 text-[18px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => { setMenuOpen(false); setMobileOpen(false); }}>下载</Link>
      <Link href="/forum" className="block px-4 py-2 text-[18px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => { setMenuOpen(false); setMobileOpen(false); }}>论坛</Link>
      {username && (
        <Link href="/profile" className="block px-4 py-2 text-[18px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => { setMenuOpen(false); setMobileOpen(false); }}>个人</Link>
      )}
    </>
  );

  return (
    <nav className="w-full sticky top-0 z-10 border-b" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex justify-between items-center h-16">
          {/* 左侧：品牌下拉（桌面端） */}
          <div className="flex items-center">
            <div className="relative hidden md:block" ref={dropdownRef} onMouseEnter={handleMenuEnter} onMouseLeave={handleMenuLeave}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="font-[family-name:var(--font-heading)] text-[24px] font-normal tracking-[-0.02em] px-3 py-2 transition-colors duration-200 hover:opacity-70 inline-flex items-center gap-2"
                style={{ color: 'var(--color-ink)' }}
              >
                <img src="/icon.svg" alt="" className="w-9 h-9 flex-shrink-0" />
                8zone.art
              </button>
              {menuOpen && (
                <div className="absolute left-0 mt-2 w-44 shadow-lg border py-2 z-50 animate-dropdown" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
                  {navLinks}
                </div>
              )}
            </div>
            {/* 移动端品牌名 */}
            <Link href="/" className="md:hidden font-[family-name:var(--font-heading)] text-[20px] font-normal tracking-[-0.02em] px-2 inline-flex items-center gap-1.5" style={{ color: 'var(--color-ink)' }}>
              <img src="/icon.svg" alt="" className="w-7 h-7 flex-shrink-0" />
              8zone.art
            </Link>
          </div>

          {/* 桌面端搜索栏 */}
          <div className="hidden md:block flex-1 max-w-md mx-4"><GlobalSearch /></div>

          {/* 桌面端右侧：用户操作 */}
          <div className="hidden md:flex items-center gap-4">
            {isReviewer && (
              <div className="relative" ref={reviewRef} onMouseEnter={handleReviewEnter} onMouseLeave={handleReviewLeave}>
                <button onClick={() => setReviewOpen(!reviewOpen)} className="font-[family-name:var(--font-body)] text-[20px] font-[550] transition-colors duration-200 hover:opacity-70 inline-flex items-center gap-1" style={{ color: 'var(--color-accent)' }}>审核</button>
                {reviewOpen && (
                  <div className="absolute right-0 mt-2 w-36 shadow-lg border py-1 z-50 animate-dropdown" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
                    <Link href="/admin/review" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setReviewOpen(false)}>帖子审核</Link>
                    <Link href="/admin/downloads" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setReviewOpen(false)}>文件审核</Link>
                  </div>
                )}
              </div>
            )}
            {isAdmin && (
              <div className="relative" ref={stationRef} onMouseEnter={handleStationEnter} onMouseLeave={handleStationLeave}>
                <button onClick={() => setStationOpen(!stationOpen)} className="font-[family-name:var(--font-body)] text-[20px] font-[550] transition-colors duration-200 hover:opacity-70 inline-flex items-center gap-1" style={{ color: 'var(--color-accent)' }}>站务</button>
                {stationOpen && (
                  <div className="absolute right-0 mt-2 w-36 shadow-lg border py-1 z-50 animate-dropdown" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
                    <Link href="/admin/roles" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setStationOpen(false)}>成员</Link>
                    <Link href="/admin/penalties" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setStationOpen(false)}>处罚管理</Link>
                    <Link href="/admin/reports" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setStationOpen(false)}>举报管理</Link>
                    <Link href="/admin/announcements" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setStationOpen(false)}>全站公告</Link>
                    {isWebmaster && (
                      <Link href="/admin/keys" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setStationOpen(false)}>密钥</Link>
                    )}
                  </div>
                )}
              </div>
            )}

            {username && (
              <Link href="/messages" onClick={() => setUnreadCount(0)} className="relative transition-colors duration-200 hover:opacity-70">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--color-body)' }}>
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center" style={{ background: 'var(--color-accent)', borderColor: 'var(--color-canvas)' }} />
                )}
              </Link>
            )}

            <div className="relative" ref={noticeRef} onMouseEnter={handleNoticeEnter} onMouseLeave={handleNoticeLeave}>
              <button onClick={() => setNoticeOpen(!noticeOpen)} className="font-[family-name:var(--font-body)] text-[20px] font-[550] transition-colors duration-200 hover:opacity-70 inline-flex items-center gap-1" style={{ color: 'var(--color-ink)' }}>公告</button>
              {noticeOpen && (
                <div className="absolute right-0 mt-2 w-32 shadow-lg border py-1 z-50 animate-dropdown" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
                  <Link href="/dungeon" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setNoticeOpen(false)}>地牢公示</Link>
                  <Link href="/notice" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setNoticeOpen(false)}>IP黑名单</Link>
                  <Link href="/dungeon?pinned=true" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setNoticeOpen(false)}>公示置顶</Link>
                </div>
              )}
            </div>

            {username ? (
              <>
                <Link href="/profile" className="font-[family-name:var(--font-body)] text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>{username}</Link>
                <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center" style={{ background: 'var(--color-surface)' }}>
                  {avatarUrl ? (
                    <Image src={avatarUrl} alt="" width={32} height={32} className="object-cover w-full h-full" />
                  ) : (
                    <span className="text-sm font-bold" style={{ color: 'var(--color-muted)' }}>{username.charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <button onClick={handleLogout} className="font-[family-name:var(--font-body)] text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>退出</button>
              </>
            ) : (
              <Link href="/auth?relogin=1" className="font-[family-name:var(--font-body)] text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>登录</Link>
            )}
          </div>

          {/* 移动端右侧：铃铛 + 汉堡 */}
          <div className="flex md:hidden items-center gap-2">
            {username && (
              <Link href="/messages" onClick={() => setUnreadCount(0)} className="relative transition-colors duration-200 hover:opacity-70">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--color-body)' }}>
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center" style={{ background: 'var(--color-accent)', borderColor: 'var(--color-canvas)' }} />
                )}
              </Link>
            )}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-2 transition-colors duration-200 hover:opacity-70"
              style={{ color: 'var(--color-ink)' }}
              aria-label="菜单"
            >
              {mobileOpen ? (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              ) : (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
              )}
            </button>
          </div>
        </div>

        {/* 移动端菜单面板 */}
        {mobileOpen && (
          <div className="md:hidden border-t animate-dropdown" style={{ borderColor: 'var(--color-hairline)', background: 'var(--color-canvas)' }}>
            {/* 搜索 */}
            <div className="px-4 py-3"><GlobalSearch /></div>
            {/* 导航链接 */}
            <div className="px-2 pb-2" style={{ borderTop: '1px solid var(--color-hairline)' }}>
              {navLinks}
            </div>
            {/* 用户操作 */}
            <div className="px-4 py-3 space-y-2" style={{ borderTop: '1px solid var(--color-hairline)' }}>
              {username ? (
                <>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center" style={{ background: 'var(--color-surface)' }}>
                      {avatarUrl ? (
                        <Image src={avatarUrl} alt="" width={32} height={32} className="object-cover w-full h-full" />
                      ) : (
                        <span className="text-sm font-bold" style={{ color: 'var(--color-muted)' }}>{username.charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                    <Link href="/profile" className="font-[family-name:var(--font-body)] text-[18px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }} onClick={() => setMobileOpen(false)}>{username}</Link>
                    <button onClick={() => { handleLogout(); setMobileOpen(false); }} className="font-[family-name:var(--font-body)] text-[18px] font-[550] transition-colors duration-200 hover:opacity-70 ml-auto" style={{ color: 'var(--color-muted)' }}>退出</button>
                  </div>
                  {isReviewer && (
                    <div className="flex flex-wrap gap-2">
                      <Link href="/admin/review" className="px-3 py-1.5 text-[18px] font-[550] rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }} onClick={() => setMobileOpen(false)}>帖子审核</Link>
                      <Link href="/admin/downloads" className="px-3 py-1.5 text-[18px] font-[550] rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }} onClick={() => setMobileOpen(false)}>文件审核</Link>
                    </div>
                  )}
                  {isAdmin && (
                    <div className="flex flex-wrap gap-2">
                      <Link href="/admin/roles" className="px-3 py-1.5 text-[18px] font-[550] rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }} onClick={() => setMobileOpen(false)}>成员</Link>
                      <Link href="/admin/penalties" className="px-3 py-1.5 text-[18px] font-[550] rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }} onClick={() => setMobileOpen(false)}>处罚管理</Link>
                      <Link href="/admin/reports" className="px-3 py-1.5 text-[18px] font-[550] rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }} onClick={() => setMobileOpen(false)}>举报管理</Link>
                      <Link href="/admin/announcements" className="px-3 py-1.5 text-[18px] font-[550] rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }} onClick={() => setMobileOpen(false)}>全站公告</Link>
                      {isWebmaster && (
                        <Link href="/admin/keys" className="px-3 py-1.5 text-[18px] font-[550] rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }} onClick={() => setMobileOpen(false)}>密钥</Link>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2" style={{ borderTop: '1px solid var(--color-hairline)', paddingTop: '8px' }}>
                    <Link href="/dungeon" className="px-3 py-1.5 text-[18px] font-[550] rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-ink)' }} onClick={() => setMobileOpen(false)}>地牢公示</Link>
                    <Link href="/notice" className="px-3 py-1.5 text-[18px] font-[550] rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-ink)' }} onClick={() => setMobileOpen(false)}>IP黑名单</Link>
                    <Link href="/dungeon?pinned=true" className="px-3 py-1.5 text-[18px] font-[550] rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-ink)' }} onClick={() => setMobileOpen(false)}>公示置顶</Link>
                  </div>
                </>
              ) : (
                <Link href="/auth?relogin=1" className="block text-center px-4 py-2 text-[18px] font-[550] rounded transition-colors duration-200 hover:opacity-70" style={{ background: 'var(--color-accent)', color: 'white' }} onClick={() => setMobileOpen(false)}>登录</Link>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
