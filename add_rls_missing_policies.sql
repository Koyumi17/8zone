-- ============================================================
-- 第三轮安全检查修复
-- Supabase SQL Editor:
--   https://supabase.com/dashboard/project/eogtrhxzulronvldofon/sql/new
-- ============================================================

-- ============================================================
-- 1. reports 表 — RLS 策略
-- ============================================================
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can create reports" ON reports;
CREATE POLICY "Authenticated users can create reports" ON reports
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "Admins can view reports" ON reports;
CREATE POLICY "Admins can view reports" ON reports
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'moderator'))
  );

DROP POLICY IF EXISTS "Admins can update reports" ON reports;
CREATE POLICY "Admins can update reports" ON reports
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'moderator'))
  );

-- ============================================================
-- 2. tags 表 — RLS 策略
-- ============================================================
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view tags" ON tags;
CREATE POLICY "Anyone can view tags" ON tags
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage tags" ON tags;
CREATE POLICY "Admins can manage tags" ON tags
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'moderator'))
  );

-- ============================================================
-- 3. tag_requests 表 — RLS 策略
-- ============================================================
ALTER TABLE tag_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can request tags" ON tag_requests;
CREATE POLICY "Authenticated users can request tags" ON tag_requests
  FOR INSERT WITH CHECK (auth.uid() = requested_by);

DROP POLICY IF EXISTS "Admins can view tag requests" ON tag_requests;
CREATE POLICY "Admins can view tag requests" ON tag_requests
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'moderator'))
  );

DROP POLICY IF EXISTS "Admins can update tag requests" ON tag_requests;
CREATE POLICY "Admins can update tag requests" ON tag_requests
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'moderator'))
  );

DROP POLICY IF EXISTS "Admins can delete tag requests" ON tag_requests;
CREATE POLICY "Admins can delete tag requests" ON tag_requests
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'moderator'))
  );

-- ============================================================
-- 4. ip_blacklist — 加公开 SELECT（公告页用）
-- ============================================================
DROP POLICY IF EXISTS "Anyone can view ip blacklist" ON ip_blacklist;
CREATE POLICY "Anyone can view ip blacklist" ON ip_blacklist
  FOR SELECT USING (true);

-- ============================================================
-- 5. 角色修改 API（保护 webmaster）
--    前端 /admin/roles 的角色修改改为调 API route
--    API route 在服务端检查：非站长不能改站长的角色
--    → 已通过 app/api/admin/roles/route.ts 实现
-- ============================================================
