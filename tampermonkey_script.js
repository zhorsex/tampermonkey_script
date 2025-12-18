// ==UserScript==
// @name         StellaSwap RPC 拦截器
// @namespace    http://tampermonkey.net/
// @version      1.1
// @description  自动为 StellaSwap 注入自定义 RPC 拦截器
// @author       You
// @match        https://app.stellaswap.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=stellaswap.com
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // 从 localStorage 获取自定义 RPC，如果没有则使用默认值
    const DEFAULT_RPC_URL = 'https://moonbeam.api.onfinality.io/public';
    const STORAGE_KEY = 'custom_rpc_url';
    const INTERCEPT_ENABLED_KEY = 'rpc_intercept_enabled';
    const LANGUAGE_KEY = 'rpc_panel_language';

    let CURRENT_RPC_URL = localStorage.getItem(STORAGE_KEY) || DEFAULT_RPC_URL;
    let INTERCEPT_ENABLED = localStorage.getItem(INTERCEPT_ENABLED_KEY) !== 'false'; // 默认启用
    let ORIGINAL_RPC_URLS = new Set(); // 记录原始 RPC URL
    let CURRENT_LANGUAGE = localStorage.getItem(LANGUAGE_KEY) || 'zh'; // 默认中文

    // 多语言文本
    const TEXTS = {
        zh: {
            intercepting: '✓ 拦截中',
            stopped: '✗ 已停止',
            usingRpc: '使用 RPC:',
            customRpc: '自定义 RPC:',
            placeholder: '粘贴新的 RPC 地址...',
            apply: '应用并重载',
            reset: '重置默认',
            minimize: '最小化',
            showConfig: '⚙️ 修改 RPC 配置 ▼',
            hideConfig: '收起 ▲',
            originalRpc: '📋 页面原始:',
            waiting: '等待检测...'
        },
        en: {
            intercepting: '✓ Active',
            stopped: '✗ Stopped',
            usingRpc: 'Using RPC:',
            customRpc: 'Custom RPC:',
            placeholder: 'Paste new RPC URL...',
            apply: 'Apply & Reload',
            reset: 'Reset Default',
            minimize: 'Minimize',
            showConfig: '⚙️ Modify RPC Config ▼',
            hideConfig: 'Collapse ▲',
            originalRpc: '📋 Page Original:',
            waiting: 'Detecting...'
        }
    };

    const t = (key) => TEXTS[CURRENT_LANGUAGE][key];

    console.log('🔧 RPC Interceptor 已启动 (Tampermonkey)');
    console.log('📡 当前 RPC 地址:', CURRENT_RPC_URL);
    console.log('🎛️ 拦截状态:', INTERCEPT_ENABLED ? '启用' : '禁用');
    console.log('🌐 语言:', CURRENT_LANGUAGE === 'zh' ? '中文' : 'English');

    // 创建悬浮控制面板
    function createControlPanel() {
        if (document.getElementById('rpc-interceptor-panel')) {
            return;
        }

        const panel = document.createElement('div');
        panel.id = 'rpc-interceptor-panel';
        panel.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            width: 300px;
            background: rgba(30, 30, 40, 0.95);
            backdrop-filter: blur(10px);
            color: #e0e0e0;
            border-radius: 12px;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 13px;
            z-index: 999999;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
            border: 1px solid rgba(255, 255, 255, 0.1);
            overflow: hidden;
            transition: height 0.3s ease;
            display: flex;
            flex-direction: column;
        `;

        const headerStyle = `
            padding: 12px 16px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            font-weight: 600;
            cursor: move;
            display: flex;
            align-items: center;
            justify-content: space-between;
            user-select: none;
        `;

        const contentStyle = `
            padding: 16px;
            display: flex;
            flex-direction: column;
            gap: 12px;
        `;

        panel.innerHTML = `
            <div id="rpc-panel-header" style="${headerStyle}">
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span>⚡ RPC Interceptor</span>
                </div>
                <div style="display: flex; gap: 8px;">
                     <button id="lang-toggle-btn" style="background: rgba(255,255,255,0.2); border: none; color: white; padding: 2px 6px; border-radius: 4px; cursor: pointer; font-size: 10px;">${CURRENT_LANGUAGE === 'zh' ? 'EN' : '中'}</button>
                    <button id="minimize-panel-btn" style="background: transparent; border: none; color: white; cursor: pointer; font-size: 14px; opacity: 0.8;">test</button>
                    <span id="minimize-icon" style="cursor: pointer; opacity: 0.8;">➖</span>
                </div>
            </div>
            
            <div id="rpc-panel-content" style="${contentStyle}">
                <!-- 状态与当前 RPC -->
                <div style="display: flex; align-items: center; justify-content: space-between;">
                    <button id="toggle-intercept-btn" style="background: ${INTERCEPT_ENABLED ? 'rgba(76, 175, 80, 0.2)' : 'rgba(244, 67, 54, 0.2)'}; color: ${INTERCEPT_ENABLED ? '#4caf50' : '#f44336'}; border: 1px solid ${INTERCEPT_ENABLED ? '#4caf50' : '#f44336'}; padding: 4px 10px; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 600; width: 100%; transition: all 0.2s;">
                        ${INTERCEPT_ENABLED ? t('intercepting') : t('stopped')}
                    </button>
                </div>

                <div style="background: rgba(255,255,255,0.05); padding: 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.05);">
                    <div style="font-size: 11px; color: #888; margin-bottom: 4px;">${INTERCEPT_ENABLED ? t('usingRpc') : t('customRpc')}</div>
                    <div title="${CURRENT_RPC_URL}" style="font-family: monospace; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 11px;">
                        ${CURRENT_RPC_URL}
                    </div>
                </div>

                <!-- 配置区域 -->
                <div id="config-section">
                    <button id="toggle-config-btn" style="background: transparent; border: none; color: #aaa; cursor: pointer; font-size: 12px; padding: 0; display: flex; align-items: center; gap: 4px; width: 100%;">
                        <span>${t('showConfig')}</span>
                    </button>
                    
                    <div id="config-inputs" style="display: none; margin-top: 10px; display: flex; flex-direction: column; gap: 8px;">
                         <input type="text" id="custom-rpc-input" placeholder="${t('placeholder')}" style="width: 100%; padding: 8px; background: rgba(0,0,0,0.2); border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; color: white; font-family: monospace; font-size: 11px; box-sizing: border-box;" value="${CURRENT_RPC_URL}" />
                         <div style="display: flex; gap: 8px;">
                            <button id="apply-rpc-btn" style="flex: 1; background: #667eea; border: none; color: white; padding: 6px; border-radius: 6px; cursor: pointer; font-size: 12px;">${t('apply')}</button>
                            <button id="reset-rpc-btn" style="flex: 1; background: rgba(255,255,255,0.1); border: none; color: #aaa; padding: 6px; border-radius: 6px; cursor: pointer; font-size: 12px;">${t('reset')}</button>
                         </div>
                    </div>
                </div>

                <!-- 原始 RPC (仅在停止时显示) -->
                <div id="original-rpc-section" style="display: ${!INTERCEPT_ENABLED && ORIGINAL_RPC_URLS.size > 0 ? 'block' : 'none'}; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 10px; margin-top: 4px;">
                     <div style="font-size: 11px; color: #888; margin-bottom: 4px;">${t('originalRpc')}</div>
                     <code id="original-rpc-display" style="display: block; font-family: monospace; font-size: 10px; color: #aaa; word-break: break-all; max-height: 60px; overflow-y: auto;">
                        ${Array.from(ORIGINAL_RPC_URLS).join(', ') || t('waiting')}
                     </code>
                </div>
            </div>
        `;

        document.body.appendChild(panel);

        // 默认隐藏配置输入框，通过 JS 控制
        const configInputs = document.getElementById('config-inputs');
        configInputs.style.display = 'none';

        // --- 事件绑定 ---

        // 拖拽逻辑
        const header = document.getElementById('rpc-panel-header');
        let isDragging = false;
        let startX, startY, initialLeft, initialTop;

        header.addEventListener('mousedown', (e) => {
            if (e.target.tagName === 'BUTTON' || e.target.tagName === 'SPAN' && e.target.id !== 'rpc-panel-header') return; // 防止点击按钮触发拖拽
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            const rect = panel.getBoundingClientRect();
            initialLeft = rect.left;
            initialTop = rect.top;
            panel.style.transition = 'none'; // 拖拽时禁用过渡
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            panel.style.left = `${initialLeft + dx}px`;
            panel.style.top = `${initialTop + dy}px`;
            panel.style.right = 'auto'; // 清除 right 属性
        });

        document.addEventListener('mouseup', () => {
            isDragging = false;
            panel.style.transition = 'height 0.3s ease'; // 恢复过渡
        });

        // 最小化
        document.getElementById('minimize-icon').addEventListener('click', () => {
            panel.style.display = 'none';
            showRestoreButton();
        });

        function showRestoreButton() {
            if (document.getElementById('rpc-restore-btn')) return;
            const btn = document.createElement('div');
            btn.id = 'rpc-restore-btn';
            btn.innerHTML = '⚡';
            btn.style.cssText = `
                position: fixed;
                top: 50%;
                right: 0;
                transform: translateY(-50%);
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                width: 40px;
                height: 40px;
                border-radius: 20px 0 0 20px;
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                font-size: 20px;
                box-shadow: -2px 0 10px rgba(0,0,0,0.2);
                z-index: 999999;
                transition: right 0.3s;
            `;
            btn.onclick = () => {
                panel.style.display = 'flex';
                btn.remove();
            };
            document.body.appendChild(btn);
        }

        // 展开/收起配置
        const toggleConfigBtn = document.getElementById('toggle-config-btn');
        toggleConfigBtn.addEventListener('click', () => {
            const isHidden = configInputs.style.display === 'none';
            configInputs.style.display = isHidden ? 'flex' : 'none';
            toggleConfigBtn.querySelector('span').textContent = isHidden ? t('hideConfig') : t('showConfig');
        });

        // 语言切换
        document.getElementById('lang-toggle-btn').addEventListener('click', function () {
            CURRENT_LANGUAGE = CURRENT_LANGUAGE === 'zh' ? 'en' : 'zh';
            localStorage.setItem(LANGUAGE_KEY, CURRENT_LANGUAGE);
            location.reload();
        });

        // 切换拦截状态
        document.getElementById('toggle-intercept-btn').addEventListener('click', function () {
            INTERCEPT_ENABLED = !INTERCEPT_ENABLED;
            localStorage.setItem(INTERCEPT_ENABLED_KEY, INTERCEPT_ENABLED);

            // 更新按钮
            this.style.background = INTERCEPT_ENABLED ? 'rgba(76, 175, 80, 0.2)' : 'rgba(244, 67, 54, 0.2)';
            this.style.borderColor = INTERCEPT_ENABLED ? '#4caf50' : '#f44336';
            this.style.color = INTERCEPT_ENABLED ? '#4caf50' : '#f44336';
            this.textContent = INTERCEPT_ENABLED ? t('intercepting') : t('stopped');

            // 更新原始 RPC 显示
            const originalSection = document.getElementById('original-rpc-section');
            if (!INTERCEPT_ENABLED && ORIGINAL_RPC_URLS.size > 0) {
                originalSection.style.display = 'block';
            } else if (INTERCEPT_ENABLED) {
                originalSection.style.display = 'none';
            }
            // 更新标签
            const rpcLabel = panel.querySelector('div[title="' + CURRENT_RPC_URL + '"]').previousElementSibling;
            if (rpcLabel) rpcLabel.textContent = INTERCEPT_ENABLED ? t('usingRpc') : t('customRpc');
        });

        // 应用 & 重置
        document.getElementById('apply-rpc-btn').addEventListener('click', function () {
            const newRpcUrl = document.getElementById('custom-rpc-input').value.trim();
            if (newRpcUrl) {
                try {
                    new URL(newRpcUrl);
                    localStorage.setItem(STORAGE_KEY, newRpcUrl);
                    location.reload();
                } catch (e) {
                    alert('❌ URL Error');
                }
            }
        });

        document.getElementById('reset-rpc-btn').addEventListener('click', function () {
            localStorage.setItem(STORAGE_KEY, DEFAULT_RPC_URL);
            location.reload();
        });

        document.getElementById('custom-rpc-input').addEventListener('keypress', function (e) {
            if (e.key === 'Enter') document.getElementById('apply-rpc-btn').click();
        });
    }

    // 等待 DOM 加载完成后创建控制面板
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', createControlPanel);
    } else {
        createControlPanel();
    }

    // 拦截 fetch 请求 - 只拦截真正的 Moonbeam RPC 端点
    const originalFetch = window.fetch;
    window.fetch = function (...args) {
        let [url, options] = args;

        // 只拦截明确的 Moonbeam RPC 端点，避免拦截其他 API
        if (typeof url === 'string') {
            const shouldIntercept =
                url.includes('moonbeam-rpc') ||  // 公共 RPC 节点
                url.includes('moonbeam.api.onfinality') ||  // OnFinality
                url.includes('moonbeam.public.blastapi') ||  // Blast API
                url.includes('rpc.api.moonbeam.network') ||  // 官方 RPC
                (url.includes('/api/rpc') && !url.includes('/api/rpc/')) ||  // StellaSwap 的 RPC 代理
                (url.startsWith('wss://') && url.includes('moonbeam'));  // WebSocket RPC

            if (shouldIntercept) {
                // 记录原始 RPC URL
                ORIGINAL_RPC_URLS.add(url);
                updateOriginalRpcDisplay();

                // 只有在启用拦截时才替换 URL
                if (INTERCEPT_ENABLED) {
                    console.log('🔄 拦截到 RPC 请求:', url);
                    console.log('✅ 重定向到:', CURRENT_RPC_URL);
                    url = CURRENT_RPC_URL;
                } else {
                    console.log('⏸️ 拦截已停止，使用原始 RPC:', url);
                }
            }
        }

        return originalFetch.apply(this, [url, options]);
    };

    // 拦截 WebSocket 连接 - 只拦截 Moonbeam 相关的 WebSocket
    const originalWebSocket = window.WebSocket;
    window.WebSocket = function (url, protocols) {
        if (typeof url === 'string' && url.includes('moonbeam')) {
            // 记录原始 WebSocket URL
            ORIGINAL_RPC_URLS.add(url);
            updateOriginalRpcDisplay();

            // 只有在启用拦截时才替换 URL
            if (INTERCEPT_ENABLED) {
                console.log('🔄 拦截到 WebSocket 连接:', url);

                // 检查自定义 RPC 是否支持 WebSocket
                let newUrl = CURRENT_RPC_URL;
                if (CURRENT_RPC_URL.startsWith('https://')) {
                    newUrl = CURRENT_RPC_URL.replace('https://', 'wss://');
                } else if (CURRENT_RPC_URL.startsWith('http://')) {
                    newUrl = CURRENT_RPC_URL.replace('http://', 'ws://');
                }

                console.log('✅ 重定向到:', newUrl);
                url = newUrl;
            } else {
                console.log('⏸️ 拦截已停止，使用原始 WebSocket:', url);
            }
        }

        return new originalWebSocket(url, protocols);
    };

    // 更新原始 RPC 显示
    function updateOriginalRpcDisplay() {
        const originalSection = document.getElementById('original-rpc-section');
        const originalDisplay = document.getElementById('original-rpc-display');

        if (originalSection && originalDisplay && ORIGINAL_RPC_URLS.size > 0) {
            const urls = Array.from(ORIGINAL_RPC_URLS).join(', ');
            originalDisplay.textContent = urls;

            // 如果拦截被禁用，显示原始 RPC 区域
            if (!INTERCEPT_ENABLED) {
                originalSection.style.display = 'block';
            }
        }
    }

    console.log('✅ RPC 拦截器设置完成！');
})();
