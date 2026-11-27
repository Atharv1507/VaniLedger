#!/bin/sh
# Two open-source speech models, downloaded once into a Docker volume, served by whisper.cpp:
#   :8080  Hinglish  — Oriserve Whisper-Hindi2Hinglish-Swift (Apache-2.0), 60 MB. Writes natural
#                      Roman Hinglish ("Suresh ko paanch bori putti kal bhejo"), ~1.5 s per note.
#   :8081  Multilingual — OpenAI Whisper small (MIT), 190 MB. Used for Marathi, Gujarati, Tamil, Kannada.
# The VaniLedger app does not wait for this container; it shows "speech engine loading" meanwhile.
set -e
mkdir -p "$MODELS_DIR"

fetch() { # fetch <file> <url> [fallback-url]
  [ -s "$1" ] && return 0
  echo "[whisper] Downloading $(basename "$1") (first start only)..."
  for url in "$2" "$3"; do
    [ -z "$url" ] && continue
    for try in 1 2 3; do
      if curl -fL --retry 3 --retry-delay 5 --progress-bar -o "$1.part" "$url"; then mv "$1.part" "$1"; return 0; fi
      echo "[whisper] Download failed ($url), retry $try..."; sleep 10
    done
  done
  return 1
}

HINGLISH="$MODELS_DIR/ggml-hinglish-swift-q5_1.bin"
MULTI="$MODELS_DIR/ggml-$WHISPER_MODEL.bin"
OFFICIAL="https://huggingface.co/ggerganov/whisper.cpp/resolve/main"

# Hinglish model first (small and fast, so voice notes work within seconds of first start).
# If its community-hosted file is ever unavailable, fall back to the official multilingual model.
if ! fetch "$HINGLISH" "$HINGLISH_MODEL_URL"; then
  echo "[whisper] Hinglish model unavailable; using the multilingual model on both ports."
  fetch "$MULTI" "$OFFICIAL/ggml-$WHISPER_MODEL.bin"
  HINGLISH="$MULTI"
fi
whisper-server -m "$HINGLISH" --host 0.0.0.0 --port 8080 -t "$WHISPER_THREADS" -l en &
HPID=$!

# Multilingual model second, in the background of the first.
( fetch "$MULTI" "$OFFICIAL/ggml-$WHISPER_MODEL.bin" \
  && exec whisper-server -m "$MULTI" --host 0.0.0.0 --port 8081 -t "$WHISPER_THREADS" -l hi ) &

wait "$HPID"
