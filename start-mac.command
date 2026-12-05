#!/bin/bash
# Double-click to open MindFerry on a Mac.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
# Speak the system language (Chinese if the Mac's first language is Chinese, otherwise English).
if { defaults read -g AppleLanguages 2>/dev/null | sed -n 2p; echo "$LANG"; } | grep -qi 'zh'; then ZH=1; else ZH=; fi
say() { if [ -n "$ZH" ]; then echo "$1"; else echo "$2"; fi; }
if ! command -v node >/dev/null 2>&1; then
  echo ""
  say "MindFerry 需要先安装 Node.js（免费）。正在打开 nodejs.org —— 下载 LTS 版本，安装后再双击这个文件。" \
      "MindFerry needs Node.js (free). Opening nodejs.org — install the LTS version, then double-click this file again."
  open "https://nodejs.org/"
  read -r -p "$(say '按回车关闭… ' 'Press Enter to close… ')" _
  exit 1
fi
say "正在打开 MindFerry……浏览器会自动打开。用的时候请不要关闭这个窗口。" "Opening MindFerry… your browser will open. Keep this window open while you use it."
node bin/mindferry.mjs
read -r -p "$(say '按回车关闭… ' 'Press Enter to close… ')" _
