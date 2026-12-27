<div align="center">

<img src="assets/logo.svg" alt="laohan-skills" width="96" height="96">

# laohan-skills

[![GitHub stars](https://img.shields.io/github/stars/hanzhcn/laohan-skills?style=social)](https://github.com/hanzhcn/laohan-skills/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Skills](https://img.shields.io/badge/Skills-23-blue.svg)](https://github.com/hanzhcn/laohan-skills)
[![Platform](https://img.shields.io/badge/Platform-Claude%20Code%20%7C%20Antigravity%20%7C%20Codex%20%7C%20OpenClaw-green.svg)](https://agentskills.io/)

**Agent 实战技能包** — 30+ 平台内容获取与技术查证 + 短视频内容创作全流程 + 数字人与开发者效率工具

</div>

**[English](./README.en.md)** | 中文

由 [老韩AI](https://github.com/hanzhcn) 开源维护 · 抖音搜索「**老韩AI**」看实战教程 · 遵循标准 [Agent Skills](https://agentskills.io/) 规范，开箱支持 **Claude Code**、**Antigravity (Gemini)**、**Codex**、**OpenClaw** 等主流 AI 编程助手。

---

## 快速开始（强烈建议按需单装）

> **不要盲目全装**——过多闲置 Skill 会白白消耗每轮上下文 Token 并稀释路由准确率。建议先从最常用的 2–3 个开始。

```bash
# 最推荐入门组合：内容获取 + 联网技术查证
npx skills add hanzhcn/laohan-skills --skill laohan-xiazai --skill laohan-sousuo

# 内容创作者核心组合：选题 + 写稿 + 违规检测 + 多平台改写
npx skills add hanzhcn/laohan-skills \
  --skill laohan-xuanti --skill laohan-chuangzuo \
  --skill laohan-weigui --skill laohan-duopingtai

# 全量安装（23 个技能，按宿主替换 --agent 参数）
npx skills add hanzhcn/laohan-skills --agent claude-code -g -y
```

---

## 23 个技能一览

### 1. 内容获取与联网查证（3 个 · 所有用户首选）

> 覆盖日常最高频的“帮我下这个视频 / 读这个链接 / 抓评论 / 查技术报错”。

| 技能 | 核心能力 | 怎么触发 |
|------|----------|----------|
| 📥 **[laohan-xiazai](./laohan-xiazai/SKILL.md)** | **30+ 平台一站式获取**（抖音/TikTok/YouTube/B站/小红书/知乎/公众号/视频号/微博/X/Reddit）：基于 `opencli 2.2+`（含抖音 `detail`/`comments`/`mix`、公众号 `download`）+ `yt-dlp`（2026 EJS/Deno）+ 离线转写（`whisper-cli` / MLX）+ 四层智能降级链 | `"下载这个视频"` `"抓评论"` `"读一下这个链接"` `"离线转文字"` |
| 🌐 **[laohan-sousuo](./laohan-sousuo/SKILL.md)** | **开发者联网查证引擎**：官方文档 + GitHub Issues（`gh`）+ 社区心得三路检索，强制 `(verified: URL)` 溯源与版本日期标注，根治 AI 凭旧记忆瞎编 API | `"上网搜"` `"查证一下"` `"先查再说"` `"别人怎么解决"` |
| 🔍 **[laohan-douyinsousuo](./laohan-douyinsousuo/SKILL.md)** | **抖音关键词搜索与结构化取证**：复用已登录 OpenCLI 完成预检、检索与证据输出，不维护第二套浏览器 | `"抖音搜索 xxx"` `"搜一下抖音关于 xxx"` |

<details>
<summary>查看 laohan-xiazai 四层降级链（能浅不深，按成本递增）</summary>

```text
Layer 1 平台直连   → opencli 2.2+（抖音/B站/小红书/知乎/公众号/YouTube） / yt-dlp（+Deno EJS） / agent-reach
Layer 2 网页直读   → web_reader / AnySearch extract / Jina Reader（免浏览器秒级正文提取）
Layer 3 真登录态   → huashu-chrome MCP（复用日常 Chrome 登录态与站点经验） → web-access（CDP 接管）
Layer 4 自动化驱动 → Playwright / Crawl4AI（本地结构化提取） / browser-use
```

</details>

---

### 2. 短视频内容创作全流程（12 个 · 选题 → 写稿 → 审核 → 视觉 → 编排）

```text
laohan-xuanti → laohan-chuangzuo → laohan-weigui → laohan-jiaozhun → 封面 / 分镜 / PPT / 录屏 / Motion → laohan-duopingtai
    选题              写稿             违规检测          盲评校准                视觉与出片                      多平台分发改写
```

| 技能 | 一句话说明 | 怎么触发 |
|------|-----------|----------|
| 🔥 **[laohan-xuanti](./laohan-xuanti/SKILL.md)** | 老韩选题五步法（扫爆款 → 剔假爆款 → 看重复 → 定角度 → 验收藏），结合热榜与抖音实证定题 | `"找选题"` `"抓热点"` `"今天做什么"` |
| ✍️ **[laohan-chuangzuo](./laohan-chuangzuo/SKILL.md)** | 统一口播创作引擎（支持录屏、URL 队列、大纲、原始文本、自由主题 5 种输入；与 `laohan-xuanti` 配套使用） | `"写口播稿"` `"视频转口播稿"` |
| 🛡️ **[laohan-weigui](./laohan-weigui/SKILL.md)** | 抖音文案 9 类违规风险扫描（引流/极限词/医疗金融承诺/低质/引战等）+ 直接可用的替换建议 | `"检测违规"` `"看看有没有违规词"` |
| 📊 **[laohan-jiaozhun](./laohan-jiaozhun/SKILL.md)** | 教程/观点稿独立七维盲评，冻结发布前预测并与实绩对照校准 | `"给本期打分"` `"盲评校准"` |
| 🔄 **[laohan-duopingtai](./laohan-duopingtai/SKILL.md)** | 将一篇口播稿快速适配改写为抖音、小红书、公众号三平台版本 | `"多平台改写"` `"转小红书版"` |
| 🎨 **[laohan-fengmianqiuzhi](./laohan-fengmianqiuzhi/SKILL.md)** | 秋芝 03KV 视觉封面体系：选 1 个语义最匹配模板，同步生成 3:4 / 4:3 / 16:9 三尺寸封面 | `"做封面"` `"生成封面提示词"` |
| 🖼️ **[laohan-fengmianzhuzige](./laohan-fengmianzhuzige/SKILL.md)** | 柱子哥三层合成封面体系（无字背景板 + 真人照片层 + Remotion 材质文字层，3:4 原生） | `"柱子哥封面"` |
| 🎬 **[laohan-fenjingtishici](./laohan-fenjingtishici/SKILL.md)** | 生成适配 FLUX / SDXL / Gemini 的分镜图片提示词并校验拆分 | `"生成分镜提示词"` `"拆分镜"` |
| 📑 **[laohan-notebooklm](./laohan-notebooklm/SKILL.md)** | 明确授权时通过 NotebookLM 将口播稿生成中文幻灯片图片（直接进剪映） | `"用 NotebookLM 做 PPT"` |
| 🎥 **[laohan-luping](./laohan-luping/SKILL.md)** | 口播稿转 CLI + 浏览器自动录屏脚本（ffmpeg + Playwright → 1080p MP4） | `"录制教程"` `"浏览器录屏"` |
| 🎬 **[laohan-daoyan](./laohan-daoyan/SKILL.md)** | V5.1 原生 Remotion 导演预制入口（初稿发散与最终复审共用状态） | `"做导演初稿"` |
| 🤖 **[laohan-motion](./laohan-motion/SKILL.md)** | 数字人 × Motion 模板端到端出片总入口 | `"做 motion 视频"` |

---

### 3. 数字人与视频运营工作流（6 个 · 进阶配套）

| 技能 | 一句话说明 | 怎么触发 |
|------|-----------|----------|
| 🧑‍🎤 **[laohan-laowai](./laohan-laowai/SKILL.md)** | 复刻博主数字人全流程总控（形象、配音、同声口型、双语字幕与交付） | `"复刻老外博主"` `"数字人全流程"` |
| 🎙️ **[laohan-yinse](./laohan-yinse/SKILL.md)** | 声音资产工作流：优先复用已验模型、缺失先恢复、首次缺模型再 CosyVoice3 微调与录音稿设计 | `"克隆音色"` `"出录音稿"` |
| 🎯 **[laohan-pingfen](./laohan-pingfen/SKILL.md)** | 发布包双门 10 维爆款预测评分 + 发布后真实数据自校准闭环 | `"视频爆款评分"` `"评分校准"` |
| 🧭 **[laohan-bianpai](./laohan-bianpai/SKILL.md)** | 口播工作流状态路由与机械 Gate 检查，只报告唯一下一步 | `"检查本期进度"` `"工作流下一步"` |
| 📦 **[laohan-sucai](./laohan-sucai/SKILL.md)** | 按导演 source manifest 检索、下载并视觉复核可授权 B-roll 素材 | `"找 B-roll"` `"配素材"` |
| 📈 **[laohan-yunying](./laohan-yunying/SKILL.md)** | 抖音作品发布登记、数据回收与评论洞察复盘 | `"抓作品数据"` `"复盘评论"` |

---

### 4. 开发者辅助工具（2 个）

| 技能 | 一句话说明 | 怎么触发 |
|------|-----------|----------|
| 🔎 **[laohan-shencha](./laohan-shencha/SKILL.md)** | 技术文档外部声明与口播稿事实主张深度联网核验（默认只读，不乱改文风） | `"深度审查"` `"核验口播事实"` |
| 🔄 **[laohan-gengxin](./laohan-gengxin/SKILL.md)** | 扫描 npm / brew / pip / uv / GitHub / skills 版本差异，出编号报告、确认后才更新 | `"检查更新"` `"看看哪些该更新"` |

---

## 按需单装命令速查

```bash
# 内容获取与查证
npx skills add hanzhcn/laohan-skills --skill laohan-xiazai
npx skills add hanzhcn/laohan-skills --skill laohan-sousuo
npx skills add hanzhcn/laohan-skills --skill laohan-douyinsousuo

# 创作与审核
npx skills add hanzhcn/laohan-skills --skill laohan-xuanti --skill laohan-chuangzuo
npx skills add hanzhcn/laohan-skills --skill laohan-weigui
npx skills add hanzhcn/laohan-skills --skill laohan-duopingtai
npx skills add hanzhcn/laohan-skills --skill laohan-fengmianqiuzhi
npx skills add hanzhcn/laohan-skills --skill laohan-fengmianzhuzige
npx skills add hanzhcn/laohan-skills --skill laohan-fenjingtishici
npx skills add hanzhcn/laohan-skills --skill laohan-luping

# 开发者工具
npx skills add hanzhcn/laohan-skills --skill laohan-shencha
npx skills add hanzhcn/laohan-skills --skill laohan-gengxin
```

---

## 配套前置工具（按需安装，无需全装）

| 工具 | 推荐安装命令 | 增强哪些技能 |
|------|-------------|-------------|
| [opencli](https://github.com/jackwener/opencli) (≥ 2.2) | `npm i -g @jackwener/opencli` | `laohan-xiazai`（抖音/B站/小红书/知乎/公众号/YouTube）、`laohan-douyinsousuo` |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) + [Deno](https://deno.com/) | `brew install yt-dlp deno`（或 `pip3 install -U "yt-dlp[default,deno]"`） | `laohan-xiazai`（YouTube 2026 高清流需 Deno 或 `--js-runtimes node` 解 EJS） |
| [ffmpeg](https://ffmpeg.org/) | `brew install ffmpeg` | `laohan-xiazai`、`laohan-chuangzuo`、`laohan-luping`、`laohan-yinse` |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) / `mlx-whisper` | `brew install whisper-cpp` | `laohan-xiazai` / `laohan-chuangzuo` 本地离线转写 |
| [GitHub CLI (`gh`)](https://cli.github.com/) | `brew install gh` | `laohan-sousuo`（直接搜 GitHub Issues / Releases） |
| [Playwright](https://playwright.dev/) | `npm i -g playwright && npx playwright install chromium` | `laohan-xiazai` 浏览器兜底、`laohan-luping` 浏览器录屏 |
| [NotebookLM CLI](https://github.com/jacob-bd/gemini-notebook-mcp-cli) + `poppler` | 按上游安装 + `brew install poppler` | `laohan-notebooklm` |

---

## 设计理念：为什么这里不含“重型规则技能”？

我们把通用开发治理和业务能力彻底解耦（**全局守红线、项目写事实、工具按需用、模型主路径**）：
- 私有开发治理只保留一份 ~26 行的全局 `AGENTS.md` 红线 + 4 个极简按需工具（`review` / `shouwei` / `jiaojie` / `chushihua`）和确定性 Git/Shell 安全钩子；
- 本公开仓只放真正扩展模型外部能力与创作方法论的实战技能，零官僚仪式，拿来就能用。

---

## 独立工具与实用文档

- **微信视频号下载工具（Mac + Windows 安装包）**：👉 [GitHub Releases](https://github.com/hanzhcn/laohan-skills/releases)
- **常青配置文档**：
  - [CLAUDE.md 配置四原则](./docs/claude-md-guide.md) — 想清楚再动手 / 精简优先 / 克制改动 / 目标驱动
  - [Claude Code + 智谱 GLM 接入指南](./docs/claude-code-glm.md) — 环境变量、thinking、超时与模型切换
  - [Chrome Gemini 侧边栏修复](./docs/gemini-sidebar-fix.md) — Mac + Windows 双平台脚本
  - *(历史存档：[claude-mem + LiteLLM](./docs/claude-mem-litellm.md) · [ECC 插件指南](./docs/ecc-plugin-guide.md)，维护者本机已分别停用 LiteLLM 与卸载 ECC，留档供参考)*

---

## 关于

我是 **老韩AI**，用 AI 工具做内容创作与个人效率工程的实践者。这套技能包全部来自日常真实生产环境——踩过的坑、验证过的参数与降级路径都直接沉淀在里面。

如果对你有帮助，欢迎点个 ⭐，抖音搜索「**老韩AI**」看更多实战演示。

---

<div align="center">

[MIT License](./LICENSE) · 自由使用 / 修改 / 再分发 · Made by [老韩AI](https://github.com/hanzhcn)

</div>
