# Spoon Cast Jump

[日本語](#日本語) | [English](#english)

> **🎧 使ってみたい方はこちら → [ダウンロードと入れ方ガイド](https://kackey.github.io/spoon-cast-jump/)**
> GitHubの操作は不要です。ZIPをダウンロードして、画面の案内どおりに進めるだけ（約2分）。
>
> 🧪 **試験公開中**：いま曲リスト（セトリデータ）を公開しているのは、25さんのLIVE 2回分（2026-11-25・2026-12-17）だけです。ほかのLIVEは自分で曲を登録すれば使えます。対応するLIVEは順次追加予定です。要望は [X（@JpopSpoonFan）](https://x.com/JpopSpoonFan) までどうぞ。
>
> **🎧 Just want to use it? → [Download & install guide](https://kackey.github.io/spoon-cast-jump/)** — no GitHub needed.
>
> 🧪 **Trial release**: published setlist data currently covers only two of 25-san's LIVEs (2026-11-25 and 2026-12-17). For other LIVEs, register songs yourself. More LIVEs are coming; send requests to [@JpopSpoonFan on X](https://x.com/JpopSpoonFan).

## 日本語

Spoon（スプーン）のCAST（LIVEアーカイブ）で、**聞きたい曲だけを狙って再生する**Chrome拡張です。

- CASTページの右下に、曲リスト（左）とプレイリスト（右）を並べたパネルを表示。時刻をクリックするとその曲の頭へジャンプ
- 曲の終わりの動き：曲リストから選んだ曲はそのまま流れ続け、プレイリストから再生した曲は次の曲へ進む（最後の曲の後は止まる）
- 「＋」で曲をプレイリストに並べて連続再生。複数のCASTをまたいでもよい。「≡」をドラッグして並べ替え（キーボードの↑↓でも可）、×で削除
- プレイリストの下の操作ボタン（⏮ 前の曲／▶・⏸ 再生・一時停止／⏭ 次の曲）。⏮は曲の途中なら曲の頭に、曲の頭なら前の曲へ
- ループ再生の切り替えボタン（🔁）：クリックで「ループなし → プレイリスト全体をループ → 1曲だけループ」の順に切り替わる
- 再生中の曲には、曲リストとプレイリストの両方に「Now playing」の目印が付く
- プレイリストに名前を付けて保存し、あとで読み込んで再生・編集できる（上書き保存・別名で保存）
- 再生しながら「今」ボタンで開始・終了時刻を登録・編集
- 頭出しリンク（`https://www.spooncast.net/jp/cast/<番号>#t=10:02`）をコピー。拡張を入れた人はそのリンクで曲の頭から再生される
- セトリデータの**購読**：GitHubなどに置いたJSONのURLを登録すると、そのCASTを開いたときに曲リストが自動で出る
- 日本語／英語の表示切り替え

特定の配信者専用ではなく、どのCASTでも使えます。

### インストール

**ふつうに使う方は [ダウンロードと入れ方ガイド](https://kackey.github.io/spoon-cast-jump/) へ。** ZIPをダウンロードして、図つきの手順どおりに進めればOKです。入れると「ようこそ」ページが開き、ボタン1つでサンプルのセトリを試せます。

開発する方は、このリポジトリをcloneして `chrome://extensions` →「デベロッパーモード」オン →「パッケージ化されていない拡張機能を読み込む」でリポジトリのフォルダを選びます。

### 使い方

1. CASTのページを開き、プレイヤーの再生ボタンを一度押す（ブラウザの決まりで、最初の再生はページ側の操作が必要）
2. 右下の「♪ 曲リスト」から曲の時刻をクリック
3. 曲が登録されていないCASTでは ✎ →「＋ 曲を追加」。再生しながら「今」を押すと現在の再生位置が入る
4. ツールバーの拡張アイコン（またはパネルの ⚙）で設定ページを開き、購読URLの追加、保存したプレイリストの名前変更・削除、JSONの読み込み・書き出し（保存したプレイリストも含む）、表示言語を設定

### セトリデータの形式

```json
{
  "schema": "spoon-cast-jump/1",
  "name": "データの名前",
  "casts": {
    "7059213": {
      "title": "CASTのタイトル（任意）",
      "songs": [
        { "title": "曲名", "artist": "アーティスト", "start": "3:12", "end": "7:45" }
      ]
    }
  }
}
```

- `casts` のキーはCASTのURL `/cast/<番号>` の番号
- `start` は必須、`end` は任意。`"1:02:03"`・`"62:03"`・秒数（`3723`）のどれでも書ける
- 購読URLはCORSで読めるもの（GitHubの raw URL や Gist の raw URL など）
- 自分で登録・編集したデータは購読データより優先される

### 購読データの例：25さんのLIVEセトリ（試験公開）

設定ページの購読URLに次を登録すると、25さんの2回分のCASTで曲リストが出ます。データは別リポジトリ [spoon-setlists](https://github.com/Kackey/spoon-setlists)（GitHub Pages）で管理しています。

```
https://kackey.github.io/spoon-setlists/25-san.json
```

- 2026-11-25 いい25の日 弾き語りLIVE（CAST 7059213）：開始・終了は実測
- 2026-12-17 昼 ヨルシカ縛り（CAST 7082989）：開始・終了は音声解析による推定で、数秒〜十数秒ずれることがある

### しくみと注意

- SpoonのCASTプレイヤーはDOMに置かれない `<audio>` 要素で再生しているため、ページ側スクリプト（`src/hook.js`）でその要素をつかまえ、`currentTime` を書き換えて頭出ししています
- Spoon非公式の拡張です。Spoonのサイトが変わると動かなくなることがあります
- 拡張は再生位置を動かすだけで、音声のダウンロードや保存はしません
- データはすべてブラウザ内（`chrome.storage.local`）に保存され、外部へ送信しません。通信は、設定した購読URLの読み込みのみです

### 開発

```sh
node --test test/*.test.js      # テスト
python3 scripts/build_zip.py     # 配布用ZIP（docs/spoon-cast-jump.zip）と docs/version.json を作る
```

- 配布サイトは `docs/`（GitHub Pages：Settings → Pages → Branch `main` / フォルダ `/docs`）
- バージョンを上げたら `manifest.json` の `version` を変えて `build_zip.py` を実行し、`docs/` ごとコミット
- Chromeウェブストアに公開したら、`docs/index.html` の `STORE_URL` にストアのURLを入れると、ボタンが「Chromeに追加」に変わり、ZIPの手順は隠れます

## English

A Chrome extension that lets you **play just the songs you want** from Spoon CAST (LIVE archive) recordings.

- A panel in the corner of any CAST page with the song list (left) and your playlist (right); click a time to jump to that song
- At the end of a song: a song picked from the song list keeps playing; a song played from the playlist moves on to the next one (and playback stops after the last)
- Line songs up in a playlist with “+” (across several CASTs if you like), drag “≡” to reorder (or use ↑/↓), × to remove
- Player controls under the playlist (⏮ previous / ▶ ⏸ play–pause / ⏭ next); ⏮ restarts the song if you are past its first few seconds
- A repeat button (🔁) that cycles: off → repeat the playlist → repeat one song
- A “Now playing” mark on the current song in both the song list and the playlist
- Save playlists by name and reopen them later to play or edit (save / save as new)
- Add or edit start/end times while listening with the "Now" buttons
- Copy jump links (`https://www.spooncast.net/jp/cast/<id>#t=10:02`); anyone with the extension starts at that song
- **Subscribe** to setlist JSON files hosted anywhere CORS allows (GitHub raw, Gist raw…)
- Japanese / English UI

### Install

**Go to the [download & install guide](https://kackey.github.io/spoon-cast-jump/)**: download the ZIP and follow the illustrated steps. A welcome page opens after install, with a one-click sample setlist to try.

Developers: clone this repository, open `chrome://extensions`, turn on Developer mode and "Load unpacked" the repository folder. `python3 scripts/build_zip.py` builds the ZIP and `docs/version.json` for the site in `docs/` (GitHub Pages).

### Use

1. Open a CAST page and press the player's play button once (browsers require the page's own play first)
2. Click a song's time in the "♪ Songs" panel
3. For a CAST with no songs yet, press ✎ → "+ Add song"; "Now" fills in the current position
4. Open the settings page from the toolbar icon (or ⚙) to add subscriptions, rename or delete saved playlists, import/export JSON (saved playlists included), and pick the language

See the Japanese section above for the data format: the `casts` keys are the numbers in `/cast/<id>`, `start` is required, `end` is optional, and times can be `"1:02:03"`, `"62:03"` or seconds. Your own data takes priority over subscriptions.

### Example subscription: 25-san's LIVE setlists (trial)

Add `https://kackey.github.io/spoon-setlists/25-san.json` (hosted in the separate [spoon-setlists](https://github.com/Kackey/spoon-setlists) repository on GitHub Pages) as a subscription to get song lists for two of 25-san's CASTs (7059213 with measured times, 7082989 with estimated times that may be off by a few seconds).

### How it works / notes

Spoon's player plays through an `<audio>` element that is never attached to the DOM. `src/hook.js` runs in the page, catches that element, and seeks by setting `currentTime`. This is an unofficial extension and may break when Spoon changes its site. It never downloads or stores audio, and keeps all data in `chrome.storage.local`; the only network requests it makes are to the subscription URLs you add.

## License

MIT

The repeat icons are from Google's Material Icons (Apache License 2.0).
