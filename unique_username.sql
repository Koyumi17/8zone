-- 用户名唯一，一个人一个名字，删除也不释放
ALTER TABLE profiles ADD CONSTRAINT IF NOT EXISTS unique_username UNIQUE (username);
