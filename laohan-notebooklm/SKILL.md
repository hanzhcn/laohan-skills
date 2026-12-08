---
name: laohan-notebooklm
description: 用户明确要用 NotebookLM 生成幻灯片时，把口播稿经 NotebookLM 生成中文幻灯片 PDF，并转成图片供剪映使用。Use when 用户说"用 NotebookLM 生成 PPT""NotebookLM 幻灯片""/laohan-notebooklm"，或已明确同意把这份稿子发给 NotebookLM 服务；只说"做 PPT""生成幻灯片""PPT"时先选本地工具（如 ppt-master），不因提到 PPT 就把稿子外发。
version: "1.3.0"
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

命令形态按本机 `nlm` 0.6.9 的 help 核对（2026-12-08）：`nlm slides create`、`nlm studio status`、`nlm download slide-deck --id`。在线创建与下载未在 2026-12-08 实测（不登录、不送用户稿）；`nlm studio status --json` 的字段结构也未实测，所以下方流程不用它挑文件，只按本次返回的 artifact ID 绑定。

## 流程

每步可能 SSL 超时，加重试（最多3次，间隔3秒）。

### 0. 准备：本次独立的输出目录

- 输出目录是 `<script.md 所在目录>/slides/<本次运行时间戳>/`，**每次运行新建一个**，不和旧 PDF、旧 PNG 混放——页数变少时，旧目录里多出来的 PNG 会被误当成本次产物。
- `SCRIPT_DIR=$(dirname "$SCRIPT")`
- `OUTPUT="$SCRIPT_DIR/slides/$(date +%Y%m%d-%H%M%S)"`
- `mkdir -p "$OUTPUT"`
- `cp "$SCRIPT" "$OUTPUT/script.md"`

### 1. 创建笔记本

```bash
nlm notebook create "<标题>PPT"
```

记录返回的 NOTEBOOK_ID。

### 2. 上传素材

```bash
nlm source add NOTEBOOK_ID --file "$OUTPUT/script.md"
```

只上传口播稿原文，不加任何提示词或引导注释。

### 3. 触发生成（只创建一次）

```bash
nlm slides create NOTEBOOK_ID --language zh-CN --length default --confirm
```

`--language zh-CN` 是关键，漏了生成英文版。记录返回的 **本次 artifact ID**；失败就停下报告，不自动重复创建（它是有额度的生成对象）。

### 4. 等完成，按本次 artifact ID 下载并转图片（后台脚本）

把下面脚本填好变量后，用 `Bash` 工具的 `run_in_background: true` 执行。下载一律带 `--id "$ART"`，进度输出只给人看，不用来挑文件。

```bash
NB="NOTEBOOK_ID"
ART="<第3步返回的 artifact ID>"
TITLE="<标题>"
OUTPUT="<第0步新建的目录>"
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

后台完成后读取输出：必须是 `Done: N slides（artifact …）` 才算完成，再把图片数量告知用户。`FAIL` 时如实报告，不从别的目录拿同名 PDF 或 PNG 顶替。

## 输出

```
<script.md所在目录>/slides/<时间戳>/
├── script.md
├── <标题>.pdf
├── slide-01.png
├── slide-02.png
└── ...
```

## 关键原则

- 不加提示词：只上传口播稿原文，NotebookLM 自由发挥效果最好
- 不加布局要求：布局在剪映里调整
- 每次运行一个新目录，产物只认本次 artifact ID 的 PDF 和由它转出的 PNG
- 失败就停：不沿用旧同名文件，不自动重复创建

## 前置依赖

- nlm CLI（本机实测 0.6.9）。安装与升级按上游说明：[NotebookLM CLI 上游仓库](https://github.com/jacob-bd/gemini-notebook-mcp-cli)（原 notebooklm-mcp-cli 已更名）；本机 PEP 668 环境用 `uv tool install`，不用 `pip install` 装进系统 Python
- poppler（`brew install poppler`，提供 `pdftoppm` 与 `pdfinfo`）
