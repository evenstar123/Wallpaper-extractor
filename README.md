# Wallpaper Engine 壁纸提取器

一个现代化的 Electron 桌面应用，用于从 Wallpaper Engine 中提取壁纸资源。

![Electron](https://img.shields.io/badge/Electron-28.0-47848F?logo=electron&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue)

## ✨ 功能特性

- 🔍 **自动检测** - 自动扫描 Steam Wallpaper Engine 安装路径
- 📋 **壁纸浏览** - 网格展示所有已订阅的壁纸
- 🎬 **视频提取** - 直接导出 MP4/WebM 视频壁纸
- 🖼️ **场景解析** - 解析 PKG 文件，提取图片和纹理资源
- 🔄 **TEX 转换** - 将 .tex 纹理文件转换为 PNG 格式
- 🎨 **现代界面** - 深色主题，玻璃拟态设计

## 📦 安装

```bash
# 克隆仓库
git clone https://github.com/evenstar123/Wallpaper-extractor.git
cd Wallpaper-extractor

# 安装依赖
npm install

# 启动应用
npm start
```

## 🚀 使用方法

1. **启动应用** - 运行 `npm start`
2. **设置路径** - 应用会自动检测 Steam 路径，或手动选择
3. **扫描壁纸** - 点击「扫描壁纸」按钮
4. **选择壁纸** - 点击壁纸卡片选中（Ctrl+点击多选）
5. **提取资源** - 设置输出目录，点击「提取选中壁纸」

## 📁 壁纸存储位置

Wallpaper Engine 壁纸默认存储在:
```
Steam/steamapps/workshop/content/431960/[壁纸ID]/
```

## 🛠️ 技术栈

- **Electron** - 跨平台桌面应用框架
- **Sharp** - 高性能图像处理库
- **原生 CSS** - 现代化深色主题设计

## 📝 支持的壁纸类型

| 类型 | 格式 | 提取方式 |
|------|------|----------|
| 视频壁纸 | .mp4, .webm | 直接复制 |
| 场景壁纸 | .pkg | 解析并提取资源 |
| 网页壁纸 | HTML/JS | 复制整个目录 |

## 📄 License

MIT License
