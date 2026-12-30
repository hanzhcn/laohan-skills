<div align="center">

<img src="assets/logo.svg" alt="laohan-skills" width="96" height="96">

# laohan-skills

[![GitHub stars](https://img.shields.io/github/stars/hanzhcn/laohan-skills?style=social)](https://github.com/hanzhcn/laohan-skills/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Skills](https://img.shields.io/badge/Skills-9-blue.svg)](https://github.com/hanzhcn/laohan-skills)
[![Platform](https://img.shields.io/badge/Platform-Claude%20Code%20%7C%20Antigravity%20%7C%20Codex%20%7C%20Paseo-green.svg)](https://agentskills.io/)

**Curated Production Agent Skills** — 30+ platform content acquisition + verified developer research + goal brief drafting + short-video creator tooling

</div>

English | **[中文](./README.md)**

Maintained by [老韩AI](https://github.com/hanzhcn) · Follows the [Agent Skills](https://agentskills.io/) standard for **Claude Code**, **Antigravity (Gemini)**, **Codex**, and **Paseo**.

> **2026-12-30 Major Cleanup**: Pruned from 23 legacy skills down to **9 standalone, zero-private-leakage, tested core skills**. Single-project glue and personal configs have been moved out of this public repo.

---

## Quick Start (Install On Demand)

> **Avoid installing unused skills** — idle skills burn prompt tokens and dilute routing accuracy.

```bash
# Starter bundle: multi-platform acquisition + verified tech research + goal drafting
npx skills add hanzhcn/laohan-skills \
  --skill laohan-xiazai --skill laohan-sousuo --skill laohan-leader

# Short-video creator bundle
npx skills add hanzhcn/laohan-skills \
  --skill laohan-chuangzuo --skill laohan-weigui \
  --skill laohan-sucai --skill laohan-pingfen

# Install all 9 skills
npx skills add hanzhcn/laohan-skills --agent claude-code -g -y
```

---

## All 9 Curated Skills

### 1. Acquisition, Verified Search & Productivity (4)

| Skill | What It Does |
|-------|-------------|
| 📥 **[laohan-xiazai](./laohan-xiazai/SKILL.md)** | All-in-one content acquisition across 30+ platforms (`opencli 2.2+`, `yt-dlp` + Deno EJS, WeChat Channels bridge/TikHub V2 decryption, offline transcription via `whisper-cli` / MLX, 4-tier fallback chain) |
| 🌐 **[laohan-sousuo](./laohan-sousuo/SKILL.md)** | 3-way technical verification (official docs + GitHub Issues via `gh` + community posts) and external-claim auditing with mandatory `(verified: URL)` citations and counter-evidence checks |
| 🔍 **[laohan-douyinsousuo](./laohan-douyinsousuo/SKILL.md)** | Structured Douyin keyword search over authenticated `opencli` with exit-code classification and transient-timeout backoff retries |
| 🎯 **[laohan-leader](./laohan-leader/SKILL.md)** | Turns a one-line idea into an autonomous, verifiable execution brief (`/goal`-ready) with explicit scope, boundaries, and acceptance criteria |

<details>
<summary>laohan-xiazai 4-Tier Fallback Chain (lightest first)</summary>

```text
Tier 1 Platform CLI   → opencli 2.2+ / yt-dlp (+Deno EJS) / WeChat Channels direct meta / agent-reach
Tier 2 Direct Read    → AnySearch extract / Jina Reader / native web fetch
Tier 3 Real Session   → chrome-use (your logged-in Chrome) → web-access (CDP fallback)
Tier 4 Automation/API → Playwright / Crawl4AI / explicit paid fallback (e.g. TikHub V2)
```

</details>

---

### 2. Short-Video Creation & Digital Human Tooling (5)

| Skill | What It Does |
|-------|-------------|
| ✍️ **[laohan-chuangzuo](./laohan-chuangzuo/SKILL.md)** | Spoken-script creation engine with Layer A/B fact separation, tutorial action-chain & opinion templates, optional dual-engine (local + Gemini) blind fusion, and 5-platform copy rules |
| 🛡️ **[laohan-weigui](./laohan-weigui/SKILL.md)** | 9-category Douyin text compliance scanner (`scan.mjs`: direct file scanning, keyword + regex pattern tables, obfuscation/Traditional-Chinese normalization, context exemptions) |
| 📦 **[laohan-sucai](./laohan-sucai/SKILL.md)** | Multi-source B-roll video fetcher (local library + Pexels / Pixabay / Coverr) with `--query` direct search, portrait/landscape filtering, SSRF-safe downloads, manifest locks, and FFmpeg frame review |
| 🎙️ **[laohan-yinse](./laohan-yinse/SKILL.md)** | Digital-human voice asset lifecycle: reuse > recover > train, recording script specs, leak-free split, CosyVoice3 fine-tuning, A/B blind listening, and long-segment truncation fixes |
| 📊 **[laohan-pingfen](./laohan-pingfen/SKILL.md)** | Configurable (`--rubric`) 10-dimension pre-publish blind scoring + post-publish percentile actuals, calibration, backtesting, and audience-mismatch root-cause analysis |

---

## Run Tests Locally

```bash
node --test laohan-weigui/tests/test-scan.mjs \
            laohan-douyinsousuo/tests/test-search-evidence.mjs \
            laohan-sucai/tests/sucai-local.test.mjs
python3 -m unittest discover -s laohan-pingfen/tests -v
python3 -m unittest discover -s laohan-xiazai/tests -v
```

---

## Guides & Standalone Tools

- **WeChat Channels Video Downloader (Mac + Windows)**: 👉 [GitHub Releases](https://github.com/hanzhcn/laohan-skills/releases)
- **Evergreen Guides**:
  - [CLAUDE.md Four Principles](./docs/claude-md-guide.md)
  - [Claude Code + ZhiPu GLM Setup](./docs/claude-code-glm.md)
  - [Chrome Gemini Sidebar Fix](./docs/gemini-sidebar-fix.md)
  - *(Archived references: [claude-mem + LiteLLM](./docs/claude-mem-litellm.md) · [ECC Plugin Guide](./docs/ecc-plugin-guide.md))*

---

<div align="center">

[MIT License](./LICENSE) · Made by [老韩AI](https://github.com/hanzhcn)

</div>
