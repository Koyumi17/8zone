// 客户端安全函数已迁移至服务端 API
// 此文件保留仅用于向后兼容，实际验证通过 /api/security/verify 完成

/**
 * @deprecated 请使用 /api/security/verify 服务端验证
 */
export function hashPassword(password: string): string {
  // 不再在客户端做哈希，直接返回空字符串
  // 所有密码验证通过 API route 在服务端完成
  return '';
}

/**
 * @deprecated 请使用 /api/security/verify 服务端验证
 */
export function verifyPassword(password: string, hash: string): boolean {
  return false;
}
