# 平台路由全失败后的降级与通用兜底

> 自 `SKILL.md` 移入（laohan-xiazai 1.7.0，2026-11-29），除本段说明外为原文。

维护者本机现行路线：公开正文先用 web_reader（见 `web-read-search.md`）；需要 JS、登录态或交互直接进 huashu-chrome；huashu-chrome 扩展离线，或要视频帧采样、本地书签历史检索时用 web-access。下方流程图里的 Scrapling get 与 stealthy 两层保留给外部机器，维护者本机已停用，遇到直接跳下一层。遇人机验证用 huashu-chrome 的 `ask` 交还本人。

### 第二层：品类降级（平台路由全部失败时）

平台方法全部失败后，按能力从轻到重逐层深入。每层解决一个不同的问题：

```
平台封装已试过（opencli / agent-reach / yt-dlp 全部失败）
  ↓ 问题：普通公开网页正文
轻量直读 → web_reader / anysearch extract / Jina Reader（免浏览器，秒级）
  ↓ 问题：页面需要 JS 渲染 / 登录态 / 多步交互（点击/翻页/表单/上传）
真浏览器登录态 → huashu-chrome MCP（日常 Chrome 真登录态 + snapshot/click/fill/act/network；遇人机验证用 ask 交还本人）
  ↓ 问题：huashu-chrome 扩展离线，或需要视频帧采样 / 本地书签历史检索
CDP 接管 → web-access（接管日常 Chrome，天然登录态）
  ↓ 问题：批量页面要结构化 Markdown/JSON 提取（本地免费，2026 主流开源方案）
AI 爬取 → Crawl4AI（`pip3 install crawl4ai`，输出 Markdown/JSON；可选本地 Ollama）
  ↓ 问题：页面结构完全未知，需 AI 自主探索
AI 浏览器 → browser-use（AI 理解页面结构、自主操作）
  ↓ 问题：需要代码级精确控制或隔离无登录态环境
精确驱动 → Playwright（`playwright-cli` 或代码脚本；硬反爬外部机器另可选 Scrapling stealthy / Camoufox）
```

**每层解决的问题不同，不要跳层**：
- 普通网页 → Scrapling get（最轻，HTTP 直接请求）
- JS 渲染 / 登录态 / 多步交互 → **huashu-chrome（2026-10-21 起首选**，真登录态+效果证据+站点经验；工具：snapshot 拍元素清单、click/type/fill 操作、act 一次跑多步、fetch 带 cookie 调接口、network 看接口。前置：`npx huashu-chrome doctor` 显示扩展在线）
- 反爬拦截 → Scrapling stealthy（隐身模式绕过检测）
- 批量页面要结构化提取 → Crawl4AI（本地 AI 爬取，2026-10 调研：开源主流，外部机器 `pip3 install crawl4ai` 即得）
- 页面看不懂 → browser-use（AI 理解能力）
- huashu-chrome 离线时的登录态兜底 / 视频采样 → web-access（CDP 接管）
- 精确操作 → Playwright（人工级控制）

**成本递增，能浅不深**：Scrapling get（HTTP 秒级）< huashu-chrome（自家 Chrome，秒级）< Scrapling stealthy（反检测）< Crawl4AI（本地 AI 提取，免 API 费）< browser-use（需调 LLM API）< web-access（需 CDP 连接）< Playwright（需写代码）

## 通用兜底

| 方法 | 工具 | 场景 |
|------|------|------|
| agent-reach | `agent-reach`（pipx/pip 安装，官方推荐 pipx） | 13 平台搜索/阅读统一入口（Tier0 零配置：Web/YouTube/GitHub/RSS/Exa/V2EX/雪球；Tier1 需登录态：Twitter/Reddit/B站/小红书用 Cookie，小宇宙用免费 Groq Key）。管"读/搜"，与 opencli（管"下载/操作"）互补 |
| Jina Reader | `curl -sL "https://r.jina.ai/<url>"` | 通用网页内容提取 |
| web_reader / anysearch extract | MCP `webReader` 或 `anysearch extract <url>` | 公开 URL 正文直读（免登录资讯站/博客/文档页，比静态 HTTP 更耐 JS 渲染） |
| Scrapling stealthy | 可选反爬 MCP（外部机器按需） | 硬反爬场景补充 |
| yt-dlp | `yt-dlp <url>` | 通用视频下载（YouTube 2026 需 Deno 或 `--js-runtimes node` 解 EJS；遇拦截加 `--cookies-from-browser`） |
| gallery-dl | `pip3 install gallery-dl` 后 `gallery-dl <url>` | 图集/媒体站批量下载（Instagram/Twitter/Pixiv 等 100+ 站；多数站需登录 cookie） |
| browser-use | `/open-source` skill | AI 自主操作浏览器，全新/未知页面 |
| web-access | `/web-access` skill | CDP 接管已登录日常 Chrome（localhost:3456），覆盖：登录态内容、复杂交互、视频帧采样、本地书签历史检索 |
| Playwright | `playwright-cli` 或 Playwright 脚本 | 精确代码级控制或隔离无状态测试 |

### web-access 调用要点（本机兜底：huashu-chrome 离线时的登录态方案）

web-access 与 huashu-chrome 都连用户日常 Chrome（登录态共享）；huashu-chrome 在线时优先它（效果证据+站点经验），web-access 在其离线时兜底，另有独占能力：视频帧采样、本地书签历史检索。触发 `/web-access` 加载后按此调用：

1. **启动 CDP proxy**：`node "${CLAUDE_SKILL_DIR}/scripts/check-deps.mjs"`（Node 22+ 必需，脚本自动启动并等待 proxy 就绪）
2. **操作前必须向用户展示封禁须知**：部分站点对浏览器自动化检测严格，存在账号封禁风险，已内置防护但无法完全避免，继续操作即视为接受。
3. **curl 调 localhost:3456 API**：`/new`（后台 tab，URL 走 POST body 保留完整参数）/`/eval`（读写 DOM，递归穿透 Shadow DOM·iframe）/`/click`·`/clickAt`（真实鼠标手势，触发文件对话框）/`/scroll`（触发懒加载）/`/screenshot`（含视频当前帧）/`/setFiles`（上传，绕过对话框）/`/close`（关闭自建 tab，保留用户 tab）
4. **本地浏览器检索（web-access 独有）**：用户说"我之前看过的""公司内部系统"等公网搜不到的目标 → `node "${CLAUDE_SKILL_DIR}/scripts/find-url.mjs" 关键词 [--only bookmarks|history] [--since 7d]` 查 Chrome/Edge 书签+历史

**何时优先 web-access**：需登录态 / 多步 GUI 交互（点击·翻页·表单·上传）/ 视频帧采样 / 本地浏览器检索——这四类其余工具都做不了或不如它。仅当页面结构完全未知、需 AI 自主探索时才用 browser-use；需代码级隔离测试时才用 Playwright MCP。
