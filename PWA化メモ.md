# PWA 化メモ

## 結論

**難しくない（半日以内の作業）。**

- Vue CLI 4 には公式の `@vue/cli-plugin-pwa`（Workbox 4 ベース）があり、manifest と Service Worker の生成・登録がまとめて揃う。
- 公開先の GitHub Pages は HTTPS なので、PWA の要件を満たす。
- Vue Router はハッシュルーティングなので、SW のナビゲーションフォールバックを設定しなくてよい。

## 注意点

1. **アイコン画像がない**
   192px / 512px（＋ apple-touch-icon）の PNG を用意する必要がある。
2. **配信パス**
   `vue.config.js` の `publicPath` が `/arpg-sample/` なので、manifest の `start_url` / `scope` もこれに合わせる。
3. **キャッシュ容量**
   - `public/images` は約 10MB、`public/sounds` は約 0.7MB。
   - pixi を含む JS バンドルが大きい（ビルド時にサイズ警告が 2 件出る）。Workbox の既定上限 2MB を超えるファイルは、プリキャッシュから外れる。
   - 素材まで全部プリキャッシュすると、初回インストールが重くなる。

## 実装方針

1. `@vue/cli-plugin-pwa@~4.2.0` を devDependencies に追加する（他の CLI プラグインと同じ 4.2 系に揃える）。依存の `register-service-worker` も入る。
2. `src/registerServiceWorker.ts` を作成し、`src/main.ts` から import する（登録は本番ビルド時のみ）。
3. `vue.config.js` に `pwa` 設定を追加する。
   - `name` / `themeColor` / `manifestOptions`
     - `start_url: '/arpg-sample/'`
     - `scope: '/arpg-sample/'`
     - `display: 'standalone'`（または `'fullscreen'`）
     - `icons`
   - `workboxPluginMode: 'GenerateSW'`
   - `workboxOptions`
     - `exclude: [/^images\//, /^sounds\//, /\.map$/]`：素材とソースマップをプリキャッシュから外す
     - `maximumFileSizeToCacheInBytes`：JS バンドルが収まる大きさ（例：5MB）に上げる
     - `runtimeCaching`：`/arpg-sample/images/` と `/arpg-sample/sounds/` を `CacheFirst` にする（一度遊んだ素材はオフラインでも使える）
4. `public/img/icons/` に PNG アイコンを置く。

## 変更するファイル

- `package.json` / `package-lock.json`
- `vue.config.js`
- `src/main.ts`、新規の `src/registerServiceWorker.ts`
- `public/img/icons/*.png`（新規）

## 動作確認

- `npm run build` が型エラーなしで通り、`dist/` に `manifest.json` と `service-worker.js` が出力されること。
- `dist/` をローカルで `/arpg-sample/` 配下に配信し、Chrome DevTools の Application タブで以下を確認する。
  - manifest が読み込まれていること
  - SW が登録されていること
  - インストール可能と表示されること
- オフラインにしてリロードし、`/#/mikan` が起動すること。一度読み込んだ画像が表示され、音声が再生されること。
- 開発サーバー（`npm run serve`）では SW が登録されないこと。

## 未決事項

- 目的は「ホーム画面に追加できれば十分」か、「オフラインでも遊べる」までか。後者なら上記の `runtimeCaching` で対応する。
- アイコン画像を用意できるか。用意できなければ、みかんのスプライトから仮のアイコンを作る。
