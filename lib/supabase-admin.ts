import { createClient, SupabaseClient } from '@supabase/supabase-js'

// 使用静态 dot-notation 访问确保 Next.js 构建时内联（Edge Runtime 兼容）
// 动态 process.env[key] 在 Edge Runtime 中无法内联，导致 private 变量不可用
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SERVER_SECRET = process.env.SERVER_SECRET
const SECURITY_SALT = process.env.SECURITY_SALT

let _admin: SupabaseClient | null = null

/** 获取 Supabase admin client。必须使用 service_role key，不再降级为公开的 anon key */
export function getSupabaseAdmin(): SupabaseClient {
  if (!_admin) {
    if (!SUPABASE_SERVICE_KEY) {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set')
    }
    _admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
  }
  return _admin
}

/** 获取 SERVER_SECRET。缺失时直接失败，不再使用公开的硬编码默认值。 */
export function getServerSecret(): string {
  if (SERVER_SECRET) return SERVER_SECRET
  throw new Error('SERVER_SECRET is not set')
}

/** 获取 SECURITY_SALT。缺失时直接失败，不再使用公开的硬编码默认值。 */
export function getSecuritySalt(): string {
  if (SECURITY_SALT) return SECURITY_SALT
  throw new Error('SECURITY_SALT is not set')
}
