# 工具速查：转文字、音视频处理与 Scrapling 调用路径

> 自 `SKILL.md` 移入（laohan-xiazai 1.7.0，2026-11-29）；2026-12-08 增补「本机离线转写」一节，2026-12-31 将 Scrapling 更新为按需 CLI 路线（停用常驻 MCP 以省 ~15k 开机 token，保留 `scrapling extract` CLI）。

## 工具速查

### 本机离线转写（媒体已在本机，不外发）

把本机音视频转成文字，全程只用本机已装的命令和模型：不调外部 ASR、不下载模型、不装依赖、不把媒体发给任何服务。媒体还不在本机时先定要不要取：只有链接且用户要求全程离线，就不下载，报告取不到；用户授权下载、只是不许外部转写，就按 `SKILL.md` 场景 A 现行路由下载后再回来。对标批量转录与精确停顿、词级真值不在此路径，按项目合同现行路由。

**1. 核输入和工具。** `ls -l "<媒体文件>"`、`command -v ffmpeg whisper-cli`。

- 输入不存在：报告「输入不存在」并停，不猜路径。
- ffmpeg 缺失：报告缺项并停。
- whisper-cli 缺失：本机已装 whisper Python 且权重已在缓存时，用第 2 步末的 Python 路线；否则报告缺项。不替用户安装或下载。

**2. 选模型：用本机已有、可读的正式模型。**

- 用户或任务指明模型路径就用它。路径不存在或不可读时原样报告（whisper-cli 退出 3、`model file not found`），不另选模型顶替，不下载。
- 没指明时在已安装位置找，只认**可读的正式具名文件**：`ggml-large-v3.bin`、`ggml-large-v2.bin`、`ggml-large-v1.bin`、`ggml-medium.bin`、`ggml-small.bin`、`ggml-base.bin`、`ggml-tiny.bin`，以及名字带 `-q5_0`、`-q5_1` 的量化版。不取 `*.bin` 泛匹配，不取目录里排第一的：Homebrew 会把 `for-tests-ggml-tiny.bin`、`jfk.wav` 这类测试件放在同一目录，测试件退出 0 但正文为空，只有测试件等同没有模型。
- 找哪里：有 Homebrew 时是 `$(brew --prefix)/share/whisper.cpp` 和公式真实路径下的 `share/whisper.cpp`；不依赖 Homebrew 时看 whisper-cli 真实位置旁边的 `share/whisper.cpp`；再加上用户指明的其它已安装目录。字面路径只是示例，逐个 `ls`，都没有就报告缺模型和已查过的目录，停。

```bash
command -v brew >/dev/null && ls "$(brew --prefix)/share/whisper.cpp"
realpath "$(command -v whisper-cli)"            # 命令真实位置
ls "$(dirname "$(dirname "$(realpath "$(command -v whisper-cli)")")")/share/whisper.cpp"
```

- 有多个可用时按需选，并报告所用模型：长音频或只求快用 tiny、base、small，要质量用 medium 或 large；用户没偏好时先用 small。名字带 `.en` 的是英文专用模型，只能 `-l en`。
- 只有 whisper Python 时：先 `ls ~/.cache/whisper/`，只调用其中已有的 `.pt` 同名模型，缺权重时该入口会自动联网下载。它默认自动检测语言，指定语言把 `language=None` 换成 `language='zh'` 这样的代码；必须 `print`，只取结果不打印时 stdout 为空。

```bash
python3 -c "import whisper,sys;m=whisper.load_model(sys.argv[1],device='cpu');r=m.transcribe(sys.argv[2],language=None);r=r if isinstance(r,dict) else vars(r);print(r['language']);print(r['text'].strip())" small "<产物前缀>.wav"
```

**3. 提音轨为 16k 单声道 WAV。** whisper-cli 只收 flac/mp3/ogg/wav，视频不能直喂（退出 11、`failed to read audio file`）。

```bash
ffmpeg -hide_banner -nostdin -v error -protocol_whitelist file,pipe \
  -i "<媒体文件>" -map 0:a:0 -ac 1 -ar 16000 -c:a pcm_s16le "<产物前缀>.wav"
```

`-protocol_whitelist file,pipe` 把读取限在本机文件和管道。退出非零时读报文，分开报，不混为一谈，都不继续调 whisper：

- `No such file or directory`：输入不存在。
- `matches no streams`：文件在，但没有音轨，例如纯画面视频。
- 其它报文：原样带给用户。

**4. 语言用 whisper 的两位代码。** 用户说了语言就换成代码再传：中文/普通话 `zh`、英语 `en`、粤语 `yue`、日语 `ja`、韩语 `ko`。不把用户原话直接当 `-l` 的值：非法代码时 whisper-cli 报 `unknown language` 却仍退出 0、不出产物。没说语言或可能多语种时显式写 `-l auto`；`-l` 的默认值是 `en`，漏传就按英语处理。

**5. 转写。**

```bash
whisper-cli -m "<模型>" -f "<产物前缀>.wav" -l <语言码> -otxt -of "<产物前缀>"
```

