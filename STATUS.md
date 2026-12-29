# STATUS — 工程任务接续

## 当前任务

### GENGXIN-PLUGIN-LIST-20261222 — 已完成

owner/writer=claude/glm-5.4 窗口 `eab9c006-…`；main。授权来源 Jeffrey 2026-12-22「能升级的都升级…就都处理了吧」及「不要让我拍板，把所有问题都处理干净了」；低风险定点改动，主会话自审。本批只改 `laohan-gengxin/references/tools.json` 的插件条目：删除已卸载的 ECC、planning-with-files 与 `web-access@web-access` 三条失效项；claude-hud、glm-plan-usage 改为可执行的最新版查询（读市场远端清单）并把 `update_cmd` 收窄到各自市场；新增 claude-mem、codex、rust-analyzer-lsp 三条并补全备注（claude-mem 条目写明本机 schema 闸门与不可逆迁移事实）。不新增文件、不改脚本。验证：`check.sh` 内嵌脚本对插件 5 条实跑，claude-hud/glm-plan-usage/codex/rust-analyzer-lsp 判 latest、claude-mem 判 outdated，另加一条未安装反例判 not-found。

### TBDUB-CACHE-CAPACITY-20261107 — 声音入口说明同步中

owner/writer=当前Codex root；main，起点876ed0c40600d6d4e1fdea9580e19ac48d9cee07。本批仅laohan-yinse第7步及旧CLI例补齐当前kb78769正数容量预算和`--`分隔，不生成/训练/删除资产，不改接受或费用边界。真实launcher/synth的21项CPU正负例与模型/参考完整SHA已核。最终GLM完整材料覆盖本文件，1439.674s有效REVISE唯一HIGH在独立video缓存root；本技能文档无finding，已按不变CLI/声音源码独立裁决DOC_SCOPE_CLOSED，不以产品待修项阻塞Motion技能源集成。文档候选2cb0b1acf049a2573dbb97730886aa05e8fc67be；公共runtime仍PRODUCTION PENDING、由产品同任务继续，未冒声音新WAV/生产已验。视频官方锁检查614项changed0，无本文件锁条目，不抢Motion唯一锁writer。证据统一在laohanagent `docs/handoff/TBDUB_CAPACITY_IMPLEMENTATION_20261107/`及本仓DOC_SCOPE_RECEIPT；本段仅文档source闭环。

### LAOWAI-SEMANTIC-CAPTION-20261105（断句与交付方法修复完成，2026-11-06）

owner/writer=本轮Codex root；main（本仓明确direct）。完整意群/独立语义原调用绑定、字形/缺字与真实三出口、封面原脚本复用、老韩AI通知bot身份、EP05耗时根因及前置复用已固化；weigui补不支持--help的真实用法。实际43cue/媒体/五件飞书回下载、41项主回归+4项锁测试、两角色对抗、官方DS首审修复及GLM满配增量通过，证据与限制见[本轮回执](docs/handoff/LAOWAI_SEMANTIC_CAPTION_20261105.md)。源码本轮精确提交push；不冒平台发布/用户接受或下一集耗时提升已实测。

### LAOWAI-BATCH-DELEGATION-20261030 — 五条连续制作经验小修（已完成，成片继续）

owner/writer=root；main，源实现00de029/a6715a9。持续配音委派、短片原生576、实际墨迹/新glyph目录/短帧差、四处显式25fps CFR/CRF0与实际解码时钟检查已补，未放宽成片/发布接受。EP04真实13准备视频及9core+2whole860帧/全PTS/像素和54帧压缩反例已核。GLM-5.3 max/128000/1800完整静态APPROVE方法/代码/06/07稿（187.396s），首个275.065s只开场白未冒通过；2LOW按外部逐集门/格式范围处置，未重复长审。有效回执/逐项裁决见 docs/handoff/LAOWAI_BATCH_LESSONS_20261030.md；成长仓5片制作、未听/未接受/未发布由其同批STATUS继续记。技能源commit/push在本批完成，未变保护/代码不另返工。 后续新增AAC尾长/编码后峰值及内部PTS缺口判例已同批补入；从原PCM仅重混、实际逐帧音频PTS/有效尾包/新响度、video payload和时钟关联检查通过。GLM满配两次窄增量完整APPROVE，移交探针已补，原失败与误读逐项裁决保留。

### LAOWAI-QUALITY-CENTER-LESSONS-20261030 — 规则与模板修订完成

owner/writer=root；main，基线0c4bb94，实现候选87744c72。已固化最高保真母版/兼容衍生、四轨全画面中轴、提速七项准备；原CRF20/fast与x320样例替换。真实6秒150帧CRF0母版像素/PTS相等、音画0起、兼容音频copy，六字形偏差≤0.5px及七项定点情境通过；FFV1/AAC容器时钟+43ms失败原样留证。GLM-5.3 max/128000/1800实际336.2秒VALIDATED/end_turn，17项逻辑对抗/一致性核验PASS，唯一LOW“116MB固定值”按其原建议补为历史实测；不重审未变编码/模板。agents/claude同源，当前Codex实际发现agents入口；无相关runtime lock，不冒所有宿主自动触发/手机播放或全链无损。EP02视频/ASS/WAV未变，无新GPU/外发。业务13条库存就绪0、蓝衣待筛0–1；回执见docs/handoff/LAOWAI_QUALITY_CENTER_LESSONS_20261030.md，提交/push终态由成长项目同任务closeout实证。

### EP02-FONT-GEMINI-20261030 — 已完成

owner/writer=root；main；字号候选fecb6c9、原生客户端候选deb004d。本轮固定成长系列720画布中文52/标题72（英文29/34）、意群预拆/证据SHA绑定；双引擎Gemini完整新回复判据、本地客户端4 Argon高的实际发送/取回/清暂存流程。54cue实际全字形/18px间距/叠字2382px、4生成拒绝/错SHA及6前置拒绝路径已核；最终ASS/媒体未因guard新增而重烧，声模/口型无重复。GLM-5.3 max/128000/1800完整346.609秒及增量123.219秒VALIDATED/end_turn/APPROVE；首轮错误字体前提已实证裁决，F1–F7修复或留范围，末轮低风险不触Enter/Send澄清按其原意见补入。Gemini4本地完整三平台稿已融合/违规，业务桌面/飞书原件与回下载SHA已核，不代签平台发布/用户听感接受。源码与完整回执见docs/handoff/EP02_FONT_GEMINI_20261030.md；提交push终态在成长项目同名handoff/source-closeout.json。

