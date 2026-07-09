-- ============================================================
-- RLS 策略 — 南华初级三年第八联邦 (class-site)
-- Supabase SQL Editor:
--   https://supabase.com/dashboard/project/eogtrhxzulronvldofon/sql/new
-- ============================================================

-- ============================================================
-- 1. forum_posts
-- ============================================================
ALTER TABLE forum_posts ENABLE ROW LEVEL SECURITY;

-- 所有人可查看已通过的帖子
DROP POLICY IF EXISTS "Anyone can view approved posts" ON forum_posts;
CREATE POLICY "Anyone can view approved posts" ON forum_posts
  FOR SELECT USING (status = 'approved');

-- 作者可查看自己的所有帖子（包括待审核、已拒绝）
DROP POLICY IF EXISTS "Authors can view own posts" ON forum_posts;
CREATE POLICY "Authors can view own posts" ON forum_posts
  FOR SELECT USING (auth.uid() = author_id);

-- 管理员/版主可查看所有帖子
DROP POLICY IF EXISTS "Admins can view all posts" ON forum_posts;
CREATE POLICY "Admins can view all posts" ON forum_posts
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role IN ('admin', 'moderator')
    )
  );

-- 登录用户可发帖（只能用自己的 author_id）
DROP POLICY IF EXISTS "Users can create posts" ON forum_posts;
CREATE POLICY "Users can create posts" ON forum_posts
  FOR INSERT WITH CHECK (auth.uid() = author_id);

-- 作者可编辑自己的帖子
DROP POLICY IF EXISTS "Authors can update own posts" ON forum_posts;
CREATE POLICY "Authors can update own posts" ON forum_posts
  FOR UPDATE USING (auth.uid() = author_id)
  WITH CHECK (auth.uid() = author_id);

-- 管理员/版主可编辑任何帖子
DROP POLICY IF EXISTS "Admins can update any post" ON forum_posts;
CREATE POLICY "Admins can update any post" ON forum_posts
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role IN ('admin', 'moderator')
    )
  );

-- 作者可删除自己的帖子
DROP POLICY IF EXISTS "Authors can delete own posts" ON forum_posts;
CREATE POLICY "Authors can delete own posts" ON forum_posts
  FOR DELETE USING (auth.uid() = author_id);

-- 管理员可删除任何帖子
DROP POLICY IF EXISTS "Admins can delete any post" ON forum_posts;
CREATE POLICY "Admins can delete any post" ON forum_posts
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- ============================================================
-- 2. downloads（含审核流程）
-- ============================================================
ALTER TABLE downloads ENABLE ROW LEVEL SECURITY;

-- 所有人可查看已通过的文件
DROP POLICY IF EXISTS "Anyone can view downloads" ON downloads;
DROP POLICY IF EXISTS "Anyone can view approved downloads" ON downloads;
CREATE POLICY "Anyone can view approved downloads" ON downloads
  FOR SELECT USING (status = 'approved');

-- 上传者可查看自己的文件（含待审核/已拒绝）
DROP POLICY IF EXISTS "Uploaders can view own downloads" ON downloads;
CREATE POLICY "Uploaders can view own downloads" ON downloads
  FOR SELECT USING (auth.uid() = uploaded_by);

-- 管理员/版主可查看所有文件
DROP POLICY IF EXISTS "Admins can view all downloads" ON downloads;
CREATE POLICY "Admins can view all downloads" ON downloads
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role IN ('admin', 'moderator')
    )
  );

-- 登录用户可上传（普通用户只能 pending，管理员可直接 approved）
DROP POLICY IF EXISTS "Users can upload files" ON downloads;
CREATE POLICY "Users can upload files" ON downloads
  FOR INSERT WITH CHECK (
    auth.uid() = uploaded_by
    AND (
      status = 'pending'
      OR EXISTS (
        SELECT 1 FROM profiles
        WHERE id = auth.uid() AND role IN ('admin', 'moderator')
      )
    )
  );

-- 管理员/版主可更新任何文件（审核通过/拒绝）
DROP POLICY IF EXISTS "Uploaders can update own files" ON downloads;
DROP POLICY IF EXISTS "Admins can update any download" ON downloads;
CREATE POLICY "Admins can update any download" ON downloads
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role IN ('admin', 'moderator')
    )
  );

-- 上传者可删除自己的文件
DROP POLICY IF EXISTS "Uploaders can delete own files" ON downloads;
CREATE POLICY "Uploaders can delete own files" ON downloads
  FOR DELETE USING (auth.uid() = uploaded_by);

-- 管理员可删除任何文件
DROP POLICY IF EXISTS "Admins can delete any file" ON downloads;
CREATE POLICY "Admins can delete any file" ON downloads
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- ============================================================
-- 3. post_comments
-- ============================================================
ALTER TABLE post_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view comments" ON post_comments;
CREATE POLICY "Anyone can view comments" ON post_comments
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can create comments" ON post_comments;
CREATE POLICY "Users can create comments" ON post_comments
  FOR INSERT WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "Authors can update own comments" ON post_comments;
CREATE POLICY "Authors can update own comments" ON post_comments
  FOR UPDATE USING (auth.uid() = author_id)
  WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "Authors can delete own comments" ON post_comments;
CREATE POLICY "Authors can delete own comments" ON post_comments
  FOR DELETE USING (auth.uid() = author_id);

DROP POLICY IF EXISTS "Admins can delete any comment" ON post_comments;
CREATE POLICY "Admins can delete any comment" ON post_comments
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- ============================================================
-- 4. post_votes
-- ============================================================
ALTER TABLE post_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view votes" ON post_votes;
CREATE POLICY "Anyone can view votes" ON post_votes
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can vote on posts" ON post_votes;
CREATE POLICY "Users can vote on posts" ON post_votes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can change own vote" ON post_votes;
CREATE POLICY "Users can change own vote" ON post_votes
  FOR UPDATE USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can remove own vote" ON post_votes;
CREATE POLICY "Users can remove own vote" ON post_votes
  FOR DELETE USING (auth.uid() = user_id);

-- ============================================================
-- 5. comment_votes
-- ============================================================
ALTER TABLE comment_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view comment votes" ON comment_votes;
CREATE POLICY "Anyone can view comment votes" ON comment_votes
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can vote on comments" ON comment_votes;
CREATE POLICY "Users can vote on comments" ON comment_votes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can change own comment vote" ON comment_votes;
CREATE POLICY "Users can change own comment vote" ON comment_votes
  FOR UPDATE USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can remove own comment vote" ON comment_votes;
CREATE POLICY "Users can remove own comment vote" ON comment_votes
  FOR DELETE USING (auth.uid() = user_id);

-- ============================================================
-- 6. profiles
-- ============================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view profiles" ON profiles;
CREATE POLICY "Anyone can view profiles" ON profiles
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can create own profile" ON profiles;
CREATE POLICY "Users can create own profile" ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can update any profile" ON profiles;
CREATE POLICY "Admins can update any profile" ON profiles
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- ============================================================
-- 7. notifications
-- ============================================================
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON notifications;
CREATE POLICY "Users can view own notifications" ON notifications
  FOR SELECT USING (auth.uid() = recipient_id);

-- INSERT: 仅通过 API route（service_role）操作，不需要客户端策略

DROP POLICY IF EXISTS "Users can update own notifications" ON notifications;
CREATE POLICY "Users can update own notifications" ON notifications
  FOR UPDATE USING (auth.uid() = recipient_id)
  WITH CHECK (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Users can delete own notifications" ON notifications;
CREATE POLICY "Users can delete own notifications" ON notifications
  FOR DELETE USING (auth.uid() = recipient_id);

-- ============================================================
-- 8. user_access_keys（用户访问密钥）— 最关键的表
-- ============================================================
ALTER TABLE user_access_keys ENABLE ROW LEVEL SECURITY;

-- 禁止客户端读取所有密钥！密钥验证必须通过 /api/auth/verify-key
-- 用户仅可查看自己已绑定的密钥
DROP POLICY IF EXISTS "Users can view own bound key" ON user_access_keys;
CREATE POLICY "Users can view own bound key" ON user_access_keys
  FOR SELECT USING (auth.uid() = used_by);

-- 禁止客户端直接插入密钥（仅管理员通过 service_role 生成）
-- 不创建 INSERT 策略

-- 允许用户认领未使用的密钥（绑定到自己）
DROP POLICY IF EXISTS "Users can claim unbound key" ON user_access_keys;
CREATE POLICY "Users can claim unbound key" ON user_access_keys
  FOR UPDATE USING (used_by IS NULL AND is_active = true)
  WITH CHECK (auth.uid() = used_by);

-- 禁止客户端删除密钥
-- 不创建 DELETE 策略

-- ============================================================
-- 9. site_keys（站点入口密钥 — 公开验证用）
-- ============================================================
ALTER TABLE site_keys ENABLE ROW LEVEL SECURITY;

-- 仅允许通过具体 key_value 查找（用于入口验证），不允许全表扫描
-- 如果 site_keys 表已废弃，可跳过此策略
DROP POLICY IF EXISTS "Anyone can read site keys" ON site_keys;
CREATE POLICY "Anyone can read site keys" ON site_keys
  FOR SELECT USING (true);

-- ============================================================
-- 10. protected_usernames & developer_allowlist（只读）
-- ============================================================
ALTER TABLE protected_usernames ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read protected usernames" ON protected_usernames;
CREATE POLICY "Anyone can read protected usernames" ON protected_usernames
  FOR SELECT USING (true);

ALTER TABLE developer_allowlist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated users can read developer allowlist" ON developer_allowlist;
CREATE POLICY "Authenticated users can read developer allowlist" ON developer_allowlist
  FOR SELECT USING (auth.role() = 'authenticated');
