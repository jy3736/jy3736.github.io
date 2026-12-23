#!/usr/bin/env bash
# 把題庫每一題的題目合成語音 assets/voice/q/<題號>.mp3（臺灣女聲 zh-TW-HsiaoChenNeural）
# 需要 node、edge-tts（pip install edge-tts）與 ffmpeg；題目文字會送到微軟線上語音服務。
# 用法：在 ai-quiz-solo 資料夾執行  bash tools/make-question-voice.sh
#       只補缺的檔案：ONLY_MISSING=1 bash tools/make-question-voice.sh
# 同時產生 assets/voice/q/durations.json（每題語音長度）。
# 改了 data/questions.csv 的題目文字後，請重新執行，並把 assets/voice/q/ 複製到伺服器版 public/solo/assets/voice/q/。
set -euo pipefail
cd "$(dirname "$0")/.."
export VOICE="${VOICE:-zh-TW-HsiaoChenNeural}"
export RATE="${RATE:-+0%}"
export OUT="assets/voice/q"
export TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"
one() {
  local id="$1" text="$2"
  [ -n "${ONLY_MISSING:-}" ] && [ -s "$OUT/$id.mp3" ] && return 0
  for try in 1 2 3; do
    if edge-tts --voice "$VOICE" --rate="$RATE" --text "$text" --write-media "$TMP/$id.mp3" 2>/dev/null; then break; fi
    sleep 2
  done
  # 單聲道 48 kbps，去掉開頭靜音
  ffmpeg -loglevel error -y -i "$TMP/$id.mp3" -af "silenceremove=start_periods=1:start_threshold=-45dB" -ac 1 -b:a 48k "$OUT/$id.mp3"
  echo "第 $id 題：$text"
}
export -f one
node --input-type=module -e "
  import { readFileSync } from 'node:fs';
  import { toQuestions } from './tools/build-questions.mjs';
  for (const q of toQuestions(readFileSync('data/questions.csv', 'utf8'))) console.log(q.id + '\t' + q.text.replace(/\s+/g, ' '));
" | while IFS=$'\t' read -r id text; do printf '%s\0%s\0' "$id" "$text"; done \
  | xargs -0 -n 2 -P "${JOBS:-6}" bash -c 'one "$0" "$1"'
# 每段語音的長度（毫秒），伺服器版「聽完再搶」用來決定何時開放搶答
{
  printf '{'
  sep=''
  for f in $(ls "$OUT"/*.mp3 | sort -t/ -k4 -n); do
    id=$(basename "$f" .mp3)
    ms=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f" | awk '{printf "%d", $1 * 1000 + 0.5}')
    printf '%s"%s":%s' "$sep" "$id" "$ms"; sep=','
  done
  printf '}\n'
} > "$OUT/durations.json"
echo "完成：$(ls "$OUT"/*.mp3 | wc -l | tr -d ' ') 個檔案在 $OUT/"