### C03-COVER-GEOMETRY-RECOVERY-20261029 — 技能定点修复已交付

owner/writer=C03制作窗口Codex/root；main，基线8890cc21c961d19079f4fbafecb6e7706e5abec5，接手工作树干净。fengmianqiuzhi1.21.2补每尺寸最多一次几何恢复/一次本人照片质感恢复（两项总计≤2），原整图重采预算不清零；真实provider/输入输出SHA与UNREPORTED边界。免费DeepSeek三轮独立对抗复核skillAPPROVE，原S5图像仍BLOCKED（照片脸不达标），未以方法通过冒图通过或追加第三恢复分支。C03代理另选实质不同真人摄影×利润账本方向，三图已独立APPROVE_FOR_COVER_USE；边距错坐标经AE0像素尺反证被独立撤回，旧图/原REVISE保留。视频registry1.21.2与三物理尺寸/七用途已同步；未冒所有宿主可编辑、Jeffrey逐图接受或实际已发布。证据=视频C03工程qa/cover-*与publish/05-封面/cover-manifest-photo-ledger.json。本次接续核实：上述技能已由8c3bab3正常提交push；媒体制作/双平台发布由视频C03卡登记，不扩张技能默认发布权限。

### C03-MOTION-EXECUTION-RECOVERY-20261029 — Motion实证方法修复已交付

owner/writer=同一C03 Codex/root，main同基线；只改laohan-motion1.1.4与full-chain。实证修正：长JSON截断需本期真实Node临时PATH包装+preload（helper环境白名单不传NODE_OPTIONS）；发布段回指本期授权/项目发布真源；MK按公开render positional prepared-project，不强加poster-kit两参数，输出遵守instance内限制。视频共同guard仍核当前plan review摘要↔origin与两文件字节，原source/direct/plan/preview/异模型门保持，poster-kit硬门保持。GLM5.3 max/128000/1800两批方法/执行器与一批完整guard对抗审查均真实有效APPROVE（CLI HTTP UNVERIFIED_CLI）；29项回归、原失败/恢复与真实当前原包样段render回执在视频C03 qa/resume-20261029。9样段builder7项原REVISE已修、实测负例/恢复与9份旧r2脚本SHA不变已核；不把静态审批冒成片审美。本次接续核实：上述技能已由8c3bab3正常提交push；两平台/全片QA以视频C03最新记录为准，不创建新episode、不改客户端默认或扩大费用。

### VOICE-REUSE-PROTECTION-20261029 — 已完成规则修正与归档保护

owner/writer=本会话 Codex root；独立 worktree `/Users/hanzhmacbookair/Documents/.worktrees/laohan-skills-voice-reuse-20261029`，任务分支 `task/voice-reuse-protection-20261029`，基线 `9a163aaf8cc01fe6c41eb84c31022121c6255e83`。仅修 laohan-laowai/yinse 的先复用后首建分流、长期资产与临时产物清理边界，并核成长项目当前权重/参考备份；不训练、不删除真实资产、不发布。风险为误删可复用依赖或误触发重训；验证使用临时夹具检验现有 guard 的模型/参考保护及父目录拦截，按真实文件核 SHA，并由 GLM 优先作跨模型对抗复核。审查单次采用通道默认满配/1800秒，不降档、不隐藏回退；失败留回执，继续无依赖工作。完成条件为两技能和项目保留规则一致、当前资产可追溯、针对性检查与独立复核有真实终态；GPU加载/新稿出片不在本轮验收范围。

阶段回执：GLM完整调用失败不代签；跳过同家族Codex后，确认免费Magpie DeepSeek三轮max/1800s/128000有效HTTP200/stop，最终APPROVE_DOC_SCOPE，F1–F8全部闭合。已归档同一ep13推理权重/参考音文（SHA匹配），ep8仅作回滚，原件不删；实际registry已保护原参考，check/plan通过且无删除候选。未训练、未真实清理、未GPU恢复或新听审。远端guard/registry缺失仍NOT_READY，后续真实任务先补前置，不据此重训。P1旧“模型未完成”段落是历史备料快照，不能覆盖本次已核资产登记或触发重复训练。已同步至实际目录：skills main已推送；成长项目保留当前task/kb78769-voice-20261028分支（无remote，不改main）。两处本轮临时worktree和本地任务分支已安全回收；六项生效字节、三份模型及参考SHA已核一致。最终回执见成长项目同名handoff/closeout.json及skills docs/handoff/VOICE_REUSE_PROTECTION_20261029-closeout.json。

### ECC-RULES-GUIDE-FIX-20261028 — 官方用法核验与教程定点修正

root 唯一 writer，main；核验 ECC 最新发布 v2.2.3、main 25278e7d 与 Claude rules 文档。教程源及同步副本修正平铺覆盖、mtime 猜生效缓存、旧/新安装标识与 hooks 字段误述；未移动生效 rules、未更新插件/模型/权限。隔离复制与相对引用、真实缓存定位及四类拒绝反例通过；免费 Magpie DeepSeek 两轮完整 HTTP200/stop，首轮3项建议已修或澄清，最终修订 APPROVE，候选 SHA256 `abf14479b3efe1fb1cd90bc0130a43e15a90fda63d9304d3a1f74dc89d7e9f42`。Codex 通用格式检查器不接受原有 version/argument-hint，已核 SKILL.md 未变，本次不改 Claude 元数据。Git终态以实际回读为准；证据：`/Users/hanzhmacbookair/Documents/临时研究/E/ECC-Rules核验-20261028/`。


### OPENCLAW-TO-NPX-20261024 — 已完成

