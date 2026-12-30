# 更新日志

所有重要变更都会记录在此文件中。

## [2026-12-30] - 公开仓大瘦身与核心技能全面重构修复（23 → 9）

- **隐私与公私分离止血**：
  - 彻底移除公开仓中含个人自拍 base64/EXIF 的 `laohan-fengmianqiuzhi`、含飞书 AppId/群 ID 与 OSS bucket 的 `laohan-laowai`（已修复断链/`$19`/浏览器引用并迁入私有 `laohan-laowai` 项目仓 `.claude/skills/`）、含个人追踪博主 ID 的 `laohan-xuanti` 与私人电脑静态清单 `laohan-gengxin`。
  - 精简清理 15 个过时、坏损、被取代或强耦合旧 `laohanvideo` V5 管线的技能（`bianpai` / `daoyan` / `duopingtai` / `fengmianqiuzhi` / `fengmianzhuzige` / `fenjingtishici` / `gengxin` / `jiaozhun` / `laowai` / `luping` / `motion` / `notebooklm` / `shencha` / `xuanti` / `yunying`）；清理前快照已备份至本地 archive bundle 与本地 tag。
- **收编入仓**：
  - **laohan-leader** — 正式收入本仓纳入 Git 管理（一句话想法拆解为 `/goal` 可执行目标任务书）。
- **核心技能修复与重构**：
  - **laohan-weigui** v2.0.0 — 重构 `scan.mjs` 支持任意单文件直扫与 `--help`/`--json`/`--out`，修复正则模式表被跳过（含 Markdown 表格内正则 `|` 解析）、补全繁简与 0–3 字符插字拦截（堵住 `加。微。信` 绕过且不跨长距离误拼）、清理 `keywords.md` 占位符死词与 AIGC 归属、续期 `ruleset.json` 至 2027-06-30，新增 5 项离线单测全绿。
  - **laohan-pingfen** v2.0.0 — 彻底脱敏去除私有账号硬编码，支持 `--rubric <json>` 外置维度权重，修复缺失可选指标（如省略 `bounce_2s`）静默按 0 算导致虚高实际分、`calibrate` 漏时间戳与未复算防篡改总分、`backtest --exploratory` 跳重名检查等问题，吸收发布前独立盲评与「吸引错了谁」受众错位归因法，新增 4 项单测全绿。
  - **laohan-sucai** v2.0.0 — 升正式版、剥离 V5 私有壳，新增 `--query` 命令行直搜、`--orientation portrait|landscape|all` 竖屏支持、`--per-provider` 参数校验与非 `.mp4` 原后缀保留，回归测试扩至 47/47 全绿。
  - **laohan-sousuo** v2.0.0 — 去除失效 `anysearch` CLI 抄写与跨仓断链，消除与 `chrome-use` 抢权冲突，吸收原 `laohan-shencha` 技术文档外部声明批量核验与反证搜索 checklist。
  - **laohan-douyinsousuo** v3.4.0 — 清理退役 `laohan-fabu` 与硬编码路径，对齐 `chrome-use` 降级，`sleep` 改为跨平台 Node `Atomics.wait`（5/5 单测全绿）。
  - **laohan-chuangzuo** v4.0.0 — 从 56KB/251KB 巨无霸瘦身为干净的口播创作核心（保留并净化 `references/dual-engine-gemini.md` 对齐 `chrome-use` 兼容 `laohanaivideo`，统一抖音/小红书 ≤20 字标题并整合五平台发布规范，移除单装必崩的跨目录脚本与矛盾条款）。
  - **laohan-yinse** v2.0.0 — 补版本号并剥离私服/个人资产硬编码，保留通用录音稿、CosyVoice3 微调、A/B 盲听与长段丢句排坑精华。
