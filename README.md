<div align="center">

<img src="assets/logo.svg" alt="laohan-skills" width="92" height="92">

# laohan-skills

**老韩自用并开源的 9 个实战 AI Skills** — 从日常干活、联网查证、拆任务到短视频创作，全是真踩坑后提炼留下的顺手工具

[![GitHub stars](https://img.shields.io/github/stars/hanzhcn/laohan-skills?style=social)](https://github.com/hanzhcn/laohan-skills/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Skills](https://img.shields.io/badge/Curated_Skills-9-blue.svg)](#技能全览)
[![Platform](https://img.shields.io/badge/Works_with-Claude_Code_%7C_Antigravity_%7C_Codex_%7C_Paseo-green.svg)](https://agentskills.io/)

**[English](./README.en.md)** · **中文** · [官网 laohan.ai](https://laohan.ai) · [Skills体检](https://github.com/hanzhcn/laohan-skillsdoctor) · [提示词速查](https://prompt.hanzhenhua.com) · [数字人智能体](https://a.hanzhenhua.com) · 抖音「**老韩AI**」

</div>

---

## 为什么做这个仓库？

市面上的 Skills 动辄几十上百个，但真正每天用得上的其实没几个——装一堆用不上的不仅白耗上下文 Token，还会让 AI 选错工具。

这个仓库只留了我自己**长期高频在用、确实能补齐 AI 短板**的 **9 个精选技能**：
- **不放凑数的纯提示词壳子**：现代强模型自己就能干好的事不额外占槽位；
- **个个可独立单装、开箱即用**：零私有环境依赖，需要哪个装哪个；
- **踩过的坑直接写成工具与脚本**：比如抖音违规词正则防绕过、B-roll 安全下载抽帧、视频号解密、OpenCLI 超时退避、防 AI 凭旧记忆瞎编 API。

---

## 30 秒上手：按你的需求挑着装

> 💡 **强烈建议按需单装，不要一股脑全装。** 先挑最常用的 2–3 个，用顺手再补。

### 1. 所有用 AI 干活的人（强烈推荐这套）

```bash
npx skills add hanzhcn/laohan-skills \
  --skill laohan-xiazai \
  --skill laohan-sousuo \
  --skill laohan-leader
```

> 覆盖三大最高频痛点：**扔链接直接下视频/读文章/转文字** + **查技术问题不让 AI 瞎编** + **把一句话想法拆成可执行任务书**。

### 2. 短视频 / 自媒体创作者

```bash
npx skills add hanzhcn/laohan-skills \
  --skill laohan-chuangzuo \
  --skill laohan-weigui \
  --skill laohan-sucai \
  --skill laohan-pingfen
```

> 覆盖一条内容的完整闭环：**写口播与多平台文案** → **发抖音前扫违禁词** → **找可商用 B-roll 画面** → **发布前后打分复盘**。

### 3. 全量安装（全部 9 个）

```bash
# 按你使用的客户端替换 --agent（如 claude-code / codex / antigravity）
npx skills add hanzhcn/laohan-skills --agent claude-code -g -y
```

---

## 技能全览

### 一、日常效率 4 件套（所有人适用）

| 技能 | 解决什么痛点 | 装完直接这样对 AI 说 |
|------|-------------|---------------------|
| 📥 **[laohan-xiazai](./laohan-xiazai/SKILL.md)** | **扔链接就能拿内容**：下载 30+ 平台视频/音频/字幕/评论、抓网页正文、本地离线语音转文字（抖音、视频号、TikTok、YouTube、B站、小红书、知乎、公众号、X、Reddit 等），内置四层降级，能轻量直拿绝不乱开浏览器 | `"帮我下载这个视频"`<br>`"把这个公众号/网页正文读出来"`<br>`"把这个本地录屏离线转成文字"` |
| 🌐 **[laohan-sousuo](./laohan-sousuo/SKILL.md)** | **专治 AI 凭旧记忆瞎编 API**：查框架用法、报错归因或核验教程里的技术声明时，自动走「官方文档 + GitHub Issues（`gh`）+ 社区」三路交叉验证并搜反证，强制附 `(verified: URL)` 和版本日期，查不到直接说不硬编 | `"查证一下 yt-dlp 最新 YouTube 怎么配"`<br>`"别凭记忆，去 GitHub 查这个报错"`<br>`"帮我核验这篇部署文档里的命令对不对"` |
| 🎯 **[laohan-leader](./laohan-leader/SKILL.md)** | **把一句模糊想法变成 AI 能自己干完的任务书**：帮你在开工前把目标、不可变边界、验收标准、避坑条件和并行分工写清楚，直接丢给 `/goal` 或长任务运行，少走一半返工路 | `"帮我给 agent 写个目标任务书"`<br>`"把这个想法拆成 /goal 提示词"`<br>`"帮我把这活拆给几个 agent 并行"` |
| 🔍 **[laohan-douyinsousuo](./laohan-douyinsousuo/SKILL.md)** | **结构化搜抖音做调研**：直接复用你本机已登录的 OpenCLI，不折腾爬虫和 Cookie，内置退出码分流与平台瞬时超时自动退避重试（30s/60s），输出可复查的 JSON + Markdown 样本表 | `"抖音搜索 AI 工作流"`<br>`"搜一下抖音上关于 xxx 的视频"` |

<details>
<summary>查看 <code>laohan-xiazai</code> 内置四层降级策略（能浅不深，省时省力）</summary>

```text
Layer 1 平台直连   → opencli 2.2+（抖音/B站/小红书/知乎/公众号/YouTube） / yt-dlp（+Deno EJS） / 视频号元宝直调 / agent-reach
Layer 2 网页直读   → AnySearch extract / Jina Reader / 宿主网页直读（免浏览器秒级抽正文）
Layer 3 真登录态   → chrome-use（直接复用日常已登录 Chrome）→ web-access（CDP 接管）
Layer 4 自动化兜底 → Playwright / Crawl4AI / 显式确认后的付费兜底（如视频号 TikHub V2 + 本地解密）
```

</details>

---

### 二、短视频与数字人 5 件套（内容创作者精选）

```text
  laohan-chuangzuo   →   laohan-weigui   →   laohan-sucai / laohan-yinse   →   laohan-pingfen
 写自然口播 & 五平台稿      抖音违禁词扫描          找 B-roll / 训练声音            盲评预测与复盘校准
```

| 技能 | 解决什么痛点 | 装完直接这样对 AI 说 |
|------|-------------|---------------------|
| ✍️ **[laohan-chuangzuo](./laohan-chuangzuo/SKILL.md)** | **把素材写成“像真人在说话”的口播稿**：支持录屏、URL、大纲、原始文档和自由主题 5 种输入；严格把「已核事实（Layer A）」与「观点类比（Layer B）」分开绝不瞎编数字；含教程/观点两套骨架、可选本地+Gemini 双模型盲比融合，以及抖音/视频号/小红书/B站/公众号五平台改写规范 | `"根据这几个链接写篇口播稿"`<br>`"把这段录屏转成教程型口播稿"`<br>`"帮我改写成小红书和公众号版本"` |
| 🛡️ **[laohan-weigui](./laohan-weigui/SKILL.md)** | **发抖音前扫雷，少踩限流坑**：自带零依赖 Node 扫描脚本，覆盖引流、极限词、医疗/金融承诺、标题党、敏感、AIGC 声明、低俗、引战 9 类风险 + 手机号/微信号/收益数字正则 + `加。微。信`/繁体变形拦截；结合语境豁免（引用/否定/专业术语不瞎误报），直接给替换建议 | `"发抖音前帮我检测一下违规词"`<br>`"看看这篇稿子会不会被限流"` |
| 📦 **[laohan-sucai](./laohan-sucai/SKILL.md)** | **自动找免费可商用 B-roll 现实画面**：支持 `--query` 关键词直搜或批量 manifest，并行检索本地素材库 + Pexels / Pixabay / Coverr，支持横屏/竖屏（9:16）筛选；内置 SSRF 安全流式下载、并发锁和 FFmpeg 自动抽帧，让你亲眼看过缩略图再放进视频 | `"帮我找几段城市夜景的竖屏 B-roll"`<br>`"按清单下载并抽帧审核素材"` |
| 🎙️ **[laohan-yinse](./laohan-yinse/SKILL.md)** | **CosyVoice3 数字人声音克隆与微调实战手册**：沉淀一整套踩坑经验——复用优先于重训、无现成素材怎么写 20 分钟主动录音稿、防数据泄漏分组切段、训练六件套排坑、A/B 盲听验收，以及长段合成偶发丢尾句的确定性解法 | `"帮我出一份 20 分钟声音克隆录音稿"`<br>`"带我用 CosyVoice3 微调一个专属音色"` |
| 📊 **[laohan-pingfen](./laohan-pingfen/SKILL.md)** | **给视频建一套可自我进化的打分复盘体系**：发布前盲评打分并锁定（防事后诸葛亮），发布后 48h/7d 按账号历史分位算真实得分与入口/裂变/互动三层诊断，支持 `--rubric` 自定义权重、历史回测与「吸引错了谁」受众错位归因 | `"发布前给这条视频做个爆款盲评"`<br>`"48 小时数据回来了，复盘校准下评分"` |

---

## 更多老韩AI 公开项目 & 开源工具

除了本仓的 9 个 Skills，我还做了几个能直接免费用或在线体验的站点和开源配套工具：

| 项目 | 入口 | 一句话介绍 |
|------|------|-----------|
| 🌐 **老韩AI 官网** | [laohan.ai](https://laohan.ai) | **「一个 BOT 获客，一个 BOT 成交」**——了解数字人公域获客 + 微信私域 7×24 接待跟单的完整落地闭环、真实行业案例与合作联系方式 |
| 🤖 **数字人口播智能体** | [a.hanzhenhua.com](https://a.hanzhenhua.com) | **「少一点重复拍摄，多一点爆款复刻」**（中科数驱 × 老韩AI）——在线数字人口播制作平台，录一次形象和声音即可持续产出配音、口型、字幕成片，告别天天架相机重拍 |
| ⌘ **老韩 AI 提示词速查站** | [prompt.hanzhenhua.com](https://prompt.hanzhenhua.com) · [GitHub](https://github.com/hanzhcn/laohan-prompts) | **38 条高密度工程与深度思考 Prompt 速查站**——覆盖高频开发、前端体验、深度重构、调研学习与思辨决策，零依赖纯静态、一键填空复制，与本仓 `laohan-leader`/`laohan-sousuo` 等 Skills 搭配极佳 |
| 🩺 **Skills 体检仪表盘** | [hanzhcn/laohan-skillsdoctor](https://github.com/hanzhcn/laohan-skillsdoctor) | **本仓最佳开源拍档**——Skills 装多了容易乱？本地只读扫描 `~/.agents/skills` / `~/.claude/skills` / `~/.codex/skills`，自动按来源分类，一键揪出失效软链、插件重复副本、本地与 Git 漂移与孤儿文件 |

---

## 更多实用配置指南 & 独立工具

除了 Skills，仓库里还顺手放了几篇大家常问的实战文档和独立小工具：

- **微信视频号下载工具（Mac + Windows 成品安装包）**：👉 [GitHub Releases](https://github.com/hanzhcn/laohan-skills/releases)（打包脚本见 [installer/](./installer/README.md)）
- **常青实战文档**：
  - [CLAUDE.md 怎么写才不废话](./docs/claude-md-guide.md) — 四条核心原则与精简示范
  - [Claude Code 接入智谱 GLM 指南](./docs/claude-code-glm.md) — 环境变量、thinking、超时与模型切换实测
  - [Chrome Gemini 侧边栏修复脚本](./docs/gemini-sidebar-fix.md) — Mac + Windows 双平台一键修复
  - *(历史参考归档：[claude-mem + LiteLLM](./docs/claude-mem-litellm.md) · [ECC 插件配置笔记](./docs/ecc-plugin-guide.md))*

---

<details>
<summary>按需单装命令速查 & 配套前置工具（零门槛，装了工具会更强）</summary>

### 单个技能安装命令

```bash
npx skills add hanzhcn/laohan-skills --skill laohan-xiazai
npx skills add hanzhcn/laohan-skills --skill laohan-sousuo
npx skills add hanzhcn/laohan-skills --skill laohan-leader
npx skills add hanzhcn/laohan-skills --skill laohan-douyinsousuo
npx skills add hanzhcn/laohan-skills --skill laohan-chuangzuo
npx skills add hanzhcn/laohan-skills --skill laohan-weigui
npx skills add hanzhcn/laohan-skills --skill laohan-sucai
npx skills add hanzhcn/laohan-skills --skill laohan-yinse
npx skills add hanzhcn/laohan-skills --skill laohan-pingfen
```

### 配套前置工具（用到哪个技能再装哪个）

| 工具 | 安装命令（macOS 示例） | 增强哪些技能 |
|------|----------------------|-------------|
| [opencli](https://github.com/jackwener/opencli) (≥ 2.2) | `npm i -g @jackwener/opencli` | `laohan-xiazai`、`laohan-douyinsousuo` |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) + [Deno](https://deno.com/) | `brew install yt-dlp deno` | `laohan-xiazai`（YouTube 高清流解析） |
| [ffmpeg](https://ffmpeg.org/) | `brew install ffmpeg` | `laohan-xiazai`、`laohan-sucai`、`laohan-yinse` |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | `brew install whisper-cpp` | `laohan-xiazai` 本地离线语音转文字 |
| [GitHub CLI (`gh`)](https://cli.github.com/) | `brew install gh` | `laohan-sousuo`（直查 GitHub Issues / Releases） |

### 开发者本地回归测试

```bash
node --test laohan-weigui/tests/test-scan.mjs \
            laohan-douyinsousuo/tests/test-search-evidence.mjs \
            laohan-sucai/tests/sucai-local.test.mjs
python3 -m unittest discover -s laohan-pingfen/tests -v
python3 -m unittest discover -s laohan-xiazai/tests -v
```

</details>

---

## 一起交流 & 共建

我是 **老韩AI**，平时用 AI 工具做内容创作和个人效率开发。这里分享的所有技能都来自我的日常真实工作流——踩过什么坑、哪个参数管用、哪条路已经失效，都直接沉淀在里面，希望能帮你省下试错的时间。

- **看实战演示**：抖音搜索「**老韩AI**」
- **反馈与贡献**：用的时候遇到平台改版、脚本报错或有更好用的改法，欢迎直接提 [Issue](https://github.com/hanzhcn/laohan-skills/issues) 或 PR（见 [CONTRIBUTING.md](./CONTRIBUTING.md)）
- **觉得顺手**：欢迎右上角点个 ⭐，方便以后回来同步更新

<div align="center">

[MIT License](./LICENSE) · 自由使用、修改与再分发 · Made by [老韩AI](https://github.com/hanzhcn)

</div>
