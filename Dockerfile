FROM emscripten/emsdk:3.1.56 AS qt-wasm

ARG QT_VERSION=6.8.3
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates cmake ninja-build python3-venv \
        libdbus-1-3 libegl1 libfontconfig1 libgl1 libxkbcommon0 \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv /opt/aqt \
    && /opt/aqt/bin/pip install --no-cache-dir aqtinstall==3.2.1 \
    && /opt/aqt/bin/aqt install-qt all_os wasm "${QT_VERSION}" wasm_singlethread \
        --autodesktop --outputdir /opt/Qt \
    && find "/opt/Qt/${QT_VERSION}" -type f \( -path '*/bin/*' -o -path '*/libexec/*' \) -exec chmod +x {} +

WORKDIR /src
COPY cpp/ cpp/
RUN QT_HOST_PATH="/opt/Qt/${QT_VERSION}/gcc_64" \
    "/opt/Qt/${QT_VERSION}/wasm_singlethread/bin/qt-cmake" \
        -S cpp -B /build -G Ninja -DCMAKE_BUILD_TYPE=Release \
        -DQT_HOST_PATH="/opt/Qt/${QT_VERSION}/gcc_64" \
    && cmake --build /build --parallel 2 \
    && cmake --install /build --prefix /artifacts

FROM scratch AS artifacts
COPY --from=qt-wasm /artifacts/ /
