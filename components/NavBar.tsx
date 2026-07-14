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
    // 实时监听新通知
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
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
      if (stationRef.current && !stationRef.current.contains(event.target as Node)) {
        setStationOpen(false);
      }
      if (reviewRef.current && !reviewRef.current.contains(event.target as Node)) {
        setReviewOpen(false);
      }
      if (noticeRef.current && !noticeRef.current.contains(event.target as Node)) {
        setNoticeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    if (!user || !await verifySecurityAction(user.id)) return;
    await supabase.auth.signOut();
    // 清除 cookie 后用硬刷新跳转，确保浏览器不再携带旧 cookie
    document.cookie = 'site_access=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; secure; samesite=strict';
    document.cookie = 'site_access=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    Cookies.remove('site_access', { secure: true, sameSite: 'strict' });
    Cookies.remove('site_access');
    window.location.href = '/auth';
  };

  return (
    <nav className="w-full sticky top-0 z-10 border-b" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex justify-between items-center h-16">
          {/* 左侧：品牌下拉 */}
          <div className="flex items-center">
            <div className="relative" ref={dropdownRef} onMouseEnter={handleMenuEnter} onMouseLeave={handleMenuLeave}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="font-[family-name:var(--font-heading)] text-[24px] font-normal tracking-[-0.02em] px-3 py-2 transition-colors duration-200 hover:opacity-70 inline-flex items-center gap-1"
                style={{ color: 'var(--color-ink)' }}
              >
                8ight-writing.uk
              </button>
              {menuOpen && (
                <div className="absolute left-0 mt-2 w-44 shadow-lg border py-2 z-50 animate-dropdown" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
                  <Link href="/" className="block px-4 py-2 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setMenuOpen(false)}>返回主页</Link>
                  <Link href="/downloads" className="block px-4 py-2 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setMenuOpen(false)}>下载</Link>
                  <Link href="/forum" className="block px-4 py-2 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setMenuOpen(false)}>论坛</Link>
                  {username && (
                    <Link href="/profile" className="block px-4 py-2 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setMenuOpen(false)}>个人</Link>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 搜索栏 */}
          <div className="flex-1 max-w-md mx-4"><GlobalSearch /></div>

          {/* 右侧：用户 */}
          <div className="flex items-center gap-4">
            {/* 审核下拉 */}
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
                    <Link href="/admin/roles" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setStationOpen(false)}>角色</Link>
                    <Link href="/admin/penalties" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setStationOpen(false)}>处罚管理</Link>
                    <Link href="/admin/reports" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setStationOpen(false)}>举报管理</Link>
                    {isWebmaster && (
                      <Link href="/admin/keys" className="block px-4 py-1.5 text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }} onClick={() => setStationOpen(false)}>密钥</Link>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 消息铃铛 */}
            {username && (
              <Link href="/messages" className="relative transition-colors duration-200 hover:opacity-70">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--color-body)' }}>
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center" style={{ background: 'var(--color-accent)', borderColor: 'var(--color-canvas)' }} />
                )}
              </Link>
            )}

            {/* 公告下拉（所有人可见，昵称左边） */}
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
                <button onClick={handleLogout} className="font-[family-name:var(--font-body)] text-[20px] font-[550] transition-colors duration-200 hover:opacity-70 hidden sm:inline" style={{ color: 'var(--color-muted)' }}>退出</button>
              </>
            ) : (
              <Link href="/auth?relogin=1" className="font-[family-name:var(--font-body)] text-[20px] font-[550] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>登录</Link>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
