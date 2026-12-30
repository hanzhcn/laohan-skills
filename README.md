<div align="center">

<img src="assets/logo.svg" alt="laohan-skills" width="96" height="96">

# laohan-skills

[![GitHub stars](https://img.shields.io/github/stars/hanzhcn/laohan-skills?style=social)](https://github.com/hanzhcn/laohan-skills/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Skills](https://img.shields.io/badge/Skills-9-blue.svg)](https://github.com/hanzhcn/laohan-skills)
[![Platform](https://img.shields.io/badge/Platform-Claude%20Code%20%7C%20Antigravity%20%7C%20Codex%20%7C%20Paseo-green.svg)](https://agentskills.io/)

**精选 Agent 实战技能包** — 多平台内容获取 + 开发者技术查证 + 长任务目标拆解 + 短视频创作与工具链

</div>

**[English](./README.en.md)** | 中文

由 [老韩AI](https://github.com/hanzhcn) 开源维护 · 抖音搜索「**老韩AI**」看实战教程 · 遵循标准 [Agent Skills](https://agentskills.io/) 规范，开箱支持 **Claude Code**、**Antigravity (Gemini)**、**Codex**、**Paseo** 等主流 AI 编程助手。

> **2026-12-30 大瘦身**：本仓从历史 23 个技能精简为 **9 个可独立单装、零私有依赖、经测试验证的核心技能**；旧单项目工作流胶水与私人配置已彻底移出公开仓。

---

## 快速开始（强烈建议按需单装）

> **不要盲目全装**——过多闲置 Skill 会消耗上下文 Token 并稀释路由准确率。建议先从最常用的 2–3 个开始。

```bash
# 最推荐入门组合：内容获取 + 技术查证 + 长任务目标拆解
npx skills add hanzhcn/laohan-skills \
  --skill laohan-xiazai --skill laohan-sousuo --skill laohan-leader

# 短视频创作者核心组合：口播创作 + 抖音违规检测 + B-roll 素材 + 评分校准
npx skills add hanzhcn/laohan-skills \
  --skill laohan-chuangzuo --skill laohan-weigui \
  --skill laohan-sucai --skill laohan-pingfen

# 全量安装（9 个技能，按宿主替换 --agent 参数）
npx skills add hanzhcn/laohan-skills --agent claude-code -g -y
```

---

## 9 个精选技能一览

### 1. 内容获取、搜索与效率（4 个 · 通用首选）

| 技能 | 核心能力 | 怎么触发 |
|------|----------|----------|
| 📥 **[laohan-xiazai](./laohan-xiazai/SKILL.md)** | **30+ 平台一站式内容获取**（抖音/视频号/TikTok/YouTube/B站/小红书/知乎/公众号/微博/X/Reddit）：`opencli 2.2+` + `yt-dlp`（2026 EJS/Deno）+ 视频号元宝桥接/TikHub V2 解密 + 离线转写（`whisper-cli` / MLX）+ 四层智能降级链 | `"下载这个视频"` `"抓评论"` `"读一下这个链接"` `"离线转文字"` |
| 🌐 **[laohan-sousuo](./laohan-sousuo/SKILL.md)** | **开发者三路查证与技术文档外部声明核验**：官方文档 + GitHub Issues（`gh`）+ 社区心得三路检索与对抗反证核验，强制 `(verified: URL)` 溯源与版本日期标注 | `"上网搜"` `"查证一下"` `"先查再说"` `"核验技术文档"` |
| 🔍 **[laohan-douyinsousuo](./laohan-douyinsousuo/SKILL.md)** | **抖音关键词搜索与结构化取证**：复用已登录 `opencli` 执行预检、瞬时渲染超时自动退避重试（30s/60s）与结构化 JSON/Markdown 输出 | `"抖音搜索 xxx"` `"搜一下抖音关于 xxx"` |
| 🎯 **[laohan-leader](./laohan-leader/SKILL.md)** | **目标任务书起草器**：把一句话想法拆成 AI Agent 可独立跑完、结果可验收的目标任务书（`/goal` 直接可跑），明晰边界、完成条件与并行分工 | `"写个任务书"` `"拆一下这个目标"` `"写个 goal 提示词"` |

<details>
<summary>查看 laohan-xiazai 四层降级链（能浅不深，按成本递增）</summary>

```text
Layer 1 平台直连   → opencli 2.2+（抖音/B站/小红书/知乎/公众号/YouTube） / yt-dlp（+Deno EJS） / 视频号元宝直调 / agent-reach
Layer 2 网页直读   → AnySearch extract / Jina Reader / 宿主网页直读（免浏览器秒级正文提取）
Layer 3 真登录态   → chrome-use（复用日常已登录 Chrome）→ web-access（CDP 接管）
Layer 4 自动化驱动 → Playwright / Crawl4AI / 显式授权付费兜底（如 TikHub V2）
```

</details>

---

### 2. 短视频创作与数字人工具链（5 个 · 创作者精选）

```text
laohan-chuangzuo  →  laohan-weigui  →  laohan-sucai / laohan-yinse  →  laohan-pingfen
   口播创作/双引擎       违规词+正则扫描         B-roll 素材 / 声音资产          盲评预测与复盘校准
```

| 技能 | 核心能力 | 怎么触发 |
|------|----------|----------|
| ✍️ **[laohan-chuangzuo](./laohan-chuangzuo/SKILL.md)** | **口播创作引擎**：Layer A/B 事实衍生分离、教程动作主线与观点冲突结构、可选双引擎（本地 + Gemini）防锚定融合及五平台发布文案规范 | `"写口播稿"` `"视频转口播稿"` `"多平台改写"` |
| 🛡️ **[laohan-weigui](./laohan-weigui/SKILL.md)** | **抖音 9 类违规风险扫描器**：内置 `scan.mjs`（支持任意单文件直扫 + 9 类关键词 + 联系方式/收益/医疗/引战正则模式 + 繁简/插字变形归一化）与语境豁免判例 | `"检测违规"` `"看看有没有违规词"` `"会不会被限流"` |
| 📦 **[laohan-sucai](./laohan-sucai/SKILL.md)** | **B-roll 现实视频素材供应器**：支持 `--query` 直搜或 manifest 批量检索（本地库 + Pexels / Pixabay / Coverr）、横竖屏筛选、SSRF 安全下载、并发锁、FFmpeg 抽帧与视觉复核闭环 | `"找 B-roll"` `"配素材"` `"审核视频素材"` |
| 🎙️ **[laohan-yinse](./laohan-yinse/SKILL.md)** | **数字人声音资产工作流**：复用 > 恢复 > 首建分流、主动录音稿设计标准、防泄漏分组切段、CosyVoice3 微调六件套、A/B 盲听验收与长段丢尾句排坑 | `"克隆音色"` `"出录音稿"` `"声音微调"` |
| 📊 **[laohan-pingfen](./laohan-pingfen/SKILL.md)** | **短视频盲评预测与自校准闭环**：可外置 `--rubric` 的双门 10 维确定性 Python 引擎（`baseline` / `score` / `report` / `actual` / `calibrate` / `backtest`），融合发布前盲评防篡改与「吸引错了谁」受众错位归因 | `"给视频评分"` `"爆款预测"` `"评分校准"` |

---

## 按需单装命令速查

```bash
npx skills add hanzhcn/laohan-skills --skill laohan-xiazai
npx skills add hanzhcn/laohan-skills --skill laohan-sousuo
npx skills add hanzhcn/laohan-skills --skill laohan-douyinsousuo
npx skills add hanzhcn/laohan-skills --skill laohan-leader
npx skills add hanzhcn/laohan-skills --skill laohan-chuangzuo
npx skills add hanzhcn/laohan-skills --skill laohan-weigui
npx skills add hanzhcn/laohan-skills --skill laohan-sucai
npx skills add hanzhcn/laohan-skills --skill laohan-yinse
npx skills add hanzhcn/laohan-skills --skill laohan-pingfen
```

---

## 配套前置工具（按需安装，无需全装）

| 工具 | 推荐安装命令 | 增强哪些技能 |
|------|-------------|-------------|
| [opencli](https://github.com/jackwener/opencli) (≥ 2.2) | `npm i -g @jackwener/opencli` | `laohan-xiazai`、`laohan-douyinsousuo` |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) + [Deno](https://deno.com/) | `brew install yt-dlp deno`（或 `pip3 install -U "yt-dlp[default,deno]"`） | `laohan-xiazai`（YouTube 2026 高清流 EJS 解密） |
| [ffmpeg](https://ffmpeg.org/) | `brew install ffmpeg` | `laohan-xiazai`、`laohan-sucai`、`laohan-yinse` |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) / `mlx-whisper` | `brew install whisper-cpp` | `laohan-xiazai` 本地离线转写 |
| [GitHub CLI (`gh`)](https://cli.github.com/) | `brew install gh` | `laohan-sousuo`（直接查 GitHub Issues / Releases） |

---

## 本地一键自验

```bash
node --test laohan-weigui/tests/test-scan.mjs \
            laohan-douyinsousuo/tests/test-search-evidence.mjs \
            laohan-sucai/tests/sucai-local.test.mjs
python3 -m unittest discover -s laohan-pingfen/tests -v
python3 -m unittest discover -s laohan-xiazai/tests -v
```

---

## 设计理念：为什么只保留 9 个？

遵循 **全局守红线、项目写事实、工具按需用、模型主路径**：
- 现代强模型已经原生擅长通用改写、简单提示词拼接与流程规划，不再用臃肿的 Prompt 壳子占用上下文；
- 单一项目的私有业务 SOP、个人账号配置与私服路径应留在各自项目仓内，不混入公开通用技能包；
- 本仓只保留**真正扩展确定性工具能力或沉淀稀缺实战方法论**的技能，个个零私货、可独立单装、开箱即用。

---

## 独立工具与实用文档

- **微信视频号下载工具（Mac + Windows 安装包）**：👉 [GitHub Releases](https://github.com/hanzhcn/laohan-skills/releases)
- **常青配置文档**：
  - [CLAUDE.md 配置四原则](./docs/claude-md-guide.md) — 想清楚再动手 / 精简优先 / 克制改动 / 目标驱动
  - [Claude Code + 智谱 GLM 接入指南](./docs/claude-code-glm.md) — 环境变量、thinking、超时与模型切换
  - [Chrome Gemini 侧边栏修复](./docs/gemini-sidebar-fix.md) — Mac + Windows 双平台脚本
  - *(历史存档：[claude-mem + LiteLLM](./docs/claude-mem-litellm.md) · [ECC 插件指南](./docs/ecc-plugin-guide.md))*

---

<div align="center">

[MIT License](./LICENSE) · 自由使用 / 修改 / 再分发 · Made by [老韩AI](https://github.com/hanzhcn)

</div>
