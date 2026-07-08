const rules = require('./webpack.rules');
const path = require('path');

// The asset-relocator loader is main-process-only: it injects runtime code
// referencing __dirname, which does not exist in the sandboxed renderer
// (contextIsolation, no nodeIntegration) and crashes the bundle on load.
const rendererRules = rules.filter(
  (rule) =>
    !(rule.use && rule.use.loader === '@vercel/webpack-asset-relocator-loader')
);

module.exports = {
  // Put your normal webpack config below here
  module: {
    rules: [
      ...rendererRules,
      {
        test: /\.css$/,
        use: [{ loader: 'style-loader' }, { loader: 'css-loader' }],
      },
    ],
  },
  resolve: {
    extensions: ['.js', '.ts', '.jsx', '.tsx', '.css'],
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
    fallback: {
      fs: false,
      path: false,
      stream: false,
      zlib: false,
    },
  },
};
