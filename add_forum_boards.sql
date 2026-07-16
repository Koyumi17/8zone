-- ============================================================
-- 论坛板块 (Forum Boards)
-- Supabase SQL Editor:
--   https://supabase.com/dashboard/project/eogtrhxzulronvldofon/sql/new
-- ============================================================

-- 1. 创建板块表
CREATE TABLE IF NOT EXISTS forum_boards (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. 给 forum_posts 添加 board_id 列 (NULL = 未归类，仅在"全部"显示)
ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS board_id INTEGER REFERENCES forum_boards(id) ON DELETE SET NULL;

COMMENT ON COLUMN forum_posts.board_id IS 'NULL 表示帖子未归类到特定板块，仅在"全部"视图可见';

-- 3. 板块 RLS 策略
ALTER TABLE forum_boards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view boards" ON forum_boards;
CREATE POLICY "Anyone can view boards" ON forum_boards
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can insert boards" ON forum_boards;
CREATE POLICY "Admins can insert boards" ON forum_boards
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins can update boards" ON forum_boards;
CREATE POLICY "Admins can update boards" ON forum_boards
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins can delete boards" ON forum_boards;
CREATE POLICY "Admins can delete boards" ON forum_boards
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- 4. 种子数据：初始板块
INSERT INTO forum_boards (name, slug, description, display_order) VALUES
  ('游戏娱乐', 'games', '游戏讨论、攻略分享、娱乐话题', 1),
  ('文学创作', 'writing', '原创文学、诗歌、故事创作分享', 2),
  ('管理测试', 'admin-test', '管理员测试区', 3),
  ('网站公告', 'announcements', '网站公告、更新日志、帮助指南', 4)
ON CONFLICT (slug) DO NOTHING;
