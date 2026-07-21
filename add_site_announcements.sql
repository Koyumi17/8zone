-- ============================================================
-- 全站公告 (Site Announcements)
-- 管理员发布，仅显示在公示置顶，不显示在论坛
-- 强制置顶，可评论但无好评差评
-- Supabase SQL Editor:
--   https://supabase.com/dashboard/project/eogtrhxzulronvldofon/sql/new
-- ============================================================

-- 1. 公告表
CREATE TABLE IF NOT EXISTS site_announcements (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  author_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. 公告评论表
CREATE TABLE IF NOT EXISTS announcement_comments (
  id SERIAL PRIMARY KEY,
  announcement_id INTEGER REFERENCES site_announcements(id) ON DELETE CASCADE,
  author_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. RLS 策略
ALTER TABLE site_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcement_comments ENABLE ROW LEVEL SECURITY;

-- 所有人可查看公告
DROP POLICY IF EXISTS "Anyone can view announcements" ON site_announcements;
CREATE POLICY "Anyone can view announcements" ON site_announcements
  FOR SELECT USING (true);

-- 管理员可增删改公告
DROP POLICY IF EXISTS "Admins can insert announcements" ON site_announcements;
CREATE POLICY "Admins can insert announcements" ON site_announcements
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

DROP POLICY IF EXISTS "Admins can update announcements" ON site_announcements;
CREATE POLICY "Admins can update announcements" ON site_announcements
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

DROP POLICY IF EXISTS "Admins can delete announcements" ON site_announcements;
CREATE POLICY "Admins can delete announcements" ON site_announcements
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 所有人可查看评论
DROP POLICY IF EXISTS "Anyone can view announcement comments" ON announcement_comments;
CREATE POLICY "Anyone can view announcement comments" ON announcement_comments
  FOR SELECT USING (true);

-- 登录用户可评论
DROP POLICY IF EXISTS "Authenticated users can comment on announcements" ON announcement_comments;
CREATE POLICY "Authenticated users can comment on announcements" ON announcement_comments
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- 评论作者和管理员可删除评论
DROP POLICY IF EXISTS "Author or admin can delete announcement comments" ON announcement_comments;
CREATE POLICY "Author or admin can delete announcement comments" ON announcement_comments
  FOR DELETE USING (
    auth.uid() = author_id
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );
