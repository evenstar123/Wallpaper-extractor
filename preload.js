const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    // 文件夹选择
    selectFolder: () => ipcRenderer.invoke('select-folder'),

    // 检测 Steam 路径
    detectSteamPath: () => ipcRenderer.invoke('detect-steam-path'),

    // 扫描壁纸
    scanWallpapers: (path) => ipcRenderer.invoke('scan-wallpapers', path),

    // 提取单个壁纸
    extractWallpaper: (wallpaper, outputDir) =>
        ipcRenderer.invoke('extract-wallpaper', wallpaper, outputDir),

    // 批量提取
    extractBatch: (wallpapers, outputDir) =>
        ipcRenderer.invoke('extract-batch', wallpapers, outputDir),

    // 监听提取进度
    onExtractionProgress: (callback) =>
        ipcRenderer.on('extraction-progress', (event, data) => callback(data))
});