root唯一writer，main；Jeffrey要求npx共享安装并彻底清理OpenClaw全局技能层。4项已由真实npx1.7.4从原版本本地来源安装至agents，锁明确local；整个OpenClaw/skills已备份移出，不影响外部软链目标。laohan-xiazai1.6.1只修三条路径和错误OpenClaw前提，搜索方法不变。

真实试装、全局安装/清单、锁的其他条目保持、5922外部入口、Codex原生四项/其他条目与cheat15本源、API/浏览器OpenClaw0/npx74/总550、红绿路径检查已验；免费DeepSeek超时后免费Step有效APPROVE，未走收费。仅安装与接线验收，业务/发布未运行。来源包/旧目录保留可恢复；不是远端自动更新。详见[回执](docs/handoff/OPENCLAW_TO_NPX_20261024.md)。

### CREATION-VOICE-VALUE-FIX-20261023 — 方法小修已完成，新稿效果待重写验证

root唯一writer，main。Jeffrey认可两题但未接受八稿内容：原作者复述掩盖老韩观点、观众收获不具体，且要求保留品牌开场。chuangzuo3.9.1已同步六步法、入口/creation-contract、Layer A/B、style/教程风格和当前v2 W1指针；去掉80%保留、作者金句优先、强制套句式/旧素材锚点覆盖①、教程优先观点降频等相反指令。观点/教学按可兑现承诺分工，不强迫每篇两种兼做；必要引用/亲历归属、事实及操作证据底线保留。默认“嘿，你有没有这种感觉，”后接本题钩子，模型不能以自认更强删掉；程序兼容分支仍不能证明用户授权，未冒称新增硬门。

免费Magpie DeepSeek实际首审4项必要修改均修，另普查修教程风格同型开场；完整增量复审APPROVE。真实VERSION_DRIFT反例已按来源版本同步registry3.9.1，并用现有工具重算锁；598文件/30执行器、M6与生产依赖检查PASS，两仓diff检查和六项针对性冲突检查PASS。正常提交hook、两仓Git实际终态以视频证据closeout为准。规格=视频docs/handoff/CREATION_VOICE_VALUE_FIX_20261023.md；证据=motion/baselines/references/creation-voice-value-fix-20261023/。

本轮只修方法并留两题方向示例，不把示例登记候选PASS、不改原八稿/decision、不追填新风格SHA或用户接受。旧八稿程序通过只作原版本历史；完整重写须按新版先复核承诺/材料，再实际走同一skill。新稿震撼/共鸣/可操作效果未验，不新研究、不创建episode/声音/口型/视频或发布。未知file和他窗WIP保留。

### TOPIC-RECENCY-FIX-20261023 选题时效小修（工程验收完成）

root唯一writer；main，起点b209a02d58a1efefcd9f9cbe10894d33022b0d0f。xuanti3.7.0同一Episode/workspace门核近7天当前支撑的真实发布时间、观测和审核有效期；优先72小时/7天，旧内容只作参考、形式开放。95项选题与下游、完整84/84全实跑通过且输入稳定；独立GPT发现的自频道误挡已修并复验，确认免费Step完成文本复核。全量首跑的隔离夹具漏复制入口新文档已补原目标，原断言不变；新冻结v3重跑全绿，GPT该夹具增量到期中断后由root精确差异/真实红与恢复探针接管，不冒签正式批准。旧推荐已在视频项目撤回，不新写稿/出片/付费回退。规格=视频docs/handoff/TOPIC_RECENCY_FIX_20261023.md；两仓正常提交/推送与保留WIP终态以视频motion/baselines/references/topic-recency-fix-20261023/verification.json及closeout.json为准。

### TOPIC-SELECTION-OPTIMIZATION-20261023 选题传播论证与内容/画面交接（工程验收完成）

root唯一writer；main，起点80e02858081f204af122e8b146ac28b955bff73e。按Jeffrey要求只优化xuanti3.6.0：同一topic门分开核真实需求/传播取舍、内容参考和补采/模板支撑，开放形式，增加绑定本轮比较的独立selection_review，保留原材料/实跑/否决门。76项选题、schema3/候选35/正式/普通独立、运行锁/文档/生产依赖已验；两位独立GPT复核及原反例复验通过，Magpie免费DS429后免费Step完整文本复核通过（未独立实跑）。完整84/84实跑通过、输入稳定；首次入口指针遗漏和后续提交说明缺Spec行均保留失败记录并按正式门修复，正常提交再跑26项并复用同字节58项通过，视频实现411f8099893195232582bbeba64fb1b47bd5e04a。规格=视频项目docs/handoff/TOPIC_SELECTION_OPTIMIZATION_20261023.md；最终两仓提交/推送事实见视频证据目录closeout.json。旧Claude四稿与评分保留但不直接续制作；本轮方法改造完成，实际新选题效果待下一轮验证，不新写稿/出片/发布，无收费fallback。

### TOPIC-CREATION-CONSENSUS-20261023 四模型研究与创作交接改造（已完成，后续待选稿）

owner/writer：root；main，起点80ba277b2db4ab64347b1b4fc3d9fcfd82f458cf。四方独立联网及三家方案复审、最小完整改造、两位独立GPT和Magpie免费DeepSeek实跑复核均完成。统一xuanti→chuangzuo→Sepia交接源文/主稿论证、真实材料、独立审核与承诺哈希，候选/正式schema4/普通独立/系列草稿共同消费，旧schema3 Episode按原合同保留；xuanti3.5.0/chuangzuo3.9.0与共同ESM依赖同步，无新增数量配额。模块29、选题45、候选35及正式/独立/系列正负恢复通过，旧六步夹具修复后84/84全实跑及正常提交hook再次84/84通过、输入稳定；实施提交6de0a6c已push，视频实施6dae6c0400c4cb7c6d05366aa6a5dd7fda46294e保持PRIVATE。旧两组三稿与7个packet原件保留但不直接续新门。视频项目共同C3研究、四篇同题稿和八份新上下文首轮/逆序评票已完成；同一candidate门通过、主均分GLM领先而有效首选票/Borda是DeepSeek领先，GLM评分后源修订未追填旧分，均待Jeffrey选择。免费DS429保留检查点后用官方免费网页续接，网页后台家族/版本未认证、不改走收费后备；Step超时旧任务取消，新revision从规划重做。稿件/当前阶段事实以视频项目STATUS为准，最终Git/监督/真实失败与交付回执=视频项目motion/baselines/references/topic-creation-consensus-20261023/closeout.json；非人耳/实片/传播验收，不新建episode或启动生产/发布。


