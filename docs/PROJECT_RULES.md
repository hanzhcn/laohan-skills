# laohan-skills 项目合同

开工遵守 `~/.agents/AGENTS.md` 全局红线，本文件只记录本公开仓库的真实边界与验证命令。

## 仓库定位与公私分离红线

- 本仓（`hanzhcn/laohan-skills`，MIT 开源）**只放通用、脱敏、可独立单装的实战技能**。
- **严禁入库私有内容**：绝不提交个人照片/base64/EXIF、真实飞书 AppId/群 ID、私有 OSS bucket/算力机名/服务器绝对路径、或离开单一业务仓就无法运行的私有流程胶水。单项目专属 SOP 留在对应项目仓（如 `laohanaivideo`、`laohan-laowai`）内维护。
- **品牌名**：对外品牌统一为 `老韩AI`，不再使用历史旧名。
- **反膨胀与单装原则**：每个 skill 必须可以经 `npx skills add hanzhcn/laohan-skills --skill <name>` 独立安装使用，不得出现跨 skill 的硬编码相对 `import` 或未说明的死链；正文避免 `$数字` 写法（防止宿主带参调用触发位置参数替换）。

## 集成与发布边界

- 本仓 canonical 分支为 `main`，`integration=direct`（见 `.governance/project.json`）。
- 修改代码或规则后，先跑一键自验全绿，精确暂存、提交并同步已授权的 GitHub 远端；修改 `laohan-xiazai`、打包安装器或发布 GitHub Release 须另行确认。
- 本地软链运行面（`~/.agents/skills/`、`~/.claude/skills/`、`~/.codex/skills/`）在增删 skill 后必须同步清理死软链。

## 一键自验命令

```bash
node --test laohan-weigui/tests/test-scan.mjs \
            laohan-douyinsousuo/tests/test-search-evidence.mjs \
            laohan-sucai/tests/sucai-local.test.mjs
python3 -m unittest discover -s laohan-pingfen/tests -v
python3 -m unittest discover -s laohan-xiazai/tests -v
```
