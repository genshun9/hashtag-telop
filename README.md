# hashtag-telop

指定のハッシュタグを含むX（旧Twitter）の投稿を定期的に取得し、配信画面の上部にテロップとして流すローカルサーバーです。OBSのブラウザソース用に利用できます。

[English](README.en.md)

## 準備

- Node.js 22.18以上

```
git clone https://github.com/genshun9/hashtag-telop.git
cd hashtag-telop
npm install
```

## 使い方

リポジトリの直下で実行します。引数は設定ファイルです。

### デモで見た目の確認

```
node src/main.ts examples/a.json --demo
```

起動時に表示されるURLを、OBSのブラウザソースに登録（幅1920、高さ160、FPSは60）。ブラウザで開いても確認可能。
`--demo`はXの投稿を取得せず、サンプル投稿を順に流します。
終了はCtrl+C。

### 実際にXの投稿を取得

```
node src/main.ts <設定ファイル>
```

設定を変えて起動し直すと、開いたままのページにも反映されます。

### 認証

投稿の取得にはGrok（xAIのX検索）を使います。次のどちらかがあれば動きます。

| 方法 | 準備 |
|:--|:--|
| Grokのサブスクリプションでログイン | 認証が無いまま起動すると表示される、ログイン用のコマンドを一度実行する |
| xAIのAPIキー | console.x.aiでキーを発行し、環境変数`XAI_API_KEY`に入れる |

- 両方あるときは、サブスクリプションのログインが使われます。どちらを使うかは起動時に「認証:」として表示します。
- 取得は外部のCLI（[grok-it-mcp](https://www.npmjs.com/package/grok-it-mcp)、バージョン固定）を`npx`で呼んで行います。ログイン情報はCLIが`~/.grok-it/auth.json`に保存します。

## 設定ファイル

`examples/`の例をコピーして書き換えてください。必須は`hashtag`だけ！

| 例 | 内容 |
|:--|:--|
| `a.json` | `hashtag`だけ。残りは既定値 |
| `b.json` | `dark`ですべての色を指定 |
| `c.json` | `light`でアクセントと本文の色だけを指定 |

`a.json`の見た目

![a.jsonの見た目](examples/a.gif)

`b.json`の見た目

![b.jsonの見た目](examples/b.gif)

全項目は以下

```json
{
  "hashtag": "#サンプル勉強会",
  "intervalSeconds": 120,
  "count": 10,
  "theme": "dark",
  "colors": {
    "band": "#14342bee",
    "accent": "#ffd23f",
    "text": "#f6fff8",
    "user": "#9be7c4"
  },
  "port": 8788
}
```

| 項目 | 既定 | 内容 |
|:--|:--|:--|
| `hashtag` | （必須） | 取得したいハッシュタグ投稿。`#`が必須 |
| `intervalSeconds` | 180 | 取得の間隔秒。30〜3600。前回の取得が終わってから次を始めるまでの時間 |
| `count` | 5 | 1回の取得でGrokに頼む最大件数。1〜20。間隔のあいだにこれを超える投稿があると、古い方は取得しない |
| `theme` | `"dark"` | スタイル。2種類用意しているのでdemoで見た目を確認してください |
| `colors` | テーマの既定 | 色の指定（下の表を参照） |
| `port` | 8788 | 待ち受けるポート |

### 色

色は`#ff0000`のような16進で記載

| 項目 | `dark`での役割 | `light`での役割 |
|:--|:--|:--|
| `band` | 帯の背景。本文とユーザー名はこの上に出ます | 帯の背景（白い枠の外側）だけ |
| `accent` | 左のラベル（ハッシュタグ部分）の背景と、アイコンの`#` | 帯の背景・アイコンの`#`・ユーザー名をまとめて変えます（`band`や`user`を書いた項目は、そちらが優先） |
| `text` | 本文の文字と、区切り線 | 本文の文字と、区切り線。**白い枠の上**に出ます |
| `user` | ユーザー名 | ユーザー名。**白い枠の上**に出ます |

もっと細かく見た目を変えたいときは、OBSのカスタムCSSか`public/main.css`を直してください。

## 取得記録

デモ以外では、`logs/<起動時刻>.jsonl`に記録します。
1行目は起動時の設定（`type: "start"`）、以降は取得1回につき1行（`type: "fetch"`）です。

| 項目 | 内容 |
|:--|:--|
| `at` / `source` | 取得を始めた時刻 / 取得元の名前（`grok`） |
| `ok` / `error` | 成功したか / 失敗の理由 |
| `ms` | 取得にかかった時間 |
| `answered` | 取得元が返した件数 |
| `fresh` | 新しく流す投稿の配列。`delayMs`は投稿されてから取得できるまでの時間 |
| `total` | 累計の件数 |
| `skipped` | 流さなかった投稿。`beforeStart`（起動前の投稿の数）、`duplicate`（既出の数）、`empty`（本文が空になった投稿の配列） |
| `unparsed` | 引用にはあるが本文を取れなかった投稿ID |
| `meta` | モデル名、Grokが実際に投げた検索条件、生の回答文、認証の種類（`credential_source`: `xai-oauth` = サブスクリプションのログイン、`xai` = APIキー） |

## 構成

```
examples/     設定ファイルの例
src/          サーバー。main.tsが本体
  source/     取得元
public/       表示側
test/         単体テスト
```

## ライセンス

MIT