### TOPIC-SCRIPT-CLOSURE-20261022 统一研究创作与Sepia（历史交付，旧三稿待新交接修订）

owner：Jeffrey / 当前Codex；main，起点93798dc0284b4e27cebd41593414163455f53c38。本轮按Jeffrey要求保持同一xuanti→chuangzuo流程：topic validator核workspace研究，候选绑定当前研究与SHORTLISTED，继续共同content-units-v2六步/Sepia/QA，旧candidate-script-v1拒绝。OpenCLI2封装、真实错误、协议空输出和flag值修复，方法/技能/版本同步。实际选题39例、候选33例、正式/legacy与抖音专项通过，三稿共同门和真实输入9例正负/恢复通过。GPT冻结差异与Magpie明确免费DeepSeek分批有效复核、25项实证裁决有回执；大包length失败和TS中断不冒称通过。视频项目新三稿在script-pool/2026-10-23-统一流程三稿/待Jeffrey选择，旧三稿只留经验初稿。最终普通hook与两仓main实际终态见视频项目同任务unified-rebuild/verification.json和closeout.json。不迁移旧episode、不正式生产声音/口型/视频、不调用GLM/隐藏收费后备；选稿后正式审校再交接。

### SKILL-MAINTENANCE Skill 按需维护

owner：Jeffrey / 当前执行窗口 Codex；目录 `/Users/hanzhmacbookair/Documents/laohan-skills`，分支 main，起始候选 `fc6131be40cc41e5731c46b05a39325bbf40109d`。本批只补接续入口，业务内容保持；已验：reader --check PASS；本批精确提交/push 结果见执行回执；业务执行/安装/发布未验，无阻塞。下一步：收到具名 skill 任务后按 CLAUDE.md 业务合同执行。证据 `/tmp/pwf-devrules-conflict/fix_execution.md`。

## 近期流水

**2026-12-29·laohan-xiazai v1.9.0 视频号全链修复、TikHub V2 兜底与路由对齐。** Jeffrey 授权全量实施三项修复：① `scripts/shipinhao-yuanbao.py` 补齐零登录 `meta`、`browser-js`（`chrome-use` 页内 `$webApi` 桥接免导出 Cookie）、`finder-preview` 规范化、元宝基线头/业务码 20000 过期判别、官方 CDN 默认后缀与 `http→https` 升级；② 新增显式 `tikhub` 付费兜底（TikHub 视频号 V2，0.01 美元/次）及纯 Python ISAAC64 前 128KB 解密（含 `decrypt` 离线命令，5 组密钥与 `ltaoo/wx_channels_download` Go `decrypt.go` 131072 字节 SHA256 一致）；③ TikTok 单条首选由 CF 403 拦截的 `tikwm` 切回 `yt-dlp`，浏览器层补入 `chrome-use`，清理 `laohan-fabu`/`douyin.md`/`browser-fallback.md` 矛盾并更新 `docs/weixin-video-packaging.md` 至 `v261123`；本机 `yt-dlp` 升至 `2026.12.12`。实测：`tests/test_shipinhao_url_guard.py` 36/36 通过；`meta` 公开直调、`chrome-use` `$webApi` 桥接下载、`tikhub` 加密下载+本地解密三条真实端到端均下载完整 7.1 MB MP4 且 `ffmpeg` 全片解码通过。

**2026-12-26·清理三条已吸收、被取代或未获发布的旧候选分支。** 本地仅存的 `task/skills-sweep-creative-followup-20261208`（`94b34b3`）、`task/skills-sweep-public-text-replacement-20261208`（`837332d`）、`task/skills-sweep-public-text-source-only-20261208`（`53e432e`）均无远端、无 worktree。先存 `_workspace/backups/laohan-skills-unabsorbed-candidates-20261226.bundle`（`git bundle verify` okay/complete，还原 tip 逐条一致），再删本地分支。处置依据：① creative-followup 的分镜说明、分镜模板与评分脚本同当前 main 逐字节一致（已由 `643a21d` 吸收）；多平台正文 v1.4 是旧稿，已被现行 17f7679 内容取代；评分说明的剩余差异是重新引用已退役的 cheat-on-content，而 main 已改为 laohan-jiaozhun；违规扫描与测试的改动未进 main，其后同一线定稿的 837332d 被正式结果审标为弃用线。② public-text-replacement 未发布：结果审（`public-text-ready-result-review/final.md`）只通过单文件 17f7679，并明确 837332d 线弃用，其多平台旧稿与扫描器改动均不集成。③ public-text-source-only 的多平台正文已由 17f7679 发布、与 main 逐字节一致；唯一余项是 `laohan-weigui/SKILL.md` 两行说明，老视频运行锁把该文件当真实入口与版本源，改动会触发 WORKFLOW_RUNTIME_DRIFT，按 `PUBLIC-TEXT-RELEASE-SCOPE` 明确不纳入发布。三条均无待发布的已批准代码，本次不改技能正文、不改运行锁、不恢复分支；恢复只能从 bundle 取回作历史参照，不得直接合并。

**2026-12-12·自研独立盲评与稿件审读。** 新期预检仅冻结老韩 Skills 和项目运行依赖。④由 laohan-jiaozhun 隔离评分并在⑤之后冻结预测，⑫至⑭另存实际观察。旧期只读。合成稿已验证原生零工具独立会话；录屏原片保护、幻灯片外发边界及定点更新已自验。本机启用由总批次登记。

**2026-12-08·本机转写与公开创作工具修正。** 本机离线转写按真实安装入口验证，保留已授权下载后本地转写的分流。违规扫描保留原文位置和待评估语境，评分拒绝无效播放并可留逐维依据，秋芝合同测试覆盖三尺寸、参考图和重试上限。固定候选、独立结果复核和合成样本报告见本机治理任务 SKILLS-SWEEP-20261208。

