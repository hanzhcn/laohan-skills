---
name: laohan-xiazai
description: 从互联网拿内容一站式——视频下载、音频提取+转文字、字幕下载、评论采集、博主数据、网页抓取、搜索聚合与数据分析，覆盖 30+ 平台（抖音/TikTok/YouTube/B站/小红书/知乎/公众号/视频号/微博/Reddit/HackerNews/即刻/知识星球/雪球/贴吧/头条/Twitter等），按降级链自动选择最优工具。Use when 用户说"下载""下个视频""帮我抓""抓一下""爬""爬取""读一下""读这个链接""看看这个网址""转文字""转录""听写字幕""本机视频转文字""本地音频转文字""离线转写""评论""看看评论""抓评论""博主数据""博主更新""up主""谁谁最近发了什么""封面""账号数据""粉丝数""给我截图""网页正文""这个页面讲了啥"，或给出任意 URL / 短链接 / BV号 / 视频号链接 / 公众号文章链接 要求获取内容，或提到抖音/TikTok/YouTube/B站/小红书/知乎/公众号/视频号/微博 等具体平台名要求下内容、搜内容、读评论、抓数据，以及任何涉及从互联网拿内容的操作。读网页、搜内容、浏览器操作统一从这里进：公开正文先用 web_reader，需要 JS、登录态或交互再用 huashu-chrome。纯技术查证/搜教程心得类搜索（不带平台名、不取内容）让位 laohan-sousuo（Jeffrey 2026-10-02 拍板）。
version: "1.7.1"
---

# 从互联网拿内容

按平台选择正确方法，一步到位。先看平台路由表，再读对应 reference 文件。平台方法不行时，按品类降级链逐层深入——每层解决不同问题，能浅不深。

## 核心理念

能浅不深——先用最轻的方法（HTTP 请求），不行再加重量（浏览器渲染→反检测→AI 操作→手动控制）。成本递增，每层解决不同问题，不要跳层。

## 不适用场景

- 向平台写入时由对应业务入口接手。视频上传、预填、草稿和发表用 `laohan-fabu`；发送评论、回复或运营操作用 `laohan-yunying` 并核本次授权。资料表中注明的写入能力不属于下载、查评论或看数据的授权。
- 批量爬取/爬虫开发 → 这不是爬虫框架，是一次性内容获取工具
- 需要登录才能访问且用户未登录 → 告诉用户先登录对应平台，huashu-chrome / web-access 可以用已登录的 Chrome
- 下载付费内容/会员内容 → 不处理侵权场景

## 前置检查（先用现有工具，不自动更新）

先读当前命令能力与连接状态；命令缺失/超时不等于应升级全套工具。定点升级只有实际版本缺能力且符合本次范围时才做，不执行`npx skills update -g -y`更新全部技能。本地转写（场景 0）不用 opencli，媒体已在本机时也不需要网络，跳过本检查；要先下载的仍按场景 A 走。

```bash
opencli <platform> --help
opencli doctor
```

发现新命令时修对应reference。doctor绿只证明其检查项；预导航超时、tab列表存在但操作报NO_TAB时，先核浏览器实例/profile与真实tab归属，不循环重试、不重启共享daemon/扩展或关闭他人tab。优先切到宿主已提供且能明确绑定浏览器的等效控制入口，只新建本任务tab；实际不可达再报告缺项。

### 命令失败时的处理

1. 先读失败阶段与当前help/doctor；选择器或适配器问题再按 **opencli-autofix** 定点诊断，不对同一超时盲目重跑
2. 修复成功 → 更新 reference 文件记录正确方法
3. 修复失败 → 按降级链切换方法

## 快速路由

### 场景 0：本机转写

用户要转文字时，媒体已在本机或用户明确要求在本机转写的，按下表取用媒体，再读 `references/media-tools.md` 的「本机离线转写」。

| 输入 | 怎么走 |
|---|---|
| 媒体已在本机 | 直接本地转写，不判平台、不走 URL 路由 |
| 只有链接，且用户要求全程离线 | 不下载，报告「离线要求下取不到这个链接的内容」 |
| 链接可访问、用户授权下载，只是不许外部转写 | 按场景 A 现行路由下载，再本地转写 |

调用外部 ASR 需要用户授权发送媒体，并符合本次费用约定。

### 场景 A：下载（视频/音频/字幕/博主数据）

先判断平台，再读对应的 reference 文件：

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

不确定平台时，默认尝试 `yt-dlp <url>`，失败再按平台路由。

> 抖音下载、转录、读评论、看作品数据用 `references/douyin.md`。上传视频或封面、预填、存草稿、定时或正式发表交给 `laohan-fabu`，按本次项目和授权执行。运营与发布后的回读归 `laohan-yunying`。

### 场景 B：读网页 / 搜索 / 评论

读文章、读链接、搜内容：公开正文先用 web_reader（本会话工具列表里没有这个工具，或它取不到正文，就直接用 huashu-chrome），需要 JS、登录态或交互也用 huashu-chrome；扩展离线时用 web-access。没拿到工具返回的正文就如实说没读到，不凭记忆补。平台搜索表与搜索兜底见 `references/web-read-search.md`，评论采集见 `references/comments.md`。纯技术查证类搜索不进本 skill（让位 laohan-sousuo）。

## 降级链

### 第一层：平台路由（Layer 2 平台封装）

每个平台方法失败时，按以下顺序降级，直到成功或全部失败才报错给用户：

