# 外部环境自举（External Bootstrap）

> 自 `SKILL.md` 移入（laohan-xiazai 1.7.0，2026-11-29），内容为原文，只把「本机专属工具说明」一段移到依赖表之后（原文它把表格最后一行隔断）。全新机器装配依赖时读这里，装哪个取决于目标平台，不必全装。

## 外部环境自举（External Bootstrap）

> 本 skill 在全新机器上：外部 AI 先按此清单装配依赖，再进入平台路由。装哪个取决于目标平台，不必全装。每项给安装命令 + 验证命令，装完跑验证确认可用。
> **Python 环境提示**：Debian/Ubuntu 系统 Python 有 PEP 668 锁，`pip3 install` 会被拒——统一改用 `pipx install <包>`（先 `pip3 install --user pipx`），CLI 工具进 `~/.local/bin` 等价可用。ffmpeg：macOS `brew install ffmpeg`；Debian/Ubuntu `sudo apt install ffmpeg`；Win `winget install Gyan.FFmpeg`。

| 层 | 工具 | 安装 | 验证 |
|----|------|------|------|
| **必装**（通用下载/转码） | yt-dlp + Deno + ffmpeg | `pip3 install -U "yt-dlp[default,deno]"`（macOS 可 `brew install yt-dlp deno ffmpeg`；无 Deno 时传 `--js-runtimes node` 解 YouTube EJS） | `yt-dlp --version && deno --version && ffmpeg -version` |
| **平台封装**（30+ 平台主力） | opencli | `npm install -g @jackwener/opencli`（需 **Node ≥20.18.1**；Cookie 命令另需 Chrome 装扩展，见 `opencli doctor` 引导） | `opencli list` |
| **搜索/阅读**（13 平台统一入口） | agent-reach | `pipx install git+https://github.com/Panniantong/agent-reach.git`（⚠️ PyPI 同名包是别人的项目，必须从官方仓装） | `agent-reach doctor` |
| **AI 增强爬取**（免费开源，批量页面→结构化） | Crawl4AI | `pip3 install crawl4ai && crawl4ai-setup`（LLM 结构化提取需另配模型——本地 Ollama 免费或云端 API 计费；纯 Markdown 提取不需模型） | `python3 -c "import crawl4ai"` |
| **图集下载**（Instagram/Twitter/Pixiv 等 100+ 站） | gallery-dl | `pip3 install gallery-dl` | `gallery-dl --version` |
| **AI 自主浏览器**（未知页面探索） | browser-use | `pip3 install browser-use`，浏览器与模型配置按[官方 quickstart](https://docs.browser-use.com/open-source/quickstart) | `python3 -c "import browser_use"` |
| **反指纹浏览器**（可选，硬反爬站） | Camoufox | `pip3 install -U 'camoufox[geoip]' && python3 -m camoufox fetch`（注意 shell 引号；代理场景配 `geoip=True` 才自动匹配地理位置指纹） | `python3 -c "import camoufox"` |
| **精确控制**（确定性脚本） | Playwright | `pip3 install playwright && playwright install chromium` | `playwright --version` |

**本机专属工具说明**：huashu-chrome MCP、Scrapling MCP、anysearch、web-access、douyin-session、dy-cli 是老韩本机配置，外部机器没有——降级链中遇到这些层时直接跳到下一层（外部等效：Scrapling→Crawl4AI/Camoufox，huashu-chrome→browser-use/Playwright，anysearch→DuckDuckGo/SearXNG）。

**零依赖兜底（什么都没装也能用）**：
- 网页正文：`curl -sL "https://r.jina.ai/<url>"`（Jina Reader，免 key 限速可用）
- 搜索：DuckDuckGo HTML（`curl -sL "https://html.duckduckgo.com/html/?q=<query>"` 后解析）或 SearXNG 公共实例（`curl -sL "https://searx.be/search?q=<query>&format=json"`，实例列表 searx.space）
- 直链视频：`curl -L -o out.mp4 "<直链>"`

**付费 API 可选增强**（有免费额度，按需）：Exa 语义搜索（exa.ai，赠送月度 credits，口径以[官方定价](https://exa.ai/pricing)为准）适合"找相似内容/深度调研"；Tavily（tavily.com，1000 credits/月，advanced search 每次 2 credits，见[文档](https://docs.tavily.com/documentation/api-credits)）适合 agent 检索管线。无 key 时用上面的零依赖兜底。
