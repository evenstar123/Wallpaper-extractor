// 状态管理
const state = {
    wallpapers: [],
    selectedIds: new Set(),
    currentFilter: 'all',
    searchQuery: '',
    steamPath: '',
    outputPath: '',
    previewWallpaper: null
};

// DOM 元素
const elements = {
    steamPath: document.getElementById('steamPath'),
    outputPath: document.getElementById('outputPath'),
    browsePath: document.getElementById('browsePath'),
    browseOutput: document.getElementById('browseOutput'),
    autoDetect: document.getElementById('autoDetect'),
    scanBtn: document.getElementById('scanBtn'),
    selectAllBtn: document.getElementById('selectAllBtn'),
    extractBtn: document.getElementById('extractBtn'),
    extractSingleBtn: document.getElementById('extractSingleBtn'),
    wallpaperGrid: document.getElementById('wallpaperGrid'),
    emptyState: document.getElementById('emptyState'),
    totalCount: document.getElementById('totalCount'),
    selectedCount: document.getElementById('selectedCount'),
    filterBtns: document.querySelectorAll('.filter-btn'),
    searchInput: document.getElementById('searchInput'),
    previewPanel: document.getElementById('previewPanel'),
    closePreview: document.getElementById('closePreview'),
    previewImage: document.getElementById('previewImage'),
    previewTitle: document.getElementById('previewTitle'),
    previewType: document.getElementById('previewType'),
    previewDesc: document.getElementById('previewDesc'),
    loadingOverlay: document.getElementById('loadingOverlay'),
    loadingText: document.getElementById('loadingText'),
    progressBar: document.getElementById('progressBar'),
    progressFill: document.getElementById('progressFill'),
    progressText: document.getElementById('progressText'),
    toastContainer: document.getElementById('toastContainer')
};

// 初始化
async function init() {
    // 自动检测 Steam 路径
    const detectedPath = await window.electronAPI.detectSteamPath();
    if (detectedPath) {
        state.steamPath = detectedPath;
        elements.steamPath.value = detectedPath;
        showToast('已自动检测到 Wallpaper Engine 壁纸目录', 'success');
    }

    // 设置默认输出目录为桌面
    const defaultOutput = await getDefaultOutputPath();
    if (defaultOutput) {
        state.outputPath = defaultOutput;
        elements.outputPath.value = defaultOutput;
    }

    // 绑定事件
    bindEvents();
}

function getDefaultOutputPath() {
    // 使用相对路径获取桌面
    return Promise.resolve('');
}

// 事件绑定
function bindEvents() {
    // 路径选择
    elements.browsePath.addEventListener('click', async () => {
        const path = await window.electronAPI.selectFolder();
        if (path) {
            // 检测是否是正确的目录结构
            if (path.includes('431960') || path.includes('wallpaper')) {
                state.steamPath = path;
                elements.steamPath.value = path;
            } else {
                // 尝试追加 wallpaper engine 路径
                state.steamPath = path;
                elements.steamPath.value = path;
                showToast('请确保选择的是 Wallpaper Engine 的壁纸目录', 'warning');
            }
        }
    });

    elements.browseOutput.addEventListener('click', async () => {
        const path = await window.electronAPI.selectFolder();
        if (path) {
            state.outputPath = path;
            elements.outputPath.value = path;
        }
    });

    elements.autoDetect.addEventListener('click', async () => {
        showLoading('正在检测 Steam 路径...');
        const path = await window.electronAPI.detectSteamPath();
        hideLoading();

        if (path) {
            state.steamPath = path;
            elements.steamPath.value = path;
            showToast('检测成功！', 'success');
        } else {
            showToast('未能自动检测到 Steam 路径，请手动选择', 'warning');
        }
    });

    // 扫描壁纸
    elements.scanBtn.addEventListener('click', scanWallpapers);

    // 全选
    elements.selectAllBtn.addEventListener('click', toggleSelectAll);

    // 批量提取
    elements.extractBtn.addEventListener('click', extractSelected);

    // 单个提取
    elements.extractSingleBtn.addEventListener('click', () => {
        if (state.previewWallpaper) {
            extractWallpaper(state.previewWallpaper);
        }
    });

    // 筛选
    elements.filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            elements.filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.currentFilter = btn.dataset.filter;
            renderWallpapers();
        });
    });

    // 搜索
    elements.searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value.toLowerCase();
        renderWallpapers();
    });

    // 关闭预览
    elements.closePreview.addEventListener('click', closePreview);

    // 提取进度监听
    window.electronAPI.onExtractionProgress((data) => {
        const percent = (data.current / data.total) * 100;
        elements.progressFill.style.width = `${percent}%`;
        elements.progressText.textContent = `正在提取: ${data.currentWallpaper} (${data.current}/${data.total})`;
    });
}

