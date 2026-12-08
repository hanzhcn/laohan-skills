---
name: laohan-notebooklm
description: 用户明确要用 NotebookLM 生成幻灯片时，把口播稿经 NotebookLM 生成中文幻灯片 PDF，并转成图片供剪映使用。Use when 用户说"用 NotebookLM 生成 PPT""NotebookLM 幻灯片""/laohan-notebooklm"，或已明确同意把这份稿子发给 NotebookLM 服务；只说"做 PPT""生成幻灯片""PPT"时先选本地工具（如 ppt-master），不因提到 PPT 就把稿子外发。
version: "1.4.0"
---

# NotebookLM 幻灯片生成

> **定位（2026-09-20治理P2-20）**：研究辅助工具，非生产链路；生产视频的画面资产走本地素材库/网络素材合同（⑩）或动画实现（⑪），不走本工具。

## 什么时候进这里

本 skill 会把口播稿上传到 Google NotebookLM（外部服务）。只在两种情况进入：

- 用户点名要用 NotebookLM（"用 NotebookLM 生成 PPT""NotebookLM 幻灯片"、`/laohan-notebooklm <script.md路径>`）；
- 用户已明确同意把这份稿子发给 NotebookLM。

只说"做个 PPT""生成幻灯片图片"时，默认走本地工具（如 `ppt-master`），不进本 skill，也不替用户默认外发；拿不准就先问一句。

## 不适用场景

- 想要精确控制每页内容和排版 → NotebookLM 不支持，用 python-pptx 或 ppt-master 在本地生成
- 没有把稿子发给外部服务的授权 → 不调用
- 生成英文幻灯片 → 改 `--language en-US`，但本 skill 默认中文场景
- 没有 nlm CLI 或网络无法访问 NotebookLM → 先解决依赖与网络（REGION_NOT_SUPPORTED 需切换网络环境）

## 命令依据

命令形态按本机 `nlm` 0.6.9 的 help 核对（2026-12-08）：`nlm slides create`、`nlm studio status`、`nlm download slide-deck --id`、`nlm source add --wait`（等素材处理完成，`--wait-timeout` 默认 600 秒）。在线创建与下载未在 2026-12-08 实测（不登录、不送用户稿）；`nlm slides create` 没有 `--json`，返回格式也未实测，所以 artifact ID 靠读命令输出；`nlm studio status --json` 的字段结构同样未知，流程不用它挑文件，只按本次返回的 artifact ID 绑定。

## 流程

网络可能 SSL 超时。**只读、拉取类步骤**（`studio status`、`download`）可以重试，第 4 步脚本自带轮询。**创建类请求**（`notebook create`、`source add`、`slides create`）不重放：超时或失败时结果未知，重发可能重复建笔记本、重复上传，或再消耗一次生成额度——先停下核对服务端现状并如实报告。

### 0. 准备：本次独立的输出目录

```bash
SCRIPT_DIR=$(dirname "$SCRIPT")
mkdir -p "$SCRIPT_DIR/slides"
OUTPUT=$(mktemp -d "$SCRIPT_DIR/slides/$(date +%Y%m%d-%H%M%S)-XXXXXX")   # 原子新建：同一秒并发也不会撞目录
cp "$SCRIPT" "$OUTPUT/script.md"
echo "OUTPUT=$OUTPUT"
```

- 输出目录是 `<script.md 所在目录>/slides/<时间戳>-<随机后缀>/`，**每次运行新建一个**，不和旧 PDF、旧 PNG 混放——页数变少时，旧目录里多出来的 PNG 会被误当成本次产物。
- 后面的 `OUTPUT` 一律用这条命令打印的目录，不要手写路径。

### 1. 创建笔记本

```bash
nlm notebook create "<标题>PPT"
```

记录返回的 NOTEBOOK_ID。只建一次，失败不自动重建。

### 2. 上传素材（等处理完成）

```bash
nlm source add NOTEBOOK_ID --file "$OUTPUT/script.md" --wait
```

只上传口播稿原文，不加任何提示词或引导注释。`--wait` 让命令等到素材处理完成才返回，避免素材还没就绪就触发生成。只上传一次：失败或等待超时不自动重传，先停下核对笔记本里是否已有这份素材。

### 3. 触发生成（只创建一次）

把 `NB`、`OUTPUT` 填好后在**前台**执行一次：

```bash
# --- notebooklm-create: begin ---
NB="NOTEBOOK_ID"; OUTPUT="<第0步新建的目录>"
[ -e "$OUTPUT/.create-attempted" ] && { echo "FAIL 本目录已发起过创建（见 $OUTPUT/create.log），不重复创建"; exit 1; }
date '+%F %T' > "$OUTPUT/.create-attempted"   # 先留痕再请求：超时或中断后重跑会被拒
nlm slides create "$NB" --language zh-CN --length default --confirm 2>&1 | tee "$OUTPUT/create.log"
RC=${PIPESTATUS[0]}
[ "$RC" = 0 ] || { echo "FAIL 创建失败或结果未知（退出码 $RC）：不自动重复创建，不沿用旧产物"; exit 1; }
echo "创建命令已返回 0：从上面输出读出本次 artifact ID，写入 $OUTPUT/artifact-id 后再进第 4 步"
# --- notebooklm-create: end ---
```

