import { createClient } from '@/lib/supabase';

type SecurityDialogs = {
  confirm: (message: string, title?: string) => Promise<boolean>;
  prompt: (
    message: string,
    title?: string,
    options?: { inputType?: 'password' | 'textarea'; placeholder?: string },
  ) => Promise<string | null>;
};

/**
 * 安全验证 — 通过 API route 检查密码状态及完成密码哈希比对。
 * 确认/输入弹窗由调用方注入（ConfirmModal），密码输入已遮罩，不再用 window.prompt（明文）。
 */
export async function verifySecurityAction(userId: string, dialogs: SecurityDialogs): Promise<boolean> {
  const supabase = createClient();

  // 通过 API 检查是否设置了二级密码（不暴露哈希）
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) {
    alert('登录已过期，请重新登录');
    return false;
  }

  try {
    const sRes = await fetch('/api/security/status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const sData = await sRes.json();

    if (!sData.hasPassword) {
      // 未设置二级密码 — 简单确认
      return dialogs.confirm('确定要执行此操作吗？');
    }
  } catch {
    alert('无法获取安全信息');
    return false;
  }

  const input = await dialogs.prompt('此项操作需要验证二级安全密码，请输入：', '安全验证', { inputType: 'password' });
  if (input === null) return false;

  // 通过服务端 API 验证密码
  try {
    const res = await fetch('/api/security/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ password: input }),
    });
    const result = await res.json();

    if (!result.verified) {
      alert(result.error || '密码错误，操作取消');
      return false;
    }
    return true;
  } catch {
    alert('验证失败，请稍后重试');
    return false;
  }
}
