---
name: laohan-sucai
version: "2.0.0"
description: B-roll 现实视频素材供应器。支持关键词直搜或批量 manifest 检索（本地素材库 + Pexels / Pixabay / Coverr），提供 SSRF 安全流式下载、原子落盘、并发锁、FFmpeg 抽帧与人工视觉复核闭环。Use when 用户说配素材、找 B-roll、补真实场景、下载素材、审核视频素材。
---

# B-roll 素材供应器（laohan-sucai）

为视频画面检索、安全下载、抽帧并登记可授权的真实 B-roll 候选素材。适用于 HyperFrames、Motion、剪映或任意剪辑管线，不耦合特定视频框架，也不把库存素材冒充真实操作证据（PROOF）。

## 前置依赖与配置

- 需要本机安装 `node`（≥18）与 `ffmpeg` / `ffprobe`。
- 免费图库 API 申请与环境变量（`PEXELS_API_KEY` / `PIXABAY_API_KEY` / `COVERR_API_KEY` / `LAOHAN_LOCAL_BROLL_DIR`）见 `references/providers.md`；密钥放在本机环境变量或未入库的 `.env`，绝不提交进 Git。
- 缺少某个 provider key 不阻断流程：脚本自动记录 `provider_errors` 并继续检索其余可用来源。

## 常用命令（`scripts/sucai.mjs`）

### 1. 搜索候选素材

```bash
# 方式 A：命令行直接按关键词搜索（支持重复 --query；竖屏项目加 --orientation portrait）
node <skill_dir>/scripts/sucai.mjs search \
  --query "city night traffic" \
  --query "neon street" \
  --out ./assets/broll \
  --orientation portrait \
  --beat B01

# 方式 B：按批量请求 JSON（含 broll_requests 数组）搜索，并可选指定本地素材库
node <skill_dir>/scripts/sucai.mjs search \
  --source ./source-manifest.json \
  --out ./assets/broll \
  --local-library "/path/to/local-broll" \
  --orientation landscape
```

可选参数：
- `--orientation landscape|portrait|all`：画幅方向筛选（默认 `landscape`；抖音/视频号竖屏用 `portrait`）
- `--providers pexels,pixabay,coverr,local`：限定来源（无网络或仅复用本地时可传 `--providers local`）
- `--per-provider 1..50`：每个来源返回条数（默认 `4`）

输出：`素材清单.json`、`素材清单.md`、`_credits.md`（初始状态均为 `candidate_unverified`）。

### 2. 下载并自动抽帧

```bash
# 下载选中候选并由 FFmpeg 抽取缩略图供人工/多模态实看
node <skill_dir>/scripts/sucai.mjs download \
  --manifest ./assets/broll/素材清单.json \
  --beat B01 \
  --candidate pexels:123456

# 若远程媒体主机不在白名单，从资产页手动下载后经 --file 走同一套探测与抽帧流程
node <skill_dir>/scripts/sucai.mjs download \
  --manifest ./assets/broll/素材清单.json \
  --beat B01 \
  --candidate pexels:123456 \
  --file "/path/to/manual.mov"
```

### 3. 视觉复核与汇总

**必须先亲眼查看生成的缩略图（`broll-assets/thumbs/*.jpg`）**，核对主体、画幅、水印、杂乱文字与事实边界后再登记结论：

```bash
# 登记通过或拒绝
node <skill_dir>/scripts/sucai.mjs verify \
  --manifest ./assets/broll/素材清单.json \
  --beat B01 \
  --candidate pexels:123456 \
  --verdict pass \
  --reason "夜景构图干净、无水印、与口播语义匹配"

# 查看当前清单汇总表
node <skill_dir>/scripts/sucai.mjs report --manifest ./assets/broll/素材清单.json
```

## 安全与一致性保证

- **网络防线**：只允许 HTTPS 访问各 provider 已核白名单主机，执行 DNS 解析校验（拦截内网/回环 IP）、连接 pinning 与逐跳重定向复核；错误日志不回显带签名 URL。
- **原子落盘与防篡改**：下载、ffprobe 探测、抽帧全在同卷 `.sucai-staging-*` 完成，任一步失败正式目录零残留；同名文件 SHA 不同拒绝原地替换；新内容不继承旧 `visual_verdict`。
- **并发锁**：`search`/`download`/`verify` 写清单阶段加文件锁并自动清理已退出进程的残留锁，多个 beat 可安全并发下载。
- **保留原格式**：`.mp4` / `.mov` / `.mkv` / `.m4v` / `.webm` 均保留原扩展名，不做后缀伪装。

## 禁止事项

- 不把文本相关度或本地文件名命中当作视觉通过；
- 不在未抽帧实看前执行 `verify --verdict pass`；
- 不爬取未授权站点，不把库存 B-roll 冒充真实产品操作演示或事实证据。

## 回归测试

```bash
node --test <skill_dir>/tests/sucai-local.test.mjs
```
