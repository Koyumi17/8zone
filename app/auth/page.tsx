'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import Cookies from 'js-cookie';

const FORBIDDEN_NAMES = ['admin', 'administrator', 'moderator', 'developer', 'root', 'superuser', '管理员', '开发者', '审核员', '站长'];

export default function AuthPage() {
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Step 2 (new user only)
  const [step, setStep] = useState<'login' | 'nickname'>('login');
  const [nickname, setNickname] = useState('');
  const [nicknameError, setNicknameError] = useState('');

  const router = useRouter();
  const supabase = createClient();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (password.length < 8) { setError('密码至少需要8个字符'); setLoading(false); return; }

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

      // 客户端登录 Supabase
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) { setError(signInError.message); setLoading(false); return; }

      // 设置 site_access cookie
      Cookies.set('site_access', data.token, { expires: 30, secure: true, sameSite: 'strict' });

      if (data.newUser) {
        setStep('nickname');
        setLoading(false);
      } else {
        router.push('/');
      }
    } catch {
      setError('网络错误，请稍后重试');
      setLoading(false);
    }
  };

  const handleSetNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    setNicknameError('');

    const trimmed = nickname.trim();
    if (!trimmed) { setNicknameError('昵称不能为空'); return; }
    if (trimmed.length > 13) { setNicknameError('昵称不能超过13个字符'); return; }

    const lower = trimmed.toLowerCase();
    const forbidden = FORBIDDEN_NAMES.some(w => lower.includes(w.toLowerCase()));
    if (forbidden) { setNicknameError('该昵称包含保留词汇'); return; }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setNicknameError('登录已过期，请刷新重试'); return; }

    const { error: insertError } = await supabase.from('profiles').insert({ id: user.id, username: trimmed, role: 'user' });
    if (insertError) {
      setNicknameError(insertError.message.includes('duplicate') ? '该昵称已被占用' : insertError.message);
      return;
    }

    router.push('/');
  };

  const inputClass = "w-full px-4 py-3 text-[20px] transition-all duration-200";

  if (step === 'nickname') {
    return (
      <div className="flex items-center justify-center min-h-screen px-6" style={{ background: 'var(--color-canvas)' }}>
        <div className="w-full max-w-sm rounded-xl p-8" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
          <h1 className="font-[family-name:var(--font-heading)] text-[28px] font-normal tracking-[-0.02em] text-center mb-2" style={{ color: 'var(--color-ink)' }}>设置昵称</h1>
          <p className="font-[family-name:var(--font-body)] text-[20px] text-center mb-6" style={{ color: 'var(--color-muted)' }}>同学你好，请给自己起个名字</p>
          <form onSubmit={handleSetNickname} className="space-y-4">
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className={inputClass}
              style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
              placeholder="昵称（不超过13个字符）"
              maxLength={13}
              required
            />
            {nicknameError && <p className="text-[20px]" style={{ color: 'var(--color-error)' }}>{nicknameError}</p>}
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center h-10 rounded-lg text-[20px] font-medium text-white transition-colors duration-200"
              style={{ background: 'var(--color-accent)' }}
            >
              确认
            </button>
          </form>
        </div>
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
            required
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
            placeholder="邮箱"
            required
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
            placeholder="密码"
            required
          />
          {error && <p className="text-[20px]" style={{ color: 'var(--color-error)' }}>{error}</p>}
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
