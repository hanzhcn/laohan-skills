# 工具速查：转文字、音视频处理与 Scrapling 调用路径

> 自 `SKILL.md` 移入（laohan-xiazai 1.7.0，2026-11-29）；2026-12-08 增补「本机离线转写」一节并修正转文字表，其余为原文。Scrapling 调用路径只适用于未停用它的机器，维护者本机已停用。

## 工具速查

### 本机离线转写（本地音视频文件，不上传）

输入是本机文件，或用户要求离线、只在本机、不上传时走这一节：只用本机已装的命令和模型，不调外部 ASR、不下载模型、不装依赖、不把媒体发给任何服务。用户明确同意外发或付费后才用下方「语音转文字」表的第 1 档。对标批量转录与精确停顿、词级真值不在此路径，按项目合同现行路由。

**1. 核输入和工具。** 先 `ls -l "<媒体文件>"`、`command -v ffmpeg whisper-cli`。输入不存在、命令缺失都如实报缺项并停：不猜路径，不改走会联网的入口，不替用户安装或下载。

**2. 定模型：显式路径优先，否则只认正式具名文件。**

- 任务或用户给了模型路径就用该路径。路径不存在或不可读时原样报告（whisper-cli 退出 3、`model file not found`），不另选模型顶替。
- 没给路径时在本机实际位置找，字面路径只作示例：

```bash
brew --prefix                          # Homebrew 前缀，如 /opt/homebrew
brew --prefix whisper.cpp              # 公式前缀，通常是符号链接
realpath "$(command -v whisper-cli)"   # 命令真实位置
```

  候选目录是 `<brew --prefix>/share/whisper.cpp` 和 `<公式真实路径>/share/whisper.cpp`，逐个 `ls`，哪个有可用模型就用哪个。只认其中**可读的正式具名文件**：`ggml-large-v3.bin`、`ggml-large-v2.bin`、`ggml-large-v1.bin`、`ggml-medium.bin`、`ggml-small.bin`、`ggml-base.bin`、`ggml-tiny.bin`，以及名字带 `-q5_0`、`-q5_1` 的量化版。
- 不用 `*.bin` 泛匹配，不取目录里排第一的：Homebrew 会把 `for-tests-ggml-tiny.bin`、`jfk.wav` 这类测试件放进同一目录，测试件退出 0 但正文为空。候选目录里只有测试件等同没有模型。
- 多个都在时取上面清单里靠前（更大）的一个，并报告所用模型。名字带 `.en` 的是英文专用模型，只能 `-l en`。
- 一个都没有：报告缺模型和已查过的目录，停。不下载，不静默换引擎。
- whisper-cli 不可用而本机已装 whisper Python 时可作备选，但先确认权重已在本地缓存（`~/.cache/whisper/`）：缺权重时该入口会自动联网下载，不能用于离线要求。

**3. 提音轨为 16k 单声道 WAV。** whisper-cli 只收 flac/mp3/ogg/wav，视频不能直喂（退出 11、`failed to read audio file`）。

```bash
ffmpeg -hide_banner -nostdin -v error -protocol_whitelist file,pipe \
  -i "<媒体文件>" -map 0:a:0 -ac 1 -ar 16000 -c:a pcm_s16le "<产物前缀>.wav"
```

`-protocol_whitelist file,pipe` 把读取限在本机文件和管道，媒体内嵌的外链不会被访问。退出非零时读报文：`matches no streams` 表示文件没有音轨，`No such file or directory` 表示输入不存在，两者都如实报告「没有可转的语音」，不继续调 whisper。

**4. 语言用 whisper 的两位代码。** 用户说了语言就换成代码再传：中文/普通话 `zh`、英语 `en`、粤语 `yue`、日语 `ja`、韩语 `ko`。不把用户原话直接当 `-l` 的值：非法代码时 whisper-cli 报 `unknown language` 却仍退出 0、不出产物。没说语言或可能多语种时显式写 `-l auto`；`-l` 的默认值是 `en`，漏传就按英语处理。

