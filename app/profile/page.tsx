'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useConfirmModal } from '@/components/ConfirmModal';
import { useSiteConfig } from '@/lib/useSiteConfig';
import Cookies from 'js-cookie';
import { fetchForViewer } from '@/lib/read-api-client';

type Profile = { id: string; username: string; role: string; created_at: string; avatar_url: string | null; bio: string | null; hasSecurityPassword: boolean; };

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null); const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false); const [isAdmin, setIsAdmin] = useState(false);
  const [editingBio, setEditingBio] = useState(false); const [bioInput, setBioInput] = useState(''); const [savingBio, setSavingBio] = useState(false);
  const [showSecuritySection, setShowSecuritySection] = useState(false);
  const [userKeys, setUserKeys] = useState<string[]>([]);
  const [showKeySection, setShowKeySection] = useState(false);
  const [newKeyInput, setNewKeyInput] = useState('');
  const [keyMsg, setKeyMsg] = useState('');
  const [keyError, setKeyError] = useState('');
  const [keyLoading, setKeyLoading] = useState(false);
  const [oldPassword, setOldPassword] = useState(''); const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState(''); const [securityError, setSecurityError] = useState('');
  const [showLoginPwSection, setShowLoginPwSection] = useState(false);
  const [loginPwError, setLoginPwError] = useState(''); const [loginPwMsg, setLoginPwMsg] = useState('');
  const [loginOldPw, setLoginOldPw] = useState(''); const [loginNewPw, setLoginNewPw] = useState(''); const [loginConfirmPw, setLoginConfirmPw] = useState('');
  const [showNicknameSection, setShowNicknameSection] = useState(false);
  const [newNickname, setNewNickname] = useState(''); const [nicknamePw, setNicknamePw] = useState('');
  const [nicknameError, setNicknameError] = useState(''); const [nicknameMsg, setNicknameMsg] = useState('');
  const [savingNickname, setSavingNickname] = useState(false);
  const FORBIDDEN_NAMES = ['admin', 'administrator', 'moderator', 'developer', 'root', 'superuser', '管理员', '开发者', '审核员', '站长'];
  const fileInputRef = useRef<HTMLInputElement>(null); const router = useRouter();
  const supabase = createClient(); const { user, profile: authProfile, refresh, loading: authLoading } = useAuth();
  const { webmasterUsername, webmasterUuid } = useSiteConfig();
  const { confirm, prompt } = useConfirmModal();

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push('/auth'); return; }
    let cancelled = false;
    const fp = async () => {
      if (authProfile?.role === 'admin') setIsAdmin(true);
      try {
        const res = await fetchForViewer('/api/me/profile');
        if (res.status === 401) { router.push('/auth'); return; }
        if (!res.ok) throw new Error(`个人资料接口返回 ${res.status}`);
        const data = (await res.json()) as { profile?: Profile; keys?: string[] };
        if (!data.profile) throw new Error('个人资料为空');
        if (!cancelled) {
          setProfile(data.profile);
          setUserKeys(data.keys || []);
          setBioInput(data.profile.bio || '');
        }
      } catch (error) {
        console.error('个人资料加载失败:', error);
        if (!cancelled) router.push('/');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fp();
    return () => { cancelled = true; };
  }, [user, authProfile, authLoading, router]);

  const handleAvatarClick = () => fileInputRef.current?.click();
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file || !profile) return;
    if (file.size > 2 * 1024 * 1024) { alert('头像文件不能超过 2MB'); return; }
    if (!file.type.startsWith('image/')) { alert('请选择图片文件'); return; }
    setUploading(true); const fileExt = file.name.split('.').pop(); const fileName = `${profile.id}/avatar.${fileExt}`;
    const { error: uploadError } = await supabase.storage.from('avatars').upload(fileName, file, { upsert: true });
    if (uploadError) { alert(`上传失败: ${uploadError.message}`); setUploading(false); return; }
    const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(fileName); const avatarUrl = urlData.publicUrl;
    const { error: updateError } = await supabase.from('profiles').update({ avatar_url: avatarUrl }).eq('id', profile.id);
    if (updateError) alert(`更新资料失败: ${updateError.message}`); else setProfile({ ...profile, avatar_url: avatarUrl });
    setUploading(false);
  };

  const handleSaveBio = async () => { if (!profile) return; const nb = bioInput.trim(); if (!nb) { alert('简介不能为空'); return; } setSavingBio(true); const { error } = await supabase.from('profiles').update({ bio: nb }).eq('id', profile.id); if (error) alert(`保存失败: ${error.message}`); else { setProfile({ ...profile, bio: nb }); setEditingBio(false); } setSavingBio(false); };

  const getToken = async () => { const { data } = await supabase.auth.getSession(); return data.session?.access_token; };

  const handleSetSecurityPassword = async () => {
    if (!newPassword || !confirmPassword) { setSecurityError('密码不能为空'); return; }
    if (newPassword !== confirmPassword) { setSecurityError('两次密码不一致'); return; }
    if (newPassword.length < 4) { setSecurityError('密码至少4位'); return; }
    const token = await getToken(); if (!token) { setSecurityError('登录已过期'); return; }
    const res = await fetch('/api/security/set', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ newPassword, mode: 'set' }) });
    const result = await res.json();
    if (!res.ok) setSecurityError(result.error || '设置失败');
    else { setProfile({ ...profile!, hasSecurityPassword: true }); resetSecurityFields(); setShowSecuritySection(false); }
  };

  const handleUpdateSecurityPassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) { setSecurityError('所有字段必填'); return; }
    if (newPassword !== confirmPassword) { setSecurityError('两次密码不一致'); return; }
    if (newPassword.length < 4) { setSecurityError('密码至少4位'); return; }
    const token = await getToken(); if (!token) { setSecurityError('登录已过期'); return; }
    const res = await fetch('/api/security/set', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ oldPassword, newPassword, mode: 'update' }) });
    const result = await res.json();
    if (!res.ok) setSecurityError(result.error || '修改失败');
    else { setProfile({ ...profile!, hasSecurityPassword: true }); resetSecurityFields(); setShowSecuritySection(false); }
  };

  const resetSecurityFields = () => { setOldPassword(''); setNewPassword(''); setConfirmPassword(''); setSecurityError(''); };

  const handleChangeLoginPassword = async () => {
    setLoginPwError(''); setLoginPwMsg('');
    if (!loginOldPw || !loginNewPw || !loginConfirmPw) { setLoginPwError('所有字段必填'); return; }
    if (loginNewPw !== loginConfirmPw) { setLoginPwError('两次密码不一致'); return; }
    if (loginNewPw.length < 6) { setLoginPwError('密码至少6位'); return; }
    // 先验证旧密码
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: user!.email!, password: loginOldPw });
    if (signInError) { setLoginPwError('旧密码错误'); return; }
    // 旧密码正确 → 更新密码
    const { error } = await supabase.auth.updateUser({ password: loginNewPw });
    if (error) { setLoginPwError(error.message); return; }
    setLoginPwMsg('登录密码已修改');
    setLoginOldPw(''); setLoginNewPw(''); setLoginConfirmPw('');
  };
  const handleChangeNickname = async () => {
    setNicknameError(''); setNicknameMsg('');
    const trimmed = newNickname.trim();
    if (!trimmed) { setNicknameError('昵称不能为空'); return; }
    if (trimmed.length > 13) { setNicknameError('昵称不能超过13个字符'); return; }
    const lower = trimmed.toLowerCase();
    if (FORBIDDEN_NAMES.some(w => lower.includes(w.toLowerCase()))) { setNicknameError('该昵称包含保留词汇'); return; }
    if (trimmed === profile!.username) { setNicknameError('新昵称与当前昵称相同'); return; }
    if (!nicknamePw) { setNicknameError('请输入登录密码'); return; }

    setSavingNickname(true);
    // 验证登录密码
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: user!.email!, password: nicknamePw });
    if (signInError) { setNicknameError('密码错误'); setSavingNickname(false); return; }

    // 检查重名
    const { data: dupCheck } = await supabase.from('profiles').select('id').eq('username', trimmed).maybeSingle();
    if (dupCheck) { setNicknameError('该昵称已被占用'); setSavingNickname(false); return; }

    // 更新昵称
    const { error: updateError } = await supabase.from('profiles').update({ username: trimmed }).eq('id', profile!.id);
    if (updateError) { setNicknameError(updateError.message); setSavingNickname(false); return; }

    setProfile({ ...profile!, username: trimmed });
    setNicknameMsg('昵称已修改');
    setNewNickname(''); setNicknamePw('');
    setShowNicknameSection(false);
    setSavingNickname(false);
    refresh();
  };

  const handleBindKey = async () => {
    setKeyError(''); setKeyMsg('');
    const trimmed = newKeyInput.trim();
    if (!trimmed) { setKeyError('请输入密钥'); return; }
    setKeyLoading(true);
    const token = await getToken();
    if (!token) { setKeyError('登录已过期'); setKeyLoading(false); return; }
    const res = await fetch('/api/auth/bind-key', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key: trimmed }),
    });
    const data = await res.json();
    if (!res.ok) { setKeyError(data.error || '绑定失败'); setKeyLoading(false); return; }
    setUserKeys(prev => [...prev, trimmed]);
    setNewKeyInput('');
    setKeyMsg('密钥已绑定');
    setKeyLoading(false);
  };

  const handleUnbindKey = async (key: string) => {
    if (!window.confirm(`确定要解绑密钥 ${key} 吗？`)) return;
    setKeyError(''); setKeyMsg('');
    setKeyLoading(true);
    const token = await getToken();
    if (!token) { setKeyError('登录已过期'); setKeyLoading(false); return; }
    const res = await fetch('/api/auth/unbind-key', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key }),
    });
    const data = await res.json();
    if (!res.ok) { setKeyError(data.error || '解绑失败'); setKeyLoading(false); return; }
    setUserKeys(prev => prev.filter(k => k !== key));
    setKeyMsg('密钥已解绑');
    setKeyLoading(false);
  };

  const getRoleStyle = (role: string, username: string) => { const isWebmaster = username === webmasterUsername || profile?.id === webmasterUuid; if (isWebmaster) return { color: 'var(--color-webmaster)', label: '站长' }; if (role === 'admin') return { color: 'var(--color-admin)', label: '管理员' }; return { color: 'var(--color-body)', label: '用户' }; };

  if (loading) return <p className="text-center py-8" style={{ color: 'var(--color-muted)' }}>加载中...</p>;
  if (!profile) return null;

  const roleInfo = getRoleStyle(profile.role, profile.username);
  const inputClass = "w-full px-4 py-3 text-[20px] transition-all duration-200";

  return (
    <div className="page-shell page-shell--narrow">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>返回</button>

      <div className="flex flex-col items-center mb-8">
        <div className="relative w-32 h-32 rounded-full overflow-hidden cursor-pointer group" style={{ background: 'var(--color-hairline)' }} onClick={handleAvatarClick}>
          {profile.avatar_url ? <Image src={profile.avatar_url} alt="头像" fill className="object-cover" /> : <div className="w-full h-full flex items-center justify-center text-4xl font-bold" style={{ color: 'var(--color-muted)' }}>{profile.username.charAt(0).toUpperCase()}</div>}
          <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-30 transition-all flex items-center justify-center"><span className="text-white opacity-0 group-hover:opacity-100 text-sm font-medium">{uploading ? '上传中...' : '更换头像'}</span></div>
        </div>
        <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
      </div>

      <div className="space-y-6">
        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>用户名</div>
          <div className="text-xl font-medium" style={{ color: 'var(--color-ink)' }}>{profile.username}</div>
        </div>

        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>昵称</div>
          {showNicknameSection ? (
            <div className="space-y-2">
              <input type="text" value={newNickname} onChange={(e) => setNewNickname(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="新昵称（不超过13个字符）" maxLength={13} />
              <input type="password" value={nicknamePw} onChange={(e) => setNicknamePw(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="输入登录密码以确认" />
              {nicknameError && <p className="text-red-500 text-sm">{nicknameError}</p>}
              {nicknameMsg && <p className="text-sm" style={{ color: 'var(--color-accent)' }}>{nicknameMsg}</p>}
              <div className="flex gap-2">
                <button onClick={handleChangeNickname} disabled={savingNickname} className="px-4 py-1 text-sm font-medium text-white rounded-lg disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>{savingNickname ? '保存中...' : '确认修改'}</button>
                <button onClick={() => { setShowNicknameSection(false); setNicknameError(''); setNewNickname(''); setNicknamePw(''); }} className="px-4 py-1 text-sm rounded-lg" style={{ background: 'var(--color-hairline)', color: 'var(--color-body)' }}>取消</button>
              </div>
            </div>
          ) : (
            <div onClick={() => setShowNicknameSection(true)} className="text-xl font-medium cursor-pointer p-2 -m-2 rounded-lg transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }}>{profile.username}<span className="ml-2 text-sm" style={{ color: 'var(--color-accent)' }}>(点击修改)</span></div>
          )}
        </div>

        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>权限</div>
          <div className="text-xl font-medium" style={{ color: roleInfo.color || 'var(--color-ink)' }}>{roleInfo.label}</div>
        </div>

        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>简介</div>
          {editingBio ? (
            <div className="space-y-2">
              <textarea value={bioInput} onChange={(e) => setBioInput(e.target.value)} className={`${inputClass} resize-none`} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} rows={2} maxLength={100} />
              <div className="flex gap-2">
                <button onClick={handleSaveBio} disabled={savingBio} className="px-4 py-1 text-sm font-medium text-white rounded-lg disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>保存</button>
                <button onClick={() => { setEditingBio(false); setBioInput(profile.bio || '还没有填写简介'); }} className="px-4 py-1 text-sm rounded-lg" style={{ background: 'var(--color-hairline)', color: 'var(--color-body)' }}>取消</button>
              </div>
            </div>
          ) : (
            <div onClick={() => setEditingBio(true)} className="text-xl font-medium cursor-pointer p-2 -m-2 rounded-lg transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }}>{profile.bio || '还没有填写简介'}<span className="ml-2 text-sm" style={{ color: 'var(--color-accent)' }}>(点击编辑)</span></div>
          )}
        </div>

        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>我的密钥</div>
          {userKeys.length === 0 ? (
            <div className="text-xl font-medium" style={{ color: 'var(--color-muted)' }}>未绑定</div>
          ) : (
            <div className="space-y-1 mb-2">
              {userKeys.map(k => (
                <div key={k} className="flex items-center justify-between">
                  <span className="text-xl font-medium font-mono" style={{ color: 'var(--color-accent)' }}>{k}</span>
                  {userKeys.length > 1 && (
                    <button onClick={() => handleUnbindKey(k)} disabled={keyLoading} className="text-sm px-2 py-0.5 rounded transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-error)' }}>解绑</button>
                  )}
                </div>
              ))}
            </div>
          )}
          {showKeySection ? (
            <div className="space-y-2 mt-2">
              <input type="text" value={newKeyInput} onChange={(e) => setNewKeyInput(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="输入新密钥" />
              {keyError && <p className="text-red-500 text-sm">{keyError}</p>}
              {keyMsg && <p className="text-sm" style={{ color: 'var(--color-accent)' }}>{keyMsg}</p>}
              <div className="flex gap-2">
                <button onClick={handleBindKey} disabled={keyLoading || !newKeyInput.trim()} className="px-4 py-1 text-sm font-medium text-white rounded-lg disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>{keyLoading ? '处理中...' : '绑定'}</button>
                <button onClick={() => { setShowKeySection(false); setNewKeyInput(''); setKeyError(''); setKeyMsg(''); }} className="px-4 py-1 text-sm rounded-lg" style={{ background: 'var(--color-hairline)', color: 'var(--color-body)' }}>取消</button>
              </div>
            </div>
          ) : (
            <div onClick={() => setShowKeySection(true)} className="text-sm cursor-pointer transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>+ 绑定新密钥</div>
          )}
        </div>

        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>注册时间</div>
          <div className="text-xl font-medium" style={{ color: 'var(--color-ink)' }}>{new Date(profile.created_at).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
        </div>

        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>二级安全密码</div>
          {profile.hasSecurityPassword ? (
            showSecuritySection ? (
              <div className="space-y-2">
                <input type="password" placeholder="旧密码" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} />
                <input type="password" placeholder="新密码" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} />
                <input type="password" placeholder="确认新密码" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} />
                {securityError && <p className="text-red-500 text-sm">{securityError}</p>}
                <div className="flex gap-2">
                  <button onClick={handleUpdateSecurityPassword} className="px-4 py-1 text-sm font-medium text-white rounded-lg" style={{ background: 'var(--color-accent)' }}>确认修改</button>
                  <button onClick={() => { setShowSecuritySection(false); resetSecurityFields(); }} className="px-4 py-1 text-sm rounded-lg" style={{ background: 'var(--color-hairline)', color: 'var(--color-body)' }}>取消</button>
                </div>
              </div>
            ) : (
              <div onClick={() => setShowSecuritySection(true)} className="text-xl font-medium cursor-pointer p-2 -m-2 rounded-lg transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }}>已设置，点击修改<span className="ml-2 text-sm" style={{ color: 'var(--color-accent)' }}>(点击编辑)</span></div>
            )
          ) : (
            showSecuritySection ? (
              <div className="space-y-2">
                <input type="password" placeholder="新密码" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} />
                <input type="password" placeholder="确认密码" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} />
                {securityError && <p className="text-red-500 text-sm">{securityError}</p>}
                <div className="flex gap-2">
                  <button onClick={handleSetSecurityPassword} className="px-4 py-1 text-sm font-medium text-white rounded-lg" style={{ background: 'var(--color-accent)' }}>保存</button>
                  <button onClick={() => { setShowSecuritySection(false); resetSecurityFields(); }} className="px-4 py-1 text-sm rounded-lg" style={{ background: 'var(--color-hairline)', color: 'var(--color-body)' }}>取消</button>
                </div>
              </div>
            ) : (
              <div onClick={() => setShowSecuritySection(true)} className="text-xl font-medium cursor-pointer p-2 -m-2 rounded-lg transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }}>未设置，点击设置<span className="ml-2 text-sm" style={{ color: 'var(--color-accent)' }}>(点击设置)</span></div>
            )
          )}
        </div>

        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>登录密码</div>
          {showLoginPwSection ? (
            <div className="space-y-2">
              <input type="password" placeholder="旧密码" value={loginOldPw} onChange={(e) => setLoginOldPw(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} />
              <input type="password" placeholder="新密码（至少6位）" value={loginNewPw} onChange={(e) => setLoginNewPw(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} />
              <input type="password" placeholder="确认新密码" value={loginConfirmPw} onChange={(e) => setLoginConfirmPw(e.target.value)} className={inputClass} style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} />
              {loginPwError && <p className="text-red-500 text-sm">{loginPwError}</p>}
              {loginPwMsg && <p className="text-sm" style={{ color: 'var(--color-accent)' }}>{loginPwMsg}</p>}
              <div className="flex gap-2">
                <button onClick={handleChangeLoginPassword} className="px-4 py-1 text-sm font-medium text-white rounded-lg" style={{ background: 'var(--color-accent)' }}>确认修改</button>
                <button onClick={() => { setShowLoginPwSection(false); setLoginPwError(''); setLoginPwMsg(''); }} className="px-4 py-1 text-sm rounded-lg" style={{ background: 'var(--color-hairline)', color: 'var(--color-body)' }}>取消</button>
              </div>
            </div>
          ) : (
            <div onClick={() => setShowLoginPwSection(true)} className="text-xl font-medium cursor-pointer p-2 -m-2 rounded-lg transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }}>修改登录密码<span className="ml-2 text-sm" style={{ color: 'var(--color-accent)' }}>(点击修改)</span></div>
          )}
        </div>

        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>作品管理</div>
          <Link href="/profile/works" className="block w-full text-left text-xl font-medium p-2 -m-2 rounded-lg transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-ink)' }}>作品管理</Link>
        </div>

        <div className="pt-2">
          <button
            onClick={async () => {
              if (!(await confirm('确定要注销账户吗？所有数据将被永久删除，无法恢复。', '注销账户'))) return;

              // 二级密码验证（通过 API 检查，不暴露哈希）
              let securityPassword: string | undefined;
              const { data: { session } } = await supabase.auth.getSession();
              const sRes = await fetch('/api/security/status', { headers: { Authorization: `Bearer ${session?.access_token}` } });
              const sData = await sRes.json();
              if (sData.hasPassword) {
                const input = await prompt('此项操作需要验证二级安全密码，请输入：', '安全验证', { inputType: 'password' });
                if (input === null) return;
                const vToken = session?.access_token;
                if (!vToken) { alert('登录已过期'); return; }
                const vRes = await fetch('/api/security/verify', {
                  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${vToken}` },
                  body: JSON.stringify({ password: input }),
                });
                const vResult = await vRes.json();
                if (!vResult.verified) { alert(vResult.error || '密码错误'); return; }
                securityPassword = input;
              } else {
                if (!(await confirm('确定要执行此操作吗？'))) return;
              }

              const token = session?.access_token;
              if (token) {
                await fetch('/api/auth/delete-account', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                  body: JSON.stringify({ security_password: securityPassword }),
                });
              }
              await supabase.auth.signOut();
              document.cookie = 'site_access=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; secure; samesite=strict';
              document.cookie = 'site_access=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
              Cookies.remove('site_access', { secure: true, sameSite: 'strict' });
              Cookies.remove('site_access');
              window.location.href = '/auth';
            }}
            className="text-xl font-medium transition-colors duration-200 hover:opacity-70"
            style={{ color: 'var(--color-error)' }}
          >
            注销账户
          </button>
        </div>

      </div>
    </div>
  );
}
