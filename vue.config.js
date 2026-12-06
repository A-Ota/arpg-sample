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
