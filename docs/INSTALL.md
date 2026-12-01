# iPhone用 PWA
この公開フォルダにはアプリのコードのみを置きます。研究結果・リポジトリ名・トークンは含めません。
GitHub Pagesの公開設定: リポジトリ Settings → Pages → Build and deployment → Deploy from a branch → main /docs → Save。
公開後、Safariで公開URLを開き、共有 → ホーム画面に追加 → Webアプリとして開く。
GitHubのfine-grained personal access tokenは対象の非公開研究リポジトリのみに限定し、ContentsとActionsをRead-onlyにする。有効期限を設定する。トークンはアプリ画面でのみ入力し、チャット・コード・URLに貼らない。メモリにだけ保持され、アプリ再起動時は再入力が必要。
表示する研究状態は各ソースの保存時刻で区別され、実測証明と事後検証を混同しません。サービスワーカーは公開アプリの静的ファイルのみをキャッシュし、研究データや認証応答は保存しません。研究実行・課金・候補変更の操作は実装していません。