- **清理与收口补充**：
  - **laohan-xiazai** — 移除 `SKILL.md` 中对已退役 `laohan-yunying` 的 1 处残留引用（其余逻辑与脚本不变）。
  - **installer/** — 移除工作树中 3 个 63 MB 过时预编译二进制（`wx_video_download` / `wx_video_download.exe` / `视频号下载_Setup.exe`），保留全部打包脚本与配置，补充 `installer/README.md` 与 `.gitignore` 规则，成品统一走 GitHub Releases。
- **同步刷新** `README.md`、`README.en.md` 与 `docs/PROJECT_RULES.md`。

## [2026-12-29] - 视频号下载全链修复与 TikHub V2 兜底、xiazai 路由对齐

- **laohan-xiazai** v1.9.0 —
  - 视频号：`scripts/shipinhao-yuanbao.py` 新增零登录 `meta` 公开元信息直调、`browser-js`（`chrome-use` 页内 `$webApi` 桥接，免导出 Cookie）、`finder-preview` 链接规范化、元宝基线请求头自动补全与业务码（`20000/1001/20036`）过期判别、官方视频号 CDN 默认后缀放行与 `http→https` 升级；新增显式 `tikhub` 付费兜底（TikHub 微信视频号 V2，0.01 美元/次）与内置纯 Python ISAAC64 前 128KB 解密（含独立 `decrypt` 子命令，`tests/test_shipinhao_url_guard.py` 扩至 36 项并实测全链下载+ffmpeg 解码通过）。移除已失效的元宝匿名免登变体描述，补记微信 4.2.x LiteApp 灰度与 `res-downloader` 风控事实。
  - 其他平台与路由：TikTok 单条首选由被 Cloudflare 403 拦截的 `tikwm` 切回 `yt-dlp`；浏览器层补入 `chrome-use`（兼容 `huashu-chrome`），清理 `laohan-fabu`、`douyin.md`（补 `detail`/`comments`/`mix`）及 `browser-fallback.md`（Scrapling 排序）的残留矛盾；同步更新 `docs/weixin-video-packaging.md` 上游版本表至 `v261123`。

## [2026-12-05] - 下载地址先验再抓

- **laohan-xiazai** — 入口「关键注意事项」补一条：外部站点或接口返回的下载地址先验协议与目标再抓，非 `http(s)` 协议或指向回环/内网的地址不访问、原样报告，用户自己给的地址不受此限。起因是实测某渠道页的安卓下载接口返回 `gopher://127.1:3000` 伪造请求而非安装包，用 curl 照抓会向本机回环发出该请求。版本号未变，入口 5,370→5,548 字符。

## [2026-11-29] - 下载技能入口减负，联网入口统一

- **laohan-xiazai** v1.7.0 — `SKILL.md` 由 16,003 字符降到 5,370 字符。入口保留理念、不适用场景、前置检查、下载路由与关键注意事项；外部环境自举、读文与搜索、品类降级与通用兜底、人机验证、评论采集、转文字与音视频工具按需移到 `references/` 下 6 个文件，原文逐行保留。读文路线改为 web_reader（公开正文）→ huashu-chrome（JS、登录、交互）→ web-access（离线兜底、视频帧采样与本地书签检索）；Scrapling 层保留给外部机器，维护者本机已停用。
- **laohan-laowai** — 服务器协作与 kb78769 全链两节带日期判例原样移到 `references/server-collab-cases.md` 与 `references/ep01-02-case-log.md`，入口 25,214 降到 15,514 字符；Gemini 文案渠道的浏览器只留 huashu-chrome。
- **laohan-yinse** — 判例里的价格写法去掉 `$` 前缀；服务器上核验进程组的 awk 命令把列号改为 `-v col=3` 传入。两处都是「美元符号加数字」的写法，带参数调用本技能时会被宿主替换成位置参数：前者显示成乱码，后者让过滤恒为空或报语法错。
- **laohan-pingfen** — 补明实验读数登记在数据快照，复盘台账链接指向快照，预评文件保持原样（原在途分支 `task/ep11-48h-closeout-20261126` 并入）。

## [2026-10-12] - laohan-skillcreator 公开仓下架

- **laohan-skillcreator 下架**：真源已迁私有治理仓（`~/.agents/skills`，commit 5c56037 为最新版），公开仓移除副本以消除双版本漂移。本机各引擎桥接均指向治理仓，使用不受影响；README 安装命令与清单同步移除（全装计数修正为实际 22）。

## [2026-10-08] - 封面单方案三尺寸

- **laohan-fengmianqiuzhi** v1.20.0 — 默认秋芝03KV，由执行者选择1个语义最匹配场景，只生成3:4、4:3、16:9三张独立构图成品；移除排序候选和额外9:16母版。
- **laohan-bianpai** v1.24.0 — ⑥机械合同接入单方案三尺寸，旧期三候选产物继续只读兼容。

## [2026-08-27] - 抖音搜索补充 dy-cli

- **laohan-xiazai** v1.3.1 — 关键词搜索新增第2选 dy-cli（GitHub Youhai020616/douyin，`pip install dy-cli` + 扫码登录，`--sort/--time` 过滤，statistics 字段全；老韩AI 生产实战验证），记录 Linux 容器指纹坑与版本状态（PyPI 0.2.2 最新，2026-08-02 仍在修）；opencli 保持零安装第1选（仅 likes 真实）。

## [2026-08-26] - 抖音单视频下载方法更替

- **laohan-xiazai** v1.3.0 — 抖音 2026-08 反爬升级：iesdouyin SSR（`_ROUTER_DATA` + `playwm→play`）与 douyin_tiktok_scraper 均失效，旧方法标记失效并附原因；新方法为短链解析（curl 重定向仍有效）+ Playwright 抓 aweme/detail 响应；补全死路清单与源头项目（Evil0ctal/Douyin_TikTok_Download_API、Johnserf-Seed/f2）调研，f2 记为轻量备选（需 Cookie，未实测）。

## [2026-08-26] - 口播、导演与观众资源分层

- **laohan-chuangzuo** v3.3.0 — 阶段②只输出纯口播正文与抽象`visual_anchors`，禁止在`01-口播稿.md`插入B-Roll、字幕或Remotion导演提示；正文承诺给观众的模板、清单、提示词或命令必须独立生成完整填写版资源，绑定SHA及四平台交付方式。validator新增导演提示、资源占位符和交付缺失负例。

## [2026-08-12] - 选题与口播轻量加强

- **laohan-redian** v2.4.0 — 选题候选新增 Jeffrey `creator_fit`、独特判断与第七维评分，缺个人成立理由的候选不得入选。
- **laohan-chuangzuo** v1.9.0 — 默认签名开场允许有理由的题目专属例外；原创增量不再硬凑两项，并新增绑定内容单位的轻量可视化锚点。
- **laohan-bianpai** v1.19.0 — 对上述选题与口播合同增加机械校验，不新增业务阶段。

## [Unreleased] - 2026-07-17

### 变更

- **laohan-bianpai** v1.18.1 — 增加旧V5待验收candidate升级V5.1时的SHA冻结兼容路由，并把已有candidate明确停在`JEFFREY_REVIEW`；v1.18.0同时加入`USER_PROVIDED_FINAL_SCRIPT_AND_RAW`输入替代态、D1/D2机械路由和制作前门禁。
- **laohan-daoyan** v2.1.0 — 把导演预制分为初稿与一次最终复审，两阶段只更新同一个`director-state.md`；终审执行密度审查、高级表达挑战和统一收敛。
- **laohan-daoyan** v2.0.0 — 从默认禁用的METHOD_LAB旧导演改为V5新期导演预制入口；只执行UNDERSTAND→DIVERGE→CONVERGE并写`director-state.md`，旧AST/双renderer合同移入显式legacy参考。
- **laohan-douyinsousuo** v3.0.0 — 删除 DrissionPage、cookie 注入、独立 Chrome profile 与项目脚本，改为只编排已安装的 OpenCLI；失败链固定为 adapter → trace/autofix → OpenCLI Browser Bridge。
- **laohan-xiazai** — 抖音关键词搜索移除 DrissionPage/Playwright 降级，统一回到 OpenCLI 成熟能力。

## [1.4.0] - 2026-06-14

### 新增

- **laohan-donghua** v9.0.0 — 口播稿 + 真人视频 → B-roll overlay 成片（Hyperframes，index.html + 一次 render 出片），技法库扩展至 10 种 + 3 个完整场景示例，face-wrapper 统一为 SIDE 策略

### 变更

- README badge 更新为 15 个 skill（内容创作板块补 donghua，8→9）

## [1.3.0] - 2026-05-28

### 新增

- **laohan-chuangzuo** 风格选择 — Step -1 强制选择写作风格（通用/教程型），风格文件自包含，`references/styles/` 目录自动发现

### 变更

- README badge 更新为 14 个 skill
- laohan-xiazai 搜索优先级更新（anysearch 首选）

## [1.2.0] - 2026-05-23

### 新增

- **laohan-douyinsousuo** — 抖音关键词搜索，采集视频数据按点赞排行
- **laohan-luping** — 录屏自动化（原 laohan-lupingcli），口播稿转录屏脚本（CLI+浏览器混合），ffmpeg 录物理屏幕 + tmux CLI 操作 + Playwright 浏览器操作 + 临时文件自动清理，输出 1080p MP4

### 变更

- README 中英文版更新为 14 个 skill 完整说明

## [1.1.0] - 2026-05-23

### 新增

- **laohan-weigui** — 抖音文案违规检测，7类扫描（引流/极限词/医疗/金融/低质/敏感/平台限制），结构化报告+替换建议

### 变更

- 合并 aihotjingxuan + hotdouyinai → **laohan-redian**（三路并行统一抓取）
- 合并 yuanchuang + luping + urlgaixie → **laohan-chuangzuo**（统一创作引擎）
- 新增 **laohan-skillcreator** 元技能（融合 Anthropic + Matt Pocock + 9arm 最佳实践）
- README 中英文版更新为 12 个 skill 完整说明

## [1.0.0] - 2026-05-21

### 首次发布

13 个 Claude Code / OpenClaw 技能，涵盖内容获取、创作、质量校准三大类别。

#### 内容获取（5个）
- **laohan-xiazai** — 从互联网获取内容一站式，覆盖 7+ 平台自动降级
- **laohan-aihotjingxuan** — AIHOT 精选页当日 AI 高价值内容抓取
- **laohan-hotdouyinai** — 抖音热榜 AI 内容筛选（6000+ 关键词）
- **laohan-urlgaixie** — 手动 URL 改写队列
- **laohan-shencha** — 技术文档深度联网审查

#### 内容创作（5个）
- **laohan-yuanchuang** — 热点转译原创选题
- **laohan-luping** — 录屏转口播稿完整流水线
- **laohan-notebooklm** — 口播稿一键生成幻灯片图片
- **laohan-fengmianqiuzhi** — Gemini 封面提示词生成（秋芝2046风格）
- **laohan-fenjingtishici** — 分镜图片提示词（FLUX/SDXL/Gemini）

#### 质量与工具（3个）
- **laohan-cheat** — 内容校准统一路由（6维评分+预测+复盘）
- **laohan-gengxin** — 工具版本检查与更新
- **laohan-jiaocheng** — 教程路由器（5个配置教程）

#### 文档
- README.md（中文）+ README.en.md（英文）
- 5 篇实战教程（docs/）
- MIT License

---

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/)。

## 2026-09-19
- `laohan-redian` 更名 `laohan-xuanti`（Jeffrey指令：skill名与"选题五步法"语义对齐；历史条目中的旧名保留原样）。功能引用（bianpai路由/douyinsousuo/chuangzuo/README）已同步。
- `laohan-chuangzuo` 与项目文档同步：`老韩写稿六步法` 更名 `老韩创作六步法`（三大方法论统一命名：选题五步法/创作六步法/动画五步法）。

## 2026-09-30

- **`laohan-cheat` → `laohan-jiaozhun`**：命名规范统一（laohan-前缀+通俗拼音）；上游 cheat-on-content 体系名保留在 description 与正文，功能与触发词不变。
- **`duopingtai` → `laohan-duopingtai`**：补 laohan- 前缀（命名规范）；徽章 21→22（此前漏计）。