// 扫描壁纸
async function scanWallpapers() {
    if (!state.steamPath) {
        showToast('请先设置 Steam 壁纸目录', 'warning');
        return;
    }

    showLoading('正在扫描壁纸...');

    try {
        const result = await window.electronAPI.scanWallpapers(state.steamPath);

        if (result.error) {
            showToast(result.error, 'error');
            return;
        }

        state.wallpapers = result.wallpapers;
        state.selectedIds.clear();
        updateStats();
        renderWallpapers();

        showToast(`成功扫描到 ${state.wallpapers.length} 个壁纸`, 'success');
    } catch (error) {
        showToast('扫描失败: ' + error.message, 'error');
    } finally {
        hideLoading();
    }
}

// 渲染壁纸列表
function renderWallpapers() {
    const filtered = state.wallpapers.filter(wp => {
        // 类型筛选
        if (state.currentFilter !== 'all' && wp.type !== state.currentFilter) {
            return false;
        }
        // 搜索筛选
        if (state.searchQuery && !wp.title.toLowerCase().includes(state.searchQuery)) {
            return false;
        }
        return true;
    });

    if (filtered.length === 0 && state.wallpapers.length === 0) {
        elements.emptyState.classList.remove('hidden');
        elements.wallpaperGrid.innerHTML = '';
        elements.wallpaperGrid.appendChild(elements.emptyState);
        return;
    }

    elements.emptyState.classList.add('hidden');

    const html = filtered.map(wp => `
    <div class="wallpaper-card ${state.selectedIds.has(wp.id) ? 'selected' : ''}" 
         data-id="${wp.id}">
      ${wp.previewPath
            ? `<img src="file://${wp.previewPath.replace(/\\/g, '/')}" alt="${wp.title}" loading="lazy">`
            : `<div class="placeholder"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <circle cx="8.5" cy="8.5" r="1.5"/>
            <path d="M21 15l-5-5L5 21"/>
          </svg></div>`
        }
      <div class="wallpaper-overlay">
        <div class="wallpaper-title">${escapeHtml(wp.title)}</div>
        <div class="wallpaper-type">${getTypeLabel(wp.type)}</div>
      </div>
      <div class="wallpaper-checkbox">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>
    </div>
  `).join('');

    elements.wallpaperGrid.innerHTML = html;

    // 绑定卡片事件
    elements.wallpaperGrid.querySelectorAll('.wallpaper-card').forEach(card => {
        card.addEventListener('click', (e) => {
            const id = card.dataset.id;

            // 点击复选框区域 - 选中/取消选中
            if (e.target.closest('.wallpaper-checkbox') || e.ctrlKey || e.metaKey) {
                toggleSelection(id);
            } else {
                // 点击其他区域 - 打开预览
                openPreview(id);
            }
        });

        card.addEventListener('dblclick', () => {
            const id = card.dataset.id;
            toggleSelection(id);
        });
    });
}

// 切换选中状态
function toggleSelection(id) {
    if (state.selectedIds.has(id)) {
        state.selectedIds.delete(id);
    } else {
        state.selectedIds.add(id);
    }

    const card = document.querySelector(`.wallpaper-card[data-id="${id}"]`);
    if (card) {
        card.classList.toggle('selected', state.selectedIds.has(id));
    }

    updateStats();
}

// 全选/取消全选
function toggleSelectAll() {
    const filtered = getFilteredWallpapers();
    const allSelected = filtered.every(wp => state.selectedIds.has(wp.id));

    if (allSelected) {
        filtered.forEach(wp => state.selectedIds.delete(wp.id));
        elements.selectAllBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="9 11 12 14 22 4"/>
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
      </svg>
      全选
    `;
    } else {
        filtered.forEach(wp => state.selectedIds.add(wp.id));
        elements.selectAllBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
        <line x1="9" y1="9" x2="15" y2="15"/>
        <line x1="15" y1="9" x2="9" y2="15"/>
      </svg>
      取消全选
    `;
    }

    renderWallpapers();
    updateStats();
}

