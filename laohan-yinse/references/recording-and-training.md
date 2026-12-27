# 录音稿设计、素材切段与 CosyVoice3 服务器微调全流程

> 从 `laohan-yinse/SKILL.md` 拆出（保持实战细则与历史判例完整无损）。

## 数据铁律（训练方法论 v3.1）

1. **逐段音文校对**：默认人工，覆盖全部保留段；用户明确委派时按 `synthesis-and-assets.md` 角色与委派分支执行，不能代勾人工页。ASR 原始输出、单纯文本多数票或 schema 合法不能直接进训练；抽校不够（错词污染音色）。
2. **防泄漏分组切分**：先按录音来源（视频条）去重分组，**同源段只进同一侧 split**（相邻/重叠内容跨 train/dev = cv 虚假乐观）——禁止随机 shuffle 9:1。
3. **采样率统一 24000Hz mono**（conf 固定参数；上传前 `ffmpeg -ar 24000 -ac 1`）。
4. **读法一致化**：数字/缩写/多音字写实际读法（英文：Dr./don't/年份等统一）。
5. **宁缺毋滥**：口误、重复、语气词泛滥段剪掉。
6. **训练期生产监控**：与生产 TTS 桥共卡，训练期监控生产延迟/错误率，超标暂停训练。
7. **产物自检**：特征三件套（`utt2embedding.pt` / `spk2embedding.pt` / `utt2speech_token.pt`）齐全、`parquet` ID 集合 == `wav.scp`、记录实际进训练样本数与名义对账。
8. `num_workers=1`（小数据防 shard 复制双倍曝光）；checkpoint 合并用官方 `average_model`（`val_best` 不稳降 `--num`）。

## 0.6 选素材路线：现成素材 / 请本人录制

本人能配合录音，或没有干净的现成单人视频 → 走**主动录制**，之后从第 4 步起与提取路线相同；已有大量干净口播视频 → 走 1–3 的提取路线。

**录音稿设计标准**
- 语料风格对齐使用场景（口播、陪聊、直播各写各的）；净人声 20 分钟档（与 v3-05 定版同档，8–10 分钟是下限）。
- 条目式：每条 40–70 字、2–3 个短句，**单句不超过 40 字**（保证能在句边界切成 5–15 秒）；全文分 5–6 个文件录。
- 开头放 5 条 15–25 秒的**参考条**，每种主要语气一条，单独成文件；训练后从中选参考音频。
- 覆盖清单：口播结构（开场、列举、转折、总结、求关注、收尾）、情绪（开心、惊讶、无奈、温柔、坚定、着急、好奇、感慨等）、叙事与对话（转述加引号）、数字与信息（价格、时间、百分比、小数、日期、逐位编号）、中英混读、省略号与破折号。
- 读法：数字一律写汉字；英文缩写和真有歧义的多音字在方括号里给读音（方括号内容不念）；有两种常见读法的词（如 App）换成中文说法；金额写全单位（不写“一千五”“块三”）。
- 内容：不写可核实的虚构个人隐私（年龄、婚育、住址、收入、家人的具体情形），不碰医疗与金融断言、品牌评价；不带特定个人的口头禅。
- 格式先例在本机 `~/Documents/声音资产/` 下（口播体、聊天体各一份），按使用场景取其一参照。

**写进稿子开头的录音要求**
安静小房间，关空调风扇，手机开飞行模式；手机自带录音 App 用最高音质；手机离嘴 15–20 厘米略偏，全程不动；不用蓝牙耳机、声卡、背景音乐；先试录十几秒回听（喷麦、回声、口水音）；**照原字词自然读，不换成自己的话**；错读停两秒、整条重念；念完一条停两秒；**两三天内录完**（跨天声带漂移会混淆模型）；以原始文件交付（微信“发文件”，不发语音消息、不录成视频）。

**试录关卡**：先只录参考条发回，核过音质与读法再录其余。整组录完才发现喷麦或有回声，返工成本最高。

**文稿发出前**：脚本自检条数、字数、单句长度、正文中的阿拉伯数字、英文词是否都给了读音、禁用口头禅。是否另送跨模型复审由负责人定，低风险文稿默认不送。

