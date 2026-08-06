const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, AlignmentType, LevelFormat, ExternalHyperlink,
  HeadingLevel, BorderStyle, WidthType, ShadingType, PageNumber, PageBreak,
} = require("docx");

// ---- Color palette (Anthropic-inspired) ----
const INK = "141413";
const BODY = "3D3D3A";
const MUTED = "6C6A64";
const ACCENT = "D97757";
const ACCENT_BLUE = "6A9BCC";
const ACCENT_GREEN = "788C5D";
const SURFACE = "EFE9DE";
const HAIRLINE = "E6DFD8";
const CANVAS = "FAF9F5";
const ERROR = "C94A25";

// ---- Helpers ----
const border = { style: BorderStyle.SINGLE, size: 1, color: HAIRLINE };
const borders = { top: border, bottom: border, left: border, right: border };
const cellMargins = { top: 80, bottom: 80, left: 140, right: 140 };

function heading1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 480, after: 200 },
    children: [new TextRun({ text, font: "DM Serif Display", size: 52, color: INK })],
  });
}
function heading2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 360, after: 160 },
    children: [new TextRun({ text, font: "DM Serif Display", size: 36, color: INK })],
  });
}
function heading3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 280, after: 120 },
    children: [new TextRun({ text, font: "DM Serif Display", size: 28, color: INK })],
  });
}
function body(text, opts = {}) {
  return new Paragraph({
    spacing: { after: opts.spacingAfter ?? 120, line: 360 },
    children: [new TextRun({ text, font: "DM Sans", size: 21, color: opts.color || BODY })],
  });
}
function code(text) {
  return new Paragraph({
    spacing: { after: 40, line: 300 },
    shading: { fill: "F5F2ED", type: ShadingType.CLEAR },
    indent: { left: 360 },
    children: [new TextRun({ text, font: "Courier New", size: 18, color: BODY })],
  });
}
function bullet(text, ref = "bullets") {
  return new Paragraph({
    numbering: { reference: ref, level: 0 },
    spacing: { after: 60, line: 340 },
    children: [new TextRun({ text, font: "DM Sans", size: 21, color: BODY })],
  });
}
function bulletCode(text, ref = "bullets") {
  return new Paragraph({
    numbering: { reference: ref, level: 0 },
    spacing: { after: 40, line: 300 },
    children: [new TextRun({ text, font: "Courier New", size: 18, color: MUTED })],
  });
}
function spacer(h = 200) {
  return new Paragraph({ spacing: { after: h }, children: [] });
}

// Table cell helper
function cell(text, opts = {}) {
  return new TableCell({
    borders,
    margins: cellMargins,
    width: { size: opts.width || 4680, type: WidthType.DXA },
    shading: opts.shading ? { fill: opts.shading, type: ShadingType.CLEAR } : undefined,
    children: [
      new Paragraph({
        spacing: { after: 0 },
        children: [new TextRun({ text, font: "DM Sans", size: opts.size || 20, color: opts.color || BODY, bold: opts.bold })],
      }),
    ],
  });
}

