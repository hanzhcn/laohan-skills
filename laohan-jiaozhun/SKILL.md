---
name: laohan-jiaozhun
version: "3.0.0"
description: 为当期教程稿或观点稿建立独立盲评、锁定发布前预测并对照固定窗口实绩。用于进入④、给本期打分、预测或揭盲。
---

# 稿件独立盲评

④使用新期 schema 6。先由视频项目准备匿名稿和对应内容类型的准则。原始稿、匿名稿和准则的 SHA 随版本保存。教程与观点各用自己的 ER、HP、QL、NA、AB、SR、SAT 定义及 SAT 占位规则。每项给 0–5 整数、稿内原句和理由。未有可信尺度时登记冷启动。

只有用户已许可把本次匿名稿送给已配置的模型，才可启动独立盲评。新会话只接收匿名稿、白名单准则和预登记的观察天数，关闭工具、记忆、项目指令、技能和 MCP。当前支持 macOS 上带官方签名的原生 Claude Code 的智谱官方 Coding Plan 通道。缺合格通道、隐私授权或原生回执，④保留待办。生产者传实际宿主会话 ID，可来自 CODEX_THREAD_ID、CLAUDE_CODE_SESSION_ID 或 LAOHAN_PRODUCER_SESSION_ID。

从本技能目录运行：

```bash
node scripts/blind-calibration.mjs review <episode> --authorize-external
node scripts/blind-calibration.mjs check-score <episode>
node scripts/blind-calibration.mjs freeze <episode>
node scripts/blind-calibration.mjs check-prediction <episode>
node scripts/blind-calibration.mjs check-reveal <episode>
```

1. ③后先登记真实独立评分为 PARTIAL。评分和预判出自同一轮，回执可从期外原生轨迹核对；只有实际返回的七维评分、稿内引文和冷启动声明或可检验区间有效。
2. ⑤的口播审读、事实主张与违规报告都须对应当前稿，拍摄、发布及看到实绩以前运行 freeze。每版写入 `03-盲评/predictions/<原稿SHA>.json`，`03-盲评/prediction.json` 指向当前版的相同内容。修改稿件须重评、重验⑤，留下旧版。原始预测永不追加实绩。
3. 运营按真实发布登记和①固定 T+N 采集。check-reveal 对照作品、发布时间、已冻结预测与目标窗播放量。仅有冷启动样本时，复盘记录实际观察和缺口。修订准则前留可核的多期证据。
4. 校准操作不触发上传、平台发布或采集。schema ≤5 保留原验收，明确迁移后才可进入新流程。项目复用时应提供相同的匿名化和时点检查合同，以及自己的经授权准则。

项目已按合同将 schema 6 期次移到仓外时，使用 `check-score <归档期> --archive-project <原项目>` 或 `check-prediction <归档期> --archive-project <原项目>`。二者核对原生回执中的项目身份，调用原项目的只读匿名化门。归档期不再接收评分、冻结或揭盲写入。
