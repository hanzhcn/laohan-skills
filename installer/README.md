# 微信视频号下载工具打包脚本

本目录只保留 Mac / Windows 安装包的构建脚本、配置文件与图标资源；**预编译二进制文件（约 63 MB）不提交进 Git**，请按需从以下渠道获取：

- **直接下载成品安装包（Mac DMG / Windows EXE）**：👉 [GitHub Releases](https://github.com/hanzhcn/laohan-skills/releases)
- **自行重新编译与打包**：按 [docs/weixin-video-packaging.md](../docs/weixin-video-packaging.md) 从上游 [`ltaoo/wx_channels_download`](https://github.com/ltaoo/wx_channels_download/releases) 拉取最新二进制放入对应目录后执行打包（`mac/wx_video_download`、`windows/wx_video_download.exe`、`windows/视频号下载_Setup.exe` 均已加入 `.gitignore`）。

> 提示：微信 4.2.x 灰度启用 LiteApp 后，本地代理抓包方案存在失效与风控风险；日常单条/批量下载优先使用 `laohan-xiazai` 内置的 `scripts/shipinhao-yuanbao.py`。
