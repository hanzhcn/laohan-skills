<div align="center">

<img src="assets/logo.svg" alt="laohan-skills" width="96" height="96">

# laohan-skills

[![GitHub stars](https://img.shields.io/github/stars/hanzhcn/laohan-skills?style=social)](https://github.com/hanzhcn/laohan-skills/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Skills](https://img.shields.io/badge/Skills-23-blue.svg)](https://github.com/hanzhcn/laohan-skills)
[![Platform](https://img.shields.io/badge/Platform-Claude%20Code%20%7C%20Antigravity%20%7C%20Codex%20%7C%20OpenClaw-green.svg)](https://agentskills.io/)

**Production Agent Skills Pack** — 30+ platform content acquisition & verified web research + end-to-end video content creation + digital human & dev utilities

</div>

English | **[中文](./README.md)**

Maintained by [老韩AI](https://github.com/hanzhcn) · Search **老韩AI** on Douyin for walkthroughs · Follows the standard [Agent Skills](https://agentskills.io/) format and works with **Claude Code**, **Antigravity (Gemini)**, **Codex**, and **OpenClaw**.

---

## Quick Start (Install On Demand)

> **Avoid installing everything blindly** — unused skills consume prompt context and dilute tool routing. Start with the 2–3 skills you actually need.

```bash
# Recommended starter pair: multi-platform acquisition + verified tech research
npx skills add hanzhcn/laohan-skills --skill laohan-xiazai --skill laohan-sousuo

# Content creator core workflow
npx skills add hanzhcn/laohan-skills \
  --skill laohan-xuanti --skill laohan-chuangzuo \
  --skill laohan-weigui --skill laohan-duopingtai

# Install all 23 skills (replace --agent for your host)
npx skills add hanzhcn/laohan-skills --agent claude-code -g -y
```

---

## All 23 Skills

### 1. Content Acquisition & Verified Search (3 · Essential for Everyone)

| Skill | What It Does | Trigger Examples |
|-------|-------------|------------------|
| 📥 **[laohan-xiazai](./laohan-xiazai/SKILL.md)** | **All-in-one content acquisition across 30+ platforms** (Douyin, TikTok, YouTube, Bilibili, Xiaohongshu, Zhihu, WeChat, Weibo, X, Reddit): powered by `opencli 2.2+` (including Douyin `detail`/`comments`/`mix`, WeChat `download`), `yt-dlp` (2026 EJS/Deno), local offline transcription (`whisper-cli` / MLX), and a 4-tier fallback chain | `"download this video"` `"grab comments"` `"read this URL"` `"offline transcribe"` |
| 🌐 **[laohan-sousuo](./laohan-sousuo/SKILL.md)** | **Developer fact-verification engine**: 3-way retrieval (official docs + GitHub Issues via `gh` + community posts) with mandatory `(verified: URL)` citations and version/date checks | `"verify this API"` `"search issues"` `"check latest docs"` |
| 🔍 **[laohan-douyinsousuo](./laohan-douyinsousuo/SKILL.md)** | **Structured Douyin keyword search**: reuses authenticated OpenCLI without spinning up a second browser stack | `"抖音搜索 xxx"` `"search Douyin for xxx"` |

<details>
<summary>laohan-xiazai 4-Tier Fallback Chain (lightest first)</summary>

```text
Tier 1 Platform CLI  → opencli 2.2+ (Douyin/Bilibili/XHS/Zhihu/WeChat/YouTube) / yt-dlp (+Deno EJS) / agent-reach
Tier 2 Direct Read   → web_reader / AnySearch extract / Jina Reader (browserless extraction)
Tier 3 Real Session  → huashu-chrome MCP (your logged-in Chrome) → web-access (CDP fallback)
Tier 4 Automation    → Playwright / Crawl4AI (local structured extraction) / browser-use
```

</details>

---

### 2. Short-Video Content Creation Pipeline (12)

```text
laohan-xuanti → laohan-chuangzuo → laohan-weigui → laohan-jiaozhun → Covers / Storyboard / Slides / Recording / Motion → laohan-duopingtai
```

| Skill | One-Liner |
|-------|-----------|
| 🔥 **[laohan-xuanti](./laohan-xuanti/SKILL.md)** | 5-step topic decision engine (outlier scan, fake-hit filter, angle framing, save-value validation) |
| ✍️ **[laohan-chuangzuo](./laohan-chuangzuo/SKILL.md)** | Unified script engine (5 input modes: screen recording, URL queue, outline, raw text, free topic; install alongside `laohan-xuanti`) |
| 🛡️ **[laohan-weigui](./laohan-weigui/SKILL.md)** | 9-category Douyin compliance risk scan with actionable rewrites |
| 📊 **[laohan-jiaozhun](./laohan-jiaozhun/SKILL.md)** | Independent 7-dimension blind scoring, frozen pre-publish forecast, and post-publish calibration |
| 🔄 **[laohan-duopingtai](./laohan-duopingtai/SKILL.md)** | Adapt a single script into Douyin, Xiaohongshu, and WeChat Official Account editions |
| 🎨 **[laohan-fengmianqiuzhi](./laohan-fengmianqiuzhi/SKILL.md)** | Qiuzhi 03KV cover system: 1 best-fit template rendered across 3:4, 4:3, and 16:9 |
| 🖼️ **[laohan-fengmianzhuzige](./laohan-fengmianzhuzige/SKILL.md)** | 3-layer composited cover system (clean plate + portrait + Remotion typography, native 3:4) |
| 🎬 **[laohan-fenjingtishici](./laohan-fenjingtishici/SKILL.md)** | Storyboard image prompt generation & validation (FLUX / SDXL / Gemini) |
| 📑 **[laohan-notebooklm](./laohan-notebooklm/SKILL.md)** | Convert scripts into Chinese slide images via NotebookLM when explicitly authorized |
| 🎥 **[laohan-luping](./laohan-luping/SKILL.md)** | Automated CLI + browser tutorial recording (`ffmpeg` + Playwright → 1080p MP4) |
| 🎬 **[laohan-daoyan](./laohan-daoyan/SKILL.md)** | V5.1 Remotion director pre-production (draft divergence + final review) |
| 🤖 **[laohan-motion](./laohan-motion/SKILL.md)** | End-to-end digital-human × Motion template production entrypoint |

---

### 3. Digital Human & Video Operations (6)

| Skill | One-Liner |
|-------|-----------|
| 🧑‍🎤 **[laohan-laowai](./laohan-laowai/SKILL.md)** | End-to-end digital-human creator pipeline (persona, voice, same-voice lip-sync, bilingual captions, delivery) |
| 🎙️ **[laohan-yinse](./laohan-yinse/SKILL.md)** | Voice asset lifecycle: reuse verified models first, recover before retraining, CosyVoice3 fine-tuning & recording scripts |
| 🎯 **[laohan-pingfen](./laohan-pingfen/SKILL.md)** | Dual-gate 10-dimension hit-potential scoring and post-publish self-calibration loop |
| 🧭 **[laohan-bianpai](./laohan-bianpai/SKILL.md)** | Artifact-driven workflow state router and mechanical gate checker |
| 📦 **[laohan-sucai](./laohan-sucai/SKILL.md)** | Source-manifest B-roll search, download, and visual verification |
| 📈 **[laohan-yunying](./laohan-yunying/SKILL.md)** | Post-publish Douyin registration, metric collection, and comment insight retros |

---

### 4. Developer Utilities (2)

| Skill | One-Liner |
|-------|-----------|
| 🔎 **[laohan-shencha](./laohan-shencha/SKILL.md)** | Live web fact-checking for technical docs and scripts (read-only by default) |
| 🔄 **[laohan-gengxin](./laohan-gengxin/SKILL.md)** | Audit npm / brew / pip / uv / GitHub / skills versions and upgrade only after confirmation |

---

## Optional Prerequisites (Install Only What You Use)

| Tool | Install | Enhances |
|------|---------|----------|
| [opencli](https://github.com/jackwener/opencli) (≥ 2.2) | `npm i -g @jackwener/opencli` | `laohan-xiazai`, `laohan-douyinsousuo` |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) + [Deno](https://deno.com/) | `brew install yt-dlp deno` or `pip3 install -U "yt-dlp[default,deno]"` | `laohan-xiazai` (Deno or `--js-runtimes node` required for 2026 YouTube EJS) |
| [ffmpeg](https://ffmpeg.org/) | `brew install ffmpeg` | `laohan-xiazai`, `laohan-chuangzuo`, `laohan-luping`, `laohan-yinse` |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) / `mlx-whisper` | `brew install whisper-cpp` | Local offline transcription |
| [GitHub CLI (`gh`)](https://cli.github.com/) | `brew install gh` | `laohan-sousuo` (direct issue/release lookup) |
| [Playwright](https://playwright.dev/) | `npm i -g playwright && npx playwright install chromium` | Browser fallback & recording |

---

## Design Philosophy

We keep global coding governance separate from domain skills (**minimal global guardrails, factual project docs, on-demand capability skills, model-native execution**). This public pack ships only real capability and workflow skills — zero bureaucratic rule checklists.

## Standalone Tool & Guides

- **WeChat Channels Video Downloader (Mac + Windows)**: 👉 [GitHub Releases](https://github.com/hanzhcn/laohan-skills/releases)
- **Evergreen Guides**:
  - [CLAUDE.md Four Principles](./docs/claude-md-guide.md)
  - [Claude Code + ZhiPu GLM Setup](./docs/claude-code-glm.md)
  - [Chrome Gemini Sidebar Fix (China)](./docs/gemini-sidebar-fix.md)
  - *(Archived references: [claude-mem + LiteLLM](./docs/claude-mem-litellm.md) · [ECC Plugin Guide](./docs/ecc-plugin-guide.md))*

---

<div align="center">

[MIT License](./LICENSE) · Made by [老韩AI](https://github.com/hanzhcn)

</div>
