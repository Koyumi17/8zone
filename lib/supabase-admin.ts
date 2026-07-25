import { createClient, SupabaseClient } from '@supabase/supabase-js'

const DEV_MODE = process.env.DEV_MODE === 'true'

function env(key: string, devFallback?: string): string {
  const value = process.env[key]
  if (value) return value
  if (DEV_MODE && devFallback !== undefined) return devFallback
  throw new Error(`❌ 缺少环境变量 ${key}。DEV_MODE=true 时可设置占位值。`)
}

let _admin: SupabaseClient | null = null

/** 获取 Supabase admin client。DEV_MODE 下 service key 缺失时自动降级为 anon key */
export function getSupabaseAdmin(): SupabaseClient {
  if (!_admin) {
    const url = env('NEXT_PUBLIC_SUPABASE_URL')
    const key = env('SUPABASE_SERVICE_ROLE_KEY', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    _admin = createClient(url, key)
  }
  return _admin
}

/** 获取 SERVER_SECRET。DEV_MODE 下缺失时返回固定 dev 值 */
export function getServerSecret(): string {
  return env('SERVER_SECRET', '8zone-lite-dev-secret-2024')
}

/** 获取 SECURITY_SALT。DEV_MODE 下缺失时返回固定 dev 值 */
export function getSecuritySalt(): string {
  return env('SECURITY_SALT', '8zone-lite-dev-salt-2024')
}
