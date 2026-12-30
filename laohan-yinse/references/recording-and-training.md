# 录音稿设计、素材切段与 CosyVoice3 微调全流程

## 一、数据铁律

1. **逐段音文校对**：覆盖全部保留段；裸 ASR 转写错词会直接污染音色发音，不可直接入训。
2. **防泄漏分组切分**：按源录音/源视频分组，同源或内容重叠的片段只进 `train` 或 `dev` 同侧（跨侧会导致验证集损失虚假乐观），禁止随机 shuffle 9:1。
3. **音频规格统一**：上传前一律转为 `24000Hz`、单声道、PCM16 WAV（`ffmpeg -ar 24000 -ac 1 -c:a pcm_s16le`）。
4. **读法一致化**：数字、英文缩写、多音字统一写成实际朗读形态。
5. **宁缺毋滥**：口误、重复、严重喷麦、BGM 渗漏或混响重的片段直接剔除。
6. **共卡监控**：若 GPU 同时承载在线推理服务，训练期间监控推理延迟与显存占用，超阈值先暂停训练。
7. **产物对账**：特征三件套（`utt2embedding.pt` / `spk2embedding.pt` / `utt2speech_token.pt`）齐全、`parquet` ID 集合与 `wav.scp` 一致、记录实际入训样本数。
8. **小数据训练防坑**：`num_workers=1`（防止小数据集 shard 复制导致双倍曝光）；checkpoint 合并使用官方 `average_model`（验证集波动大时降低 `--num`）。

## 二、主动录音稿设计（无干净现成素材时）

当说话人可配合录制，或缺少干净无 BGM 的单人视频时走主动录制，完成后从第 4 步接入同一条训练链路。

**设计标准**
- 语料风格与目标使用场景一致（口播、聊天、直播分别设计）；净有效人声目标 `20 分钟`（下限 `8–10 分钟`）。
- 条目式排版：每条 `40–70 字`、2–3 个短句，**单句不超过 40 字**（便于按句边界切成 5–15 秒）；全文拆成 5–6 个录音文件。
- 开头单列 `5 条 15–25 秒`的**参考条**（覆盖每种主要语气），训练后从中挑选标准参考音频。
- 覆盖维度：口播结构（开场/列举/转折/总结/收尾）、情绪变化（开心/惊讶/无奈/温柔/坚定/着急/好奇）、叙事与对话、数字信息（价格/时间/百分比/小数/日期/逐位编号）、中英混读、长停顿与转折。
- 读法标注：数字写汉字；有歧义的多音字与英文缩写用方括号注明读法（方括号内容不念）；金额写全单位。
- 内容安全：不写可核实的个人隐私，不碰医疗/金融断言与品牌拉踩，不硬塞不自然的口头禅。

**附在稿件开头的录音要求**
- 安静小房间，关闭空调风扇，手机开飞行模式；使用手机自带录音 App 最高音质；
- 手机距嘴 `15–20 cm` 略偏防喷麦，全程保持距离不变；不用蓝牙耳机、外置混响声卡或背景音乐；
- **试录关卡**：先只录 5 条参考条发回，试听确认无喷麦/回声/底噪后再录全文，避免整套返工；
- 照原字词自然念，错读停 2 秒后整条重念，条间停 2 秒；尽量在 `2–3 天内`录完（跨度过长易发生声带音色漂移）；交付原始音频文件（不经压缩语音消息或视频二次转码）。

**念稿素材切段与校对**
- 按条间静音切分，再在句边界切为 `5–15 秒`；同一条切出的片段归同一 `group_id`；同条重录只留一条最干净的版本。
- 用 ASR 回转并与原稿逐条比对：**一致才保留，不一致直接丢弃**，不反向篡改文本去迁就错读。

## 三、现成视频提取、质检与归档试听

```bash
# 1. 逐条提取 24kHz 单声道 PCM16 WAV
ffmpeg -n -i <source_video>.mp4 -vn -ac 1 -ar 24000 -c:a pcm_s16le <speaker>-<video_id>-24k.wav
```

- **质检**：批量转录并抽听，剔除 BGM 重、混响强、多人对话片段。
- **保留来源映射**：记录每条源视频 ID、路径、SHA 与去重分组；切段按来源分别进行，不要先拼成大文件再丢失来源随机切分。

## 四、准备训练数据六件套

本机按源视频做静音检测切段（结合句边界切 5–15 秒，不硬切词中）：

```bash
ffmpeg -i <video_id>-24k.wav -af silencedetect=noise=-35dB:d=0.45 -f null -
```

段命名建议 `<speaker>_src<video_id>_g<group_id>_s<start_ms>.wav`，维护 `source-map.tsv`，按 `group_id` 整组划分 `train` / `dev` 并确认两组交集为空。

