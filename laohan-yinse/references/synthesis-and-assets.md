# 模型验收、资产登记与整稿合成契约

> 从 `laohan-yinse/SKILL.md` 拆出（保持验收、三端去向与整稿合成判例完整无损）。

## 验收与委派细则

- **验收 = A/B 对照 + 盲听**：原版（零样本）与微调版在相同参考、文本、固定采样参数与随机种子下对照，匿名化试听文件名并随机排序、另存揭盲映射，核查错漏字、重复、自然度与相似度，由 Jeffrey 盲听终审拍板。**F0 仅作辅助分布指标，不设窄区间硬门槛**。连续稳定性检查须为独立生成样本（不可反复播同一 WAV）。
- **验收角色与委派**：默认由 Jeffrey 听审。仅当用户明确委派具名阶段时，受托方才可在原范围内裁决，并记录原指令、输入 SHA、阶段、实际审音方式、结论与限制（不得写成 Jeffrey 亲听）。持续委派仅覆盖明确约定的系列/阶段，不自动扩展到成片接受或发布。受托方必须实际有声检查或使用已校准的声学审音能力，不能用 ASR/相似度/RMS/文字赞成代替；无证据时保持 `PENDING`。

## 完成证据（训练环节）

1. 特征/parquet 实际成功、ID/数量核对通过（不只看 `PIPELINE_DONE` 日志）；
2. 已选微调权重在完整候选 `model_dir` 真实加载、试合成，并拷回本地 `assets/voice-models/<博主>/` 核 SHA（负责人明确决定不备份时，在登记写明决定与日期，且保留原始录音与文稿在本机）；
3. 同条件 A/B、盲听及稳定性检查通过并登记。任一不满足 = 模型未完成，不交整稿配音/口型。

## 6. 模型回迁、登记与三端去向

- **项目登记 `voice-asset.json`**：记录博主身份、默认模型 ID/版本、建模来源、模型路径/格式/SHA、底模与配置、参考池、原验收依据、运行与备份位置、保护清单。已选版与回滚版分开标明，不把每期新 WAV 当新模型登记。
- **6.2 模型去向登记**（三条路径可并存，须使用同一对已校对参考音频与逐字文本；换默认模型时同批更新）：
  1. **个人创作线**：经项目受控启动器合成（下文第 7 步）。
  2. **常驻声音服务**：更新 `voices.json`（`key / name / model / ref / 参考文本`）并重启该服务生效。
  3. **产品侧（laohanagent 网页版专属音色）**：节点登记 `DH_CV3_VOICE_REGISTRY`（`key / name / model / ref / text / version`）。不能直接登记训练目录底模链接；须组装含实际加载文件的只读版本目录和参考 WAV，用产品 loader 计算清单 SHA-256 `version`，核桥 `/health` 与合成回执 `key/version`，后台按同对 `key/version` 绑定并仅授权指定账号实测（无权账号拒访问），验证通过前不登记为网页可用。
- **6.5 参考池与风格选择**：已有一对逐字校准参考直接复用，不为每集强建多风格池；确需多风格再从同博主净切段增建并验证。有新表现力要求时先标文案重音/停顿/情绪转折，不将未验证情绪标签直塞正文；表情/字幕/BGM 联看见 `laohan-laowai/references/performance-bgm.md`。参考 WAV 即使在 `data/`/`segments/` 内也受保护，清理前先归档更新绑定。

## 7. 整稿合成（交付给口型链的最终 WAV 契约）

- **受控启动器与容量门**：先读项目受控启动器 `--help`。已接共享容量门的入口（如 `launch_voice.py`）在 `--run` 时必须显式传本期正数峰值预算：`launch_voice.py synth --run --storage-required-bytes <字节> -- --binding <本期绝对路径> --out <全新WAV>`（不带 `--run` 做只读预检，保留 20GiB 安全余量；预算未知/不足即 STOP，绝不为凑容量删资产或重训）。
- **本期文本绑定**：从项目 STATUS/INDEX 定位本期定稿，记录源稿路径/SHA 及内容/事实/违规审阅状态，**仅导出纯口播正文**为任务专属 `spoken.txt` 并记 SHA（禁止把 Markdown 标题、中文对照表或制作说明送 TTS；历史稿件须经本期事实/人设核对，不自动照念）。远端显式读本次上传绝对路径并回读 SHA 核一致。
- **纯人声主轨**：最终 WAV 是字幕词锚与 same-voice 唯一干声主轨；BGM 在口型后另混，换音乐/duck 不触发重跑 TTS/ASR/口型。

```python
# 服务器 CosyVoice 仓内跑（PYTHONPATH=$PWD）；长文分 chunk 返回必须 torch.cat 拼接（只取首 chunk 会截断）
speech = torch.cat([c["tts_speech"] for c in cv.inference_zero_shot(全文案, prompt, REF_WAV, stream=False)], dim=-1)
torchaudio.save(out, speech, cv.sample_rate)
```

下载回 Mac 后统一核/转为 **24kHz 单声道 PCM16 WAV**（口型链硬要求）：
```bash
ffmpeg -y -i <整稿>.wav -ar 24000 -ac 1 -c:a pcm_s16le <整稿>-24k.wav
```

- `inference_zero_shot` 是当前 CosyVoice 的推理 API 名，已微调模型同样经它消费参考音频；禁止的是跳过微调拿基模冒充交付。
- **长稿分段**：>300 字/词按自然段分次合成再拼，任一非空段返回零块即失败。
- **响度门**：不预设达标，先跑 `ffmpeg -af loudnorm=print_format=summary -f null -` 实测再按合同决定归一。
- **听感门与完成证据**：整轨逐段核文案与听感并绑定 WAV SHA 后才进口型；一次词级 ASR 可同时供音文核对与字幕对齐（音轨/文本变化须重跑）。
- **GPU 共卡纪律**：合成前核显存 >10G；卡超 5 分钟或生产报错时按启动收据仅停本任务进程组，不动生产服务。

## 整稿合成执行判例（EP02 实战）

- **CosyVoice 长段偶发丢尾句**：55 词段实测丢末句，脚本非空检查不拦。**合成后必须跑词级 ASR 与原稿 diff 核缺句**（固定步骤不省略）。
- **同输入重跑无效**：同 seed 确定性重放会复现同样丢句；修法 = **按句拆短段改输入**，而非原样重跑。
- **改 `spoken.txt` 的 SHA 三联动**：`spoken.txt` 变更 → `binding.spoken.sha256` + `weigui.spoken_sha256` + `binding.script_review_evidence.sha256` 三处必须同步更新，漏一处即 STOP。
- **上传后回读远端 SHA**：先预检（无 `--run`）再真跑，传输损坏当场拦截。