// 获取筛选后的壁纸
function getFilteredWallpapers() {
    return state.wallpapers.filter(wp => {
        if (state.currentFilter !== 'all' && wp.type !== state.currentFilter) {
            return false;
        }
        if (state.searchQuery && !wp.title.toLowerCase().includes(state.searchQuery)) {
            return false;
        }
        return true;
    });
}

// 打开预览
function openPreview(id) {
    const wp = state.wallpapers.find(w => w.id === id);
    if (!wp) return;

    state.previewWallpaper = wp;

    elements.previewTitle.textContent = wp.title;
    elements.previewType.textContent = getTypeLabel(wp.type);
    elements.previewDesc.textContent = wp.description || '暂无描述';

    if (wp.previewPath) {
        elements.previewImage.src = `file://${wp.previewPath.replace(/\\/g, '/')}`;
    } else {
        elements.previewImage.src = '';
    }

    elements.previewPanel.classList.add('open');
}

// 关闭预览
function closePreview() {
    elements.previewPanel.classList.remove('open');
    state.previewWallpaper = null;
}

// 提取选中的壁纸
async function extractSelected() {
    if (state.selectedIds.size === 0) {
        showToast('请先选择要提取的壁纸', 'warning');
        return;
    }

    if (!state.outputPath) {
        const path = await window.electronAPI.selectFolder();
        if (!path) return;
        state.outputPath = path;
        elements.outputPath.value = path;
    }

    const selectedWallpapers = state.wallpapers.filter(wp => state.selectedIds.has(wp.id));

    showLoading('正在提取壁纸...', true);
    elements.progressFill.style.width = '0%';

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < selectedWallpapers.length; i++) {
        const wp = selectedWallpapers[i];
        elements.progressText.textContent = `正在提取: ${wp.title} (${i + 1}/${selectedWallpapers.length})`;
        elements.progressFill.style.width = `${((i + 1) / selectedWallpapers.length) * 100}%`;

        try {
            const result = await window.electronAPI.extractWallpaper(wp, state.outputPath);
            if (result.success) {
                successCount++;
            } else {
                failCount++;
            }
        } catch (e) {
            failCount++;
        }
    }

    hideLoading();

    if (failCount === 0) {
        showToast(`成功提取 ${successCount} 个壁纸！`, 'success');
    } else {
        showToast(`提取完成：${successCount} 成功，${failCount} 失败`, 'warning');
    }
}

// 提取单个壁纸
async function extractWallpaper(wp) {
    if (!state.outputPath) {
        const path = await window.electronAPI.selectFolder();
        if (!path) return;
        state.outputPath = path;
        elements.outputPath.value = path;
    }

    showLoading(`正在提取: ${wp.title}`);

    try {
        const result = await window.electronAPI.extractWallpaper(wp, state.outputPath);

        if (result.success) {
            showToast(`壁纸已提取到: ${result.outputDir}`, 'success');
        } else {
            showToast('提取失败: ' + result.error, 'error');
        }
    } catch (error) {
        showToast('提取失败: ' + error.message, 'error');
    } finally {
        hideLoading();
    }
}

// 更新统计
function updateStats() {
    elements.totalCount.textContent = state.wallpapers.length;
    elements.selectedCount.textContent = state.selectedIds.size;
}

// 显示加载
function showLoading(text, showProgress = false) {
    elements.loadingText.textContent = text;
    elements.progressBar.style.display = showProgress ? 'block' : 'none';
    elements.progressText.style.display = showProgress ? 'block' : 'none';
    elements.loadingOverlay.classList.add('visible');
}

// 隐藏加载
function hideLoading() {
    elements.loadingOverlay.classList.remove('visible');
}

// Toast 通知
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = {
        success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
        error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
    };

    toast.innerHTML = `
    <span class="toast-icon">${icons[type]}</span>
    <span class="toast-message">${escapeHtml(message)}</span>
  `;

    elements.toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s ease reverse';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// 工具函数
function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function getTypeLabel(type) {
    const labels = {
        scene: '场景壁纸',
        video: '视频壁纸',
        web: '网页壁纸',
        unknown: '未知类型'
    };
    return labels[type] || type;
}

// 启动应用
init();
