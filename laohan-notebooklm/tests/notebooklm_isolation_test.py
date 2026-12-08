#!/usr/bin/env python3
"""laohan-notebooklm 流程的隔离桩：假 nlm + SKILL.md 原文脚本实跑。零网络、零登录、不送任何用户稿。

运行：python3 -I -B laohan-notebooklm/tests/notebooklm_isolation_test.py
覆盖：步骤 0 并发建目录不撞名；步骤 3 创建请求不盲重放；步骤 4 真 PDF 正例与服务失败不冒旧产物。
PDF 转图片用本机真实的 pdfinfo / pdftoppm。
"""
import hashlib
import os
import re
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1] / "SKILL.md"
ROOT = Path(tempfile.mkdtemp(prefix="nlm-iso-"))
(ROOT / "bin").mkdir()
OK = True

FAKE_NLM = r'''#!/usr/bin/env python3
import os, sys, time
args = sys.argv[1:]
with open(os.path.join(os.environ["STUB_ROOT"], "calls.log"), "a") as f:
    f.write(" ".join(args) + "\n")
if args[:2] == ["slides", "create"]:
    print("Creating slide deck ...", flush=True)
    mode = os.environ.get("CREATE_MODE", "ok")
    if mode == "fail":
        print("error: upstream 500"); sys.exit(1)
    if mode == "hang":
        time.sleep(60)
    print("Slides created.  artifact_id: slides_new"); sys.exit(0)
if args[:2] == ["studio", "status"]:
    print("artifacts:")
    print("  slides_old   completed   (2026-10-01)")   # 旧工件排在前面：按「取第一个」会拿到它
    print("  slides_new   completed")
    sys.exit(0)
if args[:2] == ["download", "slide-deck"]:
    nb = args[2]
    art = args[args.index("--id") + 1] if "--id" in args else "slides_old"   # 不带 --id 就拿到旧的
    out = args[args.index("-o") + 1]
    if os.environ.get("FAIL_DOWNLOAD") == "1":
        sys.exit(1)
    n = 2 if art == "slides_new" else 5
    font = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
    kids = " ".join(f"{4 + 2 * i} 0 R" for i in range(n))
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>",
            f"<< /Type /Pages /Kids [{kids}] /Count {n} >>".encode(), font]
    for i in range(n):
        stream = f"BT /F1 18 Tf 20 40 Td (Page {i + 1}) Tj ET".encode()
        objs.append((f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Contents {5 + 2 * i} 0 R"
                     " /Resources << /Font << /F1 3 0 R >> >> >>").encode())
        objs.append(b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream")
    data, offs = bytearray(b"%PDF-1.4\n"), []
    for i, o in enumerate(objs, 1):
        offs.append(len(data))
        data += f"{i} 0 obj\n".encode() + o + b"\nendobj\n"
    x = len(data)
    data += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    for o in offs:
        data += f"{o:010d} 00000 n \n".encode()
    data += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n".encode()
    with open(out, "wb") as f:
        f.write(data)
    sys.exit(0)
sys.exit(3)
'''
nlm = ROOT / "bin" / "nlm"
nlm.write_text(FAKE_NLM, encoding="utf-8")
nlm.chmod(0o755)
# 固定时钟：让「同一秒并发」成为确定条件
date = ROOT / "bin" / "date"
date.write_text('#!/bin/sh\necho "2026-12-08 12:00:00"\n', encoding="utf-8")
date.chmod(0o755)

md = SKILL.read_text(encoding="utf-8")
CALLS = ROOT / "calls.log"


def block(pattern):
    m = re.search(pattern, md, re.S)
    if not m:
        sys.exit(f"STUB FAIL 未在 SKILL.md 找到脚本块：{pattern[:40]}")
    return m.group(1)


def check(name, cond):
    global OK
    OK &= bool(cond)
    print(f"  {'PASS' if cond else 'FAIL'} {name}")


def env(extra=None):
    e = dict(os.environ, PATH=f"{ROOT / 'bin'}:" + os.environ["PATH"], STUB_ROOT=str(ROOT),
             TRIES="3", POLL_WAIT="0")
    e.update(extra or {})
    return e


def calls():
    return CALLS.read_text(encoding="utf-8").splitlines() if CALLS.exists() else []


def run(sh_text, extra=None, timeout=120):
    sh = ROOT / f"run-{time.time_ns()}.sh"
    sh.write_text(sh_text, encoding="utf-8")
    p = subprocess.run(["/bin/bash", str(sh)], env=env(extra), capture_output=True, encoding="utf-8",
                       errors="replace", timeout=timeout)
    sh.unlink()
    return p.returncode, p.stdout + p.stderr


