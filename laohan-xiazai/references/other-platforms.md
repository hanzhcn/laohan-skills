# opencli 全平台能力总览（Xiaohongshu / B站 / 知乎 / 微博 / 贴吧 / 头条 / 微信 / 视频号等）

> 2026-12 实测 `opencli 2.2.0`（1,300+ 命令）。本文件只收录与内容/社交/资讯相关的常用平台；完整命令随时以 `opencli <platform> --help` 为准。
> ⚠️ opencli 不止"下载/搜索"，大量平台带 `[write]` 能力（发评论/关注/点赞/发布/回复），调用写命令前须确认本次授权。MediaCrawler 只抓不写，opencli 在评论与数据能力上是超集。
> 升级方法（nvm node 22 绝对路径，避免跨版本 prefix 错位）：`"$NVM_BIN/npm" install -g @jackwener/opencli@latest`。

## Cookie/登录态要求

带 `[cookie]` 的命令需 Browser Bridge 运行（`opencli doctor` 3 项全绿）；带 `[write]` 的命令通常需先 `opencli <platform> login` 建立登录态。`[public]`/`[read]` 公开 API 无需登录。

---

## 小红书 / Rednote（xiaohongshu = 国内版，rednote = 国际版，能力相近）

```bash
opencli xiaohongshu search "关键词" --limit 10 -f json      # 搜索笔记（返回含 xsec_token 的完整 URL）
opencli xiaohongshu note <note-url-with-xsec-token> -f json  # 笔记正文+互动数据（需 search 拿签名 URL）
opencli xiaohongshu download <note-url-or-xhslink> --output <目录>  # 下载图片/视频（需 Browser Bridge）
opencli xiaohongshu comments <含xsec_token的完整笔记URL> -f json   # [read] 评论；推荐先 search 拿到签名 URL 再查评论
opencli xiaohongshu comments <URL> --with-replies             # 楼中楼子回复（默认关闭，需显式开）
opencli xiaohongshu user <id> -f json                        # 用户公开笔记
opencli xiaohongshu creator-notes [options] -f json          # 创作者笔记列表+数据（原上限10，用 creator-notes-all 突破）
opencli xiaohongshu creator-profile                          # 创作者账号信息（粉丝/获赞/等级）
opencli xiaohongshu creator-stats                            # 创作者数据总览（含每日趋势）
opencli xiaohongshu feed/liked/saved/notifications           # 推荐/赞过/收藏/通知
# [write] publish（发图文）/ delete-note / follow / unfollow / ask（AI问答）/ draft-*
```

典型流程：search → 拿签名 URL → note 读正文 / download 下素材 / comments 读评论

## B站（bilibili）

```bash
opencli bilibili download <bvid> --output <目录>             # 下载视频（需 yt-dlp + Browser Bridge）
opencli bilibili video <bvid> -f json                        # 视频元数据（标题/作者/时长/数据）
opencli bilibili subtitle <bvid> -f json                     # 字幕（需登录态）
opencli bilibili summary <bvid>                              # 官方 AI 总结（含分段大纲+时间戳）
opencli bilibili comments <bvid> -f json                     # [read] 评论（官方 API；--parent <rpid> 读楼中楼）
opencli bilibili comment <bvid> <message>                    # [write] 发表评论或回复（@用户 解析为真实提及）
opencli bilibili search <query> -f json                      # 搜视频/用户
opencli bilibili user-videos <uid> / following <uid> / feed [uid] / dynamic / history / hot / ranking
# [write] follow / unfollow / favorite
```

⚠️ B站已拦截 yt-dlp 直接访问（HTTP 412），必须 opencli + Browser Bridge。

## 知乎（zhihu）

```bash
opencli zhihu question <id> -f json          # 问答详情+回答
opencli zhihu answer-detail <id> -f json     # 单个回答完整内容
opencli zhihu answer-comments <id> -f json   # [read] 回答评论列表
opencli zhihu comment <target> <text>        # [write] 在回答/文章下发顶级评论
opencli zhihu answer <target> <text>         # [write] 回答问题
opencli zhihu search <query> / hot / recommend / user <user>
opencli zhihu user-answers <user> / user-articles <user> / pins <user> / followers / following
opencli zhihu collection(s) / download --url <url>   # 收藏夹（需登录）/ 专栏导出 Markdown
# [write] like / favorite / follow
```

## 微博（weibo）

