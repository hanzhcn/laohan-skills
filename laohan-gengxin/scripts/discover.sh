#!/bin/bash
# laohan-gengxin 工具发现脚本 v3
# 动态检测依赖包，与 tools.json 做差集，输出未收录的用户级工具
# 用法: bash scripts/discover.sh [references/tools.json路径]
# 退出码: 0=已安装的采集器全部成功 / 2=清单无效 / 3=结果已输出但有采集器失败或只给出部分数据 / 4=没有任何可信观察
# 每个采集器独立出结果：未安装的管理器正常跳过；已安装但失败或只给出部分数据的来源在「来源状态」逐项标明，
# 其它来源的结果照常输出。所有来源都无可信结果时不报告「无遗漏」。
# 采集命令是本脚本自带的固定字符串；tools.json 只提供已收录清单，采集输出不提供命令。

set -uo pipefail

TOOLS_JSON="${1:-$(dirname "$0")/../references/tools.json}"
D=$(mktemp -d)
trap 'rm -rf "$D"' EXIT
mkdir -p "$D/status"

log() { echo "[$(date '+%H:%M:%S')] $*" >&2; }

# set_status <源> <ok|partial|failed|skipped> <说明>
set_status() { printf '%s\t%s\n' "$2" "$3" > "$D/status/$1"; }
state_of() { cut -f1 "$D/status/$1" 2>/dev/null || true; }
# downgrade <源> <补充说明>: ok → partial，其余状态保持
downgrade() { [ "$(state_of "$1")" = ok ] && set_status "$1" partial "$2"; return 0; }