def tree(d):
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(Path(d).iterdir()) if p.is_file()}


def old_dir(case):
    old = ROOT / case / "slides" / "20261001-000000"
    old.mkdir(parents=True, exist_ok=True)
    (old / "旧稿.pdf").write_bytes(b"%PDF-1.4 old")
    for i in range(1, 6):
        (old / f"slide-{i:02d}.png").write_bytes(b"old-png")
    return old


def fresh():
    CALLS.write_text("", encoding="utf-8")


# ---------- 步骤 0：并发建目录 ----------
print("--- step0 并发 8 路建目录（固定时钟：全部落在同一秒）")
STEP0 = block(r"### 0\..*?```bash\n(.*?)```")
script = ROOT / "step0" / "script.md"
script.parent.mkdir(parents=True, exist_ok=True)
script.write_text("# 口播稿\n", encoding="utf-8")
# 对照：改前的写法（秒级时间戳 + mkdir -p）在同一条件下会共用目录
LEGACY = ('SCRIPT_DIR=$(dirname "$SCRIPT")\nOUTPUT="$SCRIPT_DIR/slides/$(date +%Y%m%d-%H%M%S)"\n'
          'mkdir -p "$OUTPUT"\ncp "$SCRIPT" "$OUTPUT/script.md"\necho "OUTPUT=$OUTPUT"\n')


def race(snippet, tag):
    procs = [subprocess.Popen(["/bin/bash", "-c", f'SCRIPT="{script}"' + "\n" + snippet], env=env(),
                              stdout=subprocess.PIPE, encoding="utf-8") for _ in range(8)]
    outs = [p.communicate(timeout=60)[0] for p in procs]
    dirs = [re.search(r"^OUTPUT=(.+)$", o, re.M).group(1) for o in outs]
    base = ROOT / f"step0-{tag}"
    os.rename(ROOT / "step0" / "slides", base) if (ROOT / "step0" / "slides").exists() else None
    return dirs


legacy_dirs = race(LEGACY, "legacy")
check("对照：改前写法 8 路并发只得到 1 个目录（撞名复现）", len(set(legacy_dirs)) == 1)
new_dirs = race(STEP0, "new")
check("改后：8 路并发得到 8 个不同目录", len(set(new_dirs)) == 8 and len(new_dirs) == 8)
check("每个目录都在 slides/ 下且含 script.md", all((ROOT / "step0-new" / Path(d).name / "script.md").read_bytes() == b"# \xe5\x8f\xa3\xe6\x92\xad\xe7\xa8\xbf\n"
                                                 for d in new_dirs))

# ---------- 步骤 3：创建只发起一次 ----------
print("--- step3 创建请求不盲重放")
STEP3 = block(r"(# --- notebooklm-create: begin ---\n.*?# --- notebooklm-create: end ---\n)")


def create_block(out):
    return STEP3.replace('NB="NOTEBOOK_ID"', 'NB="nb_stub"').replace('OUTPUT="<第0步新建的目录>"', f'OUTPUT="{out}"')


def creates():
    return [l for l in calls() if l.startswith("slides create")]


nb_cmd = 'nlm slides create "$NB" --language zh-CN --length default --confirm'
check("创建命令形态与 nlm 0.6.9 help 一致（--language/--length/--confirm 均存在）", nb_cmd in STEP3)

case = ROOT / "s3_fail" / "out"
case.mkdir(parents=True)
fresh()
rc, out = run(create_block(case), {"CREATE_MODE": "fail"})
check("服务失败：rc!=0 且只发出 1 次创建", rc != 0 and len(creates()) == 1)
check("服务失败：明示不自动重复创建", "不自动重复创建" in out)
for _ in range(2):   # 盲目重跑两遍
    rc2, out2 = run(create_block(case), {"CREATE_MODE": "fail"})
check("盲目重跑两遍：创建仍只有 1 次，重跑被拒", len(creates()) == 1 and rc2 != 0 and "不重复创建" in out2)

case = ROOT / "s3_kill" / "out"
case.mkdir(parents=True)
fresh()
sh = ROOT / "kill.sh"
sh.write_text(create_block(case), encoding="utf-8")
p = subprocess.Popen(["/bin/bash", str(sh)], env=env({"CREATE_MODE": "hang"}), stdout=subprocess.DEVNULL,
                     start_new_session=True)
