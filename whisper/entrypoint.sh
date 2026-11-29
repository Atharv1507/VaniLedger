#!/bin/sh
# Three open-source speech models, downloaded once into a Docker volume, served by whisper.cpp:
#   :8080  Quick Hinglish  — Oriserve Whisper-Hindi2Hinglish-Swift (Apache-2.0), 60 MB, ~1.5 s per
#                            note. Ready within seconds of first start; the fallback for Hindi/English.
#   :8082  Accurate Hinglish — Oriserve Whisper-Hindi2Hinglish-Apex (Apache-2.0, a large-v3-turbo
#                            fine-tune), 834 MB q8_0. Used for Hindi/English as soon as it is ready.
#   :8081  Multilingual    — OpenAI Whisper small (MIT), 190 MB. Marathi, Gujarati, Tamil, Kannada.
# The VaniLedger app does not wait for this container; it shows "speech engine loading" meanwhile.
set -e
mkdir -p "$MODELS_DIR"
APEX_THREADS="${APEX_THREADS:-$(nproc)}"

fetch() { # fetch <file> <url> [fallback-url]
  [ -s "$1" ] && return 0
  echo "[whisper] Downloading $(basename "$1") (first start only)..."
  for url in "$2" "$3"; do
    [ -z "$url" ] && continue
    for try in 1 2 3; do
      if curl -fL --retry 3 --retry-delay 5 -sS -o "$1.part" "$url"; then mv "$1.part" "$1"; return 0; fi
      echo "[whisper] Download failed ($url), retry $try..."; sleep 10
    done
  done
  return 1
}

HINGLISH="$MODELS_DIR/ggml-hinglish-swift-q5_1.bin"
APEX="$MODELS_DIR/ggml-apex-hinglish-q8_0.bin"
MULTI="$MODELS_DIR/ggml-$WHISPER_MODEL.bin"
OFFICIAL="https://huggingface.co/ggerganov/whisper.cpp/resolve/main"

# Quick Hinglish model first, so voice notes work within seconds of the first start.
# If its community-hosted file is ever unavailable, fall back to the official multilingual model.
if ! fetch "$HINGLISH" "$HINGLISH_MODEL_URL"; then
  echo "[whisper] Hinglish model unavailable; using the multilingual model on both ports."
  fetch "$MULTI" "$OFFICIAL/ggml-$WHISPER_MODEL.bin"
  HINGLISH="$MULTI"
fi
whisper-server -m "$HINGLISH" --host 0.0.0.0 --port 8080 -t "$WHISPER_THREADS" -l en &
HPID=$!
echo "[whisper] Quick Hinglish model ready on :8080"

# Accurate Hinglish model and the multilingual model download side by side in the background.
( fetch "$APEX" "$APEX_MODEL_URL" \
  && echo "[whisper] Accurate Hinglish model (Apex) loading on :8082" \
  && exec whisper-server -m "$APEX" --host 0.0.0.0 --port 8082 -t "$APEX_THREADS" -l en ) &
( fetch "$MULTI" "$OFFICIAL/ggml-$WHISPER_MODEL.bin" \
  && exec whisper-server -m "$MULTI" --host 0.0.0.0 --port 8081 -t "$WHISPER_THREADS" -l hi ) &

wait "$HPID"
