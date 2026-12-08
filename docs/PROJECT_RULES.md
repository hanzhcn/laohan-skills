# laohan-skills 项目合同

开工先完整读取 `~/.agents/AGENTS.md`，按任务读取 `~/.agents/DEV_RULES.md` 的适用章节及对应 Skill。

本合同规定本仓的业务规则与维护要求。工程接续按 D-198 以 `STATUS.md` 为唯一状态真源，由本项目正式 writer 登记当前任务，证据按需进入 `docs/handoff/`。episode 业务状态由对应视频项目合同管理。已有在途任务沿用已绑定的审批、复核和验收，显式迁移后切换。

复审继承：~/.agents/DEV_RULES.md §4

本仓 canonical 为 main，integration=direct，见 `.governance/project.json`。负责人按适用验证和复核集成任务候选，精确暂存、提交并同步已授权的 GitHub 远端。Skill 安装、打包和发布依现有单独授权。入口文档使用共享 `project-state.py --check` 验证，真实 Skill 修改按其合同选择检查。

# laohan-skills project rules

## Motion任务先分流

`laohanvideo`的MotionGit模板任务统一从 `laohan-motion/SKILL.md` 接续，选题、写作与制作按其真实阶段会话执行；下方“Talking-head video workflow”的episode、原生导演/renderer、旧当前期与历史技能名不作为Motion指令。Motion各阶段专业skill入口及适配边界只在laohan-motion维护，不创建原生episode补门，也不从本文件的历史生产叙述推断本期状态；任务状态以视频项目STATUS为准。

## Brand name

- 对外品牌名统一为 `老韩AI`。所有口播稿、封面提示词、系列标签、安装器标题和后续生成内容不得再使用旧名“寒武纪AI”或“寒武纪说AI”。

## Talking-head video workflow

真人口播动画默认采用 CODEX_DIRECT + Remotion：

