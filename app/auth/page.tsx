'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase';
import Cookies from 'js-cookie';

export default function AuthPage() {
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const supabase = createClient();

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

      // 先设置 site_access cookie（API 已验证密钥和邮箱匹配）
      Cookies.set('site_access', data.token, { expires: 30, path: '/', sameSite: 'lax' });

      // 尝试建立 Supabase 登录态
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        // Supabase 登录失败但密钥验证已通过 — 仍然允许进入
        // 用户可能输错了密码，但 site_access cookie 已设置，允许浏览公开内容
        console.warn('Supabase sign-in failed but key verified:', signInError.message);
      }

      window.location.href = '/';
    } catch {
      setError('网络错误，请稍后重试');
      setLoading(false);
    }
  };

  const inputClass = "w-full px-4 py-3 text-[20px] transition-all duration-200";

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
