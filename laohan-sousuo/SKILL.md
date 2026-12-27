---
name: laohan-sousuo
version: 1.1.0
description: 老韩联网搜索查证——开发中不确定的技术问题先查再判断，三路检索（官方文档/GitHub issue/社区心得）+ 来源标注输出。优先级高于其他搜索类 skill。Use when 用户说"上网搜""搜索""搜教程""查心得""查一下""查证""先查再说""别凭记忆""踩坑""最佳实践"，或开发/写代码前对 API 用法、库版本行为、配置语义、报错归因、兼容性不确定时。
argument-hint: [搜索问题，如 "yt-dlp YouTube EJS deno 怎么配" / "为什么报 XXX 错"]
---

# 老韩搜索（laohan-sousuo）

联网查证引擎：不确定的技术问题先查再判断，结论必须带来源标注。

沿当前全局 `AGENTS.md` 与项目约定执行；用户明确指定的工具或项目专用入口优先，普通技术检索按本方法分流。先绑定项目真实版本、平台、接口与问题发生时间，按匹配版本的原始资料判断，不拿新版文档强行覆盖旧版事实。已有本地复现的纯逻辑问题不强迫无关联网；社区心得仅作线索，技术结论回到官方文档、原始 issue/源码或真实入口证据。

## 优先级与让位

| 意图 | 归属 |
|------|------|
| 技术查证 / API 用法 / 报错归因 / 搜教程心得 / 最佳实践 | **本 skill**（其他搜索 skill 让位） |
| AI 资讯 / 日报 / 行业热点 | `aihot` |
| 平台内容下载、评论、博主数据、网页抓取 | `laohan-xiazai` |

## 三路检索（按问题类型选路线）

| 问题类型 | 路线 | 动作 |
|---------|------|------|
| API 用法 / 配置语义 / 参数含义 | 官方文档 | 检索命中官方 URL → `anysearch extract` / 宿主网页读取拿原文 |
| 报错归因 / 版本兼容 / "为什么不行" | GitHub issue | `gh search issues "关键词" --repo owner/repo`、`gh api repos/:owner/:repo/releases`（比通用搜索引擎准） |
| "别人怎么解决" / 踩坑心得 / 最佳实践 | 社区心得 | `anysearch` / 宿主原生 `search_web`（含 Reddit/博客）→ `agent-reach` → 读原文验证 |

问题跨类时（如"这个 API 为什么报错"），官方文档与 GitHub issue 并查、交叉印证。

## 工具链与降级（2026-12 实测口径）

1. **宿主原生检索 / AnySearch（默认首选，按当前宿主择优）**：
   - 宿主自带联网检索（如 Antigravity `search_web`、Claude Code `WebSearch`）直接可用；
   - 本机已装 `anysearch`（支持 CLI wrapper `anysearch` 或 `python3 ~/.agents/skills/anysearch/scripts/anysearch_cli.py`）：
     ```bash
     # 通用搜索（支持 --zone cn|intl、--language zh-CN|en、--max_results 1..10）
     anysearch search "yt-dlp youtube ejs deno" --max_results 5 --zone intl
     # 垂直域搜索（先查子域再按 --tag 搜）
     anysearch get_sub_domains
     anysearch search "query" --tag code.github --max_results 5
     # 批量并行搜索
     anysearch batch_search --queries '[{"query":"q1"},{"query":"q2"}]'
     # 读取完整网页正文
     anysearch extract "https://..."
     ```
2. **GitHub 直查（`gh` CLI）**：开源库报错、版本变更、release notes 直接用 `gh search issues` / `gh release list`，不绕搜索引擎。
3. **无外部工具时的零依赖兜底**：
   - 官方文档直读：`WebFetch` 或 `curl -sL "https://r.jina.ai/<官方URL>"`
   - 社区搜索：`curl -sL "https://html.duckduckgo.com/html/?q=<query>"` 或 SearXNG 公共实例（详见 `laohan-xiazai/references/bootstrap.md`）。

## 输出合同（强制）

每次查证输出必须含：

1. **结论**：直接回答问题
2. **来源标注**：`(verified: URL)`；无标注不得冒充已查证
3. **版本/日期**：来源的版本号或发布日期（API 随版本变化，旧教程常误导）
4. **记忆冲突**：结果与既有印象冲突时明说"既有记忆不准，实际是 X"
5. **查不到**：如实说明"未查到可靠来源，以下是推断"，禁止推断冒充查证

## 安全边界

- 敏感信息（密钥、内部数据、未公开业务细节）绝不进搜索词；查询词最小化，只放技术关键词。
