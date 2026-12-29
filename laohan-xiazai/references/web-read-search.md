# 读网页、搜索与搜索兜底

> 自 `SKILL.md` 移入（laohan-xiazai 1.7.0，2026-11-29），除「现行读文路线」外为原文。

### 现行读文路线（2026-12 起）

读文章、读链接、搜内容，统一从 `SKILL.md` 进，按下面的顺序：

1. **公开正文** → `web_reader`（MCP 直调 webReader，服务端抓取；本会话工具列表里没有就用 `anysearch extract` 或跳过）。资讯站、博客、文章页这类免登录页面先试它。
2. **需要 JS 渲染、登录态、多步交互，或公开直读取不到** → **`chrome-use`**（用户日常 Chrome 真登录态 CLI，推荐；或本会话已载入的 `huashu-chrome` MCP）。遇人机验证交还本人。
3. **上述扩展离线**，或要视频帧采样、本地书签历史检索 → **web-access**（CDP 接管，调用要点见 `browser-fallback.md`）。

Scrapling 层（get 与 stealthy_fetch）和 Jina Reader 保留给未停用它们的外部机器；维护者本机已停用 Scrapling，遇到直接跳下一层。

### 场景 B：搜索/阅读（文章/评论/帖子/搜索结果）

不走 reference 文件，直接走平台封装降级。注意：场景B 的首选方法与第一层降级表（下载场景）不同——搜索/阅读优先用 opencli 搜索命令或 agent-reach，下载才用移动端 UA / fetch.py 等。

| 平台 | 第1选 | 第2选 | 第3选 | 第4选 |
|------|-------|-------|-------|-------|
| 公众号 | `opencli weixin search/download` | agent-reach | fetch.py | Jina Reader |
| 知乎 | opencli zhihu | agent-reach | Jina Reader | — |
| 小红书 | opencli xiaohongshu | agent-reach | Scrapling stealthy | — |
| 微博 | opencli weibo | agent-reach | Jina Reader | — |
| B站 | opencli bilibili | agent-reach | Jina Reader | — |
| 抖音 | `opencli douyin search`（搜索）/ `detail`（单条）/ `comments`（全量评论） | `dy-cli`（statistics 字段全，pip 装+扫码，见 `references/douyin.md`） | 同命令 trace/autofix + `opencli browser` 绑定当前登录页只读取证 | `douyin-session`（评论兜底） |
| TikTok | opencli tiktok（需 Browser Bridge） | agent-reach | Playwright / chrome-use / huashu-chrome | — |
| 任意平台 | agent-reach（13平台搜索/阅读，含 GitHub/RSS/V2EX/Twitter/Reddit/小宇宙/Exa 等） | `anysearch extract` / `web_reader` | Jina Reader | `chrome-use` / `huashu-chrome` |

**agent-reach 触发场景**：用户说"读一下这个链接""这个公众号文章"，或给出非视频的社交平台链接。纯技术查证类搜索不进本 skill（让位 laohan-sousuo）。

### 搜索兜底

> 注：这些搜索技能通过 `~/.agents/skills/` 通用入口使用，不依赖 OpenClaw 运行环境；`anysearch`、`smart-search` 和其余搜索兜底沿用下方各自依赖与优先级。

| 工具 | 场景 | 说明 |
|------|------|------|
| anysearch | 实时搜索+垂直领域+批量并行+URL全文提取 | 16 个垂直领域（先 `anysearch get_sub_domains`，再 `--tag <sub_domain>`），CLI 见 `~/.agents/skills/anysearch/` |
<!-- 2026-11-05 体检修正：smart-search/web-search/multi-search-engine/baidu-search 四个 skill 已不存在（openclaw 导入后已清理），删除失效行，搜索统一走下方优先级链 -->

**搜索优先级**：通用搜索/事实查询/垂直领域 → **anysearch**（最轻最快）→ opencli（平台结构化数据）→ agent-reach（opencli 未覆盖的平台兜底）。

**技术查证类搜索（API 用法/报错归因/版本兼容/"先查再说"）**：走同仓 `laohan-sousuo` 的三路检索（官方文档/GitHub issue/社区心得 + 来源标注输出）。未装 sousuo 时的最小三路法：① 官方文档 `WebFetch`（或 `curl -sL "https://r.jina.ai/<官方URL>"`）② `gh search issues "关键词" --repo owner/repo` ③ 社区 `curl -sL "https://html.duckduckgo.com/html/?q=<query>"`——**结论必须带 `(verified: URL)`，查不到如实说推断**。
