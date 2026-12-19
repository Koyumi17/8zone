'use client';

import { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { createClient } from '@/lib/supabase';
import { fetchForViewer } from '@/lib/read-api-client';
import Cookies from 'js-cookie';
import type { User } from '@supabase/supabase-js';

type Profile = {
  username: string | null;
  role: string | null;
  avatar_url: string | null;
};

type AuthContextType = {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  refresh: () => void;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  refresh: () => {},
});

/** 检查 site_access cookie 是否存在（不验证签名，只判断存在性） */
function hasSiteAccessCookie(): boolean {
  return !!Cookies.get('site_access');
}

/**
 * 调用 getUser，带 site_access 兜底重试。
 * 手机上 Supabase token 刷新可能因网络抖动失败，此时不应立刻退出登录。
 * PC 端网络稳定，getUser 一次成功，兜底逻辑不触发。
 */
async function getUserWithFallback(
  supabase: ReturnType<typeof createClient>,
  maxRetries = 3,
): Promise<User | null> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (currentUser) return currentUser;

      // getUser 返回 null（token 存在但无效）
      // 如果有 site_access，等一等再重试；没有就直接放弃
      if (!hasSiteAccessCookie()) return null;
    } catch {
      // 网络错误
      if (!hasSiteAccessCookie()) return null;
    }

    // 还有重试次数 + site_access 还在 → 等待后重试
    if (attempt < maxRetries && hasSiteAccessCookie()) {
      await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = useMemo(() => createClient(), []);
  const mountedRef = useRef(true);
  const recoveringRef = useRef(false); // 防止 SIGNED_OUT → 恢复 → 再次 SIGNED_OUT 的死循环

  const fetchProfile = useCallback(async (_userId: string) => {
    try {
      const response = await fetchForViewer('/api/me/identity');
      if (!response.ok) return;
      const data = (await response.json()) as { profile?: Profile };
      if (data.profile && mountedRef.current) setProfile(data.profile);
    } catch (error) {
      console.error('个人身份加载失败:', error);
    }
  }, []);

  const refresh = useCallback(async () => {
    const user = await getUserWithFallback(supabase, 2);
    if (!mountedRef.current) return;
    setUser(user ?? null);
    if (user) {
      await fetchProfile(user.id);
    } else {
      setProfile(null);
    }
  }, [supabase, fetchProfile]);

  // 初始化
  useEffect(() => {
    mountedRef.current = true;

    const init = async () => {
      const currentUser = await getUserWithFallback(supabase);
      if (!mountedRef.current) return;
      if (currentUser) {
        setUser(currentUser);
        await fetchProfile(currentUser.id);
      } else {
        setUser(null);
        setProfile(null);
      }
      if (mountedRef.current) setLoading(false);
    };
    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mountedRef.current) return;
      if (session?.user) {
        setUser(session.user);
        fetchProfile(session.user.id);
        return;
      }

      // SIGNED_OUT / TOKEN_REFRESHED(null) — 手机网络抖动可能触发
      // 如果 site_access cookie 还在，尝试恢复，不立刻退出
      if (hasSiteAccessCookie() && !recoveringRef.current) {
        recoveringRef.current = true;
        const recovered = await getUserWithFallback(supabase);
        if (!mountedRef.current) return;
        if (recovered) {
          setUser(recovered);
          fetchProfile(recovered.id);
        } else {
          setUser(null);
          setProfile(null);
        }
        recoveringRef.current = false;
        return;
      }

      // site_access 也不在了 → 真正退出
      setUser(null);
      setProfile(null);
    });

    return () => {
      mountedRef.current = false;
      subscription.unsubscribe();
    };
  }, [supabase, fetchProfile]);

  return (
    <AuthContext.Provider value={{ user, profile, loading, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
