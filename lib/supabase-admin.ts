import { createClient, SupabaseClient } from '@supabase/supabase-js'

const DEV_MODE = process.env.DEV_MODE === 'true'

// 使用静态 dot-notation 访问确保 Next.js 构建时内联（Edge Runtime 兼容）
// 动态 process.env[key] 在 Edge Runtime 中无法内联，导致 private 变量不可用
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
const SERVER_SECRET = process.env.SERVER_SECRET
const SECURITY_SALT = process.env.SECURITY_SALT

let _admin: SupabaseClient | null = null

/** 获取 Supabase admin client。优先 service_role key，缺失时降级为 anon key */
export function getSupabaseAdmin(): SupabaseClient {
  if (!_admin) {
    const key = SUPABASE_SERVICE_KEY || SUPABASE_ANON_KEY
    _admin = createClient(SUPABASE_URL, key)
  }
  return _admin
}

/** 获取 SERVER_SECRET。DEV_MODE 下缺失时返回固定 dev 值 */
export function getServerSecret(): string {
  if (SERVER_SECRET) return SERVER_SECRET
  if (DEV_MODE) return '8zone-lite-dev-secret-2024'
  console.error('⚠️ SERVER_SECRET is not set — HMAC token verification will fail')
  return ''
}

/** 获取 SECURITY_SALT。DEV_MODE 下缺失时返回固定 dev 值 */
export function getSecuritySalt(): string {
  if (SECURITY_SALT) return SECURITY_SALT
  if (DEV_MODE) return '8zone-lite-dev-salt-2024'
  console.error('⚠️ SECURITY_SALT is not set')
  return ''
}
