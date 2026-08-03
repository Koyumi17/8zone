'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase';
import Cookies from 'js-cookie';

const NEW_GUIDE_URL = 'https://eight-write.wikidot.com/new-guide';

type AuthState = 'login' | 'consent';
type ConsentData = { token: string; userId: string; email: string; password: string };

export default function AuthPage() {
  const [state, setState] = useState<AuthState>('login');
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [agreed, setAgreed] = useState(false);

  // Consent state data
  const [consentData, setConsentData] = useState<ConsentData | null>(null);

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

      // 新用户 → 跳转外部新手教程
      if (data.newUser) {
        window.location.href = NEW_GUIDE_URL;
        return;
      }

      // 已注册但未同意规则 → 显示同意表单
      if (!data.rulesAccepted) {
        setConsentData({
          token: data.token,
          userId: data.userId,
          email: email.trim(),
          password,
        });
        setState('consent');
        setLoading(false);
        return;
      }

      // 一切正常 → 设置 cookie 并登录
      await finishLogin(data.token, email.trim(), password);
    } catch {
      setError('网络错误，请稍后重试');
      setLoading(false);
    }
  };

  const finishLogin = async (token: string, loginEmail: string, loginPassword: string) => {
    // 设置 site_access cookie
    Cookies.set('site_access', token, { expires: 30, path: '/', sameSite: 'lax', secure: true });

    // 建立 Supabase 登录态
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: loginPassword,
    });

    if (signInError) {
      console.warn('Supabase sign-in failed:', signInError.message);
    }

    window.location.href = '/';
  };

  const handleAcceptRules = async () => {
    if (!agreed || !consentData || loading) return;
    setLoading(true);
    setError('');

    try {
      // 先建立 Supabase 登录态以获取 access token
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: consentData.email,
        password: consentData.password,
      });

      if (signInError || !signInData?.session?.access_token) {
        setError(signInError?.message || '登录失败，请返回重试');
        setLoading(false);
        return;
      }

      // 带着 Supabase access token 调用 accept-rules API
      const res = await fetch('/api/auth/accept-rules', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${signInData.session.access_token}`,
        },
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || '操作失败');
        setLoading(false);
        return;
      }

      // 设置 site_access cookie 并跳转
      Cookies.set('site_access', consentData.token, { expires: 30, path: '/', sameSite: 'lax', secure: true });
      window.location.href = '/';
    } catch {
      setError('网络错误，请稍后重试');
      setLoading(false);
    }
  };

  const inputClass = "w-full px-4 py-3 text-[20px] transition-all duration-200";

  // ========== 规则同意界面 ==========
  if (state === 'consent') {
    return (
      <div className="flex items-center justify-center min-h-screen px-6" style={{ background: 'var(--color-canvas)' }}>
        <div className="w-full max-w-lg">
          <h1 className="font-[family-name:var(--font-heading)] text-[28px] font-normal tracking-[-0.02em] text-center mb-4" style={{ color: 'var(--color-ink)' }}>
            站点规则
          </h1>

          <div className="p-6 mb-6 rounded-xl max-h-[50vh] overflow-y-auto" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
            <div className="font-[family-name:var(--font-body)] text-[16px] leading-relaxed space-y-3" style={{ color: 'var(--color-body)' }}>
              <p>欢迎来到南华初级三年第八联邦的班级网站。为维护良好的社区环境，请遵守以下规则：</p>

              <h3 className="font-[family-name:var(--font-heading)] text-[20px] font-normal mt-4 mb-2" style={{ color: 'var(--color-ink)' }}>一、基本行为规范</h3>
              <ol className="list-decimal pl-5 space-y-1">
                <li>尊重他人，禁止人身攻击、辱骂、歧视性言论。</li>
                <li>禁止发布违法内容，包括但不限于暴力、色情、赌博相关信息。</li>
                <li>禁止冒充管理员或他人身份。</li>
                <li>禁止在未经许可的情况下公开他人隐私信息。</li>
              </ol>

              <h3 className="font-[family-name:var(--font-heading)] text-[20px] font-normal mt-4 mb-2" style={{ color: 'var(--color-ink)' }}>二、内容发布规范</h3>
              <ol className="list-decimal pl-5 space-y-1">
                <li>论坛发帖请选择正确的板块，便于分类浏览。</li>
                <li>禁止发布无意义的水贴、重复内容。</li>
                <li>禁止上传视频文件、压缩包、可执行文件（exe 等）。</li>
                <li>文件上传请遵守版权法规，不得上传盗版内容。</li>
                <li>图片文件大小不超过 100MB。</li>
              </ol>

              <h3 className="font-[family-name:var(--font-heading)] text-[20px] font-normal mt-4 mb-2" style={{ color: 'var(--color-ink)' }}>三、账号与安全</h3>
              <ol className="list-decimal pl-5 space-y-1">
                <li>每人仅限一个账号，禁止注册小号。</li>
                <li>密钥仅限本人使用，不得转让或共享。</li>
                <li>请妥善保管密码，定期更换。</li>
                <li>如发现账号异常，请及时联系管理员。</li>
              </ol>

              <h3 className="font-[family-name:var(--font-heading)] text-[20px] font-normal mt-4 mb-2" style={{ color: 'var(--color-ink)' }}>四、违规处理</h3>
              <ol className="list-decimal pl-5 space-y-1">
                <li>首次违规：警告 + 相关内容删除。</li>
                <li>再次违规：临时封禁 3-7 天。</li>
                <li>严重违规或屡教不改：永久封禁账号及 IP。</li>
                <li>管理员保留最终解释权。</li>
              </ol>

              <p className="mt-4 pt-4" style={{ borderTop: '1px solid var(--color-hairline)', color: 'var(--color-muted)' }}>
                如有疑问，请联系站长 Admin Kino。
              </p>
            </div>
          </div>

          <label className="flex items-start gap-3 mb-6 cursor-pointer">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="w-5 h-5 mt-0.5 flex-shrink-0"
              style={{ accentColor: 'var(--color-accent)' }}
            />
            <span className="font-[family-name:var(--font-body)] text-[18px] leading-relaxed" style={{ color: 'var(--color-body)' }}>
              我已阅读并同意上述所有规则
            </span>
          </label>

          {error && <p className="text-[20px] text-red-500 mb-4">{error}</p>}

          <button
            onClick={handleAcceptRules}
            disabled={!agreed || loading}
            className="w-full inline-flex items-center justify-center h-12 rounded-lg text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50"
            style={{ background: 'var(--color-accent)' }}
          >
            {loading ? '处理中...' : '同意并进入'}
          </button>

          <p className="text-center mt-4 text-[16px]" style={{ color: 'var(--color-muted)' }}>
            如需重新阅读新手教程，请访问{' '}
            <a href={NEW_GUIDE_URL} target="_blank" rel="noopener noreferrer" className="underline transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>
              新手教程
            </a>
          </p>
        </div>
      </div>
    );
  }

  // ========== 登录界面 ==========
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

        <p className="text-center mt-6 text-[16px]" style={{ color: 'var(--color-muted)' }}>
          请先阅读{' '}
          <a href={NEW_GUIDE_URL} target="_blank" rel="noopener noreferrer" className="underline transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>
            新手教程
          </a>
        </p>

      </div>
    </div>
  );
}