- 新episode的导演预制默认调用`laohan-daoyan` v2.1.3：它只读取视频项目当前`method-v5.json`和`director-state-v5.md`。第一请求先从内容发散2—3个在视觉隐喻、空间组织、运动逻辑或素材角色上本质不同的完整方向，方向形成后才按需读取最小范围Plugin知识，再统一收敛；第二请求只做最终复审，对真正值得增强的位置内部发散2—3个本质不同的候选。非穷尽技术搜索地图只提醒搜索维度，不是必选清单，未入选候选不落盘。两请求都停在`WAITING_FOR_FOOTAGE`。完成时必须同步本期`_status.md`，并在最后一次写入后实时运行`bash scripts/check-episode-contract.sh episodes/<slug> config`；不能用开始时PASS或干净Git代替episode准入。它不得剪辑、生成clean/SRT、写旧beat-sheet/EDL/motion-plan、实现Remotion或渲染。旧METHOD_LAB只在Jeffrey明确要求历史路线时读取`laohan-daoyan/references/method-lab-legacy.md`。
- ⑧—⑪由同一个 Codex 任务连续完成：完整观看原片并剪辑、写direct brief与按需source manifest、直接实现Remotion、渲染完整candidate并交Jeffrey观看。`laohan-donghua`、AST、双renderer与proposal/extension/seal只用于Jeffrey明确发起的METHOD_LAB或历史episode。
- `laohan-sucai/SKILL.md`：⑩仅在 source manifest 有真实 PROOF/BROLL 请求时供应 provider/license/source/SHA 完整且 visually_verified 的本期素材；无请求标 not_applicable，不创建空素材任务。
- `laohan-bianpai/SKILL.md`：全流程的唯一状态路由器；从 `laohanvideo` 根目录运行，按 artifact + mechanical gate 报告唯一下一步。⑫上传/预填经共享`laohan-fabu`路由到项目专用Chrome扩展和统一video-publish入口；发布事实与⑬/⑭交laohan-yunying。
- V5旧期已有pending candidate再接入V5.1时，只能使用workflow受控迁移冻结原candidate与director-state SHA；bianpai视该期D1/D2为历史兼容完成并停在`JEFFREY_REVIEW`，不得倒退覆盖已生成样片。
- episode 存在且通过 workflow `verify-episode-supersession.mjs` 的 `supersession-record.json` 时，bianpai 必须优先返回 `SUPERSEDED` 并拒绝 vendors/status/next/check；不得覆盖旧 executor lock 或把作废期迁移到新 runtime。
- `laohan-jiaozhun/SKILL.md`：只把 episode 接到上游 `cheat-on-content`，不能保留本地教程型评分公式。教程与观点内容必须分开 calibration lane；state 迁移只允许先 dry-run。
- `laohan-yunying/SKILL.md`：发布事实与⑬/⑭的抖音运营编排器；保存publish-record、数据快照和评论洞察，再交upstream cheat-publish/retro。上传/填表由独立发布适配器执行，默认最终发表由Jeffrey确认，本期完整授权例外按视频项目发布合同；运营skill不自动发布、回复或改预测。
- ①的 experiment 必须预先声明合法 `metric_keys` 和 T+N 窗口；⑬只有匹配该窗口、播放与全部预注册指标非空的 `measurement_role: TARGET` 快照可完成，其他观测只能标 `CONTEXT`，不得被 retro 当作假设结论。
- `bianpai vendors` 写 schema 3 的 `FROZEN_ON_RESUME` vendor preflight，冻结 `UP_TO_DATE|READY_LOCAL_AHEAD` 状态和 Cheat/dbskill 完整 HEAD SHA。`status/next` 只做本地 HEAD 对照；任一 HEAD 漂移或旧 schema 2 均 BLOCKED，不能猜填或静默迁移。新 episode 必须走 `sync-content-vendors.sh --new-episode` 并创建 `00-编排/executor-lock.json`；registry/runtime 漂移时进行中 schema 2 episode BLOCKED，不得刷新 preflight 静默换执行器。
- `platform-display-evidence.json` 是⑫可选的发布后展示核对；缺失不阻断，存在时必须绑定本期截图/导出、aweme、标题、封面 SHA、final SHA 和三项 MATCHED 人工结论。错绑记录必须使⑫未完成，绝不自动修正或伪造证据。
- ④ score 后只算 PARTIAL，最终盲预测 RECORDED 后才算 COMPLETE；production/final/full 不得接受 PENDING。⑧媒体/SRT、⑨时间轴/PROOF、⑪ workspace/handoff/qa-evidence 都由 workflow 机械 gate 验证。
- ③和⑤不能只凭当前稿 hash 通过：schema 2 的③还必须绑定未过期 ruleset review/expiry/scan 时间并写 `platform_guarantee: false`；⑤的 `04-深扫报告.md` 必须声明 `review_status: CLEAR` 与 `unresolved_issue_count: 0`，`04-事实核验.md` 必须声明 `fact_check_status: CLEAR`、`contradicted_count: 0`、`unverifiable_count: 0`。CONTENT_CLAIMS 在 AUTONOMOUS_RUN 不因通用 HIGH/CRITICAL 确认规则询问用户，而是回②最多三轮修订；不得伪 CLEAR。
- schema 2 NATIVE 不再用 EDL `visual.render_plan` 决定审美：⑨先写 semantic contract/art direction/parity plan/native challenge，再确定性编译 `animation-ast.json`；⑪的两个 proposal/extension 必须绑定 AST/proposal SHA、完整 state/transition 与 capability allow-list。旧 render_plan 仅保留 PARITY 兼容回归，不能作为表现上限。
- NATIVE 生产顺序必须是 proposal → `prepare-renderer-extension` → scaffold → native implementation → `seal-renderer-workspace` → base render → `apply-review-captions` → QA。未 seal workspace、renderer 内嵌字幕或缺 base/SRT/caption-style/candidate 哈希链都必须失败；Remotion/HyperFrames 的 base 都不得自行烧字幕。
- ⑪ QA 的字幕安全区和有声审片结论必须来自独立 `qa-reviews/<renderer>.json`，绑定 candidate SHA、审阅者、时间及具体说明；任何命令行 PASS 都无效。每个 selected beat 均须有 entry/middle/exit 三帧证据。
- ⑧的实际字幕必须经过 `spoken-script-variance.json` 与当前稿的事实差异审阅。任何事实偏离都回②→⑤→④，⑨不得自行解释或继续生产；仅 `CLEAR`、事实偏离为零的当前记录可放行。
- bianpai `vendors` 成功后必须为本期写入绑定 runtime lock 的 `00-编排/vendor-preflight.json`；`status/next` 缺少或检测到漂移时只能 BLOCKED，不能隐式联网或继续路由。
- ⑤必须输出当前稿/事实报告绑定的 claim ledger。每个 PROOF beat 与 proof asset 都要绑定 `SUPPORTED claim_id` 和同源 evidence；只有 URL 或本地文件不能冒充该画面已证明口播事实。
- 配套V5.1回归使用项目中真实存在的`node scripts/test-v5-director-method.mjs`和`node scripts/test-codex-direct-contracts.mjs`，并先运行`node scripts/check-workflow-runtime.mjs`；不得引用不存在的聚合脚本。修改被`workflow-runtime-lock.json`锁定的skill后必须同步更新内容SHA，否则bianpai必须BLOCKED。
- dbskill 不再由 `npx --all` 更新：完整 vendor 在 `~/Documents/dbskill`，并由 workflow 的 `sync-content-vendors.sh` fast-forward 后受管 symlink 到 Claude/Codex 通用 skills。视频 workflow 只固定调用 dbs-script-flow/dbs-resonate，条件调用 hook/ai-check/spread；其余能力见项目 `docs/dbskill-编排映射.md`。
- `laohan-daoyan` v2是V5导演预制的轻入口，不另建方法真源；实时config因registry/runtime漂移失败时必须报告阻断并停止，禁止手改lock。只有Jeffrey明确授权，才可由视频工作流的受控导演预制期迁移修复。V5仍为PILOT，真实本期candidate经Jeffrey验收前不得称为accepted或效果最优。⑩`laohan-sucai`按当前素材合同执行；`laohan-donghua`只保留METHOD_LAB历史兼容。
- `laohan-xiazai` 的抖音下载只按其 `references/douyin.md`当前路由：单条优先当前help已有的`douyin detail`，失败时短链取ID→明确绑定的已登录浏览器取实际播放器源/aweme详情；博主批量才用user-videos。旧iesdouyin SSR不作默认后备，不为单条下载全量升级工具。抖音不走YouTube/yt-dlp。对标批量文字转录用MLX未量化large-v3；需要精确停顿/词级真值仍用whisper-timestamped large-v3，实际输入/执行入口按workflow现行合同读取，不把MLX当停顿真值，避免Torch MPS异常。
- schema 2 的①由 `laohan-xuanti` 唯一主写 signals/candidates/source-health 与 `00-选题.*`；`laohan-douyinsousuo` 是可独立调用的 OpenCLI 只读取证 adapter，只写抖音证据，两者不合并、不做 programmatic skill-to-skill 调用。`screening_summary` 在同一个 candidates 文件内留下全部 signals→8—12 longlist（不足8个时全部）→短名单链路，不新增节点或第二套打分器。①至少比较两个候选，唯一 SELECTED 必须绑定 PRIMARY；平台可用时再绑定 PLATFORM_SIGNAL，平台预检/查询失败则 `platform_alignment` 与 `content_gap` 均可 `UNAVAILABLE`，不单独阻塞。历史 OpenCLI 1.8.6 记录中，`douyin search` 只有结果样本，`hashtag hot` 是全站热点，`hashtag search` 实测失败且 `hot --keyword` 不能可靠过滤，禁止反推搜索量、供给总量、增长或内容缺口。source health 仍覆盖 `DISCOVERY|DOUYIN_SEARCH|PRIMARY_PROOF` 并绑定本期结果 SHA；每个 metric key 都有正整数 T+N/DAY、方向、基线和抖音创作者中心来源。`opencli hackernews top` 是当前命令，禁止 `hackernews hot`。不得为①安装 TrendRadar/RSSHub/Obsei 或另一套浏览器/爬虫；外部项目只作设计参考。`laohan-fengmianqiuzhi` v1.21.6默认使用秋芝03KV视觉系统，从45套词典选择1个语义最匹配模板，只生成同一方案的3:4、4:3、16:9三张真实尺寸封面；不生成候选排名、额外9:16母版、排字脚本或评分流程。
- `laohan-chuangzuo` 当前方法以视频项目六步法与本skill为准：自然稿长、作者语域，无人味数量配额；Sepia融入共同六步创作。三稿与正式稿使用同一研究验收和content-units-v2创作检查，待选择只是交付阶段，旧轻合同退役；不冒充②完成或提前正式制作。
- 上游 Cheat 的 prediction anatomy 现统一为所有 calibration 阶段都写 7 组件、bucket、概率、中枢与反事实；cold-start 只降低 Confidence、拉平分布。工作流 `AUTONOMOUS_RUN` 可用 `Review Mode: AUTONOMOUS_AGENT_PROXY`，但不得伪造 Jeffrey 确认或用户覆盖。生产期与下一动作只从视频项目STATUS读取；不从技能仓历史示例恢复旧期。