- `--language zh-CN` 是关键，漏了生成英文版。
- 同一个输出目录只发起一次创建：`.create-attempted` 在请求之前落下，命令失败、超时或被中断后重跑这一段会被拒绝。它是有额度的生成对象，结果未知时先去笔记本里核对是否已经生成，不要直接重发。
- 命令返回 0 后，从输出里读出**本次 artifact ID**，写入 `$OUTPUT/artifact-id`（一行，只要 ID）。第 4 步只认这个文件里的 ID。

### 4. 等完成，按本次 artifact ID 下载并转图片（后台脚本）

把下面脚本填好 `NB`、`OUTPUT`、`TITLE` 后，用 `Bash` 工具的 `run_in_background: true` 执行。`ART` 取自本目录的 `artifact-id`，下载一律带 `--id "$ART"`；状态输出只给人看进度，不用来挑文件。

```bash
NB="<第1步返回的 notebook ID>"
OUTPUT="<第0步新建的目录>"
TITLE="<标题>"
ART=$(cat "$OUTPUT/artifact-id") || { echo "FAIL 本目录没有本次 artifact ID（第 3 步未成功），不下载"; exit 1; }
# --- notebooklm-run: begin ---
PDF="$OUTPUT/$TITLE.pdf"; PART="$OUTPUT/.download.part"; PAGES=""
for i in $(seq 1 "${TRIES:-20}"); do
  nlm studio status "$NB" 2>&1 | tail -5   # 只给人看进度，不用它挑文件
  if nlm download slide-deck "$NB" --id "$ART" -f pdf --no-progress -o "$PART" 2>/dev/null && [ -s "$PART" ]; then
    break
  fi
  rm -f "$PART"; echo "[$i] artifact $ART 尚不可下载"; sleep "${POLL_WAIT:-30}"
done
[ -s "$PART" ] || { echo "FAIL 本次 artifact $ART 未取到 PDF；不沿用任何旧文件，也不重复创建"; exit 1; }
[ "$(head -c 5 "$PART")" = "%PDF-" ] || { echo "FAIL 下载内容不是 PDF"; rm -f "$PART"; exit 1; }
PAGES=$(pdfinfo "$PART" | awk '/^Pages:/ {print $2}')
[ -n "$PAGES" ] && [ "$PAGES" -gt 0 ] || { echo "FAIL 读不到 PDF 页数"; rm -f "$PART"; exit 1; }
mv "$PART" "$PDF"
rm -f "$OUTPUT"/slide-*.png
pdftoppm -png -r 200 "$PDF" "$OUTPUT/slide"
N=$(ls "$OUTPUT"/slide-*.png 2>/dev/null | wc -l | tr -d ' ')
[ "$N" = "$PAGES" ] || { echo "FAIL PNG 数 $N 与 PDF 页数 $PAGES 不一致"; exit 1; }
echo "Done: $N slides（artifact ${ART}，PDF $PAGES 页）"   # ${ART} 带花括号：系统 bash 3.2 在 $ART 后紧跟全角标点会丢首字节
# --- notebooklm-run: end ---
```

后台完成后读取输出：必须是 `Done: N slides（artifact …）` 才算完成，再把图片数量告知用户。`FAIL` 时如实报告，不从别的目录拿同名 PDF 或 PNG 顶替，也不回头重跑创建。

## 输出

```
<script.md所在目录>/slides/<时间戳>-<随机后缀>/
├── script.md
├── .create-attempted      # 本次创建的发起时间（请求前落下）
├── create.log             # 创建命令的完整输出
├── artifact-id            # 本次创建返回的 artifact ID
├── <标题>.pdf
├── slide-01.png
├── slide-02.png
└── ...
```

## 关键原则

- 不加提示词：只上传口播稿原文，NotebookLM 自由发挥效果最好
- 不加布局要求：布局在剪映里调整
- 每次运行一个新目录，产物只认本次 artifact ID 的 PDF 和由它转出的 PNG
- 失败就停：不沿用旧同名文件，创建类请求不重放

## 前置依赖

- nlm CLI（本机实测 0.6.9）。安装与升级按上游说明：[NotebookLM CLI 上游仓库](https://github.com/jacob-bd/gemini-notebook-mcp-cli)（原 notebooklm-mcp-cli 已更名）；本机 PEP 668 环境用 `uv tool install`，不用 `pip install` 装进系统 Python
- poppler（`brew install poppler`，提供 `pdftoppm` 与 `pdfinfo`）
