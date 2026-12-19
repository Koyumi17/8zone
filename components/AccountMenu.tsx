'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Cookies from 'js-cookie';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';
import { useVerifySecurity } from '@/lib/useVerifySecurity';

const menuItemClass =
  'flex w-full items-center rounded-[3px] px-2.5 py-2 text-left text-[13px] transition-colors hover:bg-[var(--color-surface)]';

/** Header account control: compact identity chip + dropdown with profile and logout. */
export default function AccountMenu() {
  const { user, profile } = useAuth();
  const { webmasterUsername } = useSiteConfig();
  const { verifySecurityAction } = useVerifySecurity();
  const pathname = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!user) {
    return (
      <Link
        href="/auth?relogin=1"
        className="inline-flex h-7 items-center rounded-[3px] border px-3 text-[12px] font-semibold transition-colors hover:bg-[var(--color-surface)]"
        style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-accent-hover)', background: 'var(--color-canvas)' }}
      >
        登录 / 注册
      </Link>
    );
  }

  const username = profile?.username || user.email?.split('@')[0] || '我的主页';
  const avatarUrl = profile?.avatar_url || null;
  const initial = username.charAt(0).toUpperCase();
  const isAdmin = profile?.role === 'admin';
  const roleLabel = isAdmin && profile?.username === webmasterUsername
    ? '站长'
    : isAdmin
      ? '管理员'
      : profile?.role === 'moderator'
        ? '版主'
        : '成员';

  const handleLogout = async () => {
    if (!(await verifySecurityAction(user.id))) return;
    setOpen(false);
    await supabase.auth.signOut();
    document.cookie = 'site_access=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; secure; samesite=strict';
    document.cookie = 'site_access=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    Cookies.remove('site_access', { secure: true, sameSite: 'strict' });
    Cookies.remove('site_access');
    window.location.href = '/auth';
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`账号菜单：${username}`}
        className="flex h-9 max-w-[210px] items-center gap-2 rounded-full pl-0.5 pr-1.5 text-left transition-colors hover:bg-[var(--color-surface)]"
      >
        <span
          className="flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold"
          style={{ background: 'var(--color-surface)', color: 'var(--color-ink)', boxShadow: 'inset 0 0 0 1px var(--color-hairline)' }}
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            initial
          )}
        </span>
        <span
          className="max-w-[86px] truncate text-[12.5px] font-semibold leading-none lg:max-w-[150px] lg:text-[13px]"
          style={{ color: 'var(--color-ink)' }}
        >
          {username}
        </span>
        <span className="hidden flex-shrink-0 text-[10.5px] leading-none lg:inline" style={{ color: 'var(--color-muted)' }}>
          {roleLabel}
        </span>
        <svg
          width="11"
          height="11"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          style={{ color: 'var(--color-muted)' }}
        >
          <polyline points="2.5 4.5 6 8 9.5 4.5" />
        </svg>
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="账号菜单"
          className="animate-dropdown origin-top-right absolute right-0 top-[calc(100%+6px)] z-50 w-52 overflow-hidden rounded-[4px] border text-left"
          style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)', boxShadow: '0 10px 30px rgba(20, 20, 19, 0.12)' }}
        >
          <div className="border-b px-3.5 py-3 lg:hidden" style={{ borderColor: 'var(--color-hairline)' }}>
            <p className="truncate text-[13px] font-semibold" style={{ color: 'var(--color-ink)' }}>{username}</p>
            <p className="mt-0.5 text-[10.5px] tracking-wide" style={{ color: 'var(--color-muted)' }}>{roleLabel}</p>
          </div>
          <div className="p-1.5">
            <Link href="/profile" role="menuitem" onClick={() => setOpen(false)} className={menuItemClass} style={{ color: 'var(--color-ink)' }}>
              个人主页
            </Link>
            <Link href="/profile/works" role="menuitem" onClick={() => setOpen(false)} className={menuItemClass} style={{ color: 'var(--color-ink)' }}>
              我的作品
            </Link>
            <Link href="/messages" role="menuitem" onClick={() => setOpen(false)} className={menuItemClass} style={{ color: 'var(--color-ink)' }}>
              站内消息
            </Link>
          </div>
          <div className="border-t p-1.5" style={{ borderColor: 'var(--color-hairline)' }}>
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className={menuItemClass}
              style={{ color: 'var(--color-error)' }}
            >
              退出登录
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
