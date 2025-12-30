const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    backgroundColor: '#0a0a0f',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0a0a0f',
      symbolColor: '#ffffff',
      height: 40
    },
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  mainWindow.loadFile('index.html');
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// IPC Handlers

// 选择文件夹
ipcMain.handle('select-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  return result.filePaths[0] || null;
});

// 自动检测 Steam 路径
ipcMain.handle('detect-steam-path', async () => {
  const possiblePaths = [
    'C:\\Program Files (x86)\\Steam',
    'C:\\Program Files\\Steam',
    'D:\\Steam',
    'D:\\Program Files (x86)\\Steam',
    'E:\\Steam',
    'E:\\Program Files (x86)\\Steam'
  ];

  for (const steamPath of possiblePaths) {
    const workshopPath = path.join(steamPath, 'steamapps', 'workshop', 'content', '431960');
    if (fs.existsSync(workshopPath)) {
      return workshopPath;
    }
  }
  return null;
});

// 扫描壁纸
ipcMain.handle('scan-wallpapers', async (event, workshopPath) => {
  const wallpapers = [];
  
  if (!fs.existsSync(workshopPath)) {
    return { error: '路径不存在' };
  }

  const dirs = fs.readdirSync(workshopPath, { withFileTypes: true });
  
  for (const dir of dirs) {
    if (!dir.isDirectory()) continue;
    
    const wallpaperPath = path.join(workshopPath, dir.name);
    const projectPath = path.join(wallpaperPath, 'project.json');
    
    if (fs.existsSync(projectPath)) {
      try {
        const projectData = JSON.parse(fs.readFileSync(projectPath, 'utf8'));
        
        // 查找预览图
        let previewPath = null;
        const possiblePreviews = ['preview.jpg', 'preview.png', 'preview.gif'];
        for (const preview of possiblePreviews) {
          const p = path.join(wallpaperPath, preview);
          if (fs.existsSync(p)) {
            previewPath = p;
            break;
          }
        }

        // 确定壁纸类型
        let type = projectData.type || 'unknown';
        const hasScenePkg = fs.existsSync(path.join(wallpaperPath, 'scene.pkg'));
        const hasMp4 = fs.readdirSync(wallpaperPath).some(f => f.endsWith('.mp4'));
        const hasWebm = fs.readdirSync(wallpaperPath).some(f => f.endsWith('.webm'));
        
        if (hasScenePkg) type = 'scene';
        else if (hasMp4 || hasWebm) type = 'video';

        wallpapers.push({
          id: dir.name,
          title: projectData.title || '未知壁纸',
          type: type,
          path: wallpaperPath,
          previewPath: previewPath,
          description: projectData.description || ''
        });
      } catch (e) {
        console.error(`解析 ${projectPath} 失败:`, e);
      }
    }
  }

  return { wallpapers };
});

