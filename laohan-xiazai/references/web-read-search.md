# 读网页、搜索与搜索兜底

> 自 `SKILL.md` 移入（laohan-xiazai 1.7.0，2026-11-29），2026-12-31 对齐 `scrapling extract` CLI 降级与 `opencli` 176 站主力路线。

### 现行读文路线（2026-12 起）

读文章、读链接、搜内容，统一从 `SKILL.md` 进，由浅入深按 4 阶梯执行：

1. **普通公开正文** → `web_reader` / `zread`（MCP 直调；会话未载入时用 `anysearch extract` 或 `summarize`）。免登录资讯站、博客、文档页先试它。
2. **公开页普通 HTTP 403 / 反爬指纹拦截 / 免登录 JS 壳** → **`scrapling extract` CLI**（无需常驻 Scrapling MCP 即可省去 ~15k 开机 token，直接按需调 CLI 输出干净 Markdown；具体命令见 `references/media-tools.md`）：
   - 轻量指纹 GET：`scrapling extract get "<url>" /tmp/out.md --impersonate chrome --ai-targeted`
   - 无头 JS 渲染：`scrapling extract fetch "<url>" /tmp/out.md --network-idle --ai-targeted`
   - 硬反爬公开页：`scrapling extract stealthy-fetch "<url>" /tmp/out.md --network-idle --ai-targeted`
3. **需要真实 Chrome 登录态、多步交互，或无头抓取被拦截** → 本会话已载入的 **`huashu-chrome` MCP**，或 **`web-access`**（CDP 接管日常 Chrome，亦支持视频帧采样与本地书签/历史检索） / **`opencli-browser`**（已装 `chrome-use` CLI 亦可按需直调）。遇人机验证交还本人处理，不硬绕。
4. **零依赖兜底** → `curl -sL "https://r.jina.ai/<url>"`（Jina Reader）。

### 场景 B：搜索/阅读（文章/评论/帖子/搜索结果）

不走 reference 文件，直接走平台封装降级。搜索/阅读优先用 `opencli`（176+ 站点适配器，覆盖小红书/知乎/微博/B站/抖音/公众号/雪球/V2EX/Twitter/Reddit/YouTube/小宇宙/Boss直聘/LinkedIn 等）；`opencli` 不可用再按表逐层降级。

| 平台 | 第1选 | 第2选 | 第3选 | 第4选 |
|------|-------|-------|-------|-------|
| 公众号 | `opencli weixin search/download` | `scrapling extract`（短链公开页） | `fetch.py` / `web-access` | Jina Reader |
| 知乎 | `opencli zhihu` | `scrapling extract`（公开页） | `huashu-chrome` / `web-access` | Jina Reader |
| 小红书 | `opencli xiaohongshu` | `huashu-chrome` / `web-access` | `scrapling extract stealthy-fetch`（公开页） | — |
| 微博 | `opencli weibo` | `huashu-chrome` / `web-access` | Jina Reader | — |
| B站 | `opencli bilibili` | `summarize` / `scrapling extract` | Jina Reader | — |
| 抖音 | `opencli douyin search`（搜索）/ `detail`（单条）/ `comments`（全量评论） | `dy-cli`（statistics 字段全，pip 装+扫码，见 `references/douyin.md`） | 同命令 trace/autofix + `opencli browser` 绑定当前登录页只读取证 | `douyin-session`（评论兜底） |
| TikTok | `opencli tiktok`（需 Browser Bridge） | `huashu-chrome` / `web-access` | `scrapling extract stealthy-fetch`（公开页） | — |
| 任意平台 | `opencli`（先 `opencli list <站点>` 查适配器） | `anysearch extract` / `web_reader` / `summarize` | `scrapling extract` CLI | `huashu-chrome` / `web-access` / Jina Reader |

> 注：`agent-reach` v1.3 为管理型 CLI（无内置 `read`/`search` 子命令），且其常见站点已被 `opencli` 覆盖，不再作为默认优先项。纯技术查证类搜索不进本 skill（让位 `laohan-sousuo`）。

### 搜索兜底

> 注：这些搜索技能通过 `~/.agents/skills/` 通用入口使用，不依赖 OpenClaw 运行环境。

| 工具 | 场景 | 说明 |
|------|------|------|
| `anysearch` | 实时搜索+垂直领域+批量并行+URL 全文提取 | 16 个垂直领域（先 `anysearch get_sub_domains`，再 `--tag <sub_domain>`），CLI 见 `~/.agents/skills/anysearch/` |
| `opencli` | 平台结构化搜索与阅读 | `opencli list <关键词>` 发现 176+ 站点适配器 |
| `summarize` | URL / YouTube / 播客 / PDF 快速摘要与字幕提取 | `summarize "<url>"` 免 `yt-dlp` 快速提正文 |

**搜索优先级**：通用搜索/事实查询/垂直领域 → **`anysearch`**（最轻最快）→ **`opencli`**（平台结构化数据）→ **`scrapling extract`**（反爬公开页正文提取）→ **`huashu-chrome` / `web-access`**（需登录态或交互）。

**技术查证类搜索（API 用法/报错归因/版本兼容/"先查再说"）**：走同仓 `laohan-sousuo` 的三路检索（官方文档/GitHub issue/社区心得 + 来源标注输出）。未装 sousuo 时的最小三路法：① 官方文档 `WebFetch`（或 `scrapling extract get` / `curl -sL "https://r.jina.ai/<官方URL>"`）② `gh search issues "关键词" --repo owner/repo` ③ 社区 `curl -sL "https://html.duckduckgo.com/html/?q=<query>"`——**结论必须带 `(verified: URL)`，查不到如实说推断**。