**2026-12-08·SKILLS-SWEEP-20261208-PUB-ASR-IMPLEMENT laohan-xiazai 本机离线转写入口已交付候选。** 隔离树唯一 GLM 写者依 SKILLS-SWEEP-20261208 计划与独审（PASS_WITH_FINDINGS，采纳 1–3、5）做 SURGICAL_FIX，起点 `00ac77db`。只改 `laohan-xiazai/SKILL.md`（description 触发词、前置检查豁免、快速路由场景 0、按需读取一行）与 `references/media-tools.md`（新增「本机离线转写」六步，转文字表第 1 档限定为已同意外发，whisper-cli 行改为真实形态）。现装 ffmpeg 9.0.2 与 whisper-cli 在含空格路径实跑：en、auto 两正例 rc=0 且正文含 lantern；无声、无音轨、缺输入、显式模型缺失、非法语言、泛匹配取到测试模型六个反例均被拦下或如实报缺。未升版本号（CHANGELOG 不在写权），未改安装副本、外部 ASR、对标 MLX 与精确时间戳路由，未 push；集成、非 GLM 家族结果审与新会话首次触发归原负责人。证据见治理仓 `skills-sweep-20261208.bi457m1o/public-local-transcript-implement/`。同日定点收敛收窄三处副作用：只说「不上传」不再触发本入口，媒体已在本机才直接转写，全程离线却只有链接不下载，授权下载只禁外转则先按场景 A 下载再本地转写；缺输入与无音轨分开报；模型按需选、发现不依赖 Homebrew，whisper Python 离线备选实跑 rc=0；声音核验只在出词可疑时跑。证据见 `public-local-transcript-refine/DONE.md`。

**2026-12-05·XIAZAI-LINK-GUARD-20261205 laohan-xiazai 下载地址防线已补入。** Claude Code+GLM 窗口依 Jeffrey 常设「laohan Skill 使用中发现缺口即改」做 SURGICAL_FIX，按 DEV_RULES §4 低风险自验，未做独立复核。起因：Jeffrey 让下载某渠道页链接的安卓安装包，页面脚本显示地址由统计接口动态下发，接口两次（含按页面原样带公网 IP 字段的请求）都返回 `gopher://127.1:3000` 伪造的建仓请求而非安装包；按「先读返回值再抓」没有访问该链接，安装包未取得。只改 `laohan-xiazai/SKILL.md`「关键注意事项」一条与 CHANGELOG：外部站点或接口返回的下载地址先验协议与目标再抓，非 `http(s)` 或指向回环/内网的地址不访问、原样报告。改前针对性检查失败、改后通过；原有条文逐字未变、版本号未变，入口 5,370→5,548 字符；本仓登记表与视频工作流锁均不引用本 skill；两个宿主入口读回一致，新会话实际加载未在本会话复验。证据 `/Users/hanzhmacbookair/Documents/临时研究/E/hgs0025-cloudfront-20261205/`。未改脚本、路由顺序、授权或费用边界，未安装/打包/发布；Git 终态以实际回读为准。

**2026-11-29·CTX-TRIM-20261129 技能仓部分已交付。** 入口唯一化与常驻上下文减负的技能仓部分已合入 main `9e046278fe5d157b50efe92a7e41e0da1c86f361`：laohan-xiazai 升 1.7.0，入口 16,003→5,370 字符，6 个 reference 逐行落位、原文未落位 0；laohan-laowai 两节带日期判例外移到 references，入口 25,214→15,514 字符，浏览器备选只留 huashu-chrome；laohan-yinse 价格写法去掉 `$` 前缀，进程组核验命令的列号改经 `-v` 传入（带参数调用技能时会被宿主替换成位置参数）。在途分支 `task/ep11-48h-closeout-20261126` 的提交 `d8e0d61` 已挑入为 `cd8ac23`，两条任务分支本地与远端已删。新会话实测、DS TOOLED 结果审与定点确认、集成和回执都在治理仓办理，见治理仓 `docs/handoff/CTX-TRIM-20261129/RECEIPT.md`。没有安装、打包或发布。

**2026-11-28·XIAZAI-READER-ROUTE-20261128 laohan-xiazai 1.6.3 定点修复已交付。** Claude Code+GLM 窗口依 Jeffrey 常设「laohan Skill 使用中发现缺口即改」做 SURGICAL_FIX，按 DEV_RULES §4 低风险自验，未做独立复核。只改 `laohan-xiazai/SKILL.md` 四处并升版本号：读 51CTO 正文实测 Scrapling get/fetch 均为 200 空 content、Jina 无输出，web_reader 一次取到全文，补入「通用兜底」与「降级时注意」；文内 `$数字` 价格在带参调用时被宿主替换成乱码，改为「美元」写法，改后文内 `$数字` 为 0；带参重渲染因宿主沿用本会话缓存的旧正文未能在本会话复验，留新会话再核。同型未改：`laohan-yinse/SKILL.md` 的 `$8/eight`，归该技能在途卡。未改脚本、路由顺序、授权或费用边界，未安装/打包/发布。GitHub 直连 443 被对端关闭，推送按手册走 ecs 跳板，连同 11-27 起三个既有提交一并同步；Git 终态以实际回读为准。

**2026-11-26 · EP11 48h 评分回收的读数落点说明。** 成长项目 3f104dc2 在完成 EP11 48h 台账时发现，复盘记录将实测结果指向预评文件。本仓同一任务分支补明结果写数据快照、台账链接指向快照，保留预评的不可改规则。证据在成长项目 EP11_48H_20261126，评分脚本与计分规则沿用现有版本。

**2026-11-23·CC-DEFAULT-GLM54-20261123 默认模型落点全量对齐 glm-5.4（跨仓治理任务，本仓仅派发模板一行）。** Jeffrey 报「CC 默认还不是 GLM5.4，检查后都改为 5.4」触发；本仓只改 `laohan-laowai/references/dispatch-template.md` 的模型行（claude/glm-5.3[1m]→claude/glm-5.4，并注明主力以 duomoxing.md 为准），未改方法、脚本、CLI 或其他模板。主力默认落点、审计门脚本 `model-default-audit.py`、规则真源与两腿复审回执统一归治理仓 `~/.agents/docs/handoff/2026-11-23-cc-default-glm54/`。未发布、未安装 skills、未新制作。

