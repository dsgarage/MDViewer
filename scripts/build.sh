#!/bin/zsh
# dist/MDViewer.app を作る。使い方: zsh scripts/build.sh
set -e; cd "${0:A:h}/.."; A=dist/MDViewer.app
[[ -e $A ]] && mv "$A" ~/.Trash/MDViewer_$(date +%H%M%S).app
mkdir -p $A/Contents/{MacOS,Resources}
swiftc -O -swift-version 5 -framework AppKit -framework WebKit Sources/main.swift -o $A/Contents/MacOS/MDViewer
cp Resources/Info.plist $A/Contents/; cp Resources/*.{html,js} $A/Contents/Resources/
codesign -s - --force $A; echo "$PWD/$A"
