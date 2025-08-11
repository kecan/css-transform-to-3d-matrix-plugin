const path = require("path");

class CSSTransformTo3DMatrixPlugin {
  constructor(options = {}) {
    this.options = {
      debug: options.debug || false,
      extensions: options.extensions || [".css", ".scss", ".less"],
      keepOriginal: options.keepOriginal || false,
    };
  }

  apply(compiler) {
    const pluginName = "CSSTransformTo3DMatrixPlugin";

    compiler.hooks.compilation.tap(pluginName, (compilation) => {
      // 检测Webpack版本并使用相应的钩子
      if (compilation.hooks.processAssets) {
        // Webpack 5
        compilation.hooks.processAssets.tap(
          {
            name: pluginName,
            stage: compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_INLINE,
          },
          (assets) => {
            this.processAssets(assets, compilation);
          }
        );
      } else if (compilation.hooks.optimizeChunkAssets) {
        // Webpack 4
        compilation.hooks.optimizeChunkAssets.tap(pluginName, (chunks) => {
          this.processAssetsWebpack4(compilation.assets, compilation);
        });
      }
    });
  }

  processAssets(assets, compilation) {
    Object.keys(assets).forEach((filename) => {
      if (this.shouldProcessFile(filename)) {
        try {
          const asset = assets[filename];

          // 安全地获取源码内容
          let source;
          if (typeof asset.source === "function") {
            source = asset.source();
          } else if (asset._value) {
            source = asset._value;
          } else if (asset._source) {
            source = asset._source;
          } else {
            if (this.options.debug) {
              console.warn(
                `[CSS Transform Plugin] Cannot read source for ${filename}`
              );
            }
            return;
          }

          // 确保source是字符串
          if (typeof source !== "string") {
            if (source instanceof Buffer) {
              source = source.toString("utf8");
            } else {
              if (this.options.debug) {
                console.warn(
                  `[CSS Transform Plugin] Invalid source type for ${filename}:`,
                  typeof source
                );
              }
              return;
            }
          }

          const transformedSource = this.transformCSS(source, filename);

          // 更新资源 - 兼容不同的Webpack版本
          if (
            compilation.compiler.webpack &&
            compilation.compiler.webpack.sources
          ) {
            // Webpack 5 with webpack.sources
            const { RawSource } = compilation.compiler.webpack.sources;
            assets[filename] = new RawSource(transformedSource);
          } else if (compilation.webpack && compilation.webpack.sources) {
            // Webpack 5 alternative
            const { RawSource } = compilation.webpack.sources;
            assets[filename] = new RawSource(transformedSource);
          } else {
            // Webpack 4 or fallback
            assets[filename] = {
              source: () => transformedSource,
              size: () => transformedSource.length,
            };
          }
        } catch (error) {
          if (this.options.debug) {
            console.error(
              `[CSS Transform Plugin] Error processing ${filename}:`,
              error.message
            );
          }
          // 不抛出错误，避免中断构建
        }
      }
    });
  }

  processAssetsWebpack4(assets, compilation) {
    Object.keys(assets).forEach((filename) => {
      if (this.shouldProcessFile(filename)) {
        try {
          const asset = assets[filename];
          const source = asset.source();

          if (typeof source !== "string") {
            return;
          }

          const transformedSource = this.transformCSS(source, filename);

          // Webpack 4 方式更新资源
          assets[filename] = {
            source: () => transformedSource,
            size: () => transformedSource.length,
          };
        } catch (error) {
          if (this.options.debug) {
            console.error(
              `[CSS Transform Plugin] Error processing ${filename}:`,
              error.message
            );
          }
        }
      }
    });
  }

  shouldProcessFile(filename) {
    return this.options.extensions.some((ext) => filename.endsWith(ext));
  }

  transformCSS(cssContent, filename) {
    if (this.options.debug) {
      console.log(`[CSS Transform Plugin] Processing ${filename}...`);
    }

    // 匹配transform属性的正则表达式
    const transformRegex = /transform\s*:\s*([^;]+);/g;
    let transformCount = 0;

    const result = cssContent.replace(
      transformRegex,
      (match, transformValue) => {
        try {
          const matrix3d = this.parseTransformToMatrix3D(transformValue.trim());

          if (matrix3d) {
            transformCount++;
            let result = `transform: matrix3d(${matrix3d.join(", ")});`;

            if (this.options.keepOriginal) {
              result = `/* Original: ${match} */\n  ${result}`;
            }

            return result;
          }

          return match; // 如果无法转换，保持原样
        } catch (error) {
          if (this.options.debug) {
            console.warn(
              `[CSS Transform Plugin] Failed to transform: ${transformValue}`,
              error.message
            );
          }
          return match;
        }
      }
    );

    if (this.options.debug && transformCount > 0) {
      console.log(
        `[CSS Transform Plugin] Transformed ${transformCount} properties in ${filename}`
      );
    }

    return result;
  }

  parseTransformToMatrix3D(transformValue) {
    // 创建单位矩阵
    let matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

    // 如果已经是matrix3d，直接返回
    const matrix3dMatch = transformValue.match(/matrix3d\(([^)]+)\)/);
    if (matrix3dMatch) {
      return matrix3dMatch[1].split(",").map((v) => parseFloat(v.trim()));
    }