```bash
opencli weibo search <keyword> -f json       # 搜索微博
opencli weibo post <id> -f json              # 单条微博
opencli weibo comments <id> -f json          # [read] 微博评论
opencli weibo user <id> / user-posts <id>    # 用户资料 / 用户微博（可按日期过滤）
opencli weibo feed / hot / favorites / me
opencli weibo publish <text>                 # [write] 立即发微博
opencli weibo delete <id>                    # [write] 删除自己微博
```

## 贴吧（tieba）

```bash
opencli tieba hot                            # 热门话题
opencli tieba search <keyword>               # 跨贴吧搜帖
opencli tieba posts <forum>                  # 某贴吧帖子列表
opencli tieba read <id>                      # 帖子详情+楼层（含回复）
```

## 今日头条（toutiao）

```bash
opencli toutiao hot                          # 首页热榜（公开 API，无需登录）
opencli toutiao articles                     # 头条号创作者后台文章列表+数据（需登录）
```

## 微信公众号（weixin）

```bash
opencli weixin search <query>                # 搜狗微信搜索公众号文章（搜到链接后用 download 取正文）
opencli weixin download                      # [read] 公众号文章导出 Markdown（优于 fetch.py，优先用这个）
opencli weixin create-draft <content>        # [write] 创建公众号图文草稿
opencli weixin drafts                        # 草稿箱列表
```

⚠️ 公众号文章**优先用 `opencli weixin download`**，fetch.py/agent-reach 是降级。必须短链接格式 `https://mp.weixin.qq.com/s/xxx`，长链接 poc_token 过期触发验证码。

## 微信视频号（wechat-channels 发布 + 下载别人视频）

**发布**（opencli）：
```bash
opencli wechat-channels publish <video>      # [write] 发布视频到视频号
opencli wechat-channels whoami               # 登录态确认
```

**下载别人视频（2026-12-29 全链实测）**：统一入口 `scripts/shipinhao-yuanbao.py`（纯 Python 标准库，仅独立 `login` 需 playwright），**不装根证书、不改系统代理**。按顺序走三档：

> **⚠️ 用前时效检查**：视频号无稳定公开下载接口，元宝路线依赖逆向接口，**随时可能变更**；TikHub V2 为商业按次计费接口（0.01 美元/次），**须显式授权后再调用**。

### 第 0 步：零登录读元信息（免费、无需浏览器）

直接 POST `channels.weixin.qq.com/finder-preview/api/feed/get_feed_info`（`shortUri`），1 秒拿到作者、标题、封面和图集 URL（不含视频流）：

```bash
python3 scripts/shipinhao-yuanbao.py meta "分享文本或链接" [--json]
```

### 路线 1（免费第 1 选）：元宝本人登录态 → 官方 preview 接口

2026-12 实测确认：**元宝 `get_parse_result` 已强制要求本人登录态**（匿名调用返回 `HTTP 401 code=20000`），公共 worker（`sph.litao.workers.dev`）亦已下线。登录后走两步固定接口直出未加密 MP4，有 1A / 1B 两种使用方式：

#### 方式 1A：浏览器页内 `$webApi` 桥接（推荐，免导出 Cookie；2026-12-29 实测全链通过）

用户在日常 Chrome 登录过一次 `yuanbao.tencent.com` 即可复用，Cookie 不落盘、请求头由页面 `window.$webApi.setContextualRequestHeaders` 动态签出：

```bash
# 1. 生成适配该链接的 $webApi JS（零网络）
JS=$(python3 scripts/shipinhao-yuanbao.py browser-js "分享文本或链接")

# 2. 用 chrome-use 在后台 tab 调元宝页内接口拿 playable_url（必须加 --wait-until domcontentloaded 避开页面长连接）
chrome-use --session sph open --wait-until domcontentloaded https://yuanbao.tencent.com/
PLAYABLE=$(printf '%s' "$JS" | chrome-use --session sph eval --stdin)
chrome-use --session sph done

# 3. 若返回 YUANBAO_LOGIN_REQUIRED，提示用户在 Chrome 扫码登录元宝后再试；
#    拿到 playable_url（含 token & eid）后直接传给脚本下载（自动跳过元宝 Step 1，走固定接口 Step 2 + SSRF 防护）：
python3 scripts/shipinhao-yuanbao.py "<playable_url>" [--out-dir <目录>]
```
（本会话若加载了 `huashu-chrome` MCP，也可在元宝页内执行同段 `browser-js` 拿到 `playable_url` 后交给第 3 步。）

#### 方式 1B：独立 CLI 凭证（适合无日常 Chrome / 无浏览器插件场景）

> **⚠️ 需要用户参与（AI 执行前须先告知）**：`login` 会弹浏览器等用户微信扫码登录元宝，凭证以 `0600` 原子存在 `~/.local/share/laohan-xiazai/yuanbao-cred.json`，不上传。

