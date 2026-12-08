# opencli 全平台能力总览（Xiaohongshu / B站 / 知乎 / 微博 / 贴吧 / 头条 / 微信 / 视频号等）

> 2026-07-08 实测 `opencli list`（175 个适配器，版本 1.8.6）。本文件只收录与内容/社交/资讯相关的平台，剔除 12306/booking/binance 等非内容站。
> ⚠️ opencli 不止"下载/搜索"，大量平台带 `[write]` 能力（发评论/关注/点赞/发布/回复）。MediaCrawler 只抓不写，opencli 在评论能力上是它超集（详见文末对照）。
> 升级方法（nvm node 22 绝对路径，不用 brew node）：`$NVM_BIN/npm install -g @jackwener/opencli@latest`。本地已是 1.8.6 = npm 最新时无需升级。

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

**下载别人视频**——自动路线只有一条：元宝路线（方案 B）。原 MITM 代理方案 A 及其一键脚本 `scripts/wx-video-download.sh` 已于 2026-12-08 从本 skill 移出，原因与替代的手工流程见本节末。

> **⚠️ 用前时效检查**：视频号没有稳定公开接口，本方法依赖逆向微信/元宝的行为，**随时可能失效**。失效时如实报告卡在哪一步，不自行加装证书/代理类工具，也不把网上未验证的方法纳入路线。

### 方案 B：元宝路线（唯一自动路线；外部用户主路径）

skill 自包含脚本 `scripts/shipinhao-yuanbao.py`，走元宝→视频号两个固定 https 接口，**不装根证书、不改系统代理**。2026-10-21 实测验收通过；2026-12-08 只实测了本机 help、纯解析入口与隔离桩（`tests/test_shipinhao_url_guard.py`），未联网复测接口。

> **⚠️ 需要用户参与（AI 执行前必须先告知用户）**：`login` 需要**用户用微信扫码登录腾讯元宝账号**——会弹出浏览器窗口等用户扫码，这是人工动作，AI 无法代替。凭证（cookie）只保存在用户本机（`0600` 权限），不上传。首次登录一次，之后免登；凭证过期（401/403）时才需重新扫码。

**首次配置**：
```bash
# 依赖：python3 + playwright（下载与解析只用标准库）
pip3 install playwright                       # 已装则跳过
python3 scripts/shipinhao-yuanbao.py login    # 弹出浏览器→用户微信扫码登录元宝，一次性
python3 scripts/shipinhao-yuanbao.py status   # 只验本地凭证结构，不向服务器验证
```
- 有真 Chrome 时脚本自动复用（免下 chromium）；无 Chrome 需 `playwright install chromium`
- 凭证存 `~/.local/share/laohan-xiazai/yuanbao-cred.json`（0600），后续免登

**取地址与下载**：
```bash
python3 scripts/shipinhao-yuanbao.py resolve "分享文本或链接"                 # 只取地址并检查，不下载、不写文件
python3 scripts/shipinhao-yuanbao.py "分享文本或链接" --allow-host <视频主机>  # 下载，文件落 ~/Downloads
python3 scripts/shipinhao-yuanbao.py check-url "<url>" [--resolve]          # 纯解析检查；加 --resolve 只做解析
```
`resolve` 是无副作用入口：只调两个固定接口，打印视频主机与其公网解析结果，供用户确认后再下载。

**脚本的防御边界**（隔离桩测试覆盖，测试不发任何网络请求）：
- **接口主机固定**为 `yuanbao.tencent.com` 与 `channels.weixin.qq.com`：仅 https、普通 TLS 主机校验、不跟重定向、不继承环境/系统代理；其余主机不发请求。
- **站点返回的视频地址**：仅 https、443 端口、DNS 主机名（不接受 IP 字面量、带用户名密码的地址），且全部解析结果都是公网地址才可能下载——回环/私网/链路本地/ULA/CGNAT 等任一出现即拒绝，解析失败即拒绝。
- **视频主机要显式许可**：没有可核的稳定视频媒体主机清单（2026-12-08 查公开资料未核出），脚本不默认信任任何返回主机。未加 `--allow-host <主机>`（或环境变量 `SHIPINHAO_MEDIA_HOSTS`，逗号分隔）时只报告地址并以退出码 3 结束，不下载。
- **连接绑定**：实际连接只用同一次解析验证过的地址，不按主机名二次解析；TLS 的 SNI 与证书校验仍用原主机名。重定向不跟，只报状态码，不回显目标地址（可能带签名参数）。
- 真实限制：固定接口与真实媒体主机的 TLS、并发网络在 2026-12-08 均未联网复测，地址绑定只有隔离桩证据（`tests/test_shipinhao_url_guard.py`）；脚本只用于经上述固定接口取回的地址，不要拿它下载来路不明的链接。