**2026-11-08·DEVRULES-SKILLS-20261108 开发辅助技能优化已交付。** root唯一writer；chushicodex/shencha/sousuo及直接脚本/模板已审修，真实collector失败/隐私/恢复5项通过，治理四决议与最终Astra/GLM/官方DS对抗闭合。原审c7经正常上游合入进入main/push，TikTok他窗参考与其他制作/接受状态保留，三宿主既有入口同源读回；本任务WT/本地远端枝已清。不是内容制作/真实doctor/自然宿主验收。完整证据及最后纯meta Git见[本轮回执](docs/handoff/DEVRULES_DEVSKILLS_20261108.md)所指统一归档。

**2026-11-08·MOTION-SKILL-ENTRY-HARDENING-20261107 技能入口去错与2.2.0已交付。** Motion从laohan-motion统一接续，专业技能先分流；正式topic/script共用--motion --base与schema4/v2，不伪建episode。退役adapter/假亲历/擅删开场等误导活文已取代并留历史；有限状态/来源/导演label/平台反例与视频计量真实正反恢复通过。Astra开始23项及三角色结果、GLM/官方DS对抗均逐项裁决，DS末项按原意见修并由Astra定点确认，原REVISE不改写。正常hook87/87全部实跑665.214秒、0复用、输入稳定；源视频ea65faa/skills2ebc3e7已正常合main/push，两仓fresh严格集成exit0。共享入口实际读回2.2.0；三阶段只证明真实新会话接收/身份/SHA，不冒全盲态、Gemini业务全链或新片提速/审美验收。自有工作树/两端任务枝/stash已精确清理，隔离测试副本已留delta后移废纸篓；原素材/旧候选/接受状态保留。最终状态提交、监督删除与逐仓审计只认[本轮回执](docs/handoff/MOTION_SKILL_ENTRY_HARDENING_20261107.md)及视频证据根final-closeout.json。未新制作、升级模板、购买或发表。

**2026-11-07·MOTION-METHOD-DEEP-AUDIT-20261107 方法深审与2.1.0修正已交付。** 当前官网106展示条目/六冻结包均有公开新版已分层取证，未升级；历史六pilot108.36秒/123.2秒仅媒体覆盖，完整render elapsed未知，不虚报提速。选题/写作/制作真实分新会话、root唯一融合锁稿，制作内部连续；读透落到本稿状态/关系变化，A动作语义化且保留8—15秒/A-B-C/原门，合规样段沿原条件兼任。实际Paseo接收/SHA/nonce/无授权拒制已验，probe后增量仅静态；STATUS/记忆暴露明示。GLM规划及GLM/官方DS结果对抗、owner窄增量已逐条裁决，均仅方法批准；local/runtime/doc/reader与正常hook26/26实跑通过5.832秒。实现video5d6e9f8、skills f943169已正常push并各fresh严格集成exit0；3个子任务关闭归档、临时心跳dd182365删除且daemon回读不存在，共享监督保留。最终状态提交/清理Git见[本轮回执](docs/handoff/MOTION_METHOD_DEEP_AUDIT_20261107.md)及视频证据根closeout.json。无新片/新声音/口型/购买/平台外发，实际三阶段生产、提速及视觉改善未验，下次明确制作任务再按新法实际验证；旧待看片任务保持。

**2026-11-07·MOTION-REFERENCE-ORDER-20261107 参考顺序修订已交付。** laohan-motion2.0.1与V4改为本期内容→当前模板演示/契约→初步方案→按问题查旧设计经验→本期动态验证；技术/安全经验仍前置，不强制换族/新颖。双入口/PIPELINE/评分解释/效果brief同步，原数字/报警/A-B-C/guard/Gemini/本人来源/接受边界保留。GLM规划203.528秒与官方DS结果326.864秒满配对抗完成，root逐项裁决；作者10及独立新增3情境仅文字推演。GLM完整结果失败、最小连通成功与Magpie无确认免费入口均留证。local/runtime/doc/状态/共享入口同源实查通过，正常hook docs-only26/26通过6.142秒，源实现视频b98609a、skills b8466d4已push且fresh严格集成exit0；最终状态Git见[回执](docs/handoff/MOTION_REFERENCE_ORDER_20261107.md)与视频证据根closeout.json。未诊断或重做旧片，实际影片质量/速度/跨宿主行为未验，无本轮临时监督或子agent。

**2026-11-07·MOTION-END-TO-END-20261107 laohan-motion2.0已交付。** 现有入口贯通共同选题/全部Gemini双稿融合到本人数字人Motion候选；新增依赖调度/局部恢复/计时参考，入口按阶段加载。原质量门和授权不变，未新出片。local扫描红→绿、引用/状态检查、视频87/87完整实跑通过；GLM规划与结果对抗已裁决，结果APPROVE_METHOD_ONLY，不冒真实新片提速。实现cf62464与视频b6adbe5正常push且两仓fresh严格集成exit0；临时监督已删。回执=[方法与边界](docs/handoff/MOTION_END_TO_END_SKILL_20261107.md)，最终状态提交和Git以视频仓同任务closeout.json为准。

**2026-11-07·MOTION-PLATFORM-COPY-LENGTH-20261107 修复与最终对抗复核完成。** root/main，laohan-chuangzuo3.12.3补本项目四平台正文约束传递和融合后逐项计数；旧251字拒绝，干净LOCAL/Gemini双稿融合169字，四稿146/149/169/148字实核。GLM满配对抗APPROVE，三冻结文件字节一致；614锁/30执行器与视频87/87实际通过，无新自动门或权限扩张。按明确main授权同批正常提交push，实际Git终态见[收口回执](docs/handoff/MOTION_PLATFORM_COPY_LENGTH_20261107_CLOSEOUT.md)所指final-closeout；未冒未来自动防漏或用户接受。