```bash
pip3 install playwright                                    # 仅首次 login 需要
python3 scripts/shipinhao-yuanbao.py login                 # 弹浏览器扫码一次
python3 scripts/shipinhao-yuanbao.py status                # 只验本地结构
python3 scripts/shipinhao-yuanbao.py resolve "分享文本或链接"  # 只取主机与公网解析，不下载
python3 scripts/shipinhao-yuanbao.py "分享文本或链接" [--out-dir <目录>]
```
- 兼容输入：`weixin.qq.com/sph/<id>`、`channels.weixin.qq.com/finder-preview/pages/sph?id=<id>` 以及带 `token/eid` 的 `finder-preview/pages/feed` 链接。
- 排障：`HTTP 401/403` 或业务码 `20000/1001/20036` = 元宝凭证过期（重跑 `login` 或切 1A）；解析 Step 2 合法返回 HTTP 201；图文/图集无视频流，改用 `meta --json` 取图片。

### 路线 2（付费第 2 选 / 兜底）：TikHub 微信视频号 V2 API（2026-12-29 实测下载+解密+ffmpeg 全片解码通过）

适用场景：元宝返回受限/拿不到视频流、无法扫码登录元宝，或需要批量拉取号主作品列表/合集/评论/直播回放。

> **⚠️ 计费提示**：`POST https://api.tikhub.io/api/v1/wechat_channels/v2/fetch_video_detail` 按次计费 **0.01 美元/次**，读取环境变量 `TIKHUB_API_KEY`（绝不打印或写进命令行）。须确认本次计费授权后再执行。

```bash
# 支持分享短链（weixin.qq.com/sph/...）、纯数字 object_id 或 export/ 开头的 export_id
python3 scripts/shipinhao-yuanbao.py tikhub "分享文本或链接" [--out-dir <目录>]
python3 scripts/shipinhao-yuanbao.py tikhub "分享文本或链接" --resolve   # 仅查地址与是否加密（同样会调一次 API）

# 若已有视频号加密 MP4 和对应 decode_key，可离线解密前 128KB：
python3 scripts/shipinhao-yuanbao.py decrypt <enc.mp4> <out.mp4> <decode_key>
```
- **内置加密处理**：TikHub 返回的视频号原生 CDN 流前 **128 KB（131,072 字节）**经 ISAAC64 加密且地址常为 `http://finder.video.qq.com/...`。脚本自动把官方媒体域升级为 `https://`，下载后在本地用纯 Python ISAAC64（与 `ltaoo/wx_channels_download` `decrypt.go` 字节级一致）解密并校验 MP4 `ftyp` 头，失败自动丢弃残片。
- **其他 V2 能力**（详见 `https://api.tikhub.io/openapi.json`）：`fetch_user_videos`、`fetch_channel_info`、`fetch_user_profile`、`fetch_collection_videos`、`fetch_video_comments`、`fetch_live_history`、`wechat_search/v2/fetch_search_videos`。注意：响应 `timeout` 须 ≥ 30 秒；64 位大整数 `id`/`object_id` 须按字符串处理；`decode_key` 与同次响应的视频 URL 一次性绑定。

### 脚本防御边界（36 项零网络隔离桩测试覆盖 `tests/test_shipinhao_url_guard.py`）

- **接口主机固定**：默认仅 `yuanbao.tencent.com` 与 `channels.weixin.qq.com`（显式 `tikhub` 子命令才放行 `api.tikhub.io`）；仅 https、普通 TLS 主机校验、公网单播解析、同次解析连接绑定、不跟重定向、不继承环境/系统代理。
- **媒体主机许可**：仅 https、443、DNS 主机名、全公网单播解析与连接绑定；CLI 默认放行官方视频号 CDN 后缀（`video.qq.com`、`tc.qq.com`、`wxs.qq.com`、`weixin.qq.com`、`qpic.cn`、`gtimg.com`），仅这些官方域允许把原生 `http://` 升级为 `https://`。其余主机必须 `--allow-host`（或 `SHIPINHAO_MEDIA_HOSTS`）显式许可，否则以退出码 3 拒绝；传 `--strict-host` 可关闭默认后缀表。

### 明确不采纳 / 已失效的路线（2026-12-29 实证，勿重复踩坑）

