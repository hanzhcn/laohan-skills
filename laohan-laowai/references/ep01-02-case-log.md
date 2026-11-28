# EP01–02 全链实战判例（kb78769）

> 历史记录，命令以现行 SKILL.md 与 dispatch-template 为准。自 `SKILL.md` 移入（laohan-laowai，2026-11-29），小节内容为原文。文中提到的 `--purge-outputs` 与批次目录里的 `tools/build-pubpk.py` 已退役或改由项目根入口取代，以 `references/dispatch-template.md` 和 `SKILL.md` 的 ⑥⑦ 为准；ego-browser、kimi-webbridge 两个浏览器 skill 已停用，浏览器一律用 huashu-chrome。

## kb78769 全链实战判例（2026-10-29 首期出片）

> 本次环境的排障记录，不是跨输入/机器的最优参数或耗时保证。同一博主下期优先复用已建资产，不重跑首建流程；不得承诺素材30分钟、训练70分钟、字幕20分钟或口型必定一次成功。

### 素材判定（Qwen听感不可信，用信号法）
- **Qwen2.5-Omni-3B 的 music/reverb 判断不可用**（校准集实测：加明显合成音乐报"no music"、自然声全报 echo uncertain）——语言模型听感≠声学仪器，只当第三路 ASR 参考
- **停顿RMS只作筛查线索**：源级停顿残留、最深停顿dBFS、响停顿数量帮助定位疑段；本次阈值不能证明全段无BGM，音乐可能只在语音期间出现，残留无节拍也不能判定必是词隙尾音。结合实际有声检查与已校准能力逐段裁决；不确定则保留PENDING/弃段，不以信号阈值或ASR多数票冒作声学接受。
- 转写终稿=Whisper基准+双ASR词级diff+语境裁决（SenseVoice 分词伪影 navaro/fuckinguck 系统性不采；W 把 spaces 听成 's faces 这类靠 S+Q 2:1 纠）
- 孤立环境声(0.3-0.4s)直接弃段不微裁——总量够时弃用优于精修

### 训练（pro6000-a）
- 入口必须 `launch_voice.py pipeline --run --timeout 3600`（直接 pipeline --run 会被 STOP）；远端 python 用绝对路径 `/root/autodl-tmp/cosyvoice-train/venv/bin/python`（非交互 PATH 无 python3）
- **首次组装须区分训练checkpoint与推理权重**：训练件含 epoch/step 时另存剥离副本，并登记两份SHA；不原地覆盖训练原件。已有可用推理包直接复用，不为每期重复剥离/新建模型。
- 训练retention必须核实际部署链`single_worker→train_with_retention→train.py`，源码有实现不代表远端已接。本期首跑旧链未接中间层；不把本机修复候选写成远端成功执行。
- 耗时纠正：本期60段555s/14epoch成功流水收据为334.84秒（含特征等准备），日志Epoch0训练到Epoch13验证约284.44秒；先前“约70分钟”不是该成功训练的实测，应撤回。排障/等待另计，不能据单次结果固定下次预算。
- 同任务避免重复训练：先核其他工作线的实际任务与资源归属。campplus speaker embedding相似度仅作A/B辅助比较，不替代Jeffrey盲听、本期整轨听审和成片接受，也不因相似度高自动批准模型或新WAV。

### 口型（same-voice）
- 本次180帧分块触发RAM门，120帧配置完成23块；仅作本期输入/负载的参考，下期重新核几何与资源，不能保证一次跑通。
- 本次曾处理 sample.pkl/file cache；这些是处置记录，不是通用清理授权。缓存仅在任务终结、无恢复/组装消费者且有释放证据时按项处理；共享生产机不自动制造大内存压力或清全局缓存绕过RAM门。
- 同一范围仅按README恢复一次且不延长原截止；再次失败不能靠新目录重试同一失败块。真实生产基线改变时，只有旧执行者退出、生产空闲、root显式登记尚未计算的独立有限阶段等README条件全部满足才可新建阶段；保留原STOP与次数，assemble仅接纳真实成功块。
- assemble 前上传三件套别漏：manifest.json + inputs/voiceover.wav + chunks/（scp 多文件+tail 截断会漏看错误，传完 find 数文件数）

