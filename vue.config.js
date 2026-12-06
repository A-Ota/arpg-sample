const path = require('path')

module.exports = {
  lintOnSave: false,
  publicPath: '/arpg-sample/',
  outputDir: 'dist',
  devServer: {
    host: "127.0.0.1",
    port: 8081,
    disableHostCheck: true
  },
  configureWebpack: {
    devtool: 'source-map',
    resolve: {
      alias: {
        // webpack 4 は .mjs から import されたパッケージを mainFields: ['browser', 'main'] で解決するため、
        // @pixi/tilemap などの .mjs 内の `import 'pixi.js'` だけが CJS 版（lib/index.js）を指してしまう。
        // pixi.js が二重に読み込まれると拡張（TilemapPipe など）が別インスタンスに登録されるので、ESM 版に固定する。
        'pixi.js$': path.resolve(__dirname, 'node_modules/pixi.js/lib/index.mjs')
      }
    },
    module: {
      rules: [
        // PixiJS 8 系の .mjs を webpack 4 で読み込む
        {
          test: /\.mjs$/,
          include: /node_modules/,
          type: 'javascript/auto'
        }
      ]
    }
  },
  // webpack 4 が解釈できない新しい構文を Babel で変換する
  transpileDependencies: [
    'pixi.js',
    '@pixi/tilemap',
    '@pixi/sound',
    'pixi-ease'
  ]
}
