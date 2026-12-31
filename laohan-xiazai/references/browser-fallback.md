# 平台路由全失败后的降级与通用兜底

> 自 `SKILL.md` 移入（laohan-xiazai 1.7.0，2026-11-29），2026-12-31 增补 `scrapling extract` CLI 降级层并对齐现行浏览器工具。

现行路线（能浅不深）：公开正文先用 `web_reader` / `anysearch extract` / `summarize`；普通 HTTP 403、反爬指纹或免登录 JS 渲染页走 **`scrapling extract` CLI**（无需常驻 Scrapling MCP，省去 ~15k 开机 token）；需要真实登录态或交互优先用本会话已载入的 **`huashu-chrome` MCP** 或 **`web-access`**（CDP 接管日常 Chrome）/ **`opencli-browser`**（已装 `chrome-use` CLI 亦可按需直调）。遇人机验证交还本人处理，不绕过。

### 第二层：品类降级（平台路由全部失败时）

平台方法全部失败后，按能力从轻到重逐层深入。每层解决一个不同的问题：

```
平台封装已试过（opencli / yt-dlp / bird 全部失败）
  ↓ 问题：普通公开网页正文
轻量直读 → web_reader / anysearch extract / summarize / Jina Reader（免浏览器，秒级）
  ↓ 问题：公开页遇到基础反爬 403 / TLS 指纹拦截 / 免登录 JS 动态渲染
无常驻开销反爬 CLI → scrapling extract（get --impersonate chrome → fetch → stealthy-fetch，输出 --ai-targeted Markdown）
  ↓ 问题：页面需要真实 Chrome 登录态 / 多步交互（点击/翻页/表单/上传）
真浏览器登录态 → huashu-chrome MCP / web-access（CDP 接管日常 Chrome）/ opencli-browser（已装 chrome-use CLI 亦可按需直调）；遇人机验证交还本人
  ↓ 问题：批量页面要结构化 Markdown/JSON 提取（本地免费，主流开源方案）
AI 爬取 → Crawl4AI（`pip3 install crawl4ai`，输出 Markdown/JSON；可选本地 Ollama）
  ↓ 问题：页面结构完全未知，需 AI 自主探索
AI 浏览器 → browser-use（AI 理解页面结构、自主操作）
  ↓ 问题：需要代码级精确控制或隔离无登录态环境
精确驱动 → 项目内 `npx playwright` 或 Python Playwright 脚本
```

**每层解决的问题不同，不要跳层**：
- 普通公开网页 → `web_reader` / `anysearch extract` / `summarize` / Jina Reader（最轻，HTTP 秒级）
- 公开页反指纹 / 免登录 JS 壳 → **`scrapling extract` CLI**（`get` → `fetch` → `stealthy-fetch`，按需单次调用，0 常驻 MCP 负担，命令见 `references/media-tools.md`）
- 登录态 / 多步交互 → **`huashu-chrome` MCP** / **`web-access`**（CDP 接管，兼有视频帧采样与本地书签/历史检索）/ **`opencli-browser`**（已装 `chrome-use` CLI 可按需直调，用完 `chrome-use done` 清 tab）
- 批量页面要结构化提取 → Crawl4AI（本地 AI 爬取，外部机器 `pip3 install crawl4ai` 即得）
- 页面看不懂 → browser-use（AI 理解能力）
- 精确代码级隔离控制 → Playwright 脚本（`npx playwright` / Python Playwright）

**成本递增，能浅不深**：轻量直读（HTTP 秒级）< `scrapling extract get`（单次 CLI 秒级）< `scrapling extract fetch/stealthy-fetch` 或 `huashu-chrome`/`web-access`（浏览器级）< Crawl4AI（本地 AI 提取）< browser-use（调 LLM API）< 手写 Playwright 脚本

## 通用兜底

| 方法 | 工具 | 场景 |
|------|------|------|
| `opencli` | `opencli list <站点>` | 176+ 平台结构化读取/下载/搜索主力入口 |
| `anysearch extract` / `web_reader` | `anysearch extract <url>` 或 MCP `webReader` / `zread` | 公开 URL 正文直读（免登录资讯站/博客/文档页） |
| `summarize` | `summarize "<url>"` | 网页/YouTube/播客/PDF 快速摘要与转录 |
| `scrapling extract` CLI | `scrapling extract get\|fetch\|stealthy-fetch "<url>" /tmp/out.md --ai-targeted` | 公开页反爬/JS 渲染/CSS 选择器提取（停用 MCP 省 token，按需走 CLI） |
| Jina Reader | `curl -sL "https://r.jina.ai/<url>"` | 零依赖通用网页内容提取 |
| `yt-dlp` | `yt-dlp <url>` | 通用视频下载（YouTube 需 Deno 或 `--js-runtimes node` 解 EJS；遇拦截加 `--cookies-from-browser`） |
| `gallery-dl` | `gallery-dl <url>` | 图集/媒体站批量下载（Instagram/Twitter/Pixiv 等 100+ 站；多数站需登录 cookie） |
| `web-access` | `/web-access` skill | CDP 接管已登录日常 Chrome（localhost:3456），覆盖：登录态内容、复杂交互、视频帧采样、本地书签历史检索 |
| `huashu-chrome` / `opencli-browser` | MCP 或 `opencli browser` | 复用日常 Chrome 登录态与网络抓包（已装 `chrome-use` CLI 亦可按需直调） |
| Playwright | 项目内 `npx playwright` 或 Python 脚本 | 精确代码级控制或隔离无状态测试 |

### web-access 调用要点（登录态与 CDP 接管方案）

`web-access` 与 `huashu-chrome` 都连用户日常 Chrome（登录态共享）；会话内 `huashu-chrome` MCP 在线时优先它，未载入或离线时优先 `web-access`，且 `web-access` 另有独占能力：视频帧采样、本地书签历史检索。触发 `/web-access` 加载后按此调用：

1. **启动 CDP proxy**：`node "${CLAUDE_SKILL_DIR}/scripts/check-deps.mjs"`（Node 22+ 必需，脚本自动启动并等待 proxy 就绪）
2. **操作前必须向用户展示封禁须知**：部分站点对浏览器自动化检测严格，存在账号封禁风险，已内置防护但无法完全避免，继续操作即视为接受。
3. **curl 调 localhost:3456 API**：`/new`（后台 tab，URL 走 POST body 保留完整参数）/`/eval`（读写 DOM，递归穿透 Shadow DOM·iframe）/`/click`·`/clickAt`（真实鼠标手势，触发文件对话框）/`/scroll`（触发懒加载）/`/screenshot`（含视频当前帧）/`/setFiles`（上传，绕过对话框）/`/close`（关闭自建 tab，保留用户 tab）
4. **本地浏览器检索（web-access 独有）**：用户说"我之前看过的""公司内部系统"等公网搜不到的目标 → `node "${CLAUDE_SKILL_DIR}/scripts/find-url.mjs" 关键词 [--only bookmarks|history] [--since 7d]` 查 Chrome/Edge 书签+历史

**何时优先 web-access**：需登录态 / 多步 GUI 交互（点击·翻页·表单·上传）/ 视频帧采样 / 本地浏览器检索——这四类其余工具都做不了或不如它。仅当页面结构完全未知、需 AI 自主探索时才用 browser-use；需代码级隔离测试时才用 Playwright 脚本。