- **❌ 原 B' 匿名免扫码变体**：已失效，未登录调元宝 `get_parse_result` 返回 `HTTP 401 code=20000`。
- **❌ 第三方免费公开解析站**（如 `api.bugpk.com`、`api.aiys.net`）：实测 BugPk 返回 503；未知黑盒站点不稳定且存在隐私/篡改风险，不纳入路由。
- **❌ finder-preview 页面直接等视频流 / yt-dlp / Jina**：网页端不播放视频（仅弹扫码浮层），均无效。
- **⚠️ 本地 MITM 代理工具（手工备选，skill 不代装证书/改代理）**：原 `scripts/wx-video-download.sh` 已于 2026-12-08 移出（Git 历史 `b5d3bcc` 及之前可回看）。2026-12 微信 4.2.x 灰度启用 **LiteApp** 后，代理注入类工具频繁失效：`ltaoo/wx_channels_download`（最新 `v261123`）在 4.2.1.57 仍有无按钮 open issue（#639/#643/#648）；`nobiyou/wx_channel`（`v5.7.26`）切回 Web 模式但仅支持 Windows；`putyy/res-downloader` 4.0-beta.8 甚至有触发微信强制登出并封禁扫码 1 周的案例（issue #430）。仅当以上自动路线均不可用时，由用户自行决定在微信客户端内手动保存或使用第三方工具。

---

## 其他内容平台（opencli 已覆盖，按需用）

| 平台 | 命令 | 能力要点 |
|------|------|---------|
| **即刻（jike）** | `opencli jike feed/post/search/topic/user` | `[read]` post 含评论；`[write]` comment（发评论）/create（发动态）/like/repost |
| **知识星球（zsxq）** | `opencli zsxq dynamics/groups/topics/topic/search` | topic 含评论；需登录 |
| **雪球（xueqiu）** | `opencli xueqiu comments <symbol>` 等 | `[read]` 股票讨论评论 + 行情/K线/自选股/持仓 |
| **豆瓣（douban）** | `opencli douban search/subject/movie-hot/top250/marks/reviews` | 电影/图书/音乐，个人标记导出 |
| **小宇宙（xiaoyuzhou）** | `opencli xiaoyuzhou episode/podcast/transcript/download` | 播客音频下载+转录 |
| **Pixiv** | `opencli pixiv search/ranking/illusts/detail/download` | 插画搜索/下载，需登录 |
| **微信读书（weread）** | `opencli weread book/ai-outline/book-search` | 书籍详情+AI大纲+书内搜索 |
| **Substack** | `opencli substack feed/publication/search` | Newsletter 文章 |
| **Medium** | `opencli medium feed/search/tag/user` | 文章搜索/Feed |
| **什么值得买（smzdm）** | `opencli smzdm search <query>` | 好价搜索 |

> 完整 175 平台清单：`opencli list`。新平台高频加入，命令失败时 `opencli <platform> --help` 查最新。

---

## opencli vs MediaCrawler 能力对照

MediaCrawler（55k star，NON-COMMERCIAL LEARNING LICENSE，**禁止商业用途**）核心能力：多平台关键词搜索、指定帖子爬取、**二级评论爬取**、创作者主页抓取、登录态缓存、IP代理池、评论词云。**只抓不写，无发评论/发布能力。**

| 能力 | MediaCrawler | opencli | 判断 |
|------|-------------|---------|------|
| 评论 read（含楼中楼） | 7平台（xhs/抖音/B站/快手/微博/贴吧/知乎） | 8平台（**多了** jike/zsxq/xueqiu，**少了快手**） | opencli 基本超集 |
| 评论 write（发评论/回复） | ❌ 无 | 3平台（bilibili/zhihu/jike） | opencli 独有 |
| 发布/关注/点赞 | ❌ 无 | 全平台普遍支持 | opencli 独有 |
| 创作者数据 | ✅ | ✅（xhs creator-*/douyin stats） | 平 |
| IP代理池/断点续爬 | ✅ | ❌ | MediaCrawler 独有（批量场景） |
| 快手 | ✅ | ❌ | 下载已补（KS-Downloader 路由，见 SKILL.md）；**评论采集仍是唯一真缺口** |
| License | 禁商业 | MIT 类 | opencli 无限制 |

**结论**：MediaCrawler 评论采集能力 opencli 已覆盖且更强（多 write）。
- ✅ 不装 MediaCrawler（license 禁商业 + 只抓不写 + opencli 更强）
- ⚠️ 快手**评论**仍是唯一真缺口（opencli 无；下载已有 KS-Downloader 路由，2026-10-22 补）
- 批量评论/批量主页采集属"爬虫框架"范畴，laohan-xiazai 定位是按需获取，不在此 skill 内做（见 SKILL.md「不适用场景」）
