---
name: laohan-xiazai
description: 互联网内容获取一站式——视频下载、音频提取与离线转文字、字幕、评论、博主数据及网页正文抓取，覆盖抖音/TikTok/YouTube/B站/小红书/知乎/公众号/视频号/微博/Twitter/Reddit 等 30+ 平台，按降级链自动选最优工具。Use when 用户要求下载视频/音频/字幕、抓评论/博主数据、读网页/公众号/帖子链接、本地离线转文字，或给出任意内容平台 URL/短链/BV号。纯技术查证与搜教程让位 laohan-sousuo。
version: "1.9.0"
---

# 从互联网拿内容

按平台选择正确方法，一步到位。先看平台路由表，再读对应 reference 文件；当前路径失败时按降级链逐层深入——能浅不深。

## 核心理念

能浅不深——先用最轻最确定的方法（平台 CLI / HTTP 直读），不行再逐级升重（真浏览器登录态 → 自动化驱动）。每层解决不同问题，不跳层、不盲目重试。

## 不适用场景

- 向平台写入由对应业务入口接手：视频发布/预填走项目自带发布工具（或经本次授权的 `opencli` 写命令）；运营数据回读/评论回复走对应项目脚本，并单次核权。
- 批量爬虫框架开发 → 本 skill 面向一次性/按需内容获取。
- 未登录且必须登录的页面 → 提示用户先在日常 Chrome 登录，再用 `huashu-chrome` MCP / `web-access` / `opencli-browser` 复用登录态（已装 `chrome-use` CLI 亦可按需直调）。
- 付费/会员侵权下载 → 不处理。

## 前置检查（先查现行命令，不自动全量升级）

先读当前工具实际能力与连接状态；命令缺失或超时不等于应升级全套工具，不执行 `npx skills update -g -y`。本机离线转写（场景 0）不依赖 `opencli` 和网络，直接跳过本检查。

```bash
opencli <platform> --help
opencli doctor
```

发现命令签名变化时顺手更新对应 `references/*.md`。`doctor` 绿只证明其检查项通过；若预导航超时或操作报 `NO_TAB`，先核浏览器实例/profile 与 tab 归属，不循环重试、不重启共享 daemon 或关闭他人 tab。

### 命令失败处理

1. 读失败阶段与 `--help` / `doctor`；选择器或适配器问题用 `opencli-autofix` 定点诊断（`--trace retain-on-failure`）
2. 修通 → 回写对应 reference
3. 仍失败 → 按降级链切换下一层并如实告知用户

## 快速路由

### 场景 0：本机离线转写

媒体已在本机或用户明确要求离线转文字时，直接读 `references/media-tools.md` 的「本机离线转写」：

| 输入 | 处理方式 |
|---|---|
| 媒体已在本机 | 直接本地转写（`whisper-cli` / Apple MLX Whisper），不判平台、不联网 |
| 只有链接且要求全程离线 | 不下载，如实报告离线条件下取不到该链接内容 |
| 授权下载但禁止外部转写 | 按场景 A 下载媒体后再走本地离线转写 |

### 场景 A：下载（视频/音频/字幕/博主数据）

| 关键词 | 平台 | reference 文件 |
|--------|------|---------------|
| 抖音 / douyin | 抖音 | `references/douyin.md` |
| TT / tiktok / TikTok | TikTok | `references/tiktok.md` |
| YouTube / youtube / 油管 | YouTube | `references/youtube.md` |
| B站 / bilibili / BV | B站 | `references/other-platforms.md` |
| 小红书 / xhs | 小红书 | `references/other-platforms.md` |
| 知乎 / zhihu | 知乎 | `references/other-platforms.md` |
| 公众号 / 微信文章 | 微信公众号 | `references/other-platforms.md` |
| 视频号 / 微信视频号 | 微信视频号 | `references/other-platforms.md` |

不确定平台时默认试 `yt-dlp <url>`，失败再进降级链。

### 场景 B：读网页 / 搜索 / 评论

- 读文章/公开链接：按梯度由浅入深——① `web_reader` / `anysearch extract` / `summarize` / Jina Reader（免浏览器秒级）；② 遇普通 HTTP 403、反爬壳或免登录 JS 渲染页，用 `scrapling extract` CLI 降级（`get --impersonate chrome --ai-targeted` → `fetch` / `stealthy-fetch`，无需常驻 Scrapling MCP）；③ 需真实登录态或交互操作时用 `huashu-chrome` MCP / `web-access`（CDP）/ `opencli-browser`（已装 `chrome-use` CLI 亦可按需直调），遇人机验证交还本人。未拿到真实正文就如实报告，绝不凭记忆补。
- 平台搜索与读文详见 `references/web-read-search.md`，评论采集详见 `references/comments.md`。纯技术查证让位 `laohan-sousuo`。

## 降级链（2026-12 实测，基于 opencli 2.2+ 与 yt-dlp 2026 EJS）

### 第一层：平台路由

