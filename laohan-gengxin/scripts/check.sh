#!/bin/bash
# laohan-gengxin 版本检查脚本
# 读取 tools.json，逐项检查已装版本和最新版本，输出 JSON 结果
# 用法: bash scripts/check.sh [references/tools.json路径]
# 退出码: 0=检查完成（逐项状态见 status）/ 2=清单无效（路径、JSON 或字段），不产出结果
# 清单里的命令只来自维护者编写的 tools.json；清单路径、命令和回显一律经参数或 JSON 传入，不拼进 Python 源码。
#
# status 判定（只有 outdated 是更新候选）:
#   not-found     主命令不在本机 PATH（无命令），或命令正常退出但没有版本输出
#   check-failed  主命令存在但 check_cmd / latest_cmd 非零退出、超时；错误文本与静默同样处理，不当作版本
#   incomparable  任一侧版本不是可比较的正式版本号（预发布、构建号、日期混排等），顺序未定义
#   latest / outdated / ahead  归一 v 前缀后逐段数字比较

set -euo pipefail

TOOLS_JSON="${1:-$(dirname "$0")/../references/tools.json}"

TOOLS_JSON="$TOOLS_JSON" python3 -I -B - <<'PY'
import json, os, re, subprocess, sys

TIMEOUT = 120
WRAPPERS = {"env", "command", "nohup", "time", "exec"}
NUM = re.compile(r"(?<![\w.-])v?(\d+(?:\.\d+)*)(?![\w.+-])", re.IGNORECASE)
PRE = re.compile(
    r"(?i)(?:alpha|beta|rc|dev|pre|preview|canary|nightly|snapshot)"
)


def log(msg):
    print(f"[check.sh] {msg}", file=sys.stderr, flush=True)


def invalid(msg):
    sys.stderr.write(f"[check.sh] 清单无效，未做任何检查: {msg}\n")
    sys.exit(2)


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            raw = f.read()
    except OSError as e:
        invalid(f"无法读取 {path!r}（{e.strerror or e.__class__.__name__}）")
    try:
        tools = json.loads(raw)
    except ValueError as e:
        invalid(f"{path!r} 不是合法 JSON（{e}）")
    if not isinstance(tools, list):
        invalid(f"{path!r} 顶层应为数组，实际是 {type(tools).__name__}")
    for i, item in enumerate(tools):
        if not isinstance(item, dict):
            invalid(f"第 {i + 1} 条不是对象")
        for key in ("id", "name", "check_cmd", "latest_cmd"):
            if key not in item:
                invalid(f"第 {i + 1} 条缺少字段 {key!r}")
        if not isinstance(item["id"], (int, str)) or isinstance(item["id"], bool):
            invalid(f"第 {i + 1} 条 id 应为整数或字符串")
        for key in ("name", "check_cmd", "latest_cmd"):
            if not isinstance(item[key], str):
                invalid(f"第 {i + 1} 条字段 {key!r} 应为字符串")
    return tools


def run(cmd):
    """返回 (退出码, 标准输出)；超时返回 (None, '')。标准错误不进入结果。"""
    try:
        p = subprocess.run(["bash", "-o", "pipefail", "-c", cmd], capture_output=True, text=True, timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        return None, ""
    return p.returncode, p.stdout


def main_command(cmd):
    """check_cmd 实际调用的主命令名（跳过 env/time 等包装和变量赋值）。"""
    for tok in cmd.split():
        head = tok.split("/")[0]
        if "=" in head and not tok.startswith("/") and not tok.startswith("~"):
            continue
        if tok in WRAPPERS:
            continue
        return tok
    return ""


def command_present(word):
    if not word:
        return False
    path = os.path.expanduser(word)
    if "$" in path:
        path = os.path.expandvars(path)
    return subprocess.run(
        ["bash", "-c", 'command -v -- "$1" >/dev/null 2>&1', "_", path]
    ).returncode == 0


def parse_version(text):
    """正式版本号 → 整数段元组；无法确定顺序 → None。"""
    m = NUM.search(text)
    if not m or PRE.search(text):
        return None
    if re.search(r"\d", text[:m.start()] + text[m.end():]):  # 还带构建号、日期等第二组数字
        return None
    nums = [int(x) for x in m.group(1).split(".")]
    while len(nums) > 1 and nums[-1] == 0:
        nums.pop()
    return tuple(nums)


def one(text):
    return " ".join(text.split())


def check(item):
    installed, latest, status, detail = "unknown", "unknown", "unknown", ""
    main = main_command(item["check_cmd"])
    rc, out = run(item["check_cmd"])
    out = one(out)
    if rc == 0 and out in ("", "not-found", "app-uninstalled"):
        status, installed, detail = "not-found", "not-found", "清单命令报告未安装或没有版本输出"
    elif rc == 0:
        installed = out
    elif not command_present(main):
        status, installed, detail = "not-found", "not-found", f"主命令 {main!r} 不在 PATH（check_cmd 退出 {rc}）"
    else:
        status, installed, detail = "check-failed", "unknown", f"check_cmd 退出 {rc}"

    lrc, lout = run(item["latest_cmd"])
    lout = one(lout)
    if status in ("not-found", "check-failed"):
        if lrc == 0 and lout:
            latest = lout
    elif lrc != 0 or not lout:
        status, latest = "check-failed", "unknown"
        detail = f"latest_cmd 退出 {lrc}" if lrc != 0 else "latest_cmd 退出 0 但没有输出"
    else:
        latest = lout
        a, b = parse_version(installed), parse_version(latest)
        if a is None or b is None:
            status, detail = "incomparable", "版本不是可比较的正式版本号，顺序未定义"
        elif a == b:
            status = "latest"
        elif a < b:
            status = "outdated"
        else:
            status, detail = "ahead", "已装版本高于查询到的最新版本，不是更新候选"
    return {"id": item["id"], "name": item["name"], "installed": installed,
            "latest": latest, "status": status, "detail": detail}


tools = load(os.environ["TOOLS_JSON"])
log(f"检查 {len(tools)} 个工具...")
results = []
for item in tools:
    log(f"[{item['id']}] {item['name']} ...")
    results.append(check(item))
print(json.dumps(results, indent=2, ensure_ascii=False))
log("检查完成")
PY
