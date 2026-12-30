<div align="center">

<img src="assets/logo.svg" alt="laohan-skills" width="92" height="92">

# laohan-skills

**9 Battle-Tested Agent Skills I Actually Use Every Day** — content acquisition, verified tech research, autonomous goal drafting, and short-video creator tooling

[![GitHub stars](https://img.shields.io/github/stars/hanzhcn/laohan-skills?style=social)](https://github.com/hanzhcn/laohan-skills/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Skills](https://img.shields.io/badge/Curated_Skills-9-blue.svg)](#all-9-skills)
[![Platform](https://img.shields.io/badge/Works_with-Claude_Code_%7C_Antigravity_%7C_Codex_%7C_Paseo-green.svg)](https://agentskills.io/)

**English** · **[中文](./README.md)** · [Website (laohan.ai)](https://laohan.ai) · [Skills Doctor](https://github.com/hanzhcn/laohan-skillsdoctor) · [Prompt Cheat Sheet](https://prompt.hanzhenhua.com) · [Digital Human Studio](https://a.hanzhenhua.com)

</div>

---

## Why This Pack?

Most skill packs dump dozens of generic prompt wrappers into your context window, burning tokens and confusing tool routing.

This repo only keeps the **9 standalone skills** distilled from my real daily workflows:
- **Zero fluff**: nothing modern frontier models already do natively;
- **Install one or all**: zero private dependencies, self-contained and ready out of the box;
- **Real pitfalls baked into code**: obfuscation-aware compliance regexes, SSRF-safe B-roll fetching with FFmpeg frame previews, WeChat Channels decryption, OpenCLI transient-timeout backoff, and citation-enforced tech research.

---

## Quick Start (30 Seconds)

> 💡 **Install only what you need** — start with 2–3 skills instead of loading everything.

### 1. Essential Pack for Everyone

```bash
npx skills add hanzhcn/laohan-skills \
  --skill laohan-xiazai \
  --skill laohan-sousuo \
  --skill laohan-leader
```

> Covers the top 3 everyday headaches: **grab videos/articles/transcripts from any URL** + **stop AI from hallucinating outdated APIs** + **turn a rough idea into an executable agent brief**.

### 2. Short-Video & Content Creator Pack

```bash
npx skills add hanzhcn/laohan-skills \
  --skill laohan-chuangzuo \
  --skill laohan-weigui \
  --skill laohan-sucai \
  --skill laohan-pingfen
```

> Covers the full creator loop: **natural spoken scripts & multi-platform copy** → **compliance risk scan** → **licensed B-roll search & review** → **pre/post-publish scoring & calibration**.

### 3. Install All 9 Skills

```bash
npx skills add hanzhcn/laohan-skills --agent claude-code -g -y
```

---

## All 9 Skills

### Everyday Productivity (4 · Useful for Any User)

| Skill | What It Solves | Try Saying |
|-------|---------------|------------|
| 📥 **[laohan-xiazai](./laohan-xiazai/SKILL.md)** | **Drop a URL, get the content**: download videos/audio/subtitles/comments across 30+ platforms (Douyin, WeChat Channels, TikTok, YouTube, Bilibili, Xiaohongshu, Zhihu, WeChat OA, X, Reddit), read web articles, and run local offline transcription via a 4-tier fallback chain | `"download this video"`<br>`"extract the full text of this URL"`<br>`"transcribe this local recording offline"` |
| 🌐 **[laohan-sousuo](./laohan-sousuo/SKILL.md)** | **Stop AI from guessing outdated APIs**: 3-way verification across official docs, GitHub Issues (`gh`), and community posts plus counter-evidence checks — enforces `(verified: URL)` citations and version dates | `"verify the latest yt-dlp YouTube setup"`<br>`"check GitHub issues for this error"`<br>`"fact-check the commands in this deploy guide"` |
| 🎯 **[laohan-leader](./laohan-leader/SKILL.md)** | **Turn a one-line idea into an autonomous execution brief**: expands rough ideas into `/goal`-ready briefs with explicit boundaries, verifiable acceptance criteria, and parallel task splits | `"write a goal brief for my agent"`<br>`"break this idea down into a /goal prompt"` |
| 🔍 **[laohan-douyinsousuo](./laohan-douyinsousuo/SKILL.md)** | **Structured Douyin keyword research**: reuses your logged-in `opencli` (no custom crawlers or cookie theft) with exit-code classification and transient-timeout backoff retries (30s/60s) | `"search Douyin for AI workflows"` |

<details>
<summary>View <code>laohan-xiazai</code> 4-Tier Fallback Chain (lightest first)</summary>

```text
Tier 1 Platform CLI   → opencli 2.2+ / yt-dlp (+Deno EJS) / WeChat Channels direct meta / agent-reach
Tier 2 Direct Read    → AnySearch extract / Jina Reader / native web fetch
Tier 3 Real Session   → chrome-use (your logged-in Chrome) → web-access (CDP fallback)
Tier 4 Automation/API → Playwright / Crawl4AI / explicit paid fallback (e.g. TikHub V2 + local decrypt)
```

</details>

---

### Short-Video & Digital Human Tooling (5 · Creator Pack)

```text
  laohan-chuangzuo   →   laohan-weigui   →   laohan-sucai / laohan-yinse   →   laohan-pingfen
   Spoken Scripts        Compliance Scan        B-roll & Voice Models         Scoring & Calibration
```

| Skill | What It Solves | Try Saying |
|-------|---------------|------------|
| ✍️ **[laohan-chuangzuo](./laohan-chuangzuo/SKILL.md)** | **Turn raw notes, links, or recordings into natural spoken scripts**: separates verified facts (Layer A) from commentary (Layer B), ships tutorial & opinion frameworks, optional dual-model (local + Gemini) blind fusion, and 5-platform copy adaptation | `"write a spoken script from these URLs"`<br>`"turn this screen recording into a tutorial script"` |
| 🛡️ **[laohan-weigui](./laohan-weigui/SKILL.md)** | **Pre-publish Douyin compliance scanner**: zero-dependency Node scanner covering 9 risk categories, contact/income regex patterns, obfuscated & Traditional-Chinese normalization, plus context exemptions to minimize false positives | `"scan this script for Douyin compliance risks"` |
| 📦 **[laohan-sucai](./laohan-sucai/SKILL.md)** | **Find & review licensed B-roll clips**: direct `--query` search or batch manifests across local libraries + Pexels / Pixabay / Coverr, portrait/landscape filtering, SSRF-safe downloads, manifest locking, and FFmpeg frame previews | `"find portrait city-night B-roll clips"`<br>`"download and generate review frames"` |
| 🎙️ **[laohan-yinse](./laohan-yinse/SKILL.md)** | **CosyVoice3 voice cloning & fine-tuning playbook**: reuse-first asset hygiene, 20-min recording script design, leak-free train/dev splitting, training setup pitfalls, A/B blind listening, and fixing long-segment tail truncation | `"design a 20-min voice recording script"`<br>`"walk me through CosyVoice3 fine-tuning"` |
| 📊 **[laohan-pingfen](./laohan-pingfen/SKILL.md)** | **Self-calibrating video scoring & retro loop**: configurable (`--rubric`) pre-publish blind scoring locked against hindsight edits, post-publish percentile actuals, backtesting, and audience-mismatch root-cause analysis | `"score this video before publishing"`<br>`"calibrate predictions with 48h metrics"` |

---

## More Public Projects & Open-Source Tools

Beyond these 9 skills, here are a few live sites and companion open-source projects I built:

| Project | Link | What It Does |
|---------|------|-------------|
| 🌐 **老韩AI Official Site** | [laohan.ai](https://laohan.ai) | **"One BOT for Acquisition, One BOT for Conversion"** — showcases the end-to-end digital-human video acquisition + 24/7 private-domain customer conversion workflow, real cases, and contact info |
| 🤖 **Digital Human Video Agent** | [a.hanzhenhua.com](https://a.hanzhenhua.com) | **"Less re-shooting, more hit replication"** — web platform for creating talking-head digital human videos from a one-time look & voice recording |
| ⌘ **AI Prompt Cheat Sheet** | [prompt.hanzhenhua.com](https://prompt.hanzhenhua.com) · [GitHub](https://github.com/hanzhcn/laohan-prompts) | **38 battle-tested engineering, UX, refactoring & critical-thinking prompts** — zero-dependency static site with one-click fill-in copy, search, bookmarks, and natural pairing with skills in this repo |
| 🩺 **Skills Health Dashboard** | [hanzhcn/laohan-skillsdoctor](https://github.com/hanzhcn/laohan-skillsdoctor) | **Companion open-source tool** — read-only local scanner for `~/.agents/skills`, `~/.claude/skills`, and `~/.codex/skills` that classifies origins and catches dangling symlinks, duplicate plugin copies, repo drift, and orphans |

---

## Bonus Guides & Standalone Tool

- **WeChat Channels Video Downloader (Mac + Windows Installers)**: 👉 [GitHub Releases](https://github.com/hanzhcn/laohan-skills/releases) (build scripts in [installer/](./installer/README.md))
- **Practical Guides (Chinese)**:
  - [CLAUDE.md Four Principles](./docs/claude-md-guide.md)
  - [Claude Code + ZhiPu GLM Setup](./docs/claude-code-glm.md)
  - [Chrome Gemini Sidebar Fix](./docs/gemini-sidebar-fix.md)
  - *(Archived notes: [claude-mem + LiteLLM](./docs/claude-mem-litellm.md) · [ECC Plugin Guide](./docs/ecc-plugin-guide.md))*

---

<details>
<summary>Optional Prerequisites & Local Tests</summary>

### Optional CLI Tools (Install Only What You Use)

| Tool | Install (macOS) | Enhances |
|------|----------------|----------|
| [opencli](https://github.com/jackwener/opencli) (≥ 2.2) | `npm i -g @jackwener/opencli` | `laohan-xiazai`, `laohan-douyinsousuo` |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) + [Deno](https://deno.com/) | `brew install yt-dlp deno` | `laohan-xiazai` |
| [ffmpeg](https://ffmpeg.org/) | `brew install ffmpeg` | `laohan-xiazai`, `laohan-sucai`, `laohan-yinse` |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | `brew install whisper-cpp` | `laohan-xiazai` (offline transcription) |
| [GitHub CLI (`gh`)](https://cli.github.com/) | `brew install gh` | `laohan-sousuo` |

### Local Test Suite

```bash
node --test laohan-weigui/tests/test-scan.mjs \
            laohan-douyinsousuo/tests/test-search-evidence.mjs \
            laohan-sucai/tests/sucai-local.test.mjs
python3 -m unittest discover -s laohan-pingfen/tests -v
python3 -m unittest discover -s laohan-xiazai/tests -v
```

</details>

---

## Contributing & Connect

Built and maintained by **老韩AI** from real daily production workflows. Issues, platform-fix PRs, and improvements are always welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md). If these skills save you time, a ⭐ goes a long way!

<div align="center">

[MIT License](./LICENSE) · Free to use, modify, and redistribute · Made by [老韩AI](https://github.com/hanzhcn)

</div>
