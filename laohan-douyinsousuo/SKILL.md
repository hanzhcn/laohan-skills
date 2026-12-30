---
name: laohan-douyinsousuo
version: "3.4.0"
description: 抖音关键词搜索与结构化取证工具，复用本机已安装且已登录的 OpenCLI 执行预检、退避重试检索与结构化输出。Use when 用户说"抖音搜索""搜一下抖音""抖音上搜""抖音关于""抖音上有什么""douyin搜索"。
---

# 抖音关键词搜索与取证（laohan-douyinsousuo）

复用宿主已安装且已登录的 `opencli` 执行抖音关键词搜索并输出结构化 JSON/Markdown 证据。不自带爬虫、不抽取复制 Chrome Cookie、不另建独立浏览器 Profile。

## 输入参数

- `query`：必填，搜索关键词（支持 1–3 个短名单关键词批量查）。
- `limit`：可选，`1–30`，默认 `10`。
- `--workspace <目录>`（或 `--episode <目录>`）：批量取证模式输出目录，写入 `00-抖音搜索证据.json` 与 `00-抖音搜索证据.md`。

## 执行流程

### 1. 预检

```bash
opencli doctor
opencli douyin whoami -f json
```

确认 Browser Bridge 可连接且 `logged_in=true` 后再搜索。预检失败时：批量取证模式仍落盘 `UNAVAILABLE` 证据与原始错误；单次提问直接如实回报不可用，绝不抽 Cookie 或临时装爬虫。

### 2. 执行搜索

**批量结构化取证**（推荐，内置退出码分流与瞬时超时自动退避重试）：

```bash
node <skill_dir>/scripts/search-evidence.mjs \
  --workspace /path/to/output_dir \
  --query "关键词一" \
  --query "关键词二" \
  --limit 10
```

**独立单次快查**：

```bash
opencli douyin search "$QUERY" --limit "$LIMIT" -f json --trace retain-on-failure
```

- 包装器内置瞬时渲染超时退避重试（最多 3 次，默认间隔 30s / 60s，可通过环境变量 `DOUYIN_SEARCH_BACKOFF_MS` 调整），且保留每次失败的 trace 目录。
- 稳定 ID 优先用 `aweme_id` 或 URL 中的 `/video/<id>`，均缺失时才用 `sha256(url + desc)[:12]`；禁止按缺失字段重排，也不要把返回顺序谎称为“按点赞排行”。

### 3. 失败分类与降级（按顺序，成功即停）

1. **平台侧瞬时超时**（`COMMAND_EXEC` 含 `did not render result cards within the timeout` 或导航期上下文销毁）：`opencli doctor` 正常时不要魔改适配器，间隔 ≥30 秒退避重试（最多 3 次）；立即连发极易连续失败。
2. **明确非瞬时错误不重试**：登录缺失（退出码 `77`）、桥接断开（退出码 `69`）、退出码 `0` 却无 JSON 协议失败只尝试 1 次，直接回报原因；退出码 `66` 视为合法空结果（`EMPTY_OR_FIELD_UNAVAILABLE`）。
3. **浏览器只读降级**：若 `opencli` 适配器持续稳定失败，告知用户后优先通过 `chrome-use` / `opencli-browser` 复用已登录抖音标签页只读查看结果，不另起爬虫浏览器。
4. **全部失败**：如实记录错误并标 `UNAVAILABLE`；空结果或失败均不能反推“抖音没人做这个题材”。

## 数据口径与解读红线

展示结果前先报健康状态与实际条数：

| # | 作者 | 点赞 | 标题 | 链接 |
|---|------|------|------|------|

- 互动字段缺失记 `null`（`field_availability: false`），真实返回 `0` 才记 `0`（`true`），绝不混为一谈。
- `opencli douyin search`（2.0+/2.2+ 兼容 `{ok:true, data:...}` 与数组返回）仅提供结果样本，不代表全站搜索量、供给总量或官方内容缺口。
- 搜索结果仅作选题/发现线索；具体内容与事实必须回到原视频或权威一手来源核验。

## 能力边界

- 单条/批量视频下载、评论采集、字幕与离线转写：转用 `laohan-xiazai`。
- 严禁自动发视频、自动发评论或自动回复；禁止使用 DrissionPage、`browser_cookie3` 等高风险注入手段。
