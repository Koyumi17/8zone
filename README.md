# 8zone

> 班级同学的在线家园：论坛交流、文件共享、作品管理，一站式班级社区。

## 技术栈

| 类别 | 方案 |
|------|------|
| 框架 | Next.js 16（App Router） |
| 后端 | Supabase（PostgreSQL + Auth + Storage） |
| 样式 | Tailwind CSS + Anthropic 风格设计令牌 |
| 字体 | DM Sans / DM Serif Display + PingFang SC / Microsoft YaHei |
| 语言 | TypeScript |

## 功能一览

### 论坛
- 板块分类发帖、Markdown 富文本编辑器
- 评论/回复（嵌套）、投票（赞成/反对）
- 帖子审核流程、标签系统
- @mention 艾特用户（高亮+通知）

### 文件下载中心
- 文件上传/下载、标签筛选
- 好评/差评拉踩、下载次数统计
- 24 小时防刷机制、多种格式支持（含 AVIF）

### 用户系统
- 邮箱密码登录/注册
- 站点入口密钥门控（个人专属密钥）
- 个人主页（头像、简介、作品管理）
- 安全密码保护（生日验证）

### 消息 & 通知
- 铃铛红点未读提示
- @mention 通知、审核通知、系统公告
- 站内消息收发

### 管理后台（管理员/审核员）
- 帖子/评论审核面板
- 用户角色管理
- 密钥批量管理
- IP 黑名单
- 小黑屋惩罚系统
- 站点公告发布
- 下载文件管理、标签管理

### 其他
- 全局搜索（帖子 + 文件）
- 作品管理（可见范围控制）
- 响应式适配（手机端汉堡菜单）

## 快速开始

```bash
# 1. 克隆仓库
git clone git@github.com:Kino2315/class-site.git
cd class-site

# 2. 安装依赖
npm install

# 3. 配置环境变量
cp .env.example .env.local
# 编辑 .env.local，填入 Supabase URL 和 Key

# 4. 启动开发服务器
npm run dev
```

在 `.env.local` 中需要的变量：

| 变量 | 说明 | 必填 |
|------|------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 项目 URL | ✅ |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase 匿名公钥 | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase 服务角色密钥 | 生产必填 |
| `SERVER_SECRET` | 服务端密钥 | 生产必填 |
| `SECURITY_SALT` | 安全密码盐值 | 生产必填 |
| `DEV_MODE` | 开发模式（跳过认证） | 开发时设为 `true` |

## 项目结构

```
8zone/
├── app/                  # Next.js App Router 页面
│   ├── admin/            # 管理后台（审核/角色/密钥/黑名单/公告/标签/下载/小黑屋）
│   ├── forum/            # 论坛（列表/详情/发帖）
│   ├── downloads/        # 下载中心
│   ├── profile/          # 个人主页/作品管理
│   ├── messages/         # 站内消息
│   ├── notice/           # 通知中心
│   ├── search/           # 全局搜索
│   ├── auth/             # 登录
│   ├── enter/            # 站点入口（密钥门控）
│   └── api/              # API 路由
├── components/           # 共享组件
├── lib/                  # 工具函数
│   ├── supabase.ts       # 客户端 Supabase
│   ├── supabase-admin.ts # 服务端 Supabase
│   ├── mentions.ts       # @mention 解析
│   ├── notifications.ts  # 通知服务
│   └── security.ts       # 安全密码验证
├── hooks/                # 自定义 React Hooks
├── public/               # 静态资源
└── scripts/              # 数据库迁移脚本
```

## 设计系统

项目采用 Anthropic 风格设计令牌（CSS 自定义属性）：

- `var(--color-canvas)` — 奶油底色 `#FAF9F5`
- `var(--color-accent)` — 珊瑚橙 `#D97757`
- `var(--font-heading)` / `var(--font-body)` — 统一字体变量

编写样式时请使用 CSS 变量，避免硬编码颜色值。

---

---
