# Self-hosted open-source speech-to-text: whisper.cpp (MIT licence), built from a pinned release.
# Portable CPU flags per architecture (not -march=native, which breaks GCC 12 on Apple Silicon):
#   arm64 → ARMv8.2-A + fp16 + dotprod (Apple M1+, AWS Graviton2+);  amd64 → AVX2 + FMA + F16C (2013+ CPUs).
FROM debian:bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends build-essential cmake git ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ARG WHISPER_REF=v1.9.6
RUN git clone --depth 1 --branch ${WHISPER_REF} https://github.com/ggml-org/whisper.cpp /src
WORKDIR /src
ARG TARGETARCH
RUN if [ "$(uname -m)" = "aarch64" ] || [ "$TARGETARCH" = "arm64" ]; then \
      ARCH_FLAGS="-DGGML_NATIVE=OFF -DGGML_CPU_ARM_ARCH=armv8.2-a+fp16+dotprod"; \
    else \
      ARCH_FLAGS="-DGGML_NATIVE=OFF -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON"; \
    fi \
    && cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
      -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=ON -DWHISPER_SDL2=OFF $ARCH_FLAGS \
    && cmake --build build -j"$(nproc)" --config Release --target whisper-server

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates libgomp1 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /src/build/bin/whisper-server /usr/local/bin/whisper-server
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
ENV WHISPER_MODEL=small-q5_1 \
    WHISPER_THREADS=4 \
    MODELS_DIR=/models \
    HINGLISH_MODEL_URL=https://huggingface.co/rohitag13/whisper-hindi2hinglish-swift-GGUF/resolve/c630ccae346b7d84a809c9f758b72b2825d14aae/ggml-hinglish-swift-q5_1.bin \
    APEX_MODEL_URL=https://huggingface.co/Marquestra/Whisper-Hindi2Hinglish-Apex-GGML/resolve/d1de3ff618856e5675c47d3158ca820506fb4d9e/ggml-apex-hinglish-q8_0.bin
EXPOSE 8080 8081 8082
ENTRYPOINT ["/entrypoint.sh"]
