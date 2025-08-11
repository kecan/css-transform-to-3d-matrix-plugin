// 测试示例 - 如何在Webpack项目中使用插件
const CSSTransformTo3DMatrixPlugin = require("../index.js");

// Webpack配置示例
const webpackConfig = {
  mode: "development",
  entry: "./src/index.js",
  output: {
    path: __dirname + "/dist",
    filename: "bundle.js",
  },
  module: {
    rules: [
      {
        test: /\.css$/,
        use: ["style-loader", "css-loader"],
      },
      {
        test: /\.scss$/,
        use: ["style-loader", "css-loader", "sass-loader"],
      },
    ],
  },
  plugins: [
    new CSSTransformTo3DMatrixPlugin({
      debug: true,
      extensions: [".css", ".scss", ".less"],
      keepOriginal: false,
    }),
  ],
};

// 测试插件功能
function testPlugin() {
  const plugin = new CSSTransformTo3DMatrixPlugin({
    debug: true,
    keepOriginal: true,
  });

  // 测试CSS转换
  const testCSS = `
.test1 { transform: translate(10px, 20px); }
.test2 { transform: rotate(45deg); }
.test3 { transform: scale(1.5); }
.test4 { transform: translate(10px, 20px) rotate(45deg) scale(1.5); }
.test5 { transform: matrix(1, 0, 0, 1, 10, 20); }
.test6 { transform: matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 20, 0, 1); }
`;

  console.log("原始CSS:");
  console.log(testCSS);

  const transformedCSS = plugin.transformCSS(testCSS, "test.css");

  console.log("\n转换后的CSS:");
  console.log(transformedCSS);
}

// 运行测试
if (require.main === module) {
  testPlugin();
}

module.exports = webpackConfig;