TOTAL=$(TOOLS_JSON="$TOOLS_JSON" python3 -I -B -c 'import json, os, sys
path = os.environ["TOOLS_JSON"]
try:
    with open(path, encoding="utf-8") as f:
        tools = json.load(f)
except OSError:
    sys.stderr.write("[discover.sh] 清单无效: 无法读取 %r，未做采集\n" % path); sys.exit(2)
except ValueError as e:
    sys.stderr.write("[discover.sh] 清单无效: 不是合法 JSON（%s），未做采集\n" % e); sys.exit(2)
if not isinstance(tools, list):
    sys.stderr.write("[discover.sh] 清单无效: 顶层应为数组，未做采集\n"); sys.exit(2)
for item in tools:
    if not isinstance(item, dict) or not isinstance(item.get("name"), str) or not isinstance(item.get("pkg", ""), str):
        sys.stderr.write("[discover.sh] 清单无效: 工具条目需要字符串 name，可选字符串 pkg，未做采集\n"); sys.exit(2)
print(len(tools))') || exit 2
log "清单 $TOTAL 条，开始采集..."

# run_collect <源> <命令字符串>: 标准输出存 <源>.raw、退出码存 <源>.rc、标准错误存 <源>.err
run_collect() {
  local rc=0
  bash -c "$2" > "$D/$1.raw" 2> "$D/$1.err" || rc=$?
  echo "$rc" > "$D/$1.rc"
}

# parse_raw <源> <解析模式>: 把 <源>.raw 解析成 <源>.txt（源|名|版本）；输出无法解析时退出 1
parse_raw() {
  D="$D" SRC="$1" MODE="$2" python3 -I -B - <<'PY' 2> "$D/$1.parse_err"
import json, os, re
d, src, mode = os.environ["D"], os.environ["SRC"], os.environ["MODE"]
with open(f"{d}/{src}.raw", encoding="utf-8", errors="replace") as f:
    raw = f.read()
rows = []
def emit(kind, name, ver):
    rows.append("|".join([kind, name.replace("|", "_"), ver.strip()]))
if mode == "npm":
    data = json.loads(raw)
    if not isinstance(data, dict) or not isinstance(data.get("dependencies", {}), dict):
        raise ValueError("无法识别 npm 清单")
    deps = data.get("dependencies", {})
    for k, v in deps.items():
        if isinstance(v, dict) and v.get("version"):
            emit("npm", k, str(v["version"]))
        elif isinstance(v, str):
            emit("npm", k, v)
elif mode in ("pip", "conda"):
    data = json.loads(raw)
    if not isinstance(data, list):
        raise ValueError("顶层不是数组")
    for item in data:
        name = str(item.get("name", "")).lower()
        if name:
            emit(mode, name, str(item.get("version", "")))
elif mode == "versions":
    for line in raw.splitlines():
        s = line.strip()
        if not s or re.match(r"(?i)^(error|rerun|warning)", s):
            continue
        parts = s.split()
        emit(os.environ["KIND"], parts[0], parts[1] if len(parts) > 1 else "unknown")
elif mode == "uv":
    for line in raw.splitlines():
        line = line.strip()
        if line and not line.startswith("-"):
            m = re.match(r"(\S+)\s+v?(\S+)", line)
            if m:
                emit("uv", m.group(1), m.group(2))
with open(f"{d}/{src}.txt", "w", encoding="utf-8") as f:
    f.writelines(r + "\n" for r in rows)
PY
}

# collect <源> <命令名> <解析模式> <命令字符串>
collect() {
  local src="$1" bin="$2" mode="$3" cmd="$4" rc kind
  kind="${5:-$src}"
  if ! command -v "$bin" >/dev/null 2>&1; then
    set_status "$src" skipped "$bin 未安装，未采集"
    return 0
  fi
  run_collect "$src" "$cmd"
  rc=$(cat "$D/$src.rc")
  if KIND="$kind" parse_raw "$src" "$mode"; then
    if [ "$rc" = 0 ]; then set_status "$src" ok ""
    elif [ -s "$D/$src.txt" ]; then set_status "$src" partial "$cmd 退出 ${rc}，只采纳可解析的部分"
    else set_status "$src" failed "$cmd 退出 ${rc}，没有可用结果"; fi
  else
    set_status "$src" failed "$cmd 退出 $rc 且输出无法解析"
  fi
}

# === 第1步: 逐源采集（每源先建空文件，失败只影响本源）===
for f in npm brew cask cask-file pip uv conda local brew_deps pip_deps; do : > "$D/$f.txt"; done

log "采集 npm global..."
collect npm npm npm 'npm ls -g --json'

log "采集 brew formula..."
collect brew brew versions 'brew list --formula --versions' brew

log "采集 brew cask..."
if [ "$(state_of brew)" = skipped ]; then
  # 缺 brew 时不做 brew cask 查询；本地 Cask 文件只作单列观察（cask-file），版本未知
  set_status cask skipped "brew 未安装，未做 brew cask 查询"
  n=0
  for caskfile in "$HOME"/Library/Casks/*.rb; do
    [ -f "$caskfile" ] || continue
    echo "cask-file|$(basename "$caskfile" .rb)|unknown" >> "$D/cask-file.txt"
    n=$((n + 1))
  done
  if [ "$n" -gt 0 ]; then
    set_status cask-file ok "brew 不可用；只列出本地 ~/Library/Casks 文件名，不是 brew 查询结果，版本未知"
  else
    set_status cask-file skipped "brew 不可用且本地无 Cask 文件"
  fi
else
  collect cask brew versions 'brew list --cask --versions' cask
  set_status cask-file skipped "brew 可用，未使用本地 Cask 文件"
fi

log "采集 pip..."
collect pip pip3 pip 'pip3 list --format=json'

log "采集 uv tools..."
collect uv uv uv 'uv tool list'

log "采集 conda..."
collect conda conda conda 'conda list --json'

log "采集 local bins..."
local_observed=0
local_unreadable=0
for bindir in "$HOME/.local/bin" /usr/local/bin "$HOME/.bun/bin"; do
  [ -d "$bindir" ] || continue
  if [[ ! -r "$bindir" || ! -x "$bindir" ]]; then
    local_unreadable=1
    continue
  fi
  local_observed=1
  for f in "$bindir"/*; do
    [ -f "$f" ] && [ -x "$f" ] && echo "local|$(basename "$f")|$(basename "$bindir")"
  done
done > "$D/local.txt"
if [[ "$local_observed" = 1 && "$local_unreadable" = 1 ]]; then
  set_status local partial "有本地目录不可读取"
elif [[ "$local_observed" = 1 ]]; then
  set_status local ok ""
elif [[ "$local_unreadable" = 1 ]]; then
  set_status local failed "已有本地目录不可读取"
else
  set_status local skipped "约定的本地 bin 目录均不存在"
fi

cat "$D/npm.txt" "$D/brew.txt" "$D/cask.txt" "$D/cask-file.txt" "$D/pip.txt" "$D/uv.txt" "$D/conda.txt" "$D/local.txt" > "$D/all_raw.txt"
TOTAL_RAW=$(wc -l < "$D/all_raw.txt" | tr -d ' ')
log "原始采集: $TOTAL_RAW 条"

# === 第2步: 动态构建依赖过滤集（只对已采集成功的来源）===
log "动态检测 brew 依赖..."
if [ "$(state_of brew)" != skipped ]; then
  if brew list --formula > "$D/brew_all.txt" 2>/dev/null && brew leaves > "$D/brew_leaves.txt" 2>/dev/null; then
    comm -23 <(sort "$D/brew_all.txt") <(sort "$D/brew_leaves.txt") > "$D/brew_deps.txt"
  else
    downgrade brew "brew leaves/list 失败，brew 依赖未过滤"
  fi
fi

log "动态检测 pip 依赖（Required-by）..."
if [ "$(state_of pip)" != skipped ]; then
  D="$D" python3 -I -B - > "$D/pip_deps.txt" <<'PY' || downgrade pip "pip3 show 失败，pip 依赖可能未过滤完整"
import os, re, subprocess
d = os.environ["D"]
with open(f"{d}/pip.txt", encoding="utf-8") as f:
    names = [line.split("|")[1] for line in f if line.count("|") >= 2]
if not names:
    raise SystemExit(0)

def normalize(name):
    return re.sub(r"[-_.]+", "-", name.lower())

try:
    result = subprocess.run(
        ["pip3", "show", "--", *names], capture_output=True, text=True, timeout=30
    )
except (OSError, subprocess.TimeoutExpired):
    raise SystemExit(1)

required_by = {}
for block in result.stdout.split("\n---\n"):
    metadata = dict(
        line.split(": ", 1) for line in block.splitlines()
        if line.startswith(("Name: ", "Required-by: "))
    )
    if "Name" in metadata and "Required-by" in metadata:
        required_by[normalize(metadata["Name"])] = metadata["Required-by"].strip()

for name in sorted(set(names)):
    if required_by.get(normalize(name)):
        print(name)
raise SystemExit(int(result.returncode != 0 or any(normalize(name) not in required_by for name in names)))
PY
fi

log "动态检测完成"

# === 第3步: 过滤依赖 + 差集比对 + 按来源状态出结论 ===
log "差集比对..."
RC=0
D="$D" TOOLS_JSON="$TOOLS_JSON" python3 -I -B - <<'PYEOF' || RC=$?
import json, os, sys

tmpdir = os.environ["D"]
tools_json = os.environ["TOOLS_JSON"]

# 读 tools.json 已收录
with open(tools_json) as f:
    tools = json.load(f)

recorded = set()
for item in tools:
    n = item["name"].lower().split("(")[0].strip()
    recorded.add(n.replace(" ", "-"))
    if "pkg" in item:
        recorded.add(item["pkg"].lower())

# 已收录工具的 CLI 别名和 pip/conda 包名下划线/连字符差异
recorded.update({
    "claude",       # Claude Code → claude
    "hf",           # huggingface-cli → hf
    "duckduckgo_search",  # duckduckgo-search → duckduckgo_search (pip 下划线)
})

# 读动态检测的依赖集
with open(f"{tmpdir}/brew_deps.txt") as f:
    brew_deps = set(line.strip().lower() for line in f if line.strip())

with open(f"{tmpdir}/pip_deps.txt") as f:
    pip_deps = set(line.strip().lower() for line in f if line.strip())

# local-bin 附带文件（包管理器/平台附带，非独立工具）
LOCAL_SKIP = {
    "env", "env.fish", "npx", "corepack", "uv", "uvx",
    "docker-compose", "docker-credential-desktop", "docker-credential-osxkeychain",
    "hub-tool", "kubectl", "kubectl.docker",
    "pm2-dev", "pm2-docker", "pm2-runtime",
    "vc", "mcp-chrome-stdio", "tntfs", "uuremote",
    "python3.10",
    # bun 附带
    "bunx",
    # Docker Desktop 附带
    "cagent",
    # openclaw/skills 附带
    "oc-skills", "skillhub",
    # ralph CMS 附带
    "ralph-import", "ralph-migrate", "ralph-monitor", "ralph-setup",
    # huggingface-hub 附带
    "tiny-agents",
}

# brew 运行时依赖（brew leaves 检测不到的：被其他包依赖同时也是运行时）
BREW_RUNTIME_DEPS = {
    "bash", "ffmpeg-full", "node@22", "python@3.12", "python@3.14",
    "zsh-syntax-highlighting",
}

# pip/conda 依赖库（Required-by 为空但实际是库，无 CLI 入口点）
PIP_CONDA_LIBS = {
    # Web/HTTP
    "browserforge", "cssutils", "curl_cffi", "ddgs",
    "lxml_html_clean", "lxml-html-clean", "readability-lxml", "tavily-python",
    # 数据格式
    "markdown", "markdownify", "msgspec", "openpyxl",
    "pyyaml", "pyparsing",
    # 加密/安全
    "cryptography",
    # conda 独有 Python 依赖
    "aiofile", "aiofiles", "aiosqlite",
    "apify-fingerprint-datapoints", "apscheduler",
    "cloudpickle", "exceptiongroup", "et-xmlfile",
    "iniconfig", "pluggy", "py",
    "sortedcontainers", "tomli", "webencodings", "zipp",
    # conda 独有 C/C++ 和系统库（与 pip 重名但版本不同）
    "c-ares", "ca-certificates", "expat",
    "libarchive", "libnghttp2", "ncurses", "pcre2",
    "readline", "simdjson", "sqlite", "xz", "zlib", "zstd",
    # Anthropic SDK（被其他包依赖，用户不直接 CLI 调用）
    "anthropic",
    # PostgreSQL MCP（服务型，不是 CLI 工具）
    "postgres-mcp",
}

# conda C/C++ 库和基础设施（conda 独有，pip 里没有这些）
CONDA_CPP_INFRA = {
    "bzip2", "cpp-expected", "fmt", "icu", "libcxx", "libcurl",
    "libev", "libffi", "libiconv", "libmamba", "libmambapy", "libmpdec",
    "librt", "libsolv", "libssh2", "libxml2", "lz4-c", "nlohmann_json",
    "openssl", "reproc", "reproc-cpp", "spdlog", "tk", "yaml-cpp",
    "zstandard", "audioop-lts", "flatbuffers", "pybind11-abi",
    "python_abi", "python.app",
}

# conda 纯库（无 CLI 入口的 Python 包）
CONDA_KNOWN_LIBS = {
        "altair", "authlib", "azure-core", "azure-identity", "azure-storage-blob",
        "backoff", "baostock", "beartype", "bidict", "blinker", "boltons",
        "boto3", "botocore", "brotlicffi", "browser-cookie3",
        "bs4", "bubus", "cachetools", "caio", "cdp-use", "cfgv",
        "colorama", "contourpy", "croniter", "cycler", "cyclopts",
        "defusedxml", "dingtalk-stream", "discord-py", "diskcache",
        "distlib", "dnspython", "docstring-parser", "docutils",
        "email-validator", "emoji", "fake-useragent", "fastapi",
        "fastapi-sso", "fastuuid", "feedfinder2", "feedparser", "flask",
        "fonttools", "frozendict", "geoip2", "gitdb", "gitpython",
        "gmssl", "google-ai-generativelanguage", "google-api-core",
        "google-api-python-client", "google-auth", "google-auth-httplib2",
        "google-auth-oauthlib", "google-genai", "google-generativeai",
        "google-search-results", "googleapis-common-protos",
        "griffelib", "groq", "grpcio", "grpcio-status", "gunicorn",
        "h2", "hf-xet", "hpack", "html5lib", "httplib2", "humanize",
        "hyperframe", "identify", "importlib-metadata",
        "inquirerpy", "instructor", "isodate", "itsdangerous",
        "jaraco.classes", "jaraco.context", "jaraco.functools",
        "jeepney", "jieba3k", "jmespath", "joblib", "json-repair",
        "jsonpatch", "jsonpath", "jsonpointer", "jsonref", "jsonschema-path",
        "keyring", "kiwisolver", "language-tags", "lark-oapi",
        "lazy-object-proxy", "linkify-it-py", "litellm-enterprise",
        "litellm-proxy-extras", "loguru", "magika", "markdown-it-py",
        "markdown2", "markitdown", "markupsafe", "matplotlib", "maxminddb",
        "mdit-py-plugins", "mdurl", "mini-racer", "msal", "msal-extensions",
        "msgpack", "multidict", "multitasking", "mypy-extensions",
        "narwhals", "nest-asyncio", "newspaper3k", "nltk",
        "nodeenv", "oauth-cli-kit", "oauthlib", "ollama", "onnxruntime",
        "openapi-core", "openapi-pydantic", "openapi-schema-validator",
        "openapi-spec-validator", "openpyxl", "opentelemetry-api",
        "outcome", "pandas", "parse", "pathable", "pathspec",
        "pbkdf2", "peewee", "pfzy", "pglast", "pkce", "platformdirs",
        "polars", "polars-runtime-32", "portalocker",
        "posthog", "prompt-toolkit", "propcache", "proto-plus", "protobuf",
        "psutil", "psycopg", "psycopg-binary", "psycopg-pool",
        "py-key-value-aio", "pyaes", "pyasn1", "pyasn1-modules",
        "pycosat", "pycryptodomex", "pydantic", "pydantic-core",
        "pydeck", "pydub", "pynacl", "pyobjc-core", "pyobjc-framework-cocoa",
        "pyotp", "pyparsing", "pypdf", "pyperclip", "pysocks", "pytdx",
        "pytest-asyncio", "pytest-base-url", "pytest-playwright",
        "python-dateutil", "python-docx", "python-dotenv",
        "python-engineio", "python-slugify", "python-socketio",
        "python-socks", "python-telegram-bot", "pytokens", "pytz",
        "qq-botpy", "readchar", "redis", "reportlab",
        "requests", "requests-file", "requests-oauthlib", "retry",
        "rfc3339-validator", "rich", "rich-rst", "rq", "ruamel.yaml",
        "ruamel.yaml.clib", "s3transfer", "schedule", "screeninfo",
        "secretstorage", "semver", "sgmllib3k", "shellingham",
        "simple-websocket", "simplejson", "slack-sdk", "slackify-markdown",
        "smmap", "socksio", "soundfile", "sqlalchemy", "svgwrite",
        "sympy", "tenacity", "text-unidecode", "textual",
        "tinysegmenter", "tldextract", "tokenizers", "toml", "tornado",
        "trio", "trio-websocket", "truststore",
        "ty", "typer", "typer-slim", "types-pyyaml", "types-yt-dlp",
        "typing-extensions", "tzdata", "tzlocal",
        "ua-parser", "ua-parser-builtins", "uc-micro-py", "uncalled-for",
        "uritemplate", "uuid7", "uvloop", "virtualenv",
        "watchfiles", "websocket-client", "werkzeug", "wsproto", "xlrd",
        "yarl", "browser-use-sdk", "annotated-doc", "curl-cffi",
        "jinja2", "lxml", "numpy", "pillow",
    }

# conda 包管理器自身
CONDA_SELF = {
    "conda", "conda-anaconda-telemetry", "conda-anaconda-tos",
    "conda-content-trust", "conda-libmamba-solver",
    "conda-package-handling", "conda-package-streaming",
    "menuinst", "anaconda-anon-usage", "anaconda-auth",
    "anaconda-cli-base", "archspec",
}

# pip/conda 包管理器自身
PKG_MGR_SELF = {"pip", "wheel", "setuptools", "npm"}

# 读所有原始采集
all_items = []
with open(f"{tmpdir}/all_raw.txt") as f:
    for line in f:
        line = line.strip()
        if not line or "|" not in line:
            continue
        parts = line.split("|", 2)
        if len(parts) == 3:
            all_items.append((parts[0], parts[1], parts[2]))

# 过滤并输出
new_found = []
for source, name, ver in all_items:
    nlower = name.lower()

    # 已收录 → 跳过
    if nlower in recorded:
        continue

    # 包管理器自身 → 跳过
    if nlower in PKG_MGR_SELF:
        continue

    # brew 自动依赖 → 跳过
    if source == "brew" and nlower in brew_deps:
        continue

    # brew 运行时依赖（brew leaves 检测不到的）
    if source == "brew" and nlower in BREW_RUNTIME_DEPS:
        continue

    # pip/conda 依赖库（Required-by 为空但无 CLI 入口的库）
    if nlower in PIP_CONDA_LIBS:
        continue

    # pip: Required-by 不为空 → 纯依赖
    if source == "pip" and nlower in pip_deps:
        continue

    # conda: 复用 pip 依赖集 + conda 独有过滤
    if source == "conda":
        if nlower in pip_deps:
            continue
        if nlower in CONDA_CPP_INFRA:
            continue
        if nlower in CONDA_SELF:
            continue
        # conda 纯库模式：无 CLI 入口的 Python 包
        # 这些是常见的数据科学/后端库，用户不直接调用 CLI
        if nlower in CONDA_KNOWN_LIBS:
            continue

    # local-bin 附带文件 → 跳过
    if source == "local" and nlower in LOCAL_SKIP:
        continue

    new_found.append((source, name, ver))

# 去重
seen = set()
unique = []
for s, n, v in new_found:
    key = f"{s}:{n.lower()}"
    if key not in seen:
        seen.add(key)
        unique.append((s, n, v))

# 来源状态：机器结论与退出码以此为准
status = {}
for fn in sorted(os.listdir(f"{tmpdir}/status")):
    with open(f"{tmpdir}/status/{fn}", encoding="utf-8") as f:
        parts = f.read().rstrip("\n").split("\t", 1)
    status[fn] = (parts[0], parts[1] if len(parts) > 1 else "")

MANAGERS = ("npm", "brew", "cask", "pip", "uv", "conda", "cask-file")
def line_of(src):
    st, note = status.get(src, ("unknown", ""))
    return f"{src}={st}" + (f"（{note}）" if note else "")

trusted = [s for s in MANAGERS + ("local",) if status.get(s, ("unknown",))[0] in ("ok", "partial")]
broken = [s for s in MANAGERS + ("local",) if status.get(s, ("unknown",))[0] in ("failed", "partial", "unknown")]

if unique:
    print(f"== 新发现（已安装但未收录）: {len(unique)} 条 ==")
    for source, name, ver in sorted(unique, key=lambda x: (x[0], x[1])):
        print(f"  [{source}] {name} {ver}")
elif not trusted:
    print("== 无可信观察：没有任何来源给出可用结果，不能判断是否遗漏 ==")
elif len(trusted) == 1 and status.get("local", ("",))[0] in ("ok", "partial"):
    print("== 只有本地 bin 目录可观察：包管理器来源都无可用结果，不能断言无遗漏 ==")
else:
    if broken:
        print("== 已观察范围内无新发现；下列来源未完整观察，不能断言无遗漏 ==")
    else:
        print("== 无遗漏：tools.json 与已观察范围一致（未安装的管理器已跳过）==")

print(f"\n统计: tools.json={len(tools)} | 原始采集={len(all_items)} | 新发现={len(unique)}")
print("来源状态: " + " | ".join(line_of(s) for s in MANAGERS + ("local",)))
print(f"动态过滤: brew依赖={len(brew_deps)} | pip依赖={len(pip_deps)} | conda基础设施={len(CONDA_CPP_INFRA)+len(CONDA_SELF)} | conda已知库={len(CONDA_KNOWN_LIBS)}")

if not trusted:
    code = 4          # 没有任何可信观察
elif broken:
    code = 3          # 结果已输出，但有来源失败或只有部分数据
else:
    code = 0
if code:
    print(f"结论: 发现结果不完整（退出码 {code}），以上清单只覆盖「来源状态」为 ok 的部分，请勿当作完整结果")
sys.exit(code)
PYEOF

log "发现完成（退出码 ${RC}）"
exit "$RC"