**念稿素材的切段与校对**：按条间静音切条，再在句边界切 5–15 秒；同一条切出的段同组、不跨 train/dev；同条的多个重录版本只留一个干净版本。校对 = ASR 回转与原稿逐条比对，**一致才保留，不一致丢弃**，不改文本去迁就音频。

## 1–3. 提取、质检与拼接试听

```bash
# 1. 提取（本机 ffmpeg，逐条）
ffmpeg -n -i <视频>.mp4 -vn -ac 1 -ar 24000 -c:a pcm_s16le <博主>-<视频ID>-24k.wav
```

- **2. 质检**：每条转录抽听（SenseVoice/whisper）确认纯人声；BGM 重/混响/多人的条目剔除。
- **3. 试听归档拼接**：先记录每条源视频 ID、音频路径、SHA 和去重分组；训练按原来源分组切段，不能先拼接再丢失来源随机切分：
  ```bash
  for f in <博主>-*.wav; do case "$f" in *-full-*) continue;; esac; echo "file '$f'"; done > concat.txt
  ffmpeg -y -f concat -safe 0 -i concat.txt -c copy <博主>-full-<总秒数>s.wav
  ```

## 4. 上传服务器并准备数据（pro6000-a）

训练机：`ssh pro6000-a`（AutoDL RTX PRO 6000 Blackwell 96G；生产算力机，跑 7 进程服务）。训练工作目录：`/root/autodl-tmp/cosyvoice-train/`。

**切段（本机，按源视频分别处理）**：先按第 3 步来源记录去重；重复/重叠来源归同一 `group_id`，再分别对保留的源 WAV 切段（`ffmpeg -i <源视频ID>-24k.wav -af silencedetect=noise=-35dB:d=0.45 -f null -`），结合句边界切成约 5–15 秒，不按固定 10 秒硬切穿过单词。段命名 `<人名>_src<视频ID>_g<group_id>_s<起点毫秒>.wav`；维护 `source-map.tsv`，train/dev 按 `group_id` 整组划分并核对组 ID 无交集。

**每段转录（本机）**：SenseVoice/Whisper 批量转录后清洗噪声符号，按数据铁律与具名委派范围逐段审音校正后写入训练 `text`。

**数据目录结构（六件套，缺一训练必挂）**：
```text
data-<人名>/{train,dev}/     # 按来源视频分组，9:1 为目标比例；同源/重叠段不跨 split
  *.wav                      # 切段音频（与文本同目录）
  text                       # 每行: <utt_id> <转录文本>
  utt2spk                    # 每行: <utt_id> <说话人名>
  spk2utt                    # 一行: <说话人名> <所有utt_id空格连>
  wav.scp                    # 每行: <utt_id> <服务器解包后的绝对路径>  ★坑1：缺它 FileNotFoundError；不可留 Mac 路径
  instruct                   # 每行: <utt_id> You are a helpful assistant.<|endofprompt|>  ★坑2：文件不是目录，缺它 KeyError instruct_token
  parquet/ + *.data.list     # 管线 make_parquet_list 自动生成，不手写
```

打包上传：`tar czf data-<人名>.tar.gz data-<人名>/ && scp ... pro6000-a:/root/autodl-tmp/cosyvoice-train/`。上传后逐项核音频存在、24k/mono/PCM16、ID 与 source-map 一致，并读取完整 PCM 帧核实声明时长，拒绝仅含 WAV 头的截断文件。

## 5. 特征提取 + 微调训练（服务器独立脚本模式）

- **不改共享原件**：复制 `pipeline.sh`、`train.sh`、`conf/cosyvoice3.yaml` 为本博主专属文件，逐项改并回读：
  - `D` 指向本博主服务器绝对数据目录；
  - `pipeline` 内调用指向 `train-<人名>.sh`；
  - `--config`、`--model_dir`、`--tensorboard_dir`、`--rdzv_id` 和空闲端口均绑定本任务；每次尝试使用独立日志/输出目录；
  - 新副本启用 `set -e -o pipefail`（避免 `python ... | tail -1` 吞掉前级失败），并核实际特征三件套、parquet/ID 与返回码；
  - Kaldi 第二列可含空格（避免无上限 `split()` 截断）；parquet 异步 worker 失败须被主进程收取；启用 `set -u` 时先初始化可选 `PYTHONPATH`。
