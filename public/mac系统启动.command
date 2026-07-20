#!/bin/bash
# start.command — macOS 一键启动中台业务全景预览
# Finder 里双击即可，会自动打开终端并启动浏览器

set -e
cd "$(dirname "$0")"
exec node serve.mjs
