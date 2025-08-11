#!/bin/bash

# 发布脚本 - 将插件发布到Verdaccio私仓

echo "🚀 开始发布 CSS Transform to 3D Matrix Plugin 到私仓..."

# 检查是否存在package.json
if [ ! -f "package.json" ]; then
    echo "❌ 未找到 package.json 文件"
    exit 1
fi

# 检查是否安装了npm
if ! command -v npm &> /dev/null; then
    echo "❌ npm 未安装"
    exit 1
fi

# 获取当前版本
CURRENT_VERSION=$(node -p "require('./package.json').version")
echo "📦 当前版本: $CURRENT_VERSION"

# 询问是否需要升级版本
echo "请选择版本升级类型:"
echo "1) patch (补丁版本, 如: 1.0.0 -> 1.0.1)"
echo "2) minor (次要版本, 如: 1.0.0 -> 1.1.0)"  
echo "3) major (主要版本, 如: 1.0.0 -> 2.0.0)"
echo "4) 不升级版本，直接发布"

read -p "请输入选择 (1-4): " choice

case $choice in
    1)
        echo "⬆️  升级patch版本..."
        npm version patch
        ;;
    2)
        echo "⬆️  升级minor版本..."
        npm version minor
        ;;
    3)
        echo "⬆️  升级major版本..."
        npm version major
        ;;
    4)
        echo "📋 保持当前版本..."
        ;;
    *)
        echo "❌ 无效选择"
        exit 1
        ;;
esac

# 获取新版本
NEW_VERSION=$(node -p "require('./package.json').version")
echo "📦 准备发布版本: $NEW_VERSION"

# 检查必要文件是否存在
echo "🔍 检查必要文件..."
required_files=("index.js" "package.json" "README.md" "LICENSE")

for file in "${required_files[@]}"; do
    if [ ! -f "$file" ]; then
        echo "❌ 缺少必要文件: $file"
        exit 1
    fi
done

echo "✅ 所有必要文件检查通过"

# 检查语法
echo "🔍 检查代码语法..."
node -c index.js
if [ $? -ne 0 ]; then
    echo "❌ 代码语法检查失败"
    exit 1
fi
echo "✅ 代码语法检查通过"

# 显示即将发布的文件
echo "📁 即将发布的文件:"
npm pack --dry-run

# 确认发布
read -p "确认发布到私仓? (y/N): " confirm
if [[ $confirm != [yY] ]]; then
    echo "❌ 发布已取消"
    exit 1
fi

# 发布到私仓
echo "🚢 正在发布到私仓..."
npm publish

if [ $? -eq 0 ]; then
    echo "🎉 发布成功!"
    echo "📦 包名: css-transform-to-3d-matrix-plugin"
    echo "🔖 版本: $NEW_VERSION"
    echo "📍 仓库地址: $(npm config get registry)"
    echo ""
    echo "📖 使用方法:"
    echo "npm install css-transform-to-3d-matrix-plugin --save-dev"
else
    echo "❌ 发布失败"
    exit 1
fi