// 提取壁纸
ipcMain.handle('extract-wallpaper', async (event, wallpaper, outputDir) => {
  const results = [];
  
  try {
    // 创建输出目录
    const wallpaperOutputDir = path.join(outputDir, sanitizeFilename(wallpaper.title));
    if (!fs.existsSync(wallpaperOutputDir)) {
      fs.mkdirSync(wallpaperOutputDir, { recursive: true });
    }

    const files = fs.readdirSync(wallpaper.path);

    if (wallpaper.type === 'video') {
      // 提取视频文件
      for (const file of files) {
        if (file.endsWith('.mp4') || file.endsWith('.webm')) {
          const src = path.join(wallpaper.path, file);
          const dest = path.join(wallpaperOutputDir, file);
          fs.copyFileSync(src, dest);
          results.push({ type: 'video', path: dest });
        }
      }
    } else if (wallpaper.type === 'scene') {
      // 处理 Scene 类型壁纸
      const pkgPath = path.join(wallpaper.path, 'scene.pkg');
      
      if (fs.existsSync(pkgPath)) {
        // 尝试解析 PKG 文件
        const extracted = await extractPkgFile(pkgPath, wallpaperOutputDir);
        results.push(...extracted);
      }

      // 直接复制存在的图片文件
      for (const file of files) {
        if (file.endsWith('.jpg') || file.endsWith('.png') || file.endsWith('.gif')) {
          const src = path.join(wallpaper.path, file);
          const dest = path.join(wallpaperOutputDir, file);
          fs.copyFileSync(src, dest);
          results.push({ type: 'image', path: dest });
        }
      }
    } else {
      // Web 类型或其他 - 复制整个目录
      copyDirSync(wallpaper.path, wallpaperOutputDir);
      results.push({ type: 'folder', path: wallpaperOutputDir });
    }

    // 始终复制预览图
    if (wallpaper.previewPath && fs.existsSync(wallpaper.previewPath)) {
      const previewDest = path.join(wallpaperOutputDir, 'preview' + path.extname(wallpaper.previewPath));
      fs.copyFileSync(wallpaper.previewPath, previewDest);
    }

    return { success: true, results, outputDir: wallpaperOutputDir };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// 批量提取
ipcMain.handle('extract-batch', async (event, wallpapers, outputDir) => {
  const results = [];
  
  for (const wallpaper of wallpapers) {
    const result = await ipcMain.handle('extract-wallpaper', event, wallpaper, outputDir);
    results.push({ wallpaper, result });
    event.sender.send('extraction-progress', { 
      current: results.length, 
      total: wallpapers.length,
      currentWallpaper: wallpaper.title
    });
  }
  
  return results;
});

// PKG 文件解析
async function extractPkgFile(pkgPath, outputDir) {
  const results = [];
  
  try {
    const buffer = fs.readFileSync(pkgPath);
    
    // PKG 文件格式:
    // 4 bytes: magic "PKGV"
    // 4 bytes: version
    // 4 bytes: file count
    // For each file:
    //   4 bytes: path length
    //   N bytes: path
    //   4 bytes: offset
    //   4 bytes: length
    
    const magic = buffer.toString('utf8', 0, 4);
    
    if (magic !== 'PKGV') {
      // 不是标准 PKG 格式，尝试直接查找图片数据
      const extracted = await extractRawImages(buffer, outputDir);
      return extracted;
    }

    let offset = 4;
    const version = buffer.readUInt32LE(offset);
    offset += 4;
    
    const fileCount = buffer.readUInt32LE(offset);
    offset += 4;

    const files = [];
    for (let i = 0; i < fileCount; i++) {
      const pathLength = buffer.readUInt32LE(offset);
      offset += 4;
      
      const filePath = buffer.toString('utf8', offset, offset + pathLength);
      offset += pathLength;
      
      const fileOffset = buffer.readUInt32LE(offset);
      offset += 4;
      
      const fileLength = buffer.readUInt32LE(offset);
      offset += 4;

      files.push({ path: filePath, offset: fileOffset, length: fileLength });
    }

    // 提取每个文件
    for (const file of files) {
      const fileData = buffer.slice(file.offset, file.offset + file.length);
      const outputPath = path.join(outputDir, file.path);
      
      // 创建子目录
      const dir = path.dirname(outputPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // 如果是 .tex 文件，转换为 PNG
      if (file.path.endsWith('.tex')) {
        const converted = await convertTexToPng(fileData, outputPath.replace('.tex', '.png'));
        if (converted) {
          results.push({ type: 'texture', path: converted });
        }
      } else {
        fs.writeFileSync(outputPath, fileData);
        results.push({ type: 'file', path: outputPath });
      }
    }
  } catch (e) {
    console.error('PKG 解析错误:', e);
  }

  return results;
}

// 从二进制数据中提取原始图片
async function extractRawImages(buffer, outputDir) {
  const results = [];
  
  // 查找 PNG 签名: 89 50 4E 47 0D 0A 1A 0A
  const pngSignature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  
  // 查找 JPEG 签名: FF D8 FF
  const jpegSignature = Buffer.from([0xFF, 0xD8, 0xFF]);
  
  let imageCount = 0;
  
  // 查找 PNG
  let pos = 0;
  while ((pos = buffer.indexOf(pngSignature, pos)) !== -1) {
    // 查找 PNG 结束标记 IEND
    const iendMarker = Buffer.from([0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82]);
    const endPos = buffer.indexOf(iendMarker, pos);
    
    if (endPos !== -1) {
      const imageData = buffer.slice(pos, endPos + 8);
      const outputPath = path.join(outputDir, `extracted_${++imageCount}.png`);
      fs.writeFileSync(outputPath, imageData);
      results.push({ type: 'image', path: outputPath });
    }
    pos += 8;
  }

  // 查找 JPEG
  pos = 0;
  while ((pos = buffer.indexOf(jpegSignature, pos)) !== -1) {
    // 查找 JPEG 结束标记 FF D9
    const endMarker = Buffer.from([0xFF, 0xD9]);
    let endPos = buffer.indexOf(endMarker, pos + 3);
    
    if (endPos !== -1) {
      const imageData = buffer.slice(pos, endPos + 2);
      if (imageData.length > 1000) { // 过滤太小的数据
        const outputPath = path.join(outputDir, `extracted_${++imageCount}.jpg`);
        fs.writeFileSync(outputPath, imageData);
        results.push({ type: 'image', path: outputPath });
      }
    }
    pos += 3;
  }

  return results;
}

// TEX 转 PNG
async function convertTexToPng(texData, outputPath) {
  try {
    // TEX 格式头部:
    // 4 bytes: "TEXV" magic
    // 4 bytes: format (0=ARGB8888, 1=DXT1, 2=DXT3, 3=DXT5)
    // 4 bytes: flags
    // 4 bytes: width
    // 4 bytes: height
    // 4 bytes: width2
    // 4 bytes: height2
    // Rest: image data
    
    const magic = texData.toString('utf8', 0, 4);
    
    if (magic === 'TEXV') {
      const format = texData.readUInt32LE(4);
      const width = texData.readUInt32LE(12);
      const height = texData.readUInt32LE(16);
      const imageData = texData.slice(28);
      
      if (format === 0) {
        // ARGB8888 - 直接转换
        const sharp = require('sharp');
        
        // 转换 ARGB 到 RGBA
        const rgbaData = Buffer.alloc(width * height * 4);
        for (let i = 0; i < width * height; i++) {
          const a = imageData[i * 4];
          const r = imageData[i * 4 + 1];
          const g = imageData[i * 4 + 2];
          const b = imageData[i * 4 + 3];
          rgbaData[i * 4] = r;
          rgbaData[i * 4 + 1] = g;
          rgbaData[i * 4 + 2] = b;
          rgbaData[i * 4 + 3] = a;
        }
        
        await sharp(rgbaData, { raw: { width, height, channels: 4 } })
          .png()
          .toFile(outputPath);
          
        return outputPath;
      }
    }
    
    // 如果不是标准格式，尝试直接用 sharp 读取
    try {
      const sharp = require('sharp');
      await sharp(texData).png().toFile(outputPath);
      return outputPath;
    } catch (e) {
      return null;
    }
  } catch (e) {
    console.error('TEX 转换错误:', e);
    return null;
  }
}

// 工具函数
function sanitizeFilename(name) {
  return name.replace(/[<>:"/\\|?*]/g, '_').substring(0, 100);
}

function copyDirSync(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  
  const entries = fs.readdirSync(src, { withFileTypes: true });
  
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}