- **开训前置**：核底模 `--onnx_path` 及 `speech_tokenizer_v3.batch.onnx` 存在并核 SHA；ORT 1.20.1 特征提取走 CPU 路径（`CUDA_VISIBLE_DEVICES=""` 并回读会话 `get_providers()`）；首个本任务训练验证 backward → step → 保存 → 重载。
- **独立进程组与人工核验**：训练/合成均通过受控启动器建独立进程组并落启动收据（PID/PGID/命令行/cwd/配置），处理总截止与 SIGINT/SIGTERM/SIGHUP；核 `torchrun` 是否另开子会话（必要时用同组单 rank 入口）。停止前重核归属，绝不按进程名或未经核实的 `$!` 批量杀进程：
  ```bash
  set -e -o pipefail
  ps -p "$TASK_PID" -o pid=,ppid=,pgid=,sid=,lstart=,args=
  readlink -f "/proc/$TASK_PID/cwd"
  ps -eo pid=,ppid=,pgid=,sid=,args= | awk -v task_pgid="$TASK_PGID" -v col=3 '$col == task_pgid'
  ```
  *(注：`awk` 列号用 `-v col=3` 传入，避免宿主机带参调用技能时替换正文 `$3` 位置参数。)*
- **底座与入口**：`Fun-CosyVoice3-0.5B-2512`（英文素材走 `CosyVoice-BlankEN`）；单卡 `cosyvoice/bin/train.py --model llm --use_amp`；与生产 TTS 共卡，训练中监控延迟/错误率，超阈值只暂停本次训练。
- **产物坑 3**：`exp/<人名>/llm/epoch_N_whole.pt` 含 `epoch`/`step` 元数据键，直接当 `llm.pt` 会 strict load 失败，必须剥离另存。

## 5.5 模型组装（仅首建/恢复）

```bash
cd /root/autodl-tmp/cosyvoice-train
PM=/root/autodl-tmp/laohan/weights/cosyvoice3/Fun-CosyVoice3-0.5B-2512
VOICE_CAND=/root/autodl-tmp/cosyvoice-train/model-<人名>-v1
test ! -e "$VOICE_CAND" || exit 1
for VOICE_DEP in CosyVoice-BlankEN campplus.onnx cosyvoice3.yaml flow.pt hift.pt speech_tokenizer_v3.onnx speech_tokenizer_v3.batch.onnx; do
  test -e "$PM/$VOICE_DEP" || exit 2
done
mkdir "$VOICE_CAND" || exit 2
for VOICE_DEP in CosyVoice-BlankEN campplus.onnx cosyvoice3.yaml flow.pt hift.pt speech_tokenizer_v3.onnx speech_tokenizer_v3.batch.onnx; do
  ln -s "$PM/$VOICE_DEP" "$VOICE_CAND/$VOICE_DEP" || exit 2
done
# 剥离 epoch/step 元数据键后存 llm.pt（仅适用于 epoch_N_whole.pt；官方平均产物先核格式）
/root/autodl-tmp/cosyvoice-train/venv/bin/python -c "import torch; sd=torch.load('exp/<人名>/llm/epoch_N_whole.pt',map_location='cpu',weights_only=True); sd.pop('epoch',None); sd.pop('step',None); torch.save(sd,'model-<人名>-v1/llm.pt')"
```

合成脚本必须先核对，不能假设存在通用 `synth.py`（历史 `synth_deborah.py` 首 chunk 后 `break` 会截断，不可照抄；完整拼接见 `synthesis-and-assets.md`）。

## 训练执行判例（kb78769 首跑实测）

- **retention wrapper 必须在链上**：`single_worker.py train_with_retention.py train.py`（`retained_names` 按验证集损失去重保留 latest + best2 最多三份；已选/回滚版先独立归档保护）。
- **耗时实测**：kb78769 含特征/准备共 334.84 秒（Epoch0→13 约 284.44 秒），旧“约 70 分钟”估测作废；耗时按当期启动收据统计。
- **远端非交互 shell 无 `python3`**：统一走受控启动器 `launch_voice.py`（绑定进程组、超时 SIGKILL 整组）。
- **`campplus` 相似度仅作 A/B 辅助**：不替代自然度、错漏字与听审验收。
- **清理纪律**：`sample.pkl`/file cache 仅在任务终结且无消费者时逐项处理，不清全局缓存、不以清 cache 绕过 RAM 门。
