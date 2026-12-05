#!/bin/bash
# Double-click to open MindFerry on a Mac.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "MindFerry 需要先安装 Node.js（免费）。正在打开 nodejs.org —— 下载 LTS 版本，安装后再双击这个文件。"
  echo "MindFerry needs Node.js (free). Opening nodejs.org — install the LTS version, then double-click this file again."
  open "https://nodejs.org/"
  read -r -p "按回车关闭 / Press Enter to close… " _
  exit 1
fi
echo "正在打开 MindFerry……浏览器会自动打开。请不要关闭这个窗口。"
echo "Opening MindFerry… your browser will open. Keep this window open."
node bin/mindferry.mjs
read -r -p "按回车关闭 / Press Enter to close… " _
