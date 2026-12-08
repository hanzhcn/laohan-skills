---
name: laohan-pingfen
metadata:
  version: "1.3.0"
description: 视频爆款评分与自校准闭环。发布前对成片发布包打预测分（双门模型 10 维 rubric），发布后用真实数据打实际分（账号分位基准），复盘时对比预测 vs 实际校准评分机制本身。Use when 用户说给视频评分、打分、爆款预测、评分校准、发布前自评、复盘评分准不准，或视频制作交付链要求出 score_report。
---

# laohan-pingfen — 视频爆款评分与自校准闭环

三个模式一个闭环：**PREDICT（发布前预测分）→ ACTUAL（发布后实际分）→ CALIBRATE（校准机制本身）**。评分不是打完就完——不看真实数据评判机制准确度、不持续修正权重的评分 = 占星，禁止。

## 触发 / 反触发

- 触发：视频制作完成交付发布包时（预评）；48h/7d 数据回收后（实评）；复盘任务中对比预测与实际（校准）；用户要求给已发布视频补评/全量评分。
- 反触发：稿子层 rubric 评分走 cheat-on-content（cheat-predict/cheat-score，评的是**稿件潜力**）；laohan-pingfen 只评**成片发布包与线上表现**，两层互补不互代。episode 接 cheat 校准 lane 的路由归 laohan-jiaozhun。

## 输入 / 数据链

- PREDICT 输入：发布包五文件（成片/三平台文案/封面）+ 标题候选 + 当期质量门回执（字幕/口型/weigui/封面审——引用结果，不重评）。
- ACTUAL 输入：平台真实数据。**不新建数据通道**——按项目合同走既有链路：amy-data-readback（CDP9333 创作者中心）/ laohan-yunying / opencli douyin；快照与登记点真源 = publish-record.json `data_pulls` + gap-analysis。13h 内读数无判定效力（EP08 判例），48h 起主判，7d 终判。
- baseline：账号已发布作品全量分布（`docs/ops/pingfen/baseline.json`，脚本重算）。

## 三模式

### 1. PREDICT — 发布前预测分

评分对象 = 发布包（标题+封面+成片+文案），rubric 真源 `references/scoring-rubric.md`（版本化，当前生效版本记录在项目 `docs/ops/pingfen/rubric.json`）。执行者按 rubric 逐维打 0-5 分并留一行理由，`scripts/pingfen.py score` 合成总分与档位。

产出 `docs/ops/pingfen/predictions/<EP>.json`：
- **immutable**：写入后预测段不可改（发现错只准在 notes 追加勘误，不得改分——防事后作弊，同 cheat-predict 预测段纪律）。
- 发布包接入：build-pubpk 带 score_report；飞书交付消息附评分行。

### 2. ACTUAL — 发布后实际分

`scripts/pingfen.py actual` 从快照/登记数据计算：主指标相对账号历史分位（播放 45% + 千播转发 25% + 千播评论 15% + 2s跳出反向 10% + 千播赞藏吸粉 5%），产出等级 S/A/B/C/D + 结构诊断（入口/裂变/互动哪层强弱）。产出 `actuals/<EP>.json`。

预评包含 `experiment_readings` 时，保持预测文件原样。在对应时窗的数据快照逐项记录观测值、判定和证据，将复盘台账中的结果链接指向快照。保留 48h 主判与 7d 终判各自的读数。

### 3. CALIBRATE — 校准机制本身

`scripts/pingfen.py calibrate` 对比预测档 vs 实际档：|差|=0 → CALIBRATED；≥1 档 → OVER/UNDER-ESTIMATED；≥2 档 → 强制归因。归因 = 找出被数据证伪的高分维度（例：F1 转发对象打了 4 分、实际千播转发垫底 → F1 的打分锚失准）。产出权重调整提案（±0.02 步长、单版本≤3 维）。

只有十维齐全且每维分值有效（0–5 的有限数字）的预测参与校准。历史部分评分文件（缺维计 0 合成的旧记录）`report` 照常可读并标「部分评分（非正式）」，`calibrate` 跳过它们并列在 `skipped_partial`；键在但分值无效（bool、字符串、null、NaN/Infinity、越界）的记录同样跳过，列在 `skipped_invalid` 并附原因。两类都不计入校准率、相关系数和归因待办。

**生效路径**：提案写 `calibration-log.jsonl` → 按"10 分钟未回复自行确认"项目条款生效 → rubric 版本 +1 → **回测不退化才合入**（对全历史 backtest，已证爆款必须仍居最高档）。有效样本≥30 后可评估数据驱动权重拟合（当前小样本纯 rubric，参考 clipforge MIN_SAMPLES 门禁——样本不足不硬拟合）。

### 回溯校准（backtest）

机制新建或 rubric 改版时，用 rubric 给历史已发布视频的发布包打分，与真实数据对比验证区分度（例：17 倍差爆款应显著最高分、塌方期应低分）。backtest 不通过 = rubric 区分度不足，禁止定稿。

**正式回测只用可追溯的十维有效预测**。`backtest --data <json> --expect-top <EP> --expect-bottom <EP>` 的每一行是 `{"episode", "log_plays", "prediction"}`，`prediction` 指向该期的预测文件（相对路径先按数据文件所在目录找）。相对路径只按数据文件所在目录解释，不退回当前工作目录。脚本先逐行读文件并校验十维分值，每一期只计一次：行的 `episode` 必须与预测文件记录的 `episode` 一致，同一期或同一文件出现两次都拒绝。全部合格后才计行数（≥4）、相关系数和首尾极值；任何一行缺 `prediction`、文件不是十维有效的 PREDICT 记录、期对不上或重复，整体 `ERROR:`（`DUPLICATE_EPISODE`、`DUPLICATE_PREDICTION_FILE`、`PREDICTION_EPISODE_MISMATCH`、`PREDICTION_FILE_NOT_FOUND` 等具名）非 0 退出、不出结果，报错只报期名和原因，不回显文件内容。行里另写 `total` 或自称完整的字段不参与判断。

