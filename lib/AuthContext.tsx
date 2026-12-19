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
  const profileRequestRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);
  const activeUserIdRef = useRef<string | null>(null);

  const fetchProfile = useCallback((userId: string) => {
    // 初始化和 onAuthStateChange 可能同时触发，同一用户的身份请求合并成一次。
    const pending = profileRequestRef.current;
    if (pending?.userId === userId) return pending.promise;
    const promise = (async () => {
      try {
        const response = await fetchForViewer('/api/me/identity');
        if (!response.ok) return;
        const data = (await response.json()) as { profile?: Profile };
        if (data.profile && mountedRef.current && activeUserIdRef.current === userId) setProfile(data.profile);
      } catch (error) {
        console.error('个人身份加载失败:', error);
      }
    })();
    profileRequestRef.current = { userId, promise };
    void promise.finally(() => {
      if (profileRequestRef.current?.promise === promise) profileRequestRef.current = null;
    });
    return promise;
  }, []);

  const refresh = useCallback(async () => {
    const user = await getUserWithFallback(supabase, 2);
    if (!mountedRef.current) return;
    activeUserIdRef.current = user?.id ?? null;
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
      // 先用本地会话点亮用户状态，不必等 Auth 服务往返；服务端 API 仍会验证 token。
      let sessionUser: User | null = null;
      let accessToken: string | null = null;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        sessionUser = session?.user ?? null;
        accessToken = session?.access_token ?? null;
      } catch {
        // getUserWithFallback 会继续处理
      }
      if (!mountedRef.current) return;
      let profilePromise: Promise<void> | null = null;
      if (sessionUser) {
        activeUserIdRef.current = sessionUser.id;
        setUser(sessionUser);
        profilePromise = fetchProfile(sessionUser.id);
      }

      // 本项目使用非对称签名的 JWT：getClaims 会用本地 WebCrypto 验签，只拉取公钥，
      // 不会像 getUser 那样占着 Supabase 的 auth 锁，登录后的首个业务请求能立刻出发。
      if (sessionUser && accessToken) {
        try {
          const { data, error } = await supabase.auth.getClaims(accessToken);
          if (!error && data?.claims?.sub === sessionUser.id) {
            if (profilePromise) await profilePromise;
            if (mountedRef.current) setLoading(false);
            return;
          }
        } catch {
          // 本地验签失败（过期、旧 token、公钥拉取失败等）时走原来的 getUser 流程。
        }
      }

      const currentUser = await getUserWithFallback(supabase);
      if (!mountedRef.current) return;
      if (currentUser) {
        activeUserIdRef.current = currentUser.id;
        setUser(currentUser);
        if (profilePromise && sessionUser?.id === currentUser.id) {
          await profilePromise;
        } else {
          await fetchProfile(currentUser.id);
        }
      } else {
        activeUserIdRef.current = null;
        setUser(null);
        setProfile(null);
      }
      if (mountedRef.current) setLoading(false);
    };
    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mountedRef.current) return;
      if (session?.user) {
        activeUserIdRef.current = session.user.id;
        setUser(session.user);
        void fetchProfile(session.user.id);
        return;
      }

      // SIGNED_OUT / TOKEN_REFRESHED(null) — 手机网络抖动可能触发
      // 如果 site_access cookie 还在，尝试恢复，不立刻退出
      if (hasSiteAccessCookie() && !recoveringRef.current) {
        recoveringRef.current = true;
        const recovered = await getUserWithFallback(supabase);
        if (!mountedRef.current) return;
        if (recovered) {
          activeUserIdRef.current = recovered.id;
          setUser(recovered);
          void fetchProfile(recovered.id);
        } else {
          activeUserIdRef.current = null;
          setUser(null);
          setProfile(null);
        }
        recoveringRef.current = false;
        return;
      }

      // site_access 也不在了 → 真正退出
      activeUserIdRef.current = null;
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