### 字幕与成片（Mac 本地）
- 本次本机ffmpeg 9和远端现有ffmpeg缺libass；已用本机ffmpeg@7完整路径渲染。下次先核现有`-filters`里的ass/subtitles，不每集安装或把本机结果推广成所有ffmpeg 9均不支持。
- zsh 滤镜参数含 `=` 时用引号包整串（`-vf 'subtitles=/path'`）。same-voice输出需显式25fps CFR：本机用`-r 25 -fps_mode cfr`，远端旧FFmpeg用已实测的`-r 25 -vsync cfr`；不能因弃用提示改VFR。四处时钟/实际解码与反例见[短片制作判例](references/episode-execution.md#短片连续制作的新判例2026-10-30)。
- **字幕时间轴用最终WAV的全局词流对齐**：先统一数字/专名并核全稿，词索引只能向前且不能跨句复用。失配回到对齐/补核，不按邻句时间自动假补；更不能对连续失配句复用同一窗口。具体硬门见[字幕校验方法](references/subtitle-validation.md)。
- 首期黄字黑底v2仍被Jeffrey否决且字幕偏低；该样式不是已接受模板。后续按⑥的短句/实际字形边界/抖音遮挡检查试排，不固定套用该配色与MarginV；若长句溢为三行或中英相撞，须重新分句与复核时轴，不能仅缩字塞满底部。
- 加速是 `setpts=PTS/SP`（`SP*PTS`是减速反方向）；Jeffrey 本期定**原速**为标准，加速档出对比不默认
- AI 视觉质检会误读形近字（十岁→七岁），对照原文复核再信

### 同卡守卫、resume 与冗余清理（2026-11-02 实证）
- 守卫不是 GPU 锁：启动时记录 GPU compute-apps 的 pid 基线，之后出现任何非本任务 CUDA 进程 → 本任务父进程收到 `STOP_UNKNOWN_CUDA_PID` 并中止；两个窗口同时跑，先启动者被顶掉（EP04 实测被 yiren-c26b 顶掉）。开工前先 `nvidia-smi --query-compute-apps` 确认除常驻 tbdub/cv3 外无任务；命中后先确认冲突方停手，不要立刻 resume 浪费唯一一次恢复。
- resume 只允许一次：仅 `attempt==1` 且 `status=STOP_NO_AUTOMATIC_RETRY` 才 resume，resume 写 attempt=2；**`RUNNING` 一律不 resume**（会撞活 runner），确认无本任务 runner 后只允许 `--mode fresh`。`--expected-checkpoint-sha256` 取 `sha256(batch-state.json)`。production log 基线变化会被 `STOP_PRODUCTION_LOG_CHANGED` 拒（EP07 实测），此时走 fresh：旧 outputs `mv` 到 `/dev/shm/stage-20261102/epXX-...`，不 rm。
- `/dev/shm` 计入 cgroup `memory.current`：守卫比较启动时 `memory_baseline` 与 current（BUDGET=20GiB）及剩余（RAM_FLOOR=12GiB）。shm 残留 20G+ 会让下一期一启动即 `STOP_CONTAINER_INCREMENT_20_GIB` / `STOP_CGROUP_RAM_AT_OR_BELOW_12_GIB`；跑新任务前先清 shm 残留，run 期间不要做大文件 move。
- 清理走服务器 janitor，不在本机裸 rm：`/root/laohan-janitor.py`（allowlist：`/dev/shm/stage-*` 超 24h、`/root/attic-*` 超 14d；episode outputs 只接受显式 `--purge-outputs` 且 batch-state 完成态），`/root/laohan-janitor-loop.sh` 每 30 分钟跑一次，日志 `/root/laohan-janitor.log`。本机执行 rm 会被 shadow-auditor（enforce）拦截，旧产物一律 mv。
- 驱动统一用 `docs/handoff/EP03_07_REDO_20261102/work/redrive.sh`（校验 runner 终态、远端/本地块数、逐块 SHA、assemble 退出码、post 后 final mtime+时长）；旧 `recover*/finish*` 脚本已归档 `work/archive-20261102/`，不得再作为入口。
- 任何模型/会话按以下入口重放，不要凭记忆手搓命令（脚本自身无密钥，环境变量可覆盖；路径相对批次根 `docs/handoff/EP03_07_REDO_20261102/`）：`redrive.sh <EP>` 重跑 GPU（内置 EP03–07 时长，EP>07 必须传 `--dur`）；`post-one.sh <EP> <DUR>` 出片；`tools/build-pubpk.py --eps … --titles …` 构建发布包（默认 EP03–07）；`tools/publish-feishu.sh` 一键交付（先 `--dry-run`）；`tools/ensure-janitor.sh` 幂等恢复 janitor。**这些是 EP03-07 批次工具，不是项目根通用入口**；新一期复制到新批次目录并显式传参。成功判据写在脚本内（终态/块数/SHA/时长/`ok:true`），失败必须非 0。
- 容器重启自启（三层自愈）：pro6000-a 无 systemd（offline）、无 crontab、supervisord 配置已不存在；① 平台启动钩子 `/init/bin/customer.cmd.sh` 末尾调用 `/root/laohan-janitor-anchor.sh`（幂等）拉起 loop，2026-11-02 实测停 loop 后重跑钩子拉起 64305、二次运行仍 1 实例；② `/root/.ssh/rc` 在任意 ssh 连接时后台幂等 anchor（静默、不阻塞）；③ `/etc/profile.d/zz-laohan-janitor.sh` 在登录 shell 时 anchor。停 loop 后仅一次 ssh 即拉起（66157），连续 5 次连接仍 1 实例。若平台重建 `/init` 或 `/root` 脚本丢失，跑一次 `tools/ensure-janitor.sh`（redrive 也会自动 ensure）；残余：重启后无任何连接时不自动清理（也无任务在跑）。
- 并发保护：`redrive.sh` 在 runner 外持远端 `/tmp/laohan-redrive-ep<EP>.lock`（flock -n），同 EP 第二个实例直接退出 3；不要把脚本回退成"先 pgrep 再启动"的 check-then-act 写法。
- 媒体入库门：`scripts/project-policy.py` 的 commit 门拒绝已跟踪 `.mp4/.mov/.mkv/.m4a`（staged mp4 实测拒绝）；大媒体只在本地/云盘。
- `tools/ensure-janitor.sh` 默认把 `laohan-janitor.py`/`laohan-janitor-loop.sh`/`laohan-janitor-anchor.sh` 部署到 `/root` 并核 sha（`DEPLOY=0` 跳过）；缺失时安装 `/root/.ssh/rc` 与 `/etc/profile.d/zz-laohan-janitor.sh`（已存在非本项目配置时只告警、不覆盖）；容器重启后即使 `/root` 脚本丢失也能恢复。
- 第四轮 GLM 复审闭环证据：`docs/handoff/EP03_07_REDO_20261102/review/`（glm-review-*.md、adjudication-20261102.md）；改这些脚本前先读裁决文档的残余 P3/UNVERIFIED 清单。

### 交付
- 标题/文案双引擎（发布前必做）：所有新写/重写口播/中文表达及三平台标题/介绍/标签必须"本地稿 + Gemini 独立稿"各出一套再融合，融合后重跑 weigui；两稿不得互喂初稿。渠道按顺序：① 已登录 Chrome `gemini.google.com/app`「老外文案」会话（Pro/最高档，可用 huashu-chrome/ego-browser/kimi-webbridge 等）→ ② 网页不可用 → 桌面 `Gemini.app`（`/Applications/Gemini.app`）→ ③ App 不可用 → `https://aistudio.google.com/prompts/new_chat`（2026-11-02 实测可打开）→ ④ 全不可用记录BLOCKED_GEMINI，停在草稿，不进入配音/口型。所有新写/重写文章均须完整英文口播、中文表达和三平台标题/介绍/标签的Gemini原稿及逐项融合，不能只审标题。任务包/融合/落盘验收真源：`/Users/hanzhmacbookair/Documents/laohan-laowai/docs/ops/gemini-review.md`；本期 `gemini-draft.md`/`fusion.md` 与发布包一起留档。
- **飞书通知统一「老韩AI通知」**（Jeffrey 2026-11-05再次明确）：固定 `--profile laohan-notify --as bot`，AppId=`cli_aa3c149d3bf8dcc0`，chat=`oc_6a5b224a3370d166774567930a9d4601`；发送后核chat/sender确为该bot，旧「github每日推送」仅历史名，不恢复旧应用、不切全局默认profile。个人云盘另显式 `laohan-assistant --as user`，不能将通知误发为助手用户身份。当前上传/大附件/回下载方法只维护于成长项目 `docs/ops/feishu-delivery.md`。
- 大文件交付按项目现行飞书方法：用户要求聊天附件时，先用实际可达的CLI或已登录客户端发送原文件，不能据IM接口上限改成“只能云盘”。客户端附件可由当前宿主受控操作，发后核实际清单并回下载；客户端不可用或用户指定云盘时，再用 `drive +create-folder/+upload` 后备。成长项目具体路径与真实判例只维护于上方 `docs/ops/feishu-delivery.md`，不降低正式画质以凑附件限制。
- 既有脚本附件失败仍可能exit0，须核实际附件成功，不能只看卡片或总退出码。客户端附件可能嵌在`post.files`，不能只筛`file`消息；绑定本期文件名/大小，能回下载时核SHA。状态不明先核消息，避免重复发送；发送成功不代签手机打开或听感接受。CLI1.0.40的`--markdown -`是字面短横线，必须用参数数组传入MD全文；发送后mget核当前文件夹URL、完整文件名、chat与sender，不能只凭message_id。正文错误只修该消息步骤，不重建云盘或重复上传。
- 每期结束后按「清理临时产物，保护长期声音资产」节逐项处理本地/远端临时产物；先保护模型与参考依赖，输出仍有验收/恢复用途时保留。

### 成片AI标识：按真实文件定位（EP01纠正）
- EP01已核raw（SHA以7315807开头）与v4.1（64b2628开头），本地`ep01-subtitles-v4.1.ass`含AI样式及覆盖0–84.12秒的“AI生成”事件；字幕链会打标，不能写成“本机不打标”。本次直接从raw删去该AI样式/事件重烧，标题/对白事件和音轨不变。
- 旧“双处引擎常驻水印/服务端无法关标”断言不能从该raw的实际条带与渲染记录得到支持，不能泛化为引擎必然行为或固定后期工序。其它输入是否自带标识必须另核来源、文件身份和真实画面，不以OCR、灰度std或模型一句话作确定归因。
- 检查范围覆盖首/中/尾、四角与上下左右条带，并保留带AI角标的旧帧作检测正对照；OCR/抽帧仅作定位，不能证明任意隐藏标记不存在。保留本期真实检查范围，不把抽帧说成逐帧人眼验收。
- 优先从已核无标raw与不含AI轨的ASS重出，避免对干净区域盲套delogo造成画面损伤。若本期raw确有标识，则按实际证据与已授权范围另处理并复核，不照搬另一片的坐标。只改后期不重训、不重新算口型，不删声音模型/参考。

### EP02 制作提速判例（2026-10-29，同条件下期目标 35-40 分钟）
- **★回迁一律远端 assemble（最大坑 25 分钟的解法）**：GPU 块产物单块 300-400MB 共约 5GB，scp 回 Mac 单线程约 1MB/s 要 80 分钟、4 路并发仍 25+ 分钟。正确做法：`scp motion/tools/same-voice-local.py 到服务器 → 远端 venv python 跑 assemble（纯 ffmpeg 拼接无 GPU 依赖）→ 只回传必要成品目录`（该次约116MB/4分钟，大小与耗时按当期实测，不固定为新片门槛）。本机已传的部分块可中途弃用不清理服务器（服务器 outputs 按清理纪律另收）
- scp 花括号多源（`host:path/{a,b,c}`）经命令 substitution 组装会静默失败且 `2>/dev/null` 吞错——多源传输用 `xargs -P 4 -I{} scp host:path/{} dest/` 显式路径；rsync 多 source 加尾斜杠在部分版本直接打 usage，别依赖
- **渲染一次链**：本例历史使用`-vf "delogo=右上,delogo=底部,ass=字幕.ass"`一次CRF17编码；CRF17已被2026-10-30最高保真要求取代，不是新片默认。现按[画质方法](references/quality-and-centering.md)一次滤镜得到无损后期母版，再派生兼容MP4，不再分"烧字幕+delogo"两代；仅确有标识才清标，必要delogo在ass前。
- **字幕与 GPU 并行**：最终WAV词锚与意群表生成cue可与GPU并行，但先核词锚内容、时间与WAV绑定，cue必须不重叠；不能靠强行令下一句start等于上句end掩盖错误对齐。后期和建包仍执行相同校验，不把“字幕准备完成”当成验收。
- GPU 推理节奏参考：约 75s/块（16 块 89.96s 成片用 20.5 分钟）；块完成数用 `outputs/ | grep -c chunk.*attempt` 监控
- 丢句/SHA 联动/合成入口判例见 laohan-yinse 整稿合成执行判例节（2026-10-29 同日沉淀）

### EP02 重制判例（2026-10-30 Jeffrey 驳回 EP02 成片，三项执行缺陷）
- **字幕出屏根因**：cue 生成后用"事后修重叠"脚本只推 ZH 层没推 EN 层→中英时间错位；长中文句（>14字）靠折行未预拆→多行+叠显溢出屏幕。**规矩：cue 生成时直接保证**（ZH/EN 同窗同起止、句 start≥上句 end、长中文句预拆成多条 cue），禁止生成后再跑修补脚本
- **EP01 质检链是每期必跑全套，不是可选**：glyph-bounds 逐条字形边界（每条字幕实际渲染边界在屏内）、negative-internal-overlap（同屏多块字幕不相撞）、最长条/多行条专项、中英实际间距。EP02 跳链→出屏才被 Jeffrey 发现。质检链命令与参数见 EP01 handoff（glyph-bounds.json/negative-internal-overlap.json 生成方式）
- **常驻标题规定执行失败**：production-guide 2026-10-29 已定"EP02 起顶部双语主题标题常驻全片、不悄悄改回3秒"——EP02 仍照抄 EP01 的 3 秒退场式。**规矩：字幕/标题制作开工前必读项目 production-guide 的常驻标题与字幕节**，不从记忆或上一期样式复制
- **制作卡硬门禁（字幕/标题）**：①读 production-guide 标题节 ②cue 生成（同步窗口+预拆长句）③EP01 质检链全套 ④含字幕区+四角的五点目视 ⑤发布包前帧差异门禁。缺任一不交付
- **2026-10-30 字号与断句纠正**：成长系列720×1280默认中文对白52、中文标题72，英文对白29、英文标题34（ASS/libass，非剪映字号；1080×1920按1.5倍等比）。实际字形、描边/阴影、手机尺寸预览和最长句复核仍必做，不靠字号数字冒通过；不合适先按意群重拆，不缩字塞长句。生成前处理中文>14字、句末孤立“的/房租”等碎片及中英语义对应，同窗生成，禁止事后单推某语言。详见[字号与断句方法](references/title-subtitle-layout.md#成长系列固定起点2026-10-30)。