## Skill 维护

- `laohan-skillcreator` 按宿主实际已加载的当前SKILL.md，先区分 `CREATE|AUDIT|SURGICAL_FIX|OPTIMIZE|UPSTREAM_REFRESH`。明确错误和原版恢复默认走最小修复，不强加评分、blind judge 或全量 held-out；只有效果优化或复杂/高影响创建才冻结 baseline 并做 held-out。治理技能已不在本业务仓相对目录；修改该 Skill 自身或更新方法时从已加载技能的真实目录运行 `scripts/check-upstreams.sh`，只选择性吸收上游有效变化并更新来源 commit，不恢复旧相对路径。
- 失败分支、checkpoint、反例和危险黑名单必须与 skill 的真实失败面/副作用成比例；不为静态分加假人工 gate、不可能 fallback 或无关危险操作。
- 创建或优化 skill 不隐含 install/package/push/publish 授权。runtime profile 先选 `portable|local`；从已加载laohan-skillcreator的真实目录运行 `scripts/test-redlight-scan.sh` 验证扫描器，字面专属路径只作 warning，由人工判断 capability branch；个人绝对路径仍 fatal。portable 声称还要在每个宣称支持的宿主实测，未测标 `UNVERIFIED`。
- `laohan-shencha` 先选 `TECH_CLAIMS|CONTENT_CLAIMS`，再选 `AUDIT_ONLY|VERIFY_AND_FIX`；以当前已加载的 `laohan-shencha/SKILL.md` 合同为准，不按版本号找旧副本。普通“审查/核验”默认只出证据，不自动改文件；只有明确修复授权或工作流合同才修改，且不得借事实核验压缩文风、模板和创作方法。

当前方法论真源：

`/Users/hanzhmacbookair/Documents/laohanvideo/docs/动画效果方法论.md`、`docs/动画生产接口规格.md` 与项目内 `animation-method/`。旧 `/Users/hanzhmacbookair/Documents/视频动画/` 只作历史实验/反例/待迁移证据，未经当前合同重验不得作为 runtime 或方法真源。不要恢复 `laohan-donghua v10` 的固定覆盖率、旧项目路径或模板规则。
