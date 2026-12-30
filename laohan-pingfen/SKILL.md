---
name: laohan-pingfen
version: 2.0.0
description: 短视频爆款评分、发布前盲评预测与发布后自校准闭环。通过可配置的双门 10 维 rubric 锁定发布前不可变预测，发布后按账号历史分位计算实际分，并在复盘时执行档差校准、历史回测与「吸引错了谁」受众错位归因。Use when 用户说给视频评分、打分、爆款预测、盲评校准、发布前自评、复盘评分准不准。
---

# laohan-pingfen — 短视频预测评分与自校准闭环

三个模式构成一个真实闭环：**PREDICT（发布前不可变盲评）→ ACTUAL（发布后账号分位实绩）→ CALIBRATE / BACKTEST（校准机制本身）**。只打分不对照真实播放与互动数据回校的评分毫无意义。

## 适用边界

- **适用**：发布前对口播稿或成片发布包（标题 + 封面 + 文案 + 成片）做盲评预测；发布后 48h / 7d 回收真实数据算出实际分与三层诊断；复盘时校验评分体系是否失准并调整权重。
- **不拦截交付**：评分是预测与学习工具，低分用于提醒优化方向，不替代合规/画质等硬质检门。
- **严禁编造实测**：13h 内早期冷启动数据或 0 播放/平台未更新数据不得出正式实际等级，记 `PENDING(window)`。

## 三阶段工作流

### 1. PREDICT — 发布前盲评与不可变锁定

- **独立盲评防锚定（吸收盲评校准纪律）**：尽量在新上下文里仅提供待评发布包与 rubric（不附带作者的创作辩解或事后情绪），要求逐维打 `0–5` 分并附带**引用稿内/画面原话的一句话依据**。
- **可配置 Rubric**：默认使用 `references/scoring-rubric.md` 定义的通用双门 10 维权重；也支持通过 `--rubric <rubric.json>` 传入账号自定义维度和权重（权重和必须为 `1.0`）。
- **不可变冻结**：已开拍或已发布的作品不得补伪造“发布前预测”；`score` 落盘的 `predictions/<EP>.json` 拒绝覆盖，发现勘误只能在 `notes` 另行记录，杜绝事后改分。

### 2. ACTUAL — 发布后账号分位实际分

- **建立账号基线**：先用账号在架历史作品快照跑 `baseline` 生成 `baseline.json`（样本量 `N < 8` 时降级为秩参考；冷启动零历史时标 `NO_BASELINE`）。
- **分位实评**：主判窗口 `48h`，终判 `7d`。`actual` 按账号历史分位计算实际分（默认权重：播放 45% + 千播转发 25% + 千播评论 15% + 2s 跳出反向 10% + 千播赞藏吸粉 5%）并输出入口/裂变/互动三层诊断。
- **缺失指标诚实处理**：若部分次级指标（如 `bounce_2s`、`share_k`）平台未提供，脚本会动态归一化可用指标权重并在输出里显式标出 `missing_metrics`，绝不静默按 0 填补虚高得分。

### 3. CALIBRATE / BACKTEST — 校准权重与「吸引错了谁」归因

- **档差校准**：`|预测档 - 实际档| = 0` 记 `CALIBRATED`；差 1 档记 `OVER/UNDERESTIMATED`；差 `≥ 2` 档强制进入归因待办，可用 `--log calibration-log.jsonl` 追加落盘校准记录。
- **「吸引错了谁」评论错位归因法**：当某期高估 `≥ 2` 档时，除了核对被数据证伪的高分维度，还要把真实评论者画像与预期目标受众并排比对，沿 **选题承诺 → 标题/封面展示 → 前 5 秒承接** 回溯最早出现受众错位的一环（例如标题把泛娱乐观众骗进来、前 5 秒却讲硬核工具，导致高跳出/低转发）。
- **权重变更与回测红线**：调整 rubric 权重须先做全历史 `backtest`（仅接受绑定真实预测文件的记录，自动复算总分防手改），确认 Spearman 秩相关不退化且已知最高/最低案例不倒挂，再升版生效。

## CLI 用法（`scripts/pingfen.py`，纯 Python stdlib）

```bash
# 1. 生成账号历史分位基线
python3 <skill_dir>/scripts/pingfen.py baseline --snapshot works.json --out baseline.json

# 2. 发布前盲评打分（十维齐全 + 逐维依据，防覆盖；可加 --rubric custom.json）
python3 <skill_dir>/scripts/pingfen.py score \
  --episode EP01 --dims dims.json --rationale rationale.json \
  --out predictions/EP01.json

#    缺维预览（不写 predictions，不生成正式总分与档位）
python3 <skill_dir>/scripts/pingfen.py score \
  --episode EP01 --dims partial.json --allow-missing

# 3. 导出可读评分卡 Markdown
python3 <skill_dir>/scripts/pingfen.py report --prediction predictions/EP01.json --out EP01-score.md

# 4. 发布后计算实际分与三层结构诊断
python3 <skill_dir>/scripts/pingfen.py actual \
  --data actual-input.json --baseline baseline.json --out actuals/EP01.json

# 5. 批量校准并追加校准日志
python3 <skill_dir>/scripts/pingfen.py calibrate \
  --predictions predictions --actuals actuals --log calibration-log.jsonl

# 6. 正式历史回测（每行绑定 prediction 路径，校验维度与复算总分）
python3 <skill_dir>/scripts/pingfen.py backtest \
  --data backtest.json --expect-top EP06 --expect-bottom EP03
```

自定义 `--rubric <file.json>` 支持两种简洁格式：
- 仅权重：`{"version": "v2.1", "dimensions": {"T1": 0.15, "T2": 0.10, ...}}`
- 权重+显示名：`{"version": "v2.1", "dimensions": {"T1": {"weight": 0.15, "name": "标题冲突力"}, ...}}`

## 校验与测试

修改脚本或默认权重后，运行本 skill 自带测试：

```bash
python3 -m unittest discover -s <skill_dir>/tests -v
```
