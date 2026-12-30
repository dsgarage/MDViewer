# MDViewer

Markdown を読むための macOS アプリです。編集と通信はしません。

## 使い方

- ファイルかフォルダを、ウインドウへドラッグするか ⌘O で開く
- `/Applications` に入れて既定のアプリにすると、`.md` をダブルクリックで開ける
- ターミナルからは `open -a MDViewer <ファイルかフォルダ>`(`dist/MDViewer.app` は絶対パスで渡す)

|操作|キー|
|---|---|
|ページ内を検索(表は行を絞り込み)|⌘F、次へは Enter|
|戻る|⌘[|
|左の一覧を隠す|⌘B|
|拡大・縮小|⌘+ / ⌘-|
|表の並べ替え|見出しを押す|

- 左の一覧は、開いたフォルダから 3 階層、2,000 件まで
- ファイルが書き換わると自動で読み直す
- 本文の HTML は動かさず文字として出す。Web 上の画像は読み込まずリンクにする
- `.md` 以外のファイルへのリンクは、開かずに Finder で示す

## 作り方と確認

- `zsh scripts/build.sh` → `dist/MDViewer.app`
- `node Tests/test.js [フォルダ…]` で書式の確認。フォルダを渡すと実物の `.md` も全部変換する
- `MDVIEWER_SNAPSHOT=out.png dist/MDViewer.app/Contents/MacOS/MDViewer <ファイル>` で表示を画像に保存する

## ライセンス

MIT です。[LICENSE](LICENSE) を見てください。