**2026-11-07·MOTION-NEW-AVATAR 技能故障修复收口。** 本人形象唯一来源已由f272374提交push；本轮交付剩余已审六文件：xuanti3.8.2真实AIHOT接口与单源恢复、chuangzuo3.12.2完整Gemini正文恢复、fengmianqiuzhi1.21.5有界产图前协议修复、CLAUDE版本指针。三角色及GLM满配对抗已完成且逐项裁决，审核字节复算/语法/diff/现役614锁实际通过；正常Git终态见视频qa/avatar-reselection-r1/skills-closeout.json。仅方法交付，不冒影片完成；Jeffrey已明确恢复本期制作，最新人物/媒体只看视频STATUS。原卡及证据入口见[收口回执](docs/handoff/MOTION_NEW_AVATAR_SKILLS_20261107.md)。

**2026-11-07·GEMINI-DUAL-CREATION-20261107 老韩AI双引擎规则完成。** xuanti3.8.1/chuangzuo3.12.1/fengmianqiuzhi1.21.4/motion1.1.8承接共同选题与全部观众创作文字独立双稿，负责人融合；禁止Gemini失败时SKIPPED，成长系列作者条款未变。GLM满配方案/结果对抗逐项闭合，末次APPROVE_DOC_SCOPE；源f9f75e4802289d46cc8378e1e1c6f1d5d7f2e6bd已提交push，视频对应普通hook87/87稳定全实跑。未改validator、不冒自动硬门；Motion技能与dual-engine方法不在视频当前锁覆盖，真实入口/Git与审核SHA留证。本仓无pre-commit，未冒hook通过；最终状态登记与fresh远端在视频`docs/handoff/GEMINI_DUAL_CREATION_20261107.md`所指closeout.json核验。未执行本期Gemini创作或生产媒体。


**2026-11-06·LAOWAI-CAPTION-READABILITY-20261106 方法与真实门修正完成。** owner/writer=Codex root；main，基线571c497424a7096931ddbb07b202044983d49db9。laohan-laowai主入口/4方法文件保留中文标点，把中文自然度/必要标点/双语对应合入原一次完整断句审阅；14字只计内容，实际libass光学校正不放宽字形/中轴，prepare/record纯本地、三个出口复用同一回执，不增加每期模型轮次。44字幕主体测试+3导入增量、4package输入、真实16秒post→build→verify正反链通过；同模型独立代码对抗及GLM-5.3满配R1/R2均APPROVE，F1/N1精确修复复验，无生产fixture旁路。旧69项媒体/WAV/ASS/JPEG未改、不重出视频。源文件精确提交push，实际Git回读由成长项目同任务source-closeout.json记录；不冒所有宿主自动触发/新片内容或用户接受。详见[方法回执](docs/handoff/LAOWAI_CAPTION_READABILITY_20261106.md)。

**2026-11-04·LAOWAI-SUBTITLE-CONTENT-PACKAGE-20261104 方法修复完成。** root唯一writer；成长系列全文Gemini硬门、自然人设/单一讨论、四文件交付、双语同窗/前向词锚/真实libass字形与生成→出片→建包同门已接实际入口。音文差异先焦段核对，精确PCM定点补录，CFR全帧验证和输入冻结方法由本轮真实失败与五期音文闭合支撑；04已完整走通媒体/建包出口。GLM满配代码两轮、全文、两次增量均真实有效，全部阻断逐项闭合；76测试通过（skip1），未把ASR或模型意见冒充听感/手机/用户接受。方法源精确提交push，业务05/07媒体与交付仍由成长项目本任务STATUS管理，不把方法完成冒五期成片接受。源与证据见[方法回执](docs/handoff/LAOWAI_REBUILD_HARD_GATES_20261104.md)。后续五期技术候选、云盘11文件全回读与旧13云盘/42本地copy清理均已真实完成；版本候选/受控前台调用经验已补，用户接受与平台发布仍由成长项目独立记账。

**2026-11-04·CC-UPGRADE-ENTRY-20261104 已升级并补齐方法。** root唯一writer；CC2.1.314→2.1.317实际入口、官方签名、--help及doctor已验，settings.json字节不变；CD0.166.0保持。laohan-gengxin1.0.1修更新器exit0但旧独立入口未变的误报，保留包装脚本/配置保护。GLM-5.3 max/128000/1800实际149.092秒VALIDATED/end_turn，8项静态对抗/真实安装反例分开，无finding，两观察按边界保留。源077783c0933979219adaaac1331dc6a71bd49aed已审核后集成push，agents/claude同源；完整证据和未测范围见[升级回执](docs/handoff/CC_UPGRADE_ENTRY_20261104.md)。本轮记录交付与隔离工作区回收以实际Git检查收口，不冒所有宿主/业务全链或用户接受。

**2026-11-03·DUAL-MOTION-SURGERY-20261102 双片中的方法窄修已交付。** laohan-motion1.1.6/full-chain真实ASR解释器/cache位置与新cache恢复、封面1.21.3既有授权内单轴1px判据及CLAUDE活版本引用同批。GLM otinqam4、140b4bt8与官方DSe1nly6jr满配对抗闭合，10正负算例与六封面实际图审分开，真实两片共同render/delivery与本人交付完成，不冒所有机器/耳听/手机/本人接受。源实现e83d2fad559cac08cf427656685853ea7e4fde2c普通commit/push；本仓无pre-commit未冒hook通过。视频源登记与606运行锁已实对齐检查。当前正式代码与最终Git见[方法回执](docs/handoff/DUAL_MOTION_ENTRY_COVER_SURGERY_20261103.md)；三项他窗Gemini/老外WIP与08-10历史installer stash保留。

**2026-10-29·LAOWAI-FEISHU-FILE-DELIVERY-20261029 定点修复完成。** owner/writer=root；实现`9880b5dbd286c6a86cd55505c83d47e6f1bed99e`，只补laohan-laowai交付节两条：机器人30MB限制与同一获准会话的客户端原文件后备、脚本附件catch后exit0及原生post.files识别。真实38,850,428字节完整片通过客户端发送一次，API回读并回下载SHA一致；共享脚本/原画质/模型/收件与发布授权未改。GLM-5.3 max/128000/1800一次87.784秒VALIDATED/end_turn，五项静态对抗PASS无finding，两观察留证无需修改；不是独立听审或手机接受。回执=[交付方法修正](docs/handoff/LAOWAI_FEISHU_FILE_DELIVERY_20261029.md)，完整媒体/发送/模型证据见成长项目本轮handoff。源技能已正常提交push，回执与最终Git状态在同目录closeout核对。