| 平台 | 第1选 | 第2选 | 第3选 | 最终兜底 |
|------|-------|-------|-------|---------|
| 抖音 | 当前help有`opencli douyin detail <短链/ID>`则优先（≥2.0；单视频信息/播放地址） | 短链解析 + 明确绑定的已登录浏览器读video.currentSrc或抓aweme/detail | douyin-session（评论） | Scrapling stealthy |
| TikTok | tikwm API | `yt-dlp` | `opencli tiktok`（需 Browser Bridge） | — |
| YouTube | `yt-dlp`（需 `--cookies-from-browser chrome`） | `opencli youtube transcript`（字幕） | — | — |
| B站 | `opencli bilibili download`（需 Browser Bridge） | Jina Reader | — | — |
| 小红书 | `opencli xiaohongshu download`（需 Browser Bridge） | agent-reach | Jina Reader | — |
| 知乎 | `opencli zhihu` | Jina Reader | — | — |
| 公众号 | `opencli weixin download`（导出 Markdown） | `fetch.py` | agent-reach | Jina Reader |
| 视频号 | 元宝路线 `scripts/shipinhao-yuanbao.py`（两个固定 https 接口，连接只用同一次验证过的地址；返回的视频主机未获 `--allow-host` 许可时只解析不下载，用前查时效，见 `references/other-platforms.md`） | 手工流程：用户在微信客户端内自行保存（skill 不装证书、不改代理） | — | — |
| 快手 | KS-Downloader（[JoeanAmier/KS-Downloader](https://github.com/JoeanAmier/KS-Downloader) release 下载程序，贴分享链接） | 网页版 kuaishou.com + 浏览器 network 抓视频流（huashu-chrome/Playwright） | — | — |
| Instagram | gallery-dl（`pip3 install gallery-dl`，需登录 cookie，Reels/图集全支持） | instaloader（`pip3 install instaloader`，元数据强） | — | — |
| Twitter/X 图集视频 | gallery-dl（同上，配 cookie） | agent-reach（读推文） | — | — |
| 直播流 m3u8/HLS | `ffmpeg -i "<m3u8地址>" -c copy out.mp4` | `yt-dlp "<m3u8地址>"` | — | — |
| 未知平台 | `yt-dlp` | Scrapling MCP（get） | Scrapling stealthy | Jina Reader |

降级时注意：
- **降级产物性质**：部分降级产出的是替代产物而非原目标（如 B站视频→Jina 只出正文、YouTube 视频→transcript 只出字幕、抖音→douyin-session 只出评论）——降级到这些层时要向用户说明拿到的是什么，不能当作原下载成功
- 抖音不存在 yt-dlp 降级路径（已验证无效），不要浪费时间尝试
- 抖音纯 HTTP 通道 2026-08 起全部关闭（iesdouyin SSR / douyin_tiktok_scraper 均失效），单视频下载走短链解析 + Playwright 抓包（见 `references/douyin.md`）
- B站 yt-dlp 已被 HTTP 412 全面拦截（2026-04-28 验证），不要尝试 yt-dlp 下载B站视频
- YouTube 无 cookies 会被 bot 检测拦截，必须加 `--cookies-from-browser chrome`
- **状态 200 但正文为空**（反爬 JS 壳）：Scrapling get 换 fetch 通常还是空，Jina 也可能无输出（2026-11-28 实测 51CTO）；不原地重试，改用「通用兜底」的 web_reader，仍失败再进 huashu-chrome
- 每步失败后简要告诉用户换了个方法，不要静默切换
- 全部失败时，告诉用户具体哪步失败了、可能的原因、建议用户做什么

平台路由全部失败后的第二层品类降级、通用兜底与 web-access 调用要点见 `references/browser-fallback.md`，人机验证见 `references/captcha.md`。Scrapling 层保留给外部机器；维护者本机已停用，遇到直接跳下一层。

## 关键注意事项

- 外部站点或接口返回的下载地址先验再抓，只跟 `http(s)://` 公网地址：`gopher://`、`file://` 等其他协议，或指向回环/内网的地址，不访问、原样报告，照抓等于替对方打自己本机（2026-12-05 实测：某渠道页的安卓下载接口返回 `gopher://127.1:3000` 伪造请求而非安装包）；用户自己给的地址不受此限
- 抖音反爬极强，yt-dlp/Jina/纯 HTTP 全部无效（2026-08 升级后 iesdouyin SSR 与 douyin_tiktok_scraper 也失效），单视频下载走短链解析 + Playwright 抓包（见 `references/douyin.md`）
- TikTok 用 tikwm API，CDN URL 临时，获取后立即下载
- YouTube 字幕首选 `opencli youtube transcript`（返回干净文本免清洗），备选 yt-dlp 的 VTT 需 `clean_vtt.py` 清洗（见 `references/youtube.md`）
- opencli Cookie 命令需要 Browser Bridge 运行（排障：`opencli doctor`）

## 按需读取

| 要做的事 | 读哪个文件 |
|---|---|
| 全新机器装配依赖 | `references/bootstrap.md` |
| 读网页、搜索、搜索兜底 | `references/web-read-search.md` |
| 平台路由全失败后的品类降级、通用兜底、web-access 调用要点 | `references/browser-fallback.md` |
| 被人机验证拦截 | `references/captcha.md` |
| 采集评论 | `references/comments.md` |
| 转文字（含本机离线转写）、语音合成、音视频处理、Scrapling 调用路径 | `references/media-tools.md` |
