# 8zone

> **Create. Exchange. Record.**  
> 一个面向班级与同好小组的创作社区。

8zone 把讨论、文件分享、作品和站点公告放进同一个地方：在论坛里写帖子，在下载中心交换文件，用个人主页整理作品，通过站内消息保持联系。

当前版本：**v1.0.1**

第一次配置？直接看 [快速开始](#快速开始)。

## 功能

- **论坛**：板块与标签、Markdown 发帖、嵌套评论、投票、审核流程、@ 提及通知
- **下载中心**：文件上传与预览、标签筛选、好评/差评、下载计数、防刷限制
- **用户与访问**：邮箱密码登录、站点入口密钥、个人主页、作品管理、安全密码验证
- **消息与公告**：站内消息、通知红点、全站公告、小黑屋公示、IP 黑名单
- **搜索**：跨帖子、下载和用户的站内搜索
- **管理后台**：内容审核、用户与角色、密钥、标签、公告、下载、处罚和举报管理

## 界面

以 SCP Wiki 的档案式阅读体验和 Anthropic 的编辑排版为参考，使用自定义 CSS 变量构建：

- 深色常驻侧栏 + 顶部面包屑，窄屏自动收成抽屉
- 大字排版的主页视觉与左对齐的列表阅读流
- 论坛页的右侧栏目：版块导航与规则提示
- 顶栏 `8CP` 标志：悬停，或滚过大标题主视觉后，逐字展开为 `8zone CREATIVE PLATFORM`
- 全局统一的缓动曲线；`prefers-reduced-motion` 下仍保留完整的页面过渡

## 技术栈

| 类别 | 方案 |
|------|------|
| 框架 | Next.js 16（App Router） |
| 语言 | TypeScript + React 19 |
| 数据与存储 | Supabase（PostgreSQL / Auth / Storage） |
| 样式 | Tailwind CSS + 原生 CSS 设计令牌 |
| 字体 | DM Sans / DM Serif Display + PingFang SC / Microsoft YaHei |

## 快速开始

需要 **Node.js 20.9 或更高版本**。

```bash
git clone https://github.com/Koyumi17/8zone.git
cd 8zone
npm install
cp .env.example .env.local   # Windows: Copy-Item .env.example .env.local
npm run dev
```

打开 <http://localhost:3000>。首次使用还需要按下方[数据库](#数据库)一节执行 SQL 迁移。生产构建使用 `npm run build && npm run start`。

### 环境变量

把 `.env.example` 复制为 `.env.local`，并填入自己的 Supabase 项目配置。

| 变量 | 说明 | 何时需要 |
|------|------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 项目 URL | 必填 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase 公开 key（anon / publishable） | 必填 |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase 服务端 key，只应放在服务端环境，不能用公开的 anon key 代替 | 必填 |
| `SERVER_SECRET` | 服务端密钥（缺失时登录/鉴权会拒绝工作，不再使用默认值） | 必填 |
| `SECURITY_SALT` | 安全密码盐值（缺失时安全密码校验会拒绝工作，不再使用默认值） | 必填 |
| `DEV_MODE` | `true` 时跳过登录鉴权，仅用于本地 UI 调试 | 本地可选 |

`.env.local` 已被忽略，不要把它提交进仓库。生产环境不要把 `DEV_MODE` 设为 `true`。

## 数据库

仓库根目录的 `*.sql` 是 Supabase 的增量迁移脚本。新项目请在 Supabase SQL Editor 中初始化后按需执行；已有项目只需执行尚未应用的迁移。代码当前依赖的较新迁移包括 `add_rate_limits.sql` 和 `add_security_password_salt.sql`。上线前请检查自己数据库的 RLS 策略，并确保 `SUPABASE_SERVICE_ROLE_KEY` 只存在于服务端。

## 项目结构

```text
8zone/
├── app/
│   ├── admin/          # 管理后台
│   ├── announcements/  # 公告详情
│   ├── api/            # Route Handlers（登录、搜索、管理、通知等）
│   ├── auth/           # 登录页
│   ├── downloads/      # 下载中心
│   ├── dungeon/        # 黑名单 / 小黑屋公示
│   ├── enter/          # 站点入口（密钥）
│   ├── forum/          # 论坛列表、详情、发帖
│   ├── messages/       # 站内消息
│   ├── notice/         # 通知
│   ├── profile/        # 个人主页与作品
│   └── search/         # 搜索结果
├── components/         # AppShell、Sidebar、AccountMenu、GlobalSearch 等
├── hooks/              # 自定义 React Hooks
├── lib/                # Supabase、鉴权、限流、通知、安全校验等
├── public/             # 静态资源
├── scripts/            # 项目辅助脚本
└── *.sql               # Supabase 增量迁移
```

几个关键文件：

- `app/globals.css` — 设计令牌、wiki 版式、组件样式与动效
- `components/AppShell.tsx` — 顶栏 / 侧栏框架、面包屑、`8CP` 标志与滚动状态
- `components/AccountMenu.tsx` — 右上角账户菜单
- `lib/useSiteConfig.ts`、`lib/supabase.ts` — 站点配置与客户端 Supabase

## 部署

项目可以直接部署到 Vercel：

1. 在 Vercel 中导入 `Koyumi17/8zone`（项目已带链接配置时直接关联即可）。
2. 配置上表中的生产环境变量。
3. 使用默认构建命令 `npm run build` 部署。

首次公开版本为 **v1.0.0**。问题与更新记录见 [GitHub Releases](https://github.com/Koyumi17/8zone/releases)。