**2026-10-29·C03-DIRECTOR-SKILL-20261029 导演入口补强。** root唯一writer，隔离基线e039e502。laohan-motion1.1.5把V4整段构思、模板版本/分支真实能力、素材/人物/动作编舞及表现力核对明确放回登记/复核入口；原命令、声学前置、全库选型、共同门和授权未变，无新审美配额。GLM-5.3 max/128000/1800实际298.457秒/end_turn/VALIDATED，APPROVE_DOC_SCOPE，13项对抗与六文字情境完成，F1/F2非阻塞逐项核实，F3确认无循环。四输入SHA复算一致、diff检查通过；不是新片/E2E/A-B提升。原Token片保持NEEDS_REWORK_USER_FEEDBACK，旧导演要求并未删除，执行与效果把关责任不转嫁skill。回执=[导演入口补强](docs/handoff/MOTION_DIRECTOR_ROUTING_FIX_20261029.md)，最终Git见视频本机director-diagnosis-20261029/closeout.json；仅精确提交本任务，不收其它窗口WIP、不新安装或发表。

**2026-10-28·LAOWAI-GLM-RUNTIME-REVIEW-20261028 已完成方法与执行复审。** owner/writer=铁柱（920ba3db），main；yinse实现987c4de1cb696e6dcef6cdff70cabb46b8c763b2补训练尝试日志隔离、残缺/缺字段/错身份收据仍只回收自有组并记STOP，不改变路线/人设/模型。GLM-5.3/MAX完整初审653.533秒、增量70.922秒均end_turn，最终APPROVE_CODE_ONLY闭合4个实锤；另3建议已实证drop。增量尾注JSON引号错误原文保留，正文完整且已人工逐项裁决，不冒严格JSON通过或HTTP200。25本机测试、两名同模型代码检查、远端Linux进程正反例与11文件SHA回读通过；四离线文件已备份同步，不运行真实模型/训练。两桥同源、无相关runtime lock，主项目无remote留task分支；源仓精确提交/push事实见[回执](docs/handoff/LAOWAI_GLM_RUNTIME_REVIEW_20261028.md)及成长项目closeout，不含人耳/成片接受。

**2026-10-28·FINAL-RESULT-SKILL-FIX-1f36860d 已修复并收尾。** 源提交0ad824dad9b6d7d0fdbd30bc56581b5613e0b199已集成并push，三技能默认断链/同型活引用与yunying1.3.1闭合；异模型DeepSeek复核和原针对实测保持。当前main含他窗后续实现，fresh origin一致、工作树无本任务残留；08-10 installer stash查明为历史备份，不恢复/不丢弃，只有明确installer任务时重开。视频调度宿主退出已由持久计划762e787b替换并真实双平台验证；本卡从当前区移出，不新安装/出片/发布。完整原卡备份和两仓本轮Git/归档回执=视频motion/baselines/references/window-final-fix-1f36860d-20261028/closeout-20261028/。

**2026-10-28·LAOWAI-FLOW-METHOD-AUDIT-20261028 方法审查完成。** owner/writer=铁柱（920ba3db），main；最终实现`1355fd761702a89be00c6c789b85963dc20173e1`已合入，另一窗口0ad824d完整保留。官方ds实际deepseek-flash三轮完整终态，20项意见4 agree/12 modify/4 drop，最终APPROVE_METHOD_ONLY且无新增finding；HTTP=UNVERIFIED_CLI。真实格式/吞错/速度时钟正反例及定点一致性通过；新人物模型/稿件事实、生产preflight、人耳/口型/发布均未验。源仓Git/清理以本轮最终回读为准，[回执](docs/handoff/LAOWAI_FLOW_METHOD_AUDIT_20261028.md)及完整证据已归档。旧声音交接的14秒失败原文保留，由本次新版全候选复核接续，不冒改历史。

**2026-10-23·口播立场与观众收获小修。** Jeffrey认可选题但否定八稿的材料复述/干货不足及开场偏离；chuangzuo3.9.1修入口、整理、风格及教程风格的相反指令，保留来源与实跑，不新增质量字段/配额。免费DeepSeek首审4项修复、增量APPROVE，程序兼容分支不能证明用户授权的边界明写。视频六步法/v2 W1及registry/既有锁工具同步；旧稿不追填SHA，新稿效果待完整重写。实际两仓Git/检查与失败以视频creation-voice-value-fix-20261023证据为准。

**2026-10-23·AI选题时效小修。** xuanti3.7.0当前支撑日期/观测/失效门接入同一Episode/workspace，旧高赞仅参考，形式开放。95项与完整84项实跑及具名误挡修复/免费Step复核通过；隔离夹具真实失项补齐后全量恢复，超时审查不冒签。旧推荐撤回、未新选题或写稿，正常两仓Git事实见视频同任务closeout.json。

**2026-10-23·选题传播依据与制作条件分开论证。** xuanti3.6.0保持单线、多维发现和自由形式，增加真实同问题响应/评论、传播取舍、内容来源与画面补采/模板依据及独立候选比较；原门保留。76项选题与完整84项实跑、正常提交复用验证及独立GPT/免费Step复核已完成；旧四稿保留比较，实际传播尚未验。最终Git以视频同任务closeout.json为准。

## 历史索引

- [本轮超限最旧流水原样归档](docs/handoff/DEVRULES_DEVSKILLS_20261108_STATUS_ARCHIVE.md)；本任务已交付，旧证据保留。

- [2026-11-08 Motion技能入口去错与旧流水轮转](docs/handoff/MOTION_SKILL_ENTRY_HARDENING_20261107.md)：仅历史执行卡/超限流水原字节；现行方法读共享laohan-motion。

- [2026-11-07方法深审与旧流水轮转](docs/handoff/MOTION_METHOD_DEEP_AUDIT_20261107.md)：本轮回执及超限旧流水原字节。

无；后续按需进入 docs/handoff/。