    // 如果是2D matrix，转换为3D
    const matrixMatch = transformValue.match(/matrix\(([^)]+)\)/);
    if (matrixMatch) {
      const values = matrixMatch[1].split(",").map((v) => parseFloat(v.trim()));
      if (values.length === 6) {
        return [
          values[0],
          values[1],
          0,
          0,
          values[2],
          values[3],
          0,
          0,
          0,
          0,
          1,
          0,
          values[4],
          values[5],
          0,
          1,
        ];
      }
    }

    // 解析各种transform函数
    const functions = this.parseTransformFunctions(transformValue);

    for (const func of functions) {
      const funcMatrix = this.getFunctionMatrix(func);
      if (funcMatrix) {
        matrix = this.multiplyMatrices(matrix, funcMatrix);
      }
    }

    return matrix.map((v) => Math.round(v * 1000000) / 1000000); // 保留6位小数
  }

  parseTransformFunctions(transformValue) {
    const functions = [];
    const regex = /(\w+)\(([^)]+)\)/g;
    let match;

    while ((match = regex.exec(transformValue)) !== null) {
      functions.push({
        name: match[1],
        args: match[2].split(",").map((arg) => arg.trim()),
      });
    }

    return functions;
  }

  getFunctionMatrix(func) {
    const { name, args } = func;

    switch (name) {
      case "translateX":
        return this.getTranslateMatrix(this.parseValue(args[0]), 0, 0);

      case "translateY":
        return this.getTranslateMatrix(0, this.parseValue(args[0]), 0);

      case "translateZ":
        return this.getTranslateMatrix(0, 0, this.parseValue(args[0]));

      case "translate":
        const tx = this.parseValue(args[0]) || 0;
        const ty = this.parseValue(args[1]) || 0;
        return this.getTranslateMatrix(tx, ty, 0);

      case "translate3d":
        return this.getTranslateMatrix(
          this.parseValue(args[0]) || 0,
          this.parseValue(args[1]) || 0,
          this.parseValue(args[2]) || 0
        );

      case "scaleX":
        return this.getScaleMatrix(parseFloat(args[0]), 1, 1);

      case "scaleY":
        return this.getScaleMatrix(1, parseFloat(args[0]), 1);

      case "scaleZ":
        return this.getScaleMatrix(1, 1, parseFloat(args[0]));

      case "scale":
        const sx = parseFloat(args[0]) || 1;
        const sy = parseFloat(args[1]) || sx;
        return this.getScaleMatrix(sx, sy, 1);

      case "scale3d":
        return this.getScaleMatrix(
          parseFloat(args[0]) || 1,
          parseFloat(args[1]) || 1,
          parseFloat(args[2]) || 1
        );

      case "rotateX":
        return this.getRotateXMatrix(this.parseAngle(args[0]));

      case "rotateY":
        return this.getRotateYMatrix(this.parseAngle(args[0]));

      case "rotateZ":
      case "rotate":
        return this.getRotateZMatrix(this.parseAngle(args[0]));

      case "rotate3d":
        return this.getRotate3DMatrix(
          parseFloat(args[0]) || 0,
          parseFloat(args[1]) || 0,
          parseFloat(args[2]) || 0,
          this.parseAngle(args[3])
        );

      case "skewX":
        return this.getSkewXMatrix(this.parseAngle(args[0]));

      case "skewY":
        return this.getSkewYMatrix(this.parseAngle(args[0]));

      case "skew":
        return this.multiplyMatrices(
          this.getSkewXMatrix(this.parseAngle(args[0])),
          this.getSkewYMatrix(this.parseAngle(args[1]) || 0)
        );

      default:
        return null;
    }
  }

  parseValue(value) {
    if (!value) return 0;
    return parseFloat(value.replace(/px|em|rem|%|vh|vw/g, ""));
  }

  parseAngle(angle) {
    if (!angle) return 0;
    const value = parseFloat(angle);
    if (angle.includes("rad")) {
      return value;
    } else if (angle.includes("grad")) {
      return (value * Math.PI) / 200;
    } else if (angle.includes("turn")) {
      return value * 2 * Math.PI;
    } else {
      // 默认为度
      return (value * Math.PI) / 180;
    }
  }

  getTranslateMatrix(x, y, z) {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  }

  getScaleMatrix(x, y, z) {
    return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
  }

  getRotateXMatrix(angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return [1, 0, 0, 0, 0, cos, sin, 0, 0, -sin, cos, 0, 0, 0, 0, 1];
  }

  getRotateYMatrix(angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return [cos, 0, -sin, 0, 0, 1, 0, 0, sin, 0, cos, 0, 0, 0, 0, 1];
  }

  getRotateZMatrix(angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return [cos, sin, 0, 0, -sin, cos, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }

  getRotate3DMatrix(x, y, z, angle) {
    // 标准化轴向量
    const length = Math.sqrt(x * x + y * y + z * z);
    if (length === 0) return this.getIdentityMatrix();

    x /= length;
    y /= length;
    z /= length;

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const oneMinus = 1 - cos;

    return [
      cos + x * x * oneMinus,
      x * y * oneMinus + z * sin,
      x * z * oneMinus - y * sin,
      0,

      y * x * oneMinus - z * sin,
      cos + y * y * oneMinus,
      y * z * oneMinus + x * sin,
      0,

      z * x * oneMinus + y * sin,
      z * y * oneMinus - x * sin,
      cos + z * z * oneMinus,
      0,

      0,
      0,
      0,
      1,
    ];
  }

  getSkewXMatrix(angle) {
    const tan = Math.tan(angle);
    return [1, 0, 0, 0, tan, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }

  getSkewYMatrix(angle) {
    const tan = Math.tan(angle);
    return [1, tan, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }

  getIdentityMatrix() {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }

  multiplyMatrices(a, b) {
    const result = new Array(16);

    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        result[i * 4 + j] =
          a[i * 4 + 0] * b[0 * 4 + j] +
          a[i * 4 + 1] * b[1 * 4 + j] +
          a[i * 4 + 2] * b[2 * 4 + j] +
          a[i * 4 + 3] * b[3 * 4 + j];
      }
    }

    return result;
  }
}

module.exports = CSSTransformTo3DMatrixPlugin;