// ---- Document ----
const doc = new Document({
  styles: {
    default: {
      document: { run: { font: "DM Sans", size: 21 } },
    },
    paragraphStyles: [
      {
        id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 52, bold: true, font: "DM Serif Display", color: INK },
        paragraph: { spacing: { before: 480, after: 200 }, outlineLevel: 0 },
      },
      {
        id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 36, bold: true, font: "DM Serif Display", color: INK },
        paragraph: { spacing: { before: 360, after: 160 }, outlineLevel: 1 },
      },
      {
        id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 28, bold: true, font: "DM Serif Display", color: INK },
        paragraph: { spacing: { before: 280, after: 120 }, outlineLevel: 2 },
      },
    ],
  },
  numbering: {
    config: [
      {
        reference: "bullets",
        levels: [{
          level: 0, format: LevelFormat.BULLET, text: "\u2022", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 720, hanging: 360 } } },
        }],
      },
      {
        reference: "bullets2",
        levels: [{
          level: 0, format: LevelFormat.BULLET, text: "\u25E6", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 1080, hanging: 360 } } },
        }],
      },
      {
        reference: "numbers",
        levels: [{
          level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 720, hanging: 360 } } },
        }],
      },
    ],
  },
  sections: [
    // ==================== SECTION 1: Title Page ====================
    {
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              spacing: { after: 0 },
              border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: ACCENT, space: 8 } },
              children: [
                new TextRun({ text: "8zone Creative Platform", font: "DM Serif Display", size: 18, color: MUTED }),
                new TextRun({ text: "\t\t", font: "DM Sans", size: 18 }),
                new TextRun({ text: "更新日志", font: "DM Sans", size: 18, color: MUTED }),
              ],
              tabStops: [{ type: require("docx").TabStopType.RIGHT, position: require("docx").TabStopPosition.MAX }],
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 0 },
              border: { top: { style: BorderStyle.SINGLE, size: 1, color: HAIRLINE, space: 8 } },
              children: [
                new TextRun({ text: "Page ", font: "DM Sans", size: 18, color: MUTED }),
                new TextRun({ children: [PageNumber.CURRENT], font: "DM Sans", size: 18, color: MUTED }),
              ],
            }),
          ],
        }),
      },
      children: [
        spacer(2400),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [new TextRun({ text: "8zone Creative Platform", font: "DM Serif Display", size: 64, color: ACCENT })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          children: [new TextRun({ text: "更新日志", font: "DM Serif Display", size: 80, color: INK })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [new TextRun({ text: "2026 年 8 月 6 日", font: "DM Sans", size: 28, color: MUTED })],
        }),
        spacer(400),
        // Divider
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 },
          children: [new TextRun({ text: "\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500", font: "DM Sans", size: 18, color: HAIRLINE })],
        }),
        spacer(200),
        body("本次更新包含 6 项 Bug 修复和 3 项新功能，涉及 17 个文件变更，新增 4 个源文件。", { color: BODY }),
        body("涵盖：作品管理字段修复、审核界面增强、学号显示、下载体验优化、内容展开逻辑改进、移动端性能优化、@mention 艾特功能、文件拉踩与下载计数、全站用户头像。", { color: MUTED }),
        spacer(600),
        // Highlights table
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [2000, 7026],
          rows: [
            new TableRow({ children: [cell("提交", { width: 2000, shading: SURFACE, bold: true, size: 18 }), cell("3f75497d", { width: 7026, size: 18 })] }),
            new TableRow({ children: [cell("分支", { width: 2000, shading: SURFACE, bold: true, size: 18 }), cell("main", { width: 7026, size: 18 })] }),
            new TableRow({ children: [cell("仓库", { width: 2000, shading: SURFACE, bold: true, size: 18 }), cell("github.com/Kino2315/class-site", { width: 7026, size: 18 })] }),
            new TableRow({ children: [cell("变更文件", { width: 2000, shading: SURFACE, bold: true, size: 18 }), cell("17 个 (+751 / -89 行)", { width: 7026, size: 18 })] }),
            new TableRow({ children: [cell("新增文件", { width: 2000, shading: SURFACE, bold: true, size: 18 }), cell("4 个 (MentionRenderer, MentionTextarea, UserAvatar, lib/mentions)", { width: 7026, size: 18 })] }),
          ],
        }),

        new Paragraph({ children: [new PageBreak()] }),

        // ==================== SECTION 2: Bug Fixes ====================
        heading1("一、Bug 修复"),

        heading2("1. 作品管理界面显示与实际情况不符"),
        body("问题："),
        bullet("作品管理页面使用 visibility 字段查询和显示，但数据库实际列名为 privacy_type"),
        bullet("visibility 字段可能始终为 null，导致界面显示与实际状态脱节"),
        body("修复："),
        bulletCode("app/profile/works/page.tsx"),
        bulletCode("app/profile/works/post/[id]/page.tsx"),
        bulletCode("app/profile/works/download/[id]/page.tsx"),
        bullet("以上三个文件的查询、类型定义、UI 显示全部从 visibility 改为 privacy_type"),
        bullet("隐私状态显示从简单的「公开/私有」扩展为「公开/私有/密钥/受限」四种"),

        heading2("2. 审核界面看不到标签及分区"),
        body("问题："),
        bullet("审核页面 app/admin/review/page.tsx 查询中未包含 board_id 和 post_tags 关联"),
        bullet("审核卡片仅显示标题和内容，无法看到帖子所属板块和标签"),
        body("修复："),
        bullet("查询增加 board_id 字段，并行获取 forum_boards 板块名称"),
        bullet("关联 post_tags + tags 表获取标签数据"),
        bullet("卡片 UI 在作者名前显示板块名称（accent 色标签）和标签列表"),

        heading2("3. 发帖/编辑界面选择用户时无法看到学号"),
        body("问题："),
        bullet("profiles 表存在 student_id 列，但用户选择列表中未查询和显示"),
        body("修复："),
        bulletCode("app/forum/new/page.tsx"),
        bulletCode("app/forum/edit/[id]/page.tsx"),
        bullet("审核员下拉选项和可见范围复选框旁显示学号（如 Admin Kino (20240001)）"),

        heading2("4. 下载中心三个次要问题"),
        body("问题："),
        bullet(".avif 格式不支持上传（尽管是 Web 最常见的图像格式之一）"),
        bullet("取消上传后重新打开上传区，旧的「文件已提交」成功消息仍然显示"),
        bullet("拖拽文件区域显示信息不够完善"),
        body("修复："),
        bullet("ALLOWED_EXTENSIONS 和 IMG_EXTS 均增加 avif"),
        bullet("点击「取消上传」时同时清除 uploadSuccess 和 uploadError 状态"),
        bullet("拖拽区增加文件大小 (MB)、文件类型 (扩展名大写)、移除文件按钮"),

        heading2("5. 帖子展开判断不准确"),
        body("问题："),
        bullet("用 content.length > 150 判断是否需要展开按钮"),
        bullet("CSS line-clamp-5 按视觉行数裁剪，与字符数无直接对应关系"),
        bullet("短行多（如诗歌）可能 >150 字但被截断，长 URL 可能 <150 字却超出 5 行"),
        body("修复：改用 scrollHeight > clientHeight 精确检测溢出："),
        bulletCode("app/forum/[id]/page.tsx — 帖子正文 + 评论区，均使用 ref + useEffect 检测"),
        bulletCode("app/admin/review/page.tsx — 审核内容区"),
        bulletCode("app/profile/works/post/[id]/page.tsx — 作品详情区"),
        bullet("同时监听 window resize 事件重新检测，确保窗口大小变化时按钮状态正确"),

        heading2("6. 手机版卡片与标题加载延迟"),
        body("诊断："),
        bullet("AnimatedList 组件使用 opacity: 0 + 交错延迟动画（0.08s × N），内容已在 DOM 但不可见"),
        bullet("全站 'use client' 客户端渲染，无 Supabase 预连接"),
        bullet("长列表无 content-visibility 优化，大量 DOM 节点阻塞渲染"),
        body("优化："),
        bulletCode("components/animations/AnimatedList.tsx"),
        bullet("触屏设备检测：跳过交错动画，直接渲染；rootMargin 扩大至 200px 提前触发"),
        bullet("桌面端增加 will-change 提示 GPU 加速"),
        bulletCode("app/layout.tsx"),
        bullet("增加 Supabase preconnect 和 dns-prefetch 预连接"),
        bulletCode("app/globals.css"),
        bullet("新增 .card-list 工具类，使用 content-visibility: auto + contain-intrinsic-size"),

        new Paragraph({ children: [new PageBreak()] }),

        // ==================== SECTION 3: New Features ====================
        heading1("二、新功能"),

        heading2("1. 艾特（@mention）功能"),
        body("新建文件：", { color: INK }),
        bulletCode("lib/mentions.ts — extractMentions / resolveMentionIds / searchMentions"),
        bulletCode("components/MentionTextarea.tsx — 输入 @ 触发用户搜索下拉"),
        bulletCode("components/MentionRenderer.tsx — 将 @username 渲染为可点击链接"),
        spacer(120),
        body("组件设计：", { color: INK }),
        bullet("MentionTextarea：监听 @ 输入 → 防抖搜索 profiles → 下拉显示匹配用户名+学号（最多 5 条）"),
        bullet("键盘导航：↑↓ 切换选中项，Enter/Tab 确认插入，Escape 关闭"),
        bullet("插入格式：@username + 空格，纯文本存储，不改动数据库"),
        bullet("MentionRenderer：渲染时正则匹配 @username，替换为可点击按钮 → 跳转 /profile/[id]"),
        spacer(120),
        body("改造页面：", { color: INK }),
        bulletCode("app/forum/new/page.tsx — 内容输入框使用 MentionTextarea，发布时发送 mention 通知"),
        bulletCode("app/forum/edit/[id]/page.tsx — 编辑页同上"),
        bulletCode("app/forum/[id]/page.tsx — 帖子正文使用 MentionRenderer 渲染；评论和回复输入框使用 MentionTextarea"),
        bullet("通知类型：mention，通知内容包含「XXX 在帖子/评论/回复中提到了你」"),

        heading2("2. 文件「拉踩」+ 非作者下载次数"),
        body("前端改造：", { color: INK }),
        bulletCode("components/FileList.tsx"),
        bullet("每个文件卡片增加 👍 好评 / 👎 差评按钮（与论坛投票 UX 一致）"),
        bullet("显示 ⬇ N 非作者下载计数"),
        bullet("投票逻辑：不能给自己文件投票；点击已投票按钮取消投票；upsert 防重复"),
        bullet("下载计数逻辑：24 小时内同一用户下载同一文件不重复计数；仅非上传者计数"),
        spacer(120),
        body("数据库（SQL 待执行）：", { color: INK }),
        bulletCode("CREATE TABLE download_votes — 投票记录 (download_id, user_id, vote_value, UNIQUE)"),
        bulletCode("ALTER TABLE downloads ADD COLUMN download_count — 下载计数字段"),
        bulletCode("CREATE TABLE download_logs — 下载日志，防刷机制"),
        bulletCode("CREATE FUNCTION increment_download_count — PostgreSQL 计数函数"),

        heading2("3. 全站用户名旁放置头像"),
        body("新建组件：", { color: INK }),
        bulletCode("components/UserAvatar.tsx"),
        bullet("20×20px 圆形头像，inline-block align-middle 与文字同高"),
        bullet("使用原生 <img loading='lazy' sizes='20px'> 让浏览器按需加载"),
        bullet("无头像时显示首字母头像（accent 色圆形背景 + 白色首字母）"),
        bullet("图片加载失败自动隐藏并显示首字母 fallback"),
        bullet("点击头像跳转用户主页"),
        spacer(120),
        body("集成位置：", { color: INK }),
        bulletCode("app/forum/page.tsx — 论坛列表每张卡片作者名前"),
        bulletCode("app/forum/[id]/page.tsx — 每条评论作者名前（含嵌套回复）"),
        bulletCode("components/FileList.tsx — 下载中心每个文件上传者名前"),
        bullet("profiles 查询同步增加 avatar_url 字段以获取头像 URL"),

        new Paragraph({ children: [new PageBreak()] }),

        // ==================== SECTION 4: SQL ====================
        heading1("三、SQL 待执行"),
        body("以下 SQL 需在 Supabase SQL Editor 中执行，否则文件拉踩和下载计数功能不会生效：", { color: ERROR }),

        spacer(120),
        code("-- 下载投票表"),
        code("CREATE TABLE IF NOT EXISTS download_votes ("),
        code("  id BIGSERIAL PRIMARY KEY,"),
        code("  download_id BIGINT REFERENCES downloads(id) ON DELETE CASCADE,"),
        code("  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,"),
        code("  vote_value SMALLINT NOT NULL CHECK (vote_value IN (-1, 1)),"),
        code("  created_at TIMESTAMPTZ DEFAULT NOW(),"),
        code("  UNIQUE(download_id, user_id)"),
        code(");"),
        spacer(80),
        code("-- 下载计数字段"),
        code("ALTER TABLE downloads ADD COLUMN IF NOT EXISTS download_count INTEGER DEFAULT 0;"),
        spacer(80),
        code("-- 下载日志表（防刷：同用户同文件 24h 内不重复计数）"),
        code("CREATE TABLE IF NOT EXISTS download_logs ("),
        code("  id BIGSERIAL PRIMARY KEY,"),
        code("  download_id BIGINT REFERENCES downloads(id) ON DELETE CASCADE,"),
        code("  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,"),
        code("  downloaded_at TIMESTAMPTZ DEFAULT NOW()"),
        code(");"),
        code("CREATE INDEX IF NOT EXISTS idx_download_logs_did_uid"),
        code("  ON download_logs(download_id, user_id);"),
        spacer(80),
        code("-- 下载计数函数"),
        code("CREATE OR REPLACE FUNCTION increment_download_count(download_id BIGINT)"),
        code("RETURNS void AS $$"),
        code("BEGIN"),
        code("  UPDATE downloads SET download_count = COALESCE(download_count, 0) + 1"),
        code("  WHERE id = download_id;"),
        code("END;"),
        code("$$ LANGUAGE plpgsql;"),
        spacer(200),

        // ==================== SECTION 5: File Manifest ====================
        heading1("四、变更文件清单"),

        body("新增文件（4 个）：", { color: INK }),
        bulletCode("components/MentionRenderer.tsx"),
        bulletCode("components/MentionTextarea.tsx"),
        bulletCode("components/UserAvatar.tsx"),
        bulletCode("lib/mentions.ts"),
        spacer(120),

        body("修改文件（13 个）：", { color: INK }),
        bulletCode("app/admin/review/page.tsx — 审核页增加标签/分区 + 展开优化"),
        bulletCode("app/downloads/page.tsx — +avif / 取消清除状态 / 拖拽改善"),
        bulletCode("app/forum/[id]/page.tsx — @mention + 头像 + 展开优化"),
        bulletCode("app/forum/edit/[id]/page.tsx — @mention + 学号"),
        bulletCode("app/forum/new/page.tsx — @mention + 学号"),
        bulletCode("app/forum/page.tsx — 头像 + 性能优化"),
        bulletCode("app/globals.css — card-list 工具类"),
        bulletCode("app/layout.tsx — Supabase preconnect"),
        bulletCode("app/profile/works/page.tsx — visibility → privacy_type"),
        bulletCode("app/profile/works/post/[id]/page.tsx — visibility → privacy_type + 展开"),
        bulletCode("app/profile/works/download/[id]/page.tsx — visibility → privacy_type"),
        bulletCode("components/FileList.tsx — 投票 + 下载计数 + 头像"),
        bulletCode("components/animations/AnimatedList.tsx — 触屏优化"),
      ],
    },
  ],
});

// ---- Generate ----
const outputPath = "C:\\Users\\Kino11514\\Desktop\\8zone-更新日志-2026-08-06.docx";
Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync(outputPath, buffer);
  console.log("Document created: " + outputPath);
});
