'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import Cookies from 'js-cookie';

export default function AuthPage() {
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  const router = useRouter();
  const supabase = createClient();

  // 快速检查是否已登录
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        router.replace('/');
      } else {
        setReady(true);
      }
    }).catch(() => {
      setReady(true);
    });
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: key.trim(), email: email.trim(), password }),
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error || '登录失败');
        setLoading(false);
        return;
      }

      // Supabase 登录
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(signInError.message);
        setLoading(false);
        return;
      }

      // 设置 cookie
      Cookies.set('site_access', data.token, { expires: 30, secure: true, sameSite: 'strict' });
      window.location.href = '/';
    } catch {
      setError('网络错误，请稍后重试');
      setLoading(false);
    }
  };

  const inputClass = "w-full px-4 py-3 text-[20px] transition-all duration-200";

  if (!ready) {
    return (
      <div className="flex items-center justify-center min-h-screen" style={{ background: 'var(--color-canvas)' }}>
        <p className="text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen px-6" style={{ background: 'var(--color-canvas)' }}>
      <div className="w-full max-w-sm">
        <h1 className="font-[family-name:var(--font-heading)] text-[28px] font-normal tracking-[-0.02em] text-center mb-8" style={{ color: 'var(--color-ink)' }}>班级入口</h1>
        <form onSubmit={handleLogin} className="space-y-4">
          <input
            type="text"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className={inputClass}
            style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
            placeholder="密钥"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
            placeholder="邮箱"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
            placeholder="密码"
          />
          {error && <p className="text-[20px] text-red-500">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center h-10 rounded-lg text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50"
            style={{ background: 'var(--color-accent)' }}
          >
            {loading ? '处理中...' : '进入'}
          </button>
        </form>
      </div>
    </div>
  );
}