需要字幕再加 `-osrt` 或 `-ovtt`；时间是模型分片级，不是精确时间戳。不默认加 `--vad`：它要另备 VAD 模型文件，没装时直接失败（退出 10）。

**6. 以产物为准，退出 0 不算成功。**

1. 读最终产物 `<产物前缀>.txt`：文件不存在，或去掉空白后为空，都按失败报告。stderr 里的 `auto-detected language` 一并带回。
2. 正文正常就到此为止。出现下列任一情形才用 ffmpeg 自带分析核音轨：正文只有一两个词、片段极短、语句明显不通，或用户说这段本该有声或本该无声。无声的音轨上 whisper 常退出 0 并编出一两个词。

```bash
ffmpeg -hide_banner -nostdin -i "<产物前缀>.wav" -af volumedetect -f null - 2>&1 | grep -E 'mean_volume|max_volume'
```

   `max_volume` 接近数字静音（约 -60 dB 以下）时报告「音轨没有可辨语音」，不把输出当内容（实测 3 秒数字静音为 -91.0 dB，whisper 输出 `you`）。它只作线索，不设一刀切的分贝线：音量偏低而正文像完整语句时保留草稿并注明「音量偏低，待确认」。仍拿不准，再把 `-af` 换成 `silencedetect=noise=-35dB:d=1` 看 `silence_duration` 是否覆盖整段。
3. 非空不等于正确。small 及以下把近音词听错是常态（实测把 test 听成 chest）。交付时写明所用模型、语言参数和「草稿」，关键数字、专有名词请用户对听；不承诺全文准确。

### 语音转文字

| 优先级 | 工具 | 命令 | 说明 |
|--------|------|------|------|
| 1 | 已授权的受控ASR入口 | 按现有受控调用器传音频；不source交互shell、不把Bearer放进argv/日志 | 仅在用户已同意外发和相应成本后使用；要求不上传、离线或只在本机处理时走上方「本机离线转写」。当前配额/成本与语言适用性先核，不能预设免费；对标拆稿仍优先对应reference的MLX large-v3分支 |
| 2 | whisper-cli | `whisper-cli -m <模型> -f <16k单声道wav> -l <语言码> -otxt -of <产物前缀>` | 本地 C++，快；选模型、先提音轨、语言码与结果核验见上方「本机离线转写」 |
| 3 | whisper Python | `python3 -c "import whisper; ..."` (small 模型) | 本地预跑，不能把small标为最高精度；缺权重会自动联网下载，离线时的用法见上方「本机离线转写」第 2 步 |
| 4 | whisper-timestamped | `python3 -c "import whisper_timestamped; ..."` | 精确时间戳，字幕制作用 |

### 语音合成 / 音视频处理

| 操作 | 命令 |
|------|------|
| 语音合成（TTS） | `edge-tts --text "文本" --voice zh-CN-XiaoxiaoNeural --write-media output.mp3` |
| 音视频转码 | `ffmpeg -i input.mp4 -vn -acodec libmp3lame output.mp3` |
| OCR | `tesseract image.png stdout -l chi_sim+eng` |
| PDF 提取文本 | `python3 -c "import fitz; doc=fitz.open('file.pdf'); print('\n'.join(p.get_text() for p in doc))"`（必须 print 输出，只构造列表 stdout 为空） |
| 图片处理 | `magick input.png -resize 800x600 output.png` |

### Scrapling 调用路径（优先 CLI，免常驻 MCP 开机税）

默认不常驻 `ScraplingServer` MCP（可省 ~15k 首屏 token），需要高指纹伪装或免登录 JS 渲染提取公开网页时，直接按需调用 `scrapling extract` CLI（输出文件扩展名 `.md`/`.txt`/`.html` 自动决定格式；临时文件放 `/tmp` 用完即清；遇人机验证仍交还本人，不绕过）：

| 场景 | 命令（按轻到重递进） | 说明 |
|------|------|------|
| **1. 轻量反指纹 GET**（普通 `curl` 403 / UA 拦截） | `scrapling extract get "<url>" /tmp/out.md --impersonate chrome --ai-targeted` | 免启动浏览器、秒级响应；可加 `-s "<CSS选择器>"` 精确提取 |
| **2. 动态 JS 渲染公开页**（SPA / 状态 200 正文为空） | `scrapling extract fetch "<url>" /tmp/out.md --network-idle --ai-targeted` | 无头 DynamicFetcher 渲染并清洗为 AI 友好 Markdown |
| **3. 硬反爬公开页**（高指纹对抗，不含人机验证绕过） | `scrapling extract stealthy-fetch "<url>" /tmp/out.md --network-idle --ai-targeted` | StealthyFetcher 高仿真提取；遇 CAPTCHA/人机验证停止并交还本人 |
| 外部机器（若主动启用 MCP） | `mcp__ScraplingServer__stealthy_fetch` / `mcporter` | 仅适用于主动开启 Scrapling MCP 的环境 |
