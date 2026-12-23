#!/usr/bin/env bash
# 依 tools/voice-lines.tsv 產生多人 PK 的語音 public/assets/voice/<id>.mp3
# 需要 edge-tts（pip install edge-tts）與 ffmpeg；文字會送到微軟線上語音服務，請勿放個資。
# 用法：在 ai-quiz-server 資料夾執行  bash tools/make-voice.sh
set -euo pipefail
cd "$(dirname "$0")/.."
VOICE="${VOICE:-zh-TW-HsiaoChenNeural}"
RATE="${RATE:-+5%}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p public/assets/voice
while IFS=$'\t' read -r id text; do
  [ -z "$id" ] && continue
  edge-tts --voice "$VOICE" --rate="$RATE" --text "$text" --write-media "$TMP/$id.mp3" 2>/dev/null
  # 單聲道 48 kbps，並去掉開頭的靜音，讓倒數與音效對得上
  ffmpeg -loglevel error -y -i "$TMP/$id.mp3" -af "silenceremove=start_periods=1:start_threshold=-45dB" -ac 1 -b:a 48k "public/assets/voice/$id.mp3"
  echo "已產生 public/assets/voice/$id.mp3：$text"
done < tools/voice-lines.tsv
