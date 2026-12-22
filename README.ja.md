<p align="center">
  <img src="public/yomira.svg" width="88" height="88" alt="Yomira ロゴ" />
</p>
<h1 align="center">Yomira</h1>
<p align="center">閲覧と読書のための、心地よい空間。</p>
<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <strong>日本語</strong>
</p>
<p align="center">
  <a href="https://github.com/Nya-Foundation/Yomira/releases">ダウンロード</a> ·
  <a href="docs/ROADMAP.md">ロードマップ</a> ·
  <a href="CONTRIBUTING.md">貢献ガイド</a>
</p>

Yomira は、Rust、Tauri 2、React で構築された、Android、Windows、Linux、macOS 向けの
非公式 E-Hentai / ExHentai クライアントです。
[Ehviewer_CN_SXJ](https://github.com/xiaojieonly/Ehviewer_CN_SXJ) のギャラリー操作を踏襲し、
タッチ、キーボード、マウスのいずれでも使えるインターフェースにまとめています。

Yomira は E-Hentai や EhViewer のメンテナーとは提携していません。
接続先のサービスには成人向けコンテンツが含まれるため、
利用はお住まいの地域で法的に成人と認められる方に限られます。

## 機能

- **閲覧。** ホーム、人気、ウォッチ、ランキング。グリッド表示とリスト表示。
  カテゴリ・評価・ページ数による絞り込み。画像検索、タグの入力補完、検索条件の保存。
  読みかけのギャラリーはホームの先頭に並びます。
- **ギャラリー。** タグ、プレビュー、評価、コメント、検索できるメモ付きのオンラインお気に入り、
  新旧バージョンへの移動、トレントとアーカイブのダウンロード。タグは中国語訳で表示できます。
  カードやタグを右クリックまたは長押しすると操作メニューが開きます。
- **リンク。** ギャラリーのリンクは、検索欄、コマンドパレット、コメントからアプリ内で開けます。
  Android ではほかのアプリから共有しても開けます。Android 12 以降で、タップしたリンクを Yomira で開くには、
  システムのアプリ設定の「デフォルトで開く」でリンクを許可してください。
- **読書。** ページ送りと連続スクロール、右から左への読み順、ページ全体または幅に合わせた表示、全画面表示、
  拡大・縮小と移動、先読み数の調整、読書位置の保存。
- **ダウンロード。** 一時停止、再開、再試行、ラベル、検索、並べ替えに対応した永続的なキュー。
  ページごとに、または GP かクレジットでサイトのアーカイブとして取得できます。
  保存済みのページは、ダウンロード途中のギャラリーも含め、ネットワークなしで読めます。
  アカウントページに GP とクレジットが表示されます。
- **カスタマイズ。** ライト・ダーク・システム連動のテーマ、英語・中国語の UI、表示倍率と密度、履歴、
  タイトル・アップローダー・タグによるブロック。
- **アプリロック。** 起動時とアプリに戻ったときに求める任意の PIN。スマートフォンでは
  指紋認証・顔認証でも解除できます。PIN の設定中は、Android の最近使ったアプリの一覧に
  プレビューが表示されません。
- **ネットワーク。** プロキシ、DNS over HTTPS、組み込み・カスタム hosts、画像解像度、
  容量制限付きの画像キャッシュ。

ローカルのお気に入り、MyTags の編集、バックアップとインポート、iOS には
まだ対応していません。[ロードマップ](docs/ROADMAP.md)をご覧ください。

## スクリーンショット

スクリーンショットは内蔵のデモ画面です。架空のギャラリーとオリジナルのイラストを使用しており、
アカウントのデータや接続先サービスの画像は含まれていません。

![デスクトップのギャラリー一覧](docs/screenshots/gallery-list.png)

<p align="center">
  <img src="docs/screenshots/gallery-detail.png" width="49%" alt="ギャラリーページ" />
  <img src="docs/screenshots/reader.png" width="49%" alt="リーダー" />
</p>
<p align="center">
  <img src="docs/screenshots/gallery-list-mobile.png" width="280" alt="スマートフォンでのギャラリー一覧" />
  <img src="docs/screenshots/settings-light-mobile.png" width="280" alt="ライトテーマの設定画面" />
</p>

## インストール

[GitHub Releases](https://github.com/Nya-Foundation/Yomira/releases) からパッケージをダウンロードしてください。
各リリースには `SHA256SUMS` ファイルが含まれます。

| プラットフォーム | パッケージ | 備考 |
| --- | --- | --- |
| Android 7.0 以降 | ユニバーサル APK（ARM64、ARMv7） | 署名済み |
| Windows x64 | `.exe` インストーラー | 未署名。SmartScreen の警告が出る場合があります |
| Linux x64 | `.deb`、`.AppImage` | Ubuntu 22.04 でビルド |
| macOS | Apple Silicon 用と Intel 用の `.dmg` | 未署名・未公証。初回起動時に Gatekeeper がブロックします |

新しいリリースが公開されると Yomira が知らせますが、自動ではインストールしません。
新しいリリースを上書きインストールしてください。データは引き継がれます。

## 開発

[Tauri の前提条件](https://v2.tauri.app/start/prerequisites/)、Rust 1.92.0、
Node.js 24.x（24.10 以降）、Bun 1.2.18 をインストールしてください。

```sh
git clone https://github.com/Nya-Foundation/Yomira.git
cd Yomira
bun install --frozen-lockfile
bun run tauri dev
```

`bun run dev` は架空のデータを使ってブラウザで UI を表示します。フロントエンドの作業の
大半はこれで足ります。ネットワーク、ダウンロード、サインインには Tauri アプリが必要です。

```sh
bun run build        # 型チェックと本番用フロントエンドのビルド
bun run test:unit    # フロントエンドの単体テスト
bun run test:e2e     # ブラウザテスト。初回のみ `bunx playwright install chromium` を実行
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

## ドキュメント

以下の文書は現在、英語で提供されています。

| 文書 | 内容 |
| --- | --- |
| [貢献ガイド](CONTRIBUTING.md) | 作業の進め方、必須のチェック、プルリクエストのルール |
| [アーキテクチャ](docs/ARCHITECTURE.md) | コード構成、IPC の取り決め、ストレージ、検証 |
| [デザインシステム](docs/DESIGN_SYSTEM.md) | デザイントークン、レイアウト、操作のルール |
| [ビルド](docs/BUILDS.md) | プラットフォームごとのビルドと Android の署名 |
| [リリース](docs/RELEASING.md) | リリースの手順と公開される内容 |
| [パフォーマンス](docs/PERFORMANCE.md) | 計測ツールと参考値 |
| [ロードマップ](docs/ROADMAP.md) | 今後の予定 |

## データとプライバシー

アプリのデータは各プラットフォームのアプリ用ディレクトリに保存されます。セッションは
その中の `cookies.json` に保存され、現在のユーザーだけが読み取れます。Yomira には
アクセス解析やテレメトリはありません。接続先は、ギャラリーサービスとその画像サーバー、
タグ辞書を取得するための jsDelivr または GitHub、新しいリリースを確認するために
1 日 1 回接続する GitHub（無効にできます）、そして DNS over HTTPS を有効にした場合の
DNS リゾルバーだけです。

アプリロックは他人が画面を操作できないようにするものです。ダウンロードやデータベースは
暗号化されません。PIN を忘れた場合は、アプリのデータを消去することでのみリセットできます。

問題を報告する際は、Cookie や個人のギャラリーを含めないでください。

## 謝辞とライセンス

Yomira は、**xiaojieonly と Ehviewer_CN_SXJ の貢献者**、および
**Hippo Seven とオリジナルの EhViewer の貢献者**の成果を基にしています。
パーサー、URL の組み立て、クライアントの動作、ダウンロードとタグ処理の一部は、
これらの成果を Rust へ移植・改変したものです。タグの翻訳は
[EhTagTranslation](https://github.com/EhTagTranslation/Database) によるものです。

Yomira は **GPL-3.0-only** で配布されています。上流の Apache-2.0 に基づく部分は、
元の条件と帰属表示を保持しています。[LICENSE](LICENSE)、[NOTICE](NOTICE)、
[サードパーティに関する通知](THIRD_PARTY_NOTICES.md)をご確認ください。