| 平台 | 第1选 | 第2选 | 第3选 | 最终兜底 |
|------|-------|-------|-------|---------|
| 抖音（视频/图文） | `opencli douyin detail <短链/链接/ID>`（合集用 `mix`） | 短链取 ID + 已登录浏览器读 `video.currentSrc` 或抓 `aweme/detail` | — | — |
| 抖音（评论） | `opencli douyin comments <target>`（全量游标翻页，支持回复） | `douyin-session` 适配器 | — | — |
| TikTok | `yt-dlp`（免费单条）/ `TikHub API`（批量或遇 IP 风控，按请求计费） | `tikwm API`（2026-12-29 实测遇 Cloudflare 403，间歇恢复时可用） | `opencli tiktok`（读数据/无下载） | — |
| YouTube | `yt-dlp`（2026 需 Deno ≥ 2.3 或 `--js-runtimes node` 解 EJS；遇 bot 拦截加 `--cookies-from-browser chrome`） | `opencli youtube transcript`（字幕）/ `video` / `comments` | — | — |
| B站 | `opencli bilibili download`（Browser Bridge） | `opencli bilibili subtitle` / `summary` | Jina Reader | — |
| 小红书 | `opencli xiaohongshu download` / `note`（Browser Bridge） | `huashu-chrome` / `web-access`（或公开页 `scrapling extract`） | Jina Reader | — |
| 知乎 | `opencli zhihu download` / `question` / `answer-detail` | `scrapling extract`（公开页）/ `huashu-chrome` / `web-access` | Jina Reader | — |
| 公众号 | `opencli weixin download`（导出 Markdown；搜索用 `weixin search`） | `scrapling extract`（短链公开页）/ `web-access` | Jina Reader | — |
| 视频号 | 元宝本人登录态路线 `scripts/shipinhao-yuanbao.py`（先 `meta` 零登录读元信息；下载优先已装 `chrome-use` CLI 或 `huashu-chrome` / `web-access` 页内 `$webApi` 桥接免导出 Cookie，或 `login` 扫码存 0600 凭证） | `scripts/shipinhao-yuanbao.py tikhub`（TikHub V2 兜底，0.01 美元/次，自动本地 ISAAC64 解密；调用前确认计费授权） | 用户在微信客户端内手动保存（skill 不装证书、不改系统代理） | — |
| 快手 | KS-Downloader（[JoeanAmier/KS-Downloader](https://github.com/JoeanAmier/KS-Downloader)） | 网页版 `kuaishou.com` + 浏览器 network 抓流 | — | — |
| Instagram / X 媒体 | `gallery-dl`（需登录 cookie） | `opencli twitter` / `opencli instagram` / `bird`（推文正文） | — | — |
| 直播流 m3u8/HLS | `ffmpeg -i "<m3u8>" -c copy out.mp4` | `yt-dlp "<m3u8>"` | — | — |
| 未知平台 | `yt-dlp` | `web_reader` / `anysearch extract` / `summarize` | `scrapling extract` CLI（`get` / `fetch` / `stealthy-fetch`） | `huashu-chrome` / `web-access` / `opencli-browser` / Jina Reader |

降级要点：
- **明确产物性质**：降级若只拿到字幕/正文/评论而非原视频，必须如实说明，不得冒充原下载成功。
- 抖音不走 `yt-dlp`（无效）；纯 HTTP 静态 SSR（iesdouyin）已关闭，单条直走 `opencli douyin detail` 或已登录浏览器抓流。
- B站 `yt-dlp` 裸拉易遇 HTTP 412，优先 `opencli bilibili download`。
- **状态 200 但正文为空（反爬 JS 壳）时**，跳过静态 HTTP 直进 `web_reader` → `scrapling extract fetch|stealthy-fetch` → `huashu-chrome` / `web-access`。
- 切换降级方法时简要说明原因，不静默重试。

第二层品类降级与通用兜底见 `references/browser-fallback.md`，人机验证见 `references/captcha.md`。

## 安全与关键注意

- **SSRF 与计费防护**：外部站点或接口返回的下载地址必须先核验协议与主机，只允许 `http(s)://` 公网地址；拒绝 `gopher://`、`file://` 及回环/内网地址并原样报告。视频号脚本默认仅放行官方微信/腾讯视频 CDN 后缀（其余主机退出码 3 拒绝）；`tikhub` 兜底须显式调用且提前确认按次计费授权（0.01 美元/次）。
- TikTok tikwm 与抖音 CDN 直链均带短时签名，获取后立即下载，失败不得将 JSON 报错保存为 MP4。
- YouTube 字幕首选 `opencli youtube transcript`（干净正文免清洗）；下载高清流遇 `No supported JavaScript runtime` 时确保安装 Deno 或传 `--js-runtimes node`。

## 按需读取

| 需求 | 参考文档 |
|---|---|
| 全新机器装配依赖 | `references/bootstrap.md` |
| 读网页、搜索、搜索兜底 | `references/web-read-search.md` |
| 平台路由全失败后的品类降级与 `web-access` 要点 | `references/browser-fallback.md` |
| 人机验证处理 | `references/captcha.md` |
| 全平台评论采集 | `references/comments.md` |
| 本机离线转写、语音合成、音视频处理 | `references/media-tools.md` |