**排障**：401/403 = 凭证过期，重跑 `login`；"未返回 playable_url" = 视频被删/限流或接口变更；解析第二步合法返回 201 非 200，别误判接口挂；"主机不在本次许可内" = 正常防护，确认主机可信后加 `--allow-host` 重跑。环境变量 `SHIPINHAO_CRED` 可自定义凭证路径。

**B' 匿名变体（2026-10-27 实测全链拉通，免扫码）**：元宝 `get_parse_result` **不要求登录态，匿名会话 Cookie 即可**（Chrome 未登录元宝的页面内 fetch 实测 200）。本机有 huashu-chrome MCP 时的零人工路径：① 开 tab 到 `yuanbao.tencent.com`（未登录即可）→ ② 页面内 `fetch` POST `https://yuanbao.tencent.com/api/weixin/get_parse_result`，body `{"type":"video_channel_url","url":"<sph链接>","scene":1}` → ③ 取返回 `data.playable_url` 的 `token`/`eid` 参数 → ④ POST `https://channels.weixin.qq.com/finder-preview/api/feed/get_feed_info`（body `{"baseReq":{"generalToken":<token>},"exportId":<eid>}`，无需 Cookie；用 curl 时不加 `-L`）→ ⑤ `h264VideoInfo.videoUrl` 直链。**纯 curl 裸调不行**：元宝 Cookie 由页面 JS 运行时写入（GET 首页不 set），必须真实浏览器页面承载。无凭证且 Jeffrey 不在（不能扫码）时走此路。第 ⑤ 步的直链主机同样没有可核清单：先 `python3 scripts/shipinhao-yuanbao.py check-url "<直链>" --resolve` 看主机与解析结果，用户确认可信后再下载；无法确认就停在这里。

**huashu-chrome 浏览器辅助（仅本机装了该 MCP 时；2026-10-22 实测定界，2026-10-27 部分修订）**：
- ✅ **能做**：免登录读元信息——真 Chrome 打开 sph 分享链接（如 `https://weixin.qq.com/sph/xxx`），跳转 finder-preview 页可读标题/文案/作者/日期/点赞评论数，适合下载前核验内容
- ✅ **能做（2026-10-27 修订）**：元宝页面内 fetch 走上方 B' 匿名变体全链取视频直链（旧"不能下载"结论仅限"直接在 finder-preview 页面等视频流"这条路）
- ❌ **不能做**：在 finder-preview 页面直接抓视频流——网页端不播放视频号视频（只出"扫码前往微信观看"浮层，network 无 mp4/m3u8 请求），**别把这条路当下载方案再试**
- 视频号助手网页版（channels.weixin.qq.com/platform）是创作者后台，需扫码登录且只能管理自己的内容，与下载别人视频无关
- yt-dlp / Jina / Scrapling 全部无法获取视频号内容

### 手工流程（脚本不可用或视频主机无法确认时）

- 由用户在微信客户端内打开该视频，用客户端自身的保存能力取文件；要不要用第三方抓取工具由用户自己决定。
- 安装根证书、修改系统代理属于用户本机的系统变更：skill 不代做、不代装、不改代理，也不把这类操作写成"一键脚本"。
- AI 在这条路线里只做两件事：用上方 huashu-chrome 辅助读元信息，以及如实报告自动路线卡在哪一步。

### 已移出的旧路线（仅历史资料）

原「方案 A：wx_video_download MITM 代理」及其 `scripts/wx-video-download.sh`（自动拉取上游二进制、把 SunnyNet 证书装进系统信任、改系统代理并启动代理）已从本 skill 的路由与活路径移出，原件由 Git 历史恢复（提交 b5d3bcc 及之前）。`installer/` 下的独立安装包是单独发布的产品，不由本 skill 路由。维护者本机若残留该证书标签或系统代理设置，留给 Jeffrey 自行处置：skill 不检测、不移除、不改代理。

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
