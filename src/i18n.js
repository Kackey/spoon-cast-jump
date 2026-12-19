(function (root) {
  const dict = {
    ja: {
      songs: '曲リスト', queue: 'プレイリスト', noSongs: 'このCASTの曲はまだ登録されていません。',
      noAudio: 'プレイヤーの再生ボタンを一度押すと、曲へジャンプできるようになります。',
      blocked: 'ブラウザが自動再生を止めました。プレイヤーの再生ボタンを押してください。',
      jump: 'この曲へ', add: 'プレイリストに追加', remove: '削除', edit: '編集', done: '完了',
      addSong: '曲を追加', title: '曲名', artist: 'アーティスト', start: '開始', end: '終了',
      now: '今', save: '保存', cancel: 'やめる', playQueue: '再生する', clear: '空にする',
      fromSource: '購読データ', own: '自分のデータ', copyLink: '頭出しリンクをコピー', copied: 'コピーしました',
      settings: '設定', collapse: '閉じる', open: '曲', badTime: '時刻は 1:02:03 / 62:03 / 3723 の形で',
      needTitle: '曲名を入れてください', editCopy: '購読データを自分用にコピーして編集します',
      upNextEmpty: '曲リストの「＋」で、聞きたい曲をここに並べられます。',
      repeatOff: 'ループなし（クリックで切り替え）', repeatAll: 'プレイリスト全体をループ（クリックで切り替え）', repeatOne: '1曲だけループ（クリックで切り替え）',
      prev: '前の曲（再生中なら曲の頭へ）', play: '再生', pause: '一時停止', next: '次の曲', nowPlaying: 'Now playing',
      up: '上へ', down: '下へ', drag: 'ドラッグで並べ替え（↑↓キーでも動かせます）', playlists: '保存したプレイリスト', savePl: '名前を付けて保存', overwritePl: '上書き保存',
      saveAsPl: '別名で保存', plName: 'プレイリストの名前', plSaved: 'プレイリストを保存しました', plLoaded: 'プレイリストを読み込みました',
      plPlay: '再生', plEdit: '読み込んで編集', plDeleteQ: '削除する？', plDeleted: '削除しました',
      unsaved: '未保存の変更あり', songsUnit: '曲', from: '読み込み元', needName: '名前を入れてください',
      plHead: '保存したプレイリスト', plRename: '名前を変更', plNone: 'まだありません。パネルのプレイリストで「名前を付けて保存」すると、ここに出ます。',
      plConfirm: 'このプレイリストを削除しますか？',
      // first-run help
      tipHead: 'はじめての方へ', tip1: 'まずプレイヤーの ▶ 再生ボタンを一度押す',
      tip2: '曲の時刻をクリック → その曲の頭から再生', tip3: '＋ で聞きたい曲をプレイリストに並べて連続再生',
      tipOk: 'わかった', tipMore: 'くわしいガイド', help: '使い方',
      trySample: 'サンプルのセトリで試してみる', sampleAdded: 'サンプルを購読しました。お試しのCASTを開きます…',
      sampleFail: 'サンプルを読み込めませんでした', addMine: '自分で曲を登録する',
      noSongsHow: '再生しながら ✎ →「＋ 曲を追加」→「今」で、曲の始まりを登録できます。',
      guideLink: 'はじめかたガイドを開く',
      wTitle: 'ようこそ Spoon Cast Jump へ', wLead: 'SpoonのLIVEアーカイブ（CAST）で、聞きたい曲だけを狙って再生できます。3ステップではじめましょう。',
      w1h: '曲データを用意する', w1p: 'まずはサンプル（25さんのLIVE 2回分）を購読してみましょう。ボタン1つで終わります。いまは試験公開中で、曲リストがあるのはこの2回分だけです。',
      w1b: 'サンプルのセトリを購読する', w1done: '購読しました（CAST {n}件）',
      w2h: 'CASTを開いて ▶ を一度押す', w2p: 'ブラウザの決まりで、最初の1回だけはSpoonのプレイヤーの再生ボタンを押す必要があります。',
      w2b: 'お試しのCASTを開く',
      w3h: '右下の「♪ 曲リスト」から選ぶ', w3p: '時刻をクリックするとその曲の頭へジャンプ。＋ でプレイリストに並べれば、別のCASTの曲も続けて流れます。',
      wTipsH: '知っておくと便利', wTip1: '曲が登録されていないCASTでは、✎ → 「＋ 曲を追加」で自分で登録できます（再生中に「今」を押すと時刻が入ります）。',
      wTip2: '🔗 で「その曲の頭から始まるリンク」をコピーできます。拡張を入れた友だちに送ると、同じ場所から聞けます。',
      wTip3: '設定はツールバーの拡張アイコン、またはパネルの ⚙ から。表示言語もそこで切り替えられます。',
      wTip4: 'ほかの人が公開しているセトリは、設定ページの「購読するセトリデータ（URL）」にURLを貼って「追加」すると読み込めます。新しいLIVEが増えたら「再読み込み」で最新に。',
      wNote: 'Spoon非公式の拡張です。音声のダウンロードはせず、データはすべてこのブラウザの中だけに保存します。',
      // options page
      optTitle: 'Spoon Cast Jump の設定', srcHead: '購読するセトリデータ（URL）',
      srcHelp: 'GitHubなどに置いたJSONのURL（raw）を登録すると、そのCASTの曲リストが自動で出ます。',
      srcAdd: '追加', srcRefresh: '再読み込み', srcRemove: '削除', srcCasts: 'CAST',
      ioHead: '自分のデータ', ioImport: 'JSONを読み込む', ioExport: 'JSONを書き出す', ioClear: '自分のデータを全部消す',
      ioConfirm: '自分で登録したデータをすべて消します。よろしいですか？',
      ioImported: '件のCASTを読み込みました', langHead: '表示言語', langAuto: '自動',
      errFetch: '読み込めませんでした', ownCount: '登録済みCAST'
    },
    en: {
      songs: 'Songs', queue: 'Playlist', noSongs: 'No songs registered for this CAST yet.',
      noAudio: 'Press the player\u2019s play button once, then you can jump to songs.',
      blocked: 'The browser blocked autoplay. Press the player\u2019s play button.',
      jump: 'Play', add: 'Add to playlist', remove: 'Delete', edit: 'Edit', done: 'Done',
      addSong: 'Add song', title: 'Title', artist: 'Artist', start: 'Start', end: 'End',
      now: 'Now', save: 'Save', cancel: 'Cancel', playQueue: 'Play', clear: 'Clear',
      fromSource: 'Subscribed', own: 'Mine', copyLink: 'Copy jump link', copied: 'Copied',
      settings: 'Settings', collapse: 'Close', open: 'Songs', badTime: 'Use 1:02:03, 62:03 or 3723',
      needTitle: 'Enter a title', editCopy: 'Copies the subscribed list to your own data for editing',
      upNextEmpty: 'Use “+” in the song list to line up songs here.',
      repeatOff: 'Repeat: off (click to change)', repeatAll: 'Repeat: playlist (click to change)', repeatOne: 'Repeat: one song (click to change)',
      prev: 'Previous (or restart the song)', play: 'Play', pause: 'Pause', next: 'Next', nowPlaying: 'Now playing',
      up: 'Move up', down: 'Move down', drag: 'Drag to reorder (or use ↑/↓ keys)', playlists: 'Saved playlists', savePl: 'Save as…', overwritePl: 'Save',
      saveAsPl: 'Save as new', plName: 'Playlist name', plSaved: 'Playlist saved', plLoaded: 'Playlist loaded',
      plPlay: 'Play', plEdit: 'Open to edit', plDeleteQ: 'Delete?', plDeleted: 'Deleted',
      unsaved: 'unsaved changes', songsUnit: ' songs', from: 'Loaded from', needName: 'Enter a name',
      plHead: 'Saved playlists', plRename: 'Rename', plNone: 'None yet. Use “Save as…” on the playlist in the panel.',
      plConfirm: 'Delete this playlist?',
      tipHead: 'Quick start', tip1: 'First, press the player\u2019s ▶ play button once',
      tip2: 'Click a song\u2019s time to start from that song', tip3: 'Line songs up with + and play them in a row',
      tipOk: 'Got it', tipMore: 'Full guide', help: 'How to use',
      trySample: 'Try it with sample setlists', sampleAdded: 'Sample added. Opening a sample CAST…',
      sampleFail: 'Could not load the sample', addMine: 'Register songs yourself',
      noSongsHow: 'While listening, use ✎ → “+ Add song” → “Now” to mark where a song starts.',
      guideLink: 'Open the getting-started guide',
      wTitle: 'Welcome to Spoon Cast Jump', wLead: 'Play just the songs you want from Spoon CAST (LIVE archive) recordings. Three steps to get going.',
      w1h: 'Get some song data', w1p: 'Start with the sample (two of 25-san\u2019s LIVEs). One click and you\u2019re done. During the trial, these two are the only LIVEs with song lists.',
      w1b: 'Subscribe to the sample setlists', w1done: 'Subscribed ({n} CASTs)',
      w2h: 'Open a CAST and press ▶ once', w2p: 'Browsers require the page\u2019s own play button the very first time.',
      w2b: 'Open the sample CAST',
      w3h: 'Pick from “♪ Songs” at the bottom right', w3p: 'Click a time to jump to that song. Line songs up with + and they play in a row, even across CASTs.',
      wTipsH: 'Good to know', wTip1: 'For a CAST with no songs yet, use ✎ → “+ Add song” (press “Now” while listening to fill in the time).',
      wTip2: '🔗 copies a link that starts at that song. Friends with the extension start right there.',
      wTip3: 'Settings live behind the toolbar icon or ⚙ in the panel, including the display language.',
      wTip4: 'To load setlists others publish, paste the URL into “Subscribed setlist data (URLs)” on the settings page and click “Add”. Press “Reload” when new LIVEs are added.',
      wNote: 'Unofficial extension. It never downloads audio and keeps all data inside this browser.',
      optTitle: 'Spoon Cast Jump settings', srcHead: 'Subscribed setlist data (URLs)',
      srcHelp: 'Add the raw URL of a JSON file (e.g. on GitHub) and its CASTs show their song lists automatically.',
      srcAdd: 'Add', srcRefresh: 'Reload', srcRemove: 'Remove', srcCasts: 'CASTs',
      ioHead: 'My data', ioImport: 'Import JSON', ioExport: 'Export JSON', ioClear: 'Delete all my data',
      ioConfirm: 'Delete all setlists you registered yourself?',
      ioImported: 'CASTs imported', langHead: 'Language', langAuto: 'Auto',
      errFetch: 'Could not load', ownCount: 'CASTs registered'
    }
  };
  function pickLang(pref) {
    if (pref === 'ja' || pref === 'en') return pref;
    const nav = (typeof navigator !== 'undefined' && navigator.language) || 'en';
    return nav.toLowerCase().startsWith('ja') ? 'ja' : 'en';
  }
  function makeT(pref) {
    const lang = pickLang(pref);
    return (k) => (dict[lang] && dict[lang][k]) || dict.en[k] || k;
  }
  root.SCJ_I18N = { dict, pickLang, makeT };
})(typeof self !== 'undefined' ? self : this);
