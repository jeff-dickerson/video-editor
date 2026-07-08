module.exports = [
  // Add support for native node modules
  {
    // We're specifying native_modules here so that webpack doesn't try
    // to apply its normal node_modules handling to our bundled output
    test: /native_modules\/.+\.node$/,
    use: 'node-loader',
  },
  {
    test: /\.(m?js|node)$/,
    parser: { amd: false },
    // The electron package is provided by the runtime (external), and the
    // relocator scanning its index.js emits "invalid dependencies" warnings
    // on Windows for every file in electron/dist.
    exclude: /node_modules[\\/]electron[\\/]/,
    use: {
      loader: '@vercel/webpack-asset-relocator-loader',
      options: {
        outputAssetBase: 'native_modules',
      },
    },
  },
  {
    test: /\.tsx?$/,
    exclude: /(node_modules|\.webpack)/,
    use: {
      loader: 'ts-loader',
      options: {
        transpileOnly: true,
      },
    },
  },
]; 