正式判据不取文件里外部给的总分：先用当前 `score` 的合成合同（各维 分值/5 × 权重，×100，一位小数）对十维分值验算，文件的总分和档位与之一致才沿用；不一致（手改过总分或档位、旧 rubric 权重）就用十维分值的当前合成值，结果里加 `totals` 逐行列出 `stored_total`、所用 `total` 和 `total_source=RECOMPUTED`，并带 `notice`。

旧的三字段汇总 `[{episode, total, log_plays}]` 用 `--exploratory` 读：只出相关性与首尾，输出 `mode=EXPLORATORY`、`formal=false`、`pass=null`，只用于与历史统计比较，不能当作「回测不退化」的证据。要把旧资料转成正式回测，给每行补上对应十维预测文件的 `prediction` 路径；该期没有十维预测的，先用 `score` 重评。

### CLI 用法（`scripts/pingfen.py`，纯 stdlib）

- `score --episode <EP> --dims dims.json --rationale rationale.json [--created-at <ISO-8601>] [--notes …] [--allow-missing] [--stdout-only]`：dims 是 `{维度: 0-5 分}`；rationale 是 `{维度: 一句话理由}`，写入预测文件的 `dimension_rationale`，`report` 的依据列读它。不带 `--rationale` 仍可评分（旧调用兼容），报告依据列显示「未记录理由」；带了则每个已评分维度都必须有非空理由，缺则非 0 退出（`--allow-missing` 显式放行照常评分，报告保留依据缺失警示）。
- **缺维不是正式评分**：十维没给齐时不带 `--allow-missing` 非 0 退出。带了也只得到非正式预览：stdout 输出 `mode=PREDICT_PREVIEW` 的 JSON，显式列出 `missing_dimensions`，`total`/`grade` 为 null，不写 `predictions/`，同 episode 补全十维后可正常出正式预测。一个维度都没打分时无论带不带 `--allow-missing` 都非 0 退出、不写任何文件。缺维与缺理由是两件事：十维齐全只缺理由，仍按上一条走正式评分。
- 未传 `--created-at` 时写入生成当时的本地 ISO-8601 时间（不再写 `UNSET`）；显式传入则原样保留。已有 `UNSET` 旧预测照常可读，不改历史。
- 维度分必须是有限数字且在 0–5：bool、字符串、null、NaN/Infinity 一律 `ERROR:` 非 0 退出，不写预测文件。
- `actual --data data.json --baseline baseline.json [--stdout-only]`：`plays` 必须是正整数读数（bool/字符串/非有限/0/负数/小数/超出计数范围一律 `ERROR:` 非 0 退出，不写 actual）。平台无数据或 0 播放不出正式等级，按「失败与边界」记 `PENDING(window)`。`bounce_2s`、`completion_rate` 是 0–100 的百分率；`share_k`、`comment_k`、`like_fav_follower_k` 是非负数，类型或范围不对同样非 0 退出。
- `calibrate [--predictions predictions] [--actuals actuals]`：只用十维有效预测，缺维的进 `skipped_partial`，分值无效的进 `skipped_invalid`；一对都没有时非 0 退出。
- `backtest --data backtest.json --expect-top <EP> --expect-bottom <EP> [--tolerance 2.0] [--exploratory]`：正式模式每行带 `prediction` 路径并逐行校验十维分值、期绑定与不重复，总分按当前合成合同验算，输出 `mode=BACKTEST` 与 `pass`；`--exploratory` 读旧三字段汇总，只出相关性与首尾，`pass` 为 null。

## 硬规则

1. 预测段 immutable；ACTUAL 数据必须来自真实回收链路，禁止编造/外推冒充实测。
2. 校准必须留下预测-实际对照与归因记录（`calibration-log.jsonl`），无记录不得宣称已校准。
3. rubric 权重只能经 CALIBRATE 流程变更（版本化+回测），禁止拍脑袋直接改权重。
4. 脚本负测：`pingfen.py` 对缺输入/非法档位/越界权重必须非 0 退出；预测文件已存在时 `score` 拒绝覆盖（FORCE 不存在）；维度分不是有限数字（含 bool）、`actual` 的非正/非整数/超范围播放与越界比率同样非 0 退出，且不留下预测或 actual 文件。零维评分非 0 退出；缺维的 `--allow-missing` 只出预览、不落盘。
5. 评分与发布解耦：低分不自动拦截交付（交付门是各质量硬门），评分是预测与学习工具；高风险信号（如 D 档预测+关键维度 0 分）在交付消息中显著提示 Jeffrey。

## 失败与边界

- 数据缺（48h 未到/未回收）：ACTUAL 标 `PENDING(window)`，禁止用 13h 内读数出正式等级。
- 样本不足：baseline 分位在 N<8 时降级为秩参考并标注；等级判定附带样本量。
- 新账号冷启动：无历史基线 → 实际分只报绝对结构与外部基准（如有），等级标 `NO_BASELINE`。

## 完成证据

- PREDICT：predictions/<EP>.json 落盘 + 桌面发布包含 EPxx-评分.md（report 子命令）+ 飞书交付消息带评分行 + 窗口汇报含评分。
- ACTUAL：actuals/<EP>.json + 数据窗口与来源标注。
- CALIBRATE：calibration-log.jsonl 追加记录（含 backtest 区分度结论）。
