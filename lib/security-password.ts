import { getSecuritySalt } from './supabase-admin';

/**
 * 服务端统一的安全密码哈希与验证。
 * PBKDF2-SHA256（10 万次迭代），哈希结果不暴露给客户端。
 *
 * 盐策略：每用户独立随机盐（security_password_salt 列）。
 * 旧数据该列为 NULL，验证时回退全局 SECURITY_SALT 兼容，并在校验通过后由调用方升级。
 *
 * 供 /api/security/set、/api/security/verify、/api/auth/delete-account 共用。
 */

const ITERATIONS = 100_000;

/** 生成每用户随机盐（16 字节 → 32 位 hex） */
export function generateSecuritySalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function derive(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(salt), iterations: ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return Array.from(new Uint8Array(derived))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** 用指定盐哈希（设置/修改密码时传入每用户盐） */
export function hashSecurityPassword(password: string, salt: string): Promise<string> {
  return derive(password, salt);
}

/** 常量时间比较两个等长哈希，避免时序侧信道泄露 */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * 校验密码是否匹配。salt 为 null 时回退全局盐（旧数据）。
 * 返回 legacy=true 表示该用户仍用全局盐，校验通过后应升级为每用户盐。
 */
export async function verifySecurityPassword(
  password: string,
  expectedHash: string,
  salt: string | null,
): Promise<{ valid: boolean; legacy: boolean }> {
  const effectiveSalt = salt || getSecuritySalt();
  const hash = await derive(password, effectiveSalt);
  const valid = timingSafeEqual(hash, expectedHash);
  return { valid, legacy: valid && !salt };
}
