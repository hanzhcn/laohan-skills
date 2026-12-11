#!/bin/bash
# 单独录制 自研独立盲评段
#
# 使用方法：bash record_segment.sh
# 1. 全屏 Ghostty（Cmd+Enter）
# 2. 跑这个脚本
# 3. 手别碰，等着就行

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
OUTPUT_DIR="$SCRIPT_DIR/output"
mkdir -p "$OUTPUT_DIR"

SCREEN_INDEX="${1:-3}"
# Keep interrupted captures beside the output, in a directory unique to this run.
WORK_DIR="$(mktemp -d "$OUTPUT_DIR/.recording.XXXXXXXX")"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)_${WORK_DIR##*.}"
RAW_FILE="$WORK_DIR/source.mp4"
MP4_FILE="$OUTPUT_DIR/calibration_segment_${TIMESTAMP}.mp4"
SESSION="calibration_${TIMESTAMP}"

echo "============================================"
echo "  独立盲评单独录制"
echo "============================================"
echo ""
read -p "全屏后按回车开始..."

tmux kill-session -t "$SESSION" 2>/dev/null || true

# 启动录屏
echo "启动录屏..."
ffmpeg -y -f avfoundation -framerate 30 -capture_cursor 0 -i "$SCREEN_INDEX" \
  -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p \
  "$RAW_FILE" >/dev/null 2>&1 &
FFMPEG_PID=$!
# The foreground shell owns the recorder and can wait for its MP4 trailer.
stop_recording() {
  [ -n "${FFMPEG_PID:-}" ] || return 0
  local recorder="$FFMPEG_PID" status=0
  FFMPEG_PID=
  if ! kill -TERM "$recorder" 2>/dev/null; then
    wait "$recorder" 2>/dev/null || true
    echo "录屏进程提前结束" >&2
    return 1
  fi
  wait "$recorder" 2>/dev/null || status=$?
  # FFmpeg returns 255 when it handles TERM; shells can also report 128+TERM.
  case "$status" in 0|143|255) return 0 ;; *) return "$status" ;; esac
}
capture_exit() {
  local status=$?
  if [ -n "${SENDER_PID:-}" ]; then
    kill "$SENDER_PID" 2>/dev/null || true
    wait "$SENDER_PID" 2>/dev/null || true
  fi
  stop_recording || true
  if [ "$status" -ne 0 ]; then
    printf '录制流程未完成，保留本次录制目录：%s；原片路径：%s\n' "$WORK_DIR" "$RAW_FILE" >&2
  fi
  return "$status"
}
trap capture_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
sleep 3

if ! kill -0 $FFMPEG_PID 2>/dev/null; then
  echo "❌ 录屏启动失败"
  exit 1
fi
echo "✅ 录屏已启动"

# 启动 claude
tmux new-session -d -s "$SESSION" -x 200 -y 50 -c "$WORK_DIR" claude

# 后台发送器
(
  trap 'tmux kill-session -t "$SESSION" 2>/dev/null || true' EXIT
  sleep 20
  tmux send-keys -t "$SESSION" "演示 laohan-jiaozhun 的七维盲评与预测冻结步骤，用合成示例，不外发或登记真实稿件" Enter

  # 等 claude 完成（最多3分钟）
  waited=0
  settled=0
  while [ $waited -lt 180 ]; do
    claude_pid=$(tmux list-panes -t "$SESSION" -F '#{pane_pid}' 2>/dev/null | head -1)
    if [ -n "$claude_pid" ]; then
      child_pid=$(pgrep -P "$claude_pid" -x claude 2>/dev/null || echo "$claude_pid")
      cpu=$(ps -p "$child_pid" -o %cpu= 2>/dev/null | tr -d ' ' || echo "0")
      cpu_int=${cpu%%.*}
      if [ -z "$cpu_int" ] || [ "$cpu_int" -lt 2 ] 2>/dev/null; then
        settled=$((settled + 1))
        if [ $settled -ge 6 ]; then
          echo "  ✓ 评分完成"
          break
        fi
      else
        settled=0
      fi
    fi
    sleep 5
    waited=$((waited + 5))
  done

  # 结尾多留几秒
  sleep 5

  # 退出
  tmux send-keys -t "$SESSION" "/exit" Enter
  sleep 3


) &

SENDER_PID=$!

echo ""
echo ">>> Claude Code 启动中，自动发「演示 laohan-jiaozhun 的七维盲评与预测冻结步骤，用合成示例，不外发或登记真实稿件」..."
echo ""

tmux attach -t "$SESSION" || true

wait "$SENDER_PID"
SENDER_PID=
stop_recording
if [ ! -s "$RAW_FILE" ]; then
  echo "录屏没有可读取的原片" >&2
  exit 1
fi
PARTIAL="$WORK_DIR/converted.mp4"
ffmpeg -nostdin -v error -xerror -i "$RAW_FILE" \
  -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p \
  -vf "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black" \
  -r 30 -movflags faststart "$PARTIAL"
# Require video frames and verify the entire selected stream can be decoded.
FRAMES=$(ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0 "$PARTIAL")
if ! [[ "$FRAMES" =~ ^[1-9][0-9]*$ ]]; then
  echo "转换结果没有可验证的视频帧" >&2
  exit 1
fi
ffmpeg -nostdin -v error -xerror -i "$PARTIAL" -map 0:v:0 -f null -
# Both paths share the output filesystem; a collision fails without replacing an older file.
ln "$PARTIAL" "$MP4_FILE"
rm -rf "$WORK_DIR"
echo "最终文件: $MP4_FILE"
