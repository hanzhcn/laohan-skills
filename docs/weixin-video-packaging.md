# 微信视频号工具编译和安装包

## 下载方法路由

用户要求获取已授权的视频号内容时，先读 laohan-xiazai 的 `references/other-platforms.md` 视频号段，按现行方法核验。凭据、扫码、安装证书、修改代理及外发各守原授权。普通开发不读下载或打包手册。

## 两仓库架构

wx_channels_download 管源码和二进制，laohan-skills 管 Mac/Windows 安装包。编译、打包、跨平台文件结构、核对历史资产与正式发布前读本文，按所属项目合同执行。

## 前置条件：清除代理环境

若当前环境注入了 `SSL_CERT_FILE`、`http_proxy` 等代理/自签名 CA 变量，Go 编译和 curl 上传可能 TLS 失败。编译/上传命令前按需清除：

```bash
env -u SSL_CERT_FILE -u NODE_EXTRA_CA_CERTS -u CODEX_CA_CERTIFICATE \
    -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY \
    <实际命令>
```

## 二进制编译（Go 交叉编译）

源码目录：`/tmp/wx_channels_download/`（从 fork clone）

```bash
# Mac ARM64
CGO_ENABLED=0 GOOS=darwin GOARCH=arm64 go build -trimpath -ldflags="-s -w -X main.Mode=release" -o wx_video_download_darwin_arm64 .

# Mac AMD64
CGO_ENABLED=0 GOOS=darwin GOARCH=amd64 go build -trimpath -ldflags="-s -w -X main.Mode=release" -o wx_video_download_darwin_amd64 .

# Windows AMD64
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags="-s -w -X main.Mode=release" -o wx_video_download.exe .

# Windows ARM64
CGO_ENABLED=0 GOOS=windows GOARCH=arm64 go build -trimpath -ldflags="-s -w -X main.Mode=release" -o wx_video_download_arm64.exe .
```

- `CGO_ENABLED=0`：禁用 CGO，确保交叉编译成功
- `-trimpath`：去除编译路径信息（安全）
- `-ldflags="-s -w"`：去除调试符号，减小体积
- `-X main.Mode=release`：注入版本信息
- 编译前需要 `go mod tidy`（如果 go.mod 过时）

## ZIP 打包（wx 仓库 Release 用）

打包时必须用 `zip -j`（junk paths）确保 zip 内文件平铺，无子目录：

```bash
# 正确：flat 结构
cd /tmp/wx-staging/
cp /tmp/wx_channels_download/wx_video_download_darwin_arm64 wx_video_download
cp /tmp/wx_channels_download/SunnyRoot.cer .
cp /tmp/wx_channels_download/config.yaml .
zip -j /tmp/wx_video_download_mac.zip wx_video_download SunnyRoot.cer config.yaml

# 错误：有子目录（NSIS 恢复脚本会找不到文件）
zip -r /tmp/bad.zip win-staging/  # ← zip 内会有 win-staging/ 前缀
```

## DMG 打包（Mac 安装包，laohan-skills 用）

使用 `create-dmg`（`brew install create-dmg`）：

```bash
create-dmg \
  --volname "视频号下载" \
  --window-pos 200 120 \
  --window-size 600 400 \
  --icon-size 100 \
  --icon "视频号下载.app" 175 190 \
  --hide-extension "视频号下载.app" \
  --app-drop-link 425 190 \
  /tmp/weixin-video-download-mac.dmg \
  ~/Documents/laohan-skills/installer/mac/
```

DMG 内容：`视频号下载.app`（launcher）+ `安装.sh`（安装脚本）+ 证书和二进制

## NSIS 编译（Windows 安装包，laohan-skills 用）

使用 `makensis`（Windows 上安装 NSIS 后可用）：

```bash
cd ~/Documents/laohan-skills/installer/windows/
makensis installer.nsi
# 输出：视频号下载_Setup.exe
```

注意：Jeffrey 的 Mac 上没有 makensis，Windows NSIS 编译需要在 Windows 机器或 CI 上进行。

## GitHub Release 发布

两个仓库都需要发布，**注意不要混淆资产类型**：

1. **wx_channels_download**（源码+二进制）：只上传 4 个平台 zip + checksums，**不放 DMG/EXE**
2. **laohan-skills**（安装包）：只上传 mac.dmg + windows.exe，**不放裸二进制**

```bash
# 使用 curl API（gh CLI 有 TLS/workflow scope 问题；Token 从受控入口读取，勿硬编码）
# export GH_TOKEN="<from-controlled-secret-source>"

# 创建 release
curl -s -X POST -H "Authorization: token $GH_TOKEN" \
  -d '{"tag_name":"v1.1.0","name":"v1.1.0","body":"..."}' \
  "https://api.github.com/repos/hanzhcn/laohan-skills/releases"

# 上传资产（获取 release_id 后）
curl -s -X POST -H "Authorization: token $GH_TOKEN" \
  -H "Content-Type: application/octet-stream" \
  --data-binary @/path/to/file \
  "https://uploads.github.com/repos/hanzhcn/laohan-skills/releases/$RELEASE_ID/assets?name=filename"
```

## 当前版本状态

| 项目 | 版本 | 日期 |
|------|------|------|
| 上游源码 | **v261123（最新，2026-11-23 release）** | 2026-12-29 核 |
| 本机二进制 `~/.local/bin/wx_video_download` | 旧版（2026-10-27 更新，早于 v261123；旧版备份 `.bak-v260524`） | 2026-12-29 核 |
| fork（hanzhcn）release | 仍为旧版，未同步 v260907 | 2026-10-12 |
| laohan-skills 安装包 | v1.3.0（本地打包完成，**未端到端测试、未发布**——待测/产物位置/发布流程 → Git Tag `archive/governance-v1`） | 2026-07-18 |

**失效排障（2026-10-12 & 2026-12-29 判例）**：
- 微信客户端升级会使旧版二进制失效（播放页不出现下载按钮）。2026-12 微信 4.2.x 灰度启用 **LiteApp** 后，即使上游最新 `v261123` 在 4.2.1.57 仍有大量无按钮 issue（#639/#643/#648），`putyy/res-downloader` 4.0-beta.8 亦有触发微信登出并封禁扫码 1 周案例（#430）。
- 日常单条/批量下载视频号优先走 `laohan-xiazai/scripts/shipinhao-yuanbao.py`（元宝本人登录态 + TikHub V2 兜底），不依赖本地代理。仅确实要升级本地二进制时：`gh api repos/ltaoo/wx_channels_download/releases --jq '.[0].tag_name'` 查新版 → 下载+SHA256 校验 → 替换二进制。详见 laohan-xiazai skill `references/other-platforms.md` 视频号段。