**5. 转写。**

```bash
whisper-cli -m "<模型>" -f "<产物前缀>.wav" -l <语言码> -otxt -of "<产物前缀>"
```

需要字幕再加 `-osrt` 或 `-ovtt`；时间是模型分片级，不是精确时间戳。不默认加 `--vad`：它要另备 VAD 模型文件，没装时直接失败（退出 10）。

**6. 以产物和声音证据为准，退出 0 不算成功。**

1. 读最终产物 `<产物前缀>.txt`：文件不存在，或去掉空白后为空，都按失败报告。stderr 里的 `auto-detected language` 一并带回。
2. 无声的音轨上 whisper 常退出 0 并编出一两个词。用 ffmpeg 自带分析核一遍音轨：

```bash
ffmpeg -hide_banner -nostdin -i "<产物前缀>.wav" -af volumedetect -f null - 2>&1 | grep -E 'mean_volume|max_volume'
ffmpeg -hide_banner -nostdin -i "<产物前缀>.wav" -af silencedetect=noise=-35dB:d=1 -f null - 2>&1 | grep 'silence_'
```

   `max_volume` 接近数字静音（约 -60 dB 以下）且 `silence_duration` 覆盖整段时，报告「音轨没有可转的语音」，不把输出当内容（实测 3 秒数字静音为 -91.0 dB，whisper 输出 `you`）。阈值只作线索：`-35dB` 会把小声说话也算进静音，音量偏低而正文像完整语句时保留草稿并注明「音量偏低，待确认」，不设一刀切的分贝线。
3. 非空不等于正确。small 及以下把近音词听错是常态（实测把 test 听成 chest）。交付时写明所用模型、语言参数和「草稿」，关键数字、专有名词请用户对听；不承诺全文准确。

### 语音转文字

| 优先级 | 工具 | 命令 | 说明 |
|--------|------|------|------|
| 1 | 已授权的受控ASR入口 | 按现有受控调用器传音频；不source交互shell、不把Bearer放进argv/日志 | 仅在用户已同意外发和相应成本后使用；本机文件或要求离线、不上传时走上方「本机离线转写」。当前配额/成本与语言适用性先核，不能预设免费；对标拆稿仍优先对应reference的MLX large-v3分支 |
| 2 | whisper-cli | `whisper-cli -m <模型> -f <16k单声道wav> -l <语言码> -otxt -of <产物前缀>` | 本地 C++，快；模型发现、先提音轨、语言码与结果核验见上方「本机离线转写」 |
| 3 | whisper Python | `python3 -c "import whisper; ..."` (small 模型) | 本地预跑，不能把small标为最高精度；缺权重会自动联网下载，离线要求下先核 `~/.cache/whisper/` 已有该模型 |
| 4 | whisper-timestamped | `python3 -c "import whisper_timestamped; ..."` | 精确时间戳，字幕制作用 |

### 语音合成 / 音视频处理

| 操作 | 命令 |
|------|------|
| 语音合成（TTS） | `edge-tts --text "文本" --voice zh-CN-XiaoxiaoNeural --write-media output.mp3` |
| 音视频转码 | `ffmpeg -i input.mp4 -vn -acodec libmp3lame output.mp3` |
| OCR | `tesseract image.png stdout -l chi_sim+eng` |
| PDF 提取文本 | `python3 -c "import fitz; doc=fitz.open('file.pdf'); print('\n'.join(p.get_text() for p in doc))"`（必须 print 输出，只构造列表 stdout 为空） |
| 图片处理 | `magick input.png -resize 800x600 output.png` |

### Scrapling 调用路径

| 环境 | 方式 | 说明 |
|------|------|------|
| Claude Code 主会话 | MCP 直调 `mcp__ScraplingServer__stealthy_fetch` | 直接可用 |
| OpenClaw 子 agent | mcporter 桥接 `mcporter call ScraplingServer.stealthy_fetch url=<url>` | 子 agent 无 MCP 权限，需桥接 |