**CosyVoice3 数据目录六件套（缺一不可）**：
```text
data-<speaker>/{train,dev}/
  *.wav                      # 24kHz mono PCM16 切段音频
  text                       # 每行: <utt_id> <逐字校对文本>
  utt2spk                    # 每行: <utt_id> <speaker_id>
  spk2utt                    # 一行: <speaker_id> <所有 utt_id 空格拼接>
  wav.scp                    # 每行: <utt_id> <训练机解包后的绝对路径>  ★坑1：不可残留本机路径
  instruct                   # 每行: <utt_id> You are a helpful assistant.<|endofprompt|>  ★坑2：是文件而非目录，缺它报 KeyError instruct_token
  parquet/ + *.data.list     # 由管线 make_parquet_list 自动生成，不手写
```

打包上传至 `<GPU_HOST>:<WORK_DIR>/` 后，核对全部音频存在、确为 24k/mono/PCM16、读完整 PCM 帧验证无截断 WAV 头。

## 五、特征提取与微调训练

- **隔离配置，不改共享原件**：复制 `pipeline.sh`、`train.sh`、`conf/cosyvoice3.yaml` 为 `<speaker>` 专属副本，显式绑定数据目录、输出目录、`--tensorboard_dir`、`--rdzv_id` 与空闲端口，每次尝试写独立日志目录。
- **Shell 健壮性**：脚本开启 `set -e -o pipefail`（防止 `python ... | tail -1` 吞掉前级失败）；解析 Kaldi 两列文件时只拆首个空白（文本含空格）；确保 parquet 异步 worker 失败能被主进程捕获。
- **特征提取 CPU 避坑**：部分 ONNX Runtime 版本（如 ORT 1.20.x）在 GPU 上跑特征提取易触发异常，建议提取阶段显式设 `CUDA_VISIBLE_DEVICES=""` 并回读 `get_providers()` 核实。
- **独立进程组控制**：训练与合成通过独立进程组启动并留存收据（PID/PGID/命令/cwd），需要中止时核对归属后仅终止本任务进程组，绝不按进程名误杀：
  ```bash
  set -e -o pipefail
  ps -p "$TASK_PID" -o pid=,ppid=,pgid=,sid=,lstart=,args=
  readlink -f "/proc/$TASK_PID/cwd"
  ps -eo pid=,ppid=,pgid=,sid=,args= | awk -v task_pgid="$TASK_PGID" -v col=3 '$col == task_pgid'
  ```
  *(注：`awk` 列号经 `-v col=3` 传入，避免宿主带参调用技能时错误替换正文中形如 `$`+数字 的位置参数。)*
- **微调与留存**：以目标底模（如 `<BASE_MODEL_DIR>`，英文素材注意语言配置）跑单卡 `cosyvoice/bin/train.py --model llm --use_amp`，按验证集损失保留 latest + best-K 份 checkpoint 控磁盘占用；已选与回滚权重先独立归档再清理临时 checkpoint。
- **产物坑 3（权重键剥离）**：`epoch_N_whole.pt` 包含 `epoch`/`step` 元数据键，直接用作 `llm.pt` 会触发 strict load 报错，组装时必须剥离。

## 六、模型组装（仅首建/恢复）

```bash
cd "<WORK_DIR>"
PM="<BASE_MODEL_DIR>"
VOICE_CAND="<WORK_DIR>/model-<speaker>-v1"
test ! -e "$VOICE_CAND" || exit 1
for VOICE_DEP in CosyVoice-BlankEN campplus.onnx cosyvoice3.yaml flow.pt hift.pt speech_tokenizer_v3.onnx speech_tokenizer_v3.batch.onnx; do
  test -e "$PM/$VOICE_DEP" || exit 2
done
mkdir "$VOICE_CAND" || exit 2
for VOICE_DEP in CosyVoice-BlankEN campplus.onnx cosyvoice3.yaml flow.pt hift.pt speech_tokenizer_v3.onnx speech_tokenizer_v3.batch.onnx; do
  ln -s "$PM/$VOICE_DEP" "$VOICE_CAND/$VOICE_DEP" || exit 2
done
# 剥离 epoch/step 元数据键后保存为 llm.pt（官方 average_model 产物先核键结构）
"<VENV_PYTHON>" -c "import torch; sd=torch.load('exp/<speaker>/llm/epoch_N_whole.pt',map_location='cpu',weights_only=True); sd.pop('epoch',None); sd.pop('step',None); torch.save(sd,'$VOICE_CAND/llm.pt')"
```

注意：切勿照抄只取首 chunk 就 `break` 的测试脚本做长文合成，完整拼接规范见 [synthesis-and-assets.md](synthesis-and-assets.md)。