for _ in range(200):
    if creates():
        break
    time.sleep(0.05)
os.killpg(os.getpgid(p.pid), signal.SIGKILL)
p.wait()
check("创建中被中断：已发出 1 次、留有发起标记", len(creates()) == 1 and (case / ".create-attempted").exists())
sh.unlink()
rc, out = run(create_block(case), {"CREATE_MODE": "ok"})
check("中断后重跑（即使服务此刻正常）：被拒，创建仍是 1 次", rc != 0 and "不重复创建" in out and len(creates()) == 1)

case = ROOT / "s3_ok" / "out"
case.mkdir(parents=True)
fresh()
rc, out = run(create_block(case), {"CREATE_MODE": "ok"})
check("创建成功：rc=0，输出含本次 artifact ID", rc == 0 and "artifact_id: slides_new" in out)
rc, out = run(create_block(case), {"CREATE_MODE": "ok"})
check("成功后重跑同目录：被拒，创建仍是 1 次", rc != 0 and "不重复创建" in out and len(creates()) == 1)

# ---------- 步骤 4：按本次 artifact ID 取真 PDF ----------
print("--- step4 真 PDF 正例与失败")
STEP4 = block(r'(NB="<第1步返回的 notebook ID>"\n.*?# --- notebooklm-run: end ---\n)')
check("下载命令都带 --id，并读本目录 artifact-id", '--id "$ART"' in STEP4 and 'ART=$(cat "$OUTPUT/artifact-id")' in STEP4)


def download_block(out):
    return STEP4.replace('NB="<第1步返回的 notebook ID>"', 'NB="nb_stub"').replace(
        f'TITLE="<标题>"', 'TITLE="旧稿"').replace('OUTPUT="<第0步新建的目录>"', f'OUTPUT="{out}"')


def downloads():
    return [l.split() for l in calls() if l.startswith("download slide-deck")]


def ids():
    return {t[t.index("--id") + 1] for t in downloads()}


base = old_dir("A_success")
before = tree(base)
out = ROOT / "A_success" / "slides" / "run-a"
out.mkdir(parents=True)
(out / "artifact-id").write_text("slides_new\n", encoding="utf-8")   # 第 3 步读出本次 ID 后写入
fresh()
rc, done = run(download_block(out))
pages = subprocess.run(["pdfinfo", str(out / "旧稿.pdf")], capture_output=True, text=True).stdout
check("正例 rc==0 且输出 Done: 2 slides（绑定 slides_new，PDF 2 页）", rc == 0 and "Done: 2 slides（artifact slides_new，PDF 2 页）" in done)
check("真 PDF：pdfinfo 页数=2", "Pages:           2" in pages)
check("真 pdftoppm：PNG 恰好 2 张", sorted(p.name for p in out.glob("slide-*.png")) == ["slide-1.png", "slide-2.png"])
check("无 .download.part 残留", not (out / ".download.part").exists())
check("每次下载都带 --id 且都是 slides_new（没取到排在前的旧工件）", bool(downloads()) and ids() == {"slides_new"})
check("旧目录逐字节未变", tree(base) == before)
check("下载脚本不发起创建", creates() == [])

base = old_dir("B_service_fail")
before = tree(base)
out = ROOT / "B_service_fail" / "slides" / "run-b"
out.mkdir(parents=True)
(out / "artifact-id").write_text("slides_new\n", encoding="utf-8")
for n in (1, 2):   # 失败后原样复跑一遍
    fresh()
    rc, done = run(download_block(out), {"FAIL_DOWNLOAD": "1"})
    check(f"服务失败第 {n} 遍：rc!=0，新目录无 PDF、无 PNG、无 .part",
          rc != 0 and not list(out.glob("*.pdf")) and not list(out.glob("slide-*.png")) and not (out / ".download.part").exists())
    check(f"服务失败第 {n} 遍：旧目录未变，没拿旧文件顶替，仍只请求本次 artifact",
          tree(base) == before and bool(downloads()) and ids() == {"slides_new"} and creates() == [])

out = ROOT / "B_no_artifact" / "slides" / "run-c"
out.mkdir(parents=True)
fresh()
rc, done = run(download_block(out), {"FAIL_DOWNLOAD": "1"})
check("创建失败（无 artifact-id）：不下载、rc!=0", rc != 0 and downloads() == [] and "没有本次 artifact ID" in done)

print("STUB RESULT:", "PASS" if OK else "FAIL", f"(隔离根 {ROOT})")
sys.exit(0 if OK else 1